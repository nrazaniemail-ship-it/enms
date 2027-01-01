import hashlib
import hmac
import re
import secrets
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator, field_validator
from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.auth.advanced_security import (consume_recovery_code, decrypt_secret, encrypt_secret,
                                        hash_recovery_codes, matching_totp_counter, new_recovery_codes, new_secret)
from app.auth.core import COOKIE, CSRF_COOKIE, Ctx, current, hasher, portal_admin, sha, verify
from app.auth.models import AuthLoginBucket, AuthSession, Membership, SecurityEvent, User, utcnow
from app.config import get_settings
from app.auth.outbox import email_outbox_ready, enqueue_auth_email
from app.db import get_session

router = APIRouter(prefix="/v1/auth", tags=["auth"])
_DUMMY = hasher.hash("timing-equaliser")


class Login(BaseModel):
    # Username is the sole login identifier. Email is a contact/delivery address.
    username: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9._@+-]+$")
    password: str = Field(max_length=256)
    portal: str = Field(default="club", pattern="^(center|club)$")
    otp: str | None = Field(default=None, min_length=6, max_length=6)
    recovery_code: str | None = Field(default=None, max_length=64)


class Change(BaseModel):
    current_password: str = Field(max_length=256)
    new_password: str = Field(min_length=1, max_length=256)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        if len(value.encode("utf-8")) < 12:
            raise ValueError("password must be at least 12 bytes")
        return value


class MfaStart(BaseModel):
    current_password: str = Field(max_length=256)


class MfaProof(BaseModel):
    code: str = Field(min_length=6, max_length=64)


class EmailChangeRequest(BaseModel):
    new_email: str = Field(min_length=5, max_length=254)
    current_password: str = Field(max_length=256)

    @field_validator("new_email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", normalized):
            raise ValueError("valid email is required")
        return normalized


class EmailChangeConfirm(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class RecoveryRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=254)


class RecoveryRedeem(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    new_password: str = Field(min_length=1, max_length=256)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        if len(value.encode("utf-8")) < 12:
            raise ValueError("password must be at least 12 bytes")
        return value


def _event(db, request, kind, user_id=None, actor_id=None, portal=None, tenant_id=None):
    ip = request.client.host if request.client else None
    # INSERT ... RETURNING is subject to SELECT RLS too. Bind the source IP so
    # tenant-less pre-auth events are visible only to this request's IP-scoped policy.
    if ip and db.bind and db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT set_config('app.client_ip', :ip, true)"), {"ip": ip})
    db.add(SecurityEvent(kind=kind, user_id=user_id, actor_id=actor_id,
                         ip=ip, portal=portal, tenant_id=tenant_id))


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_session)):
    cfg = get_settings()
    if not request.headers.get("content-type", "").startswith("application/json"):
        raise HTTPException(415, "JSON required")
    now = utcnow()
    ip = request.client.host if request.client else "unknown"
    username = body.username.strip().lower()
    if not cfg.auth_throttle_key:
        raise HTTPException(503, "distributed authentication throttling is not configured")
    throttle_digest = hmac.new(cfg.auth_throttle_key.encode(),
        f"{username}|{ip}".encode(), hashlib.sha256).hexdigest()
    if db.bind and db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:bucket))"), {"bucket": throttle_digest})
    bucket = db.get(AuthLoginBucket, throttle_digest, with_for_update=True)
    if bucket and bucket.blocked_until and bucket.blocked_until > now:
        _event(db, request, "login_throttled", portal=body.portal)
        db.commit()
        raise HTTPException(429, "too many attempts")
    if bucket and bucket.window_started_at < now - timedelta(minutes=cfg.lock_minutes):
        bucket.window_started_at, bucket.failures, bucket.blocked_until = now, 0, None
    # Email is never accepted as an alternate login identifier.
    user = db.scalar(select(User).where(User.username == username).with_for_update())
    ok = verify(user.password_hash if user else _DUMMY, body.password)
    member = user and db.scalar(select(Membership).where(
        Membership.user_id == user.id, Membership.portal == body.portal).order_by(Membership.id))
    # Once membership is resolved, bind the server-derived tenant before writing
    # any tenant-attributed pre-authentication audit event.
    if member:
        from app.db import bind_tenant
        bind_tenant(db, member.tenant_id)
    locked = bool(user and user.locked_until and user.locked_until > now)
    if not (ok and user and user.is_active and member) or locked:
        if bucket is None:
            bucket = AuthLoginBucket(key_hash=throttle_digest, window_started_at=now, failures=0)
            db.add(bucket)
        bucket.failures += 1
        if bucket.failures >= cfg.ip_max_failures:
            bucket.blocked_until = now + timedelta(minutes=cfg.lock_minutes)
        if user and not ok and not locked:
            user.failed_count += 1
            if user.failed_count >= cfg.max_failures:
                user.locked_until, user.failed_count = now + timedelta(minutes=cfg.lock_minutes), 0
        _event(db, request, "login_failed", user.id if user else None, portal=body.portal, tenant_id=member.tenant_id if member else None)
        db.commit()
        raise HTTPException(401, "invalid credentials")
    if user.mfa_enabled:
        valid = False
        if body.otp and user.mfa_secret_encrypted:
            counter = matching_totp_counter(decrypt_secret(user.mfa_secret_encrypted), body.otp, last_counter=user.mfa_last_counter)
            valid = counter is not None
            if valid:
                user.mfa_last_counter = counter
        elif body.recovery_code:
            valid = consume_recovery_code(user, body.recovery_code)
            if valid:
                _event(db, request, "mfa_recovery_code_used", user.id, portal=body.portal, tenant_id=member.tenant_id)
        if not valid:
            if bucket is None:
                bucket = AuthLoginBucket(key_hash=throttle_digest, window_started_at=now, failures=0)
                db.add(bucket)
            bucket.failures += 1
            if bucket.failures >= cfg.ip_max_failures:
                bucket.blocked_until = now + timedelta(minutes=cfg.lock_minutes)
            user.failed_count += 1
            if user.failed_count >= cfg.max_failures:
                user.locked_until, user.failed_count = now + timedelta(minutes=cfg.lock_minutes), 0
            _event(db, request, "login_failed", user.id, portal=body.portal, tenant_id=member.tenant_id)
            _event(db, request, "mfa_challenge_failed", user.id, portal=body.portal, tenant_id=member.tenant_id)
            db.commit()
            raise HTTPException(401, "invalid credentials")
        _event(db, request, "mfa_challenge_success", user.id, portal=body.portal, tenant_id=member.tenant_id)
    user.failed_count, user.locked_until = 0, None
    if bucket:
        bucket.failures, bucket.blocked_until, bucket.window_started_at = 0, None, now
    token = secrets.token_urlsafe(32)
    csrf = sha("nemo-csrf:" + token)
    purpose = "password_change" if user.must_change_password else "standard"
    ttl = cfg.password_change_session_minutes * 60 if purpose == "password_change" else cfg.session_hours * 3600
    db.add(AuthSession(user_id=user.id, tenant_id=member.tenant_id, portal=member.portal,
                       token_hash=sha(token), csrf_hash=sha(csrf), expires_at=now + timedelta(seconds=ttl),
                       last_seen_at=now, last_ip=ip, family_id=str(uuid.uuid4()), purpose=purpose))
    _event(db, request, "login_ok", user.id, portal=member.portal, tenant_id=member.tenant_id)
    db.commit()
    opts = dict(max_age=ttl, secure=cfg.cookie_secure, samesite=cfg.cookie_samesite)
    response.set_cookie(COOKIE, token, httponly=True, **opts)
    response.set_cookie(CSRF_COOKIE, csrf, **opts)
    return {"email": user.email or user.username, "username": user.username, "display_name": user.display_name, "role": member.role, "portal": member.portal,
            "must_change_password": user.must_change_password, "mfa_required": user.mfa_enabled,
            "csrf_token": csrf}


@router.get("/me")
def me(ctx: Ctx = Depends(current)):
    return {"id": ctx.user.id, "email": ctx.user.email or ctx.user.username, "username": ctx.user.username, "display_name": ctx.user.display_name, "role": ctx.role,
            "tenant_id": ctx.session.tenant_id, "portal": ctx.session.portal,
            "must_change_password": ctx.user.must_change_password, "mfa_enabled": ctx.user.mfa_enabled,
            "csrf_token": ctx.csrf_token}


def _revoke(db, user_id, only=None):
    q = update(AuthSession).where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
    db.execute((q.where(AuthSession.id == only) if only else q).values(revoked_at=utcnow()))


def _end(db, request, response, ctx, kind, only=None):
    _revoke(db, ctx.user.id, only)
    _event(db, request, kind, ctx.user.id, portal=ctx.session.portal, tenant_id=ctx.session.tenant_id)
    db.commit()
    response.delete_cookie(COOKIE)
    response.delete_cookie(CSRF_COOKIE)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, ctx: Ctx = Depends(current), db: Session = Depends(get_session)):
    _end(db, request, response, ctx, "logout", ctx.session.id)


@router.post("/logout-all", status_code=204)
def logout_all(request: Request, response: Response, ctx: Ctx = Depends(current), db: Session = Depends(get_session)):
    _end(db, request, response, ctx, "logout_all")


@router.post("/session/rotate")
def rotate_session(request: Request, response: Response, ctx: Ctx = Depends(current),
                   db: Session = Depends(get_session)):
    old = ctx.session
    if old.purpose != "standard" or not old.family_id:
        raise HTTPException(403, "restricted sessions cannot be rotated")
    # Serialize concurrent rotations of the same cookie so one predecessor has one successor.
    db.refresh(old, with_for_update=True)
    if old.revoked_at or old.replaced_by_id:
        raise HTTPException(401, "session is no longer active")
    now = utcnow()
    if old.expires_at <= now:
        raise HTTPException(401, "session expired")
    token = secrets.token_urlsafe(32)
    csrf = sha("nemo-csrf:" + token)
    replacement = AuthSession(
        user_id=old.user_id, tenant_id=old.tenant_id, portal=old.portal,
        token_hash=sha(token), csrf_hash=sha(csrf), expires_at=old.expires_at,
        last_seen_at=now, last_ip=request.client.host if request.client else None,
        family_id=old.family_id, purpose="standard",
    )
    db.add(replacement)
    db.flush()
    old.revoked_at, old.replaced_by_id = now, replacement.id
    _event(db, request, "session_rotated", ctx.user.id,
           portal=old.portal, tenant_id=old.tenant_id)
    db.commit()
    ttl = max(1, int((replacement.expires_at - now).total_seconds()))
    cfg = get_settings()
    opts = dict(max_age=ttl, secure=cfg.cookie_secure, samesite=cfg.cookie_samesite)
    response.set_cookie(COOKIE, token, httponly=True, **opts)
    response.set_cookie(CSRF_COOKIE, csrf, **opts)
    return {"expires_in_seconds": ttl, "csrf_token": csrf}


@router.post("/password/change", status_code=204)
def change(body: Change, request: Request, response: Response, ctx: Ctx = Depends(current),
           db: Session = Depends(get_session)):
    user = db.get(User, ctx.user.id)
    if not verify(user.password_hash, body.current_password):
        raise HTTPException(400, "wrong current password")
    user.password_hash = hasher.hash(body.new_password)
    user.must_change_password = False
    _end(db, request, response, ctx, "password_changed")


@router.post("/mfa/enroll/start")
def mfa_start(body: MfaStart, request: Request, ctx: Ctx = Depends(current),
              db: Session = Depends(get_session)):
    user = db.get(User, ctx.user.id)
    if not verify(user.password_hash, body.current_password):
        raise HTTPException(400, "wrong current password")
    if user.mfa_enabled:
        raise HTTPException(409, "MFA is already enabled")
    secret = new_secret()
    user.mfa_secret_encrypted = encrypt_secret(secret)
    user.mfa_pending_expires_at = utcnow() + timedelta(minutes=10)
    db.commit()
    issuer = "Nemo"
    label = f"{issuer}:{user.username}"
    uri = f"otpauth://totp/{label}?secret={secret}&issuer={issuer}&algorithm=SHA1&digits=6&period=30"
    _event(db, request, "mfa_enrollment_started", user.id, portal=ctx.session.portal, tenant_id=ctx.session.tenant_id)
    db.commit()
    return {"otpauth_uri": uri, "manual_secret": secret, "expires_in_seconds": 600}


@router.post("/mfa/enroll/confirm")
def mfa_confirm(body: MfaProof, request: Request, ctx: Ctx = Depends(current),
                db: Session = Depends(get_session)):
    user = db.get(User, ctx.user.id)
    counter = (matching_totp_counter(decrypt_secret(user.mfa_secret_encrypted), body.code)
               if user.mfa_secret_encrypted and user.mfa_pending_expires_at and user.mfa_pending_expires_at > utcnow()
               and not user.mfa_enabled else None)
    if counter is None:
        _event(db, request, "mfa_enrollment_failed", user.id, portal=ctx.session.portal, tenant_id=ctx.session.tenant_id)
        db.commit()
        raise HTTPException(400, "invalid code")
    codes = new_recovery_codes()
    user.mfa_enabled = True
    user.mfa_last_counter = counter
    user.mfa_pending_expires_at = None
    user.recovery_code_hashes = hash_recovery_codes(codes)
    _event(db, request, "mfa_enabled", user.id, portal=ctx.session.portal, tenant_id=ctx.session.tenant_id)
    db.commit()
    return {"enabled": True, "recovery_codes": codes}


@router.post("/mfa/disable", status_code=204)
def mfa_disable(body: MfaProof, request: Request, response: Response, ctx: Ctx = Depends(current),
                db: Session = Depends(get_session)):
    user = db.get(User, ctx.user.id)
    counter = matching_totp_counter(decrypt_secret(user.mfa_secret_encrypted), body.code, last_counter=user.mfa_last_counter) if user.mfa_secret_encrypted else None
    if not user.mfa_enabled or counter is None:
        raise HTTPException(400, "invalid code")
    user.mfa_enabled, user.mfa_secret_encrypted, user.recovery_code_hashes, user.mfa_last_counter, user.mfa_pending_expires_at = False, None, [], None, None
    _end(db, request, response, ctx, "mfa_disabled")




@router.get("/security/events")
def security_events(ctx: Ctx = Depends(portal_admin), db: Session = Depends(get_session)):
    rows = db.execute(
        select(SecurityEvent).join(Membership, Membership.user_id == SecurityEvent.user_id)
        .where(SecurityEvent.tenant_id == ctx.session.tenant_id, SecurityEvent.portal == ctx.session.portal,
               Membership.tenant_id == ctx.session.tenant_id, Membership.portal == ctx.session.portal)
        .order_by(SecurityEvent.at.desc()).limit(100)
    ).scalars().unique().all()
    return [{"id": row.id, "kind": row.kind, "user_id": row.user_id,
             "actor_id": row.actor_id, "at": row.at.isoformat(), "ip": row.ip, "portal": row.portal} for row in rows]


@router.post("/recovery/admin-issue/{user_id}")
def issue_recovery(user_id: int, request: Request, ctx: Ctx = Depends(portal_admin),
                   db: Session = Depends(get_session)):
    member = db.scalar(select(Membership).where(Membership.user_id == user_id,
        Membership.tenant_id == ctx.session.tenant_id, Membership.portal == ctx.session.portal))
    user = db.get(User, user_id) if member else None
    if not user:
        raise HTTPException(404, "not found")
    raw = secrets.token_urlsafe(32)
    user.recovery_token_hash = sha(raw)
    user.recovery_token_portal, user.recovery_token_tenant_id = ctx.session.portal, ctx.session.tenant_id
    user.password_hash = hasher.hash(secrets.token_urlsafe(48))
    user.must_change_password = False
    # Admin-verified recovery also resets a lost second factor; the user must enroll again.
    user.mfa_enabled, user.mfa_secret_encrypted, user.mfa_last_counter = False, None, None
    user.mfa_pending_expires_at, user.recovery_code_hashes = None, []
    user.recovery_token_expires_at = utcnow() + timedelta(minutes=20)
    if not user.email:
        raise HTTPException(409, "user has no registered delivery email")
    enqueue_auth_email(db, user.email, raw, "recovery", ctx.session.tenant_id)
    _revoke(db, user.id)
    _event(db, request, "admin_recovery_grant_issued", user.id, ctx.user.id, ctx.session.portal, ctx.session.tenant_id)
    db.commit()
    return {"email_queued": True, "expires_in_seconds": 1200, "single_use": True}


@router.post("/email/change/request")
def request_email_change(body: EmailChangeRequest, request: Request,
                         ctx: Ctx = Depends(current), db: Session = Depends(get_session)):
    user = db.get(User, ctx.user.id)
    if not verify(user.password_hash, body.current_password):
        raise HTTPException(400, "wrong current password")
    if body.new_email == (user.email or "").lower():
        raise HTTPException(409, "email is already registered")
    if db.scalar(select(User.id).where((User.email == body.new_email) | (User.pending_email == body.new_email) | (User.username == body.new_email),
                                       User.id != user.id)):
        raise HTTPException(409, "email is unavailable")
    token = secrets.token_urlsafe(32)
    user.pending_email = body.new_email
    user.email_change_token_hash = sha(token)
    user.email_change_expires_at = utcnow() + timedelta(minutes=20)
    enqueue_auth_email(db, body.new_email, token, "email_change", ctx.session.tenant_id)
    _event(db, request, "email_change_requested", user.id,
           portal=ctx.session.portal, tenant_id=ctx.session.tenant_id)
    db.commit()
    return {"verification_email_queued": True, "expires_in_seconds": 1200}


@router.post("/email/change/confirm", status_code=204)
def confirm_email_change(body: EmailChangeConfirm, request: Request, db: Session = Depends(get_session)):
    user = db.scalar(select(User).where(User.email_change_token_hash == sha(body.token)).with_for_update())
    if (not user or not user.pending_email or not user.email_change_expires_at
            or user.email_change_expires_at <= utcnow()):
        _event(db, request, "email_change_failed", user.id if user else None)
        db.commit()
        raise HTTPException(400, "invalid or expired email verification")
    if db.scalar(select(User.id).where(User.email == user.pending_email, User.id != user.id)):
        raise HTTPException(409, "email is unavailable")
    membership = db.scalar(select(Membership).where(Membership.user_id == user.id).order_by(Membership.id))
    if membership:
        from app.db import bind_tenant
        bind_tenant(db, membership.tenant_id)
    user.email = user.pending_email
    user.pending_email, user.email_change_token_hash, user.email_change_expires_at = None, None, None
    # Invalidate any outstanding recovery link sent to the previous address.
    user.recovery_token_hash = None
    user.recovery_token_expires_at = None
    user.recovery_token_portal = None
    user.recovery_token_tenant_id = None
    _event(db, request, "email_changed", user.id,
           portal=membership.portal if membership else None,
           tenant_id=membership.tenant_id if membership else None)
    db.commit()
    return Response(status_code=204)


@router.post("/recovery/request")
def request_recovery(body: RecoveryRequest, request: Request, db: Session = Depends(get_session)):
    # Identical response for unknown identifiers, successful requests and delivery misconfiguration.
    cfg = get_settings()
    generic = {"message": "If the account is eligible, recovery instructions will be sent to its registered email."}
    if not email_outbox_ready() or not cfg.public_app_url.startswith("https://"):
        return generic
    identifier = body.identifier.strip().lower()
    matches = db.scalars(select(User).where(
        (User.username == identifier) | (User.email == identifier)
    ).with_for_update().limit(2)).all()
    # A username may resemble an email. Never guess if the identifier matches two accounts.
    user = matches[0] if len(matches) == 1 else None
    if user and user.is_active and user.email:
        membership = db.scalar(select(Membership).where(Membership.user_id == user.id).order_by(Membership.id))
        if membership:
            from app.db import bind_tenant
            bind_tenant(db, membership.tenant_id)
            token = secrets.token_urlsafe(32)
            user.recovery_token_hash = sha(token)
            user.recovery_token_expires_at = utcnow() + timedelta(minutes=20)
            user.recovery_token_portal, user.recovery_token_tenant_id = membership.portal, membership.tenant_id
            enqueue_auth_email(db, user.email, token, "recovery", membership.tenant_id)
            _event(db, request, "password_recovery_requested", user.id,
                   portal=membership.portal, tenant_id=membership.tenant_id)
    db.commit()
    return generic


@router.post("/recovery/redeem", status_code=204)
def redeem_recovery(body: RecoveryRedeem, request: Request, response: Response,
                    db: Session = Depends(get_session)):
    user = db.scalar(select(User).where(User.recovery_token_hash == sha(body.token)).with_for_update())
    if user and user.recovery_token_tenant_id is not None:
        from app.db import bind_tenant
        bind_tenant(db, user.recovery_token_tenant_id)
    if not user or not user.recovery_token_expires_at or user.recovery_token_expires_at <= utcnow():
        _event(db, request, "password_recovery_failed", user.id if user else None,
               portal=user.recovery_token_portal if user else None,
               tenant_id=user.recovery_token_tenant_id if user else None)
        db.commit()
        raise HTTPException(400, "invalid or expired recovery grant")
    recovery_portal, recovery_tenant = user.recovery_token_portal, user.recovery_token_tenant_id
    user.password_hash = hasher.hash(body.new_password)
    user.must_change_password = False
    user.recovery_token_hash, user.recovery_token_expires_at = None, None
    user.recovery_token_portal, user.recovery_token_tenant_id = None, None
    user.failed_count, user.locked_until = 0, None
    _revoke(db, user.id)
    _event(db, request, "password_recovered", user.id, portal=recovery_portal, tenant_id=recovery_tenant)
    db.commit()
    response.delete_cookie(COOKIE)
    response.delete_cookie(CSRF_COOKIE)
