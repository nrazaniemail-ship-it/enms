"""Tenant admin: manage members of the admin's own organisation. The tenant is never client-supplied."""
import re
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.core import PORTAL_ROLES, Ctx, portal_admin, hasher, sha
from app.auth.models import AuthSession, Membership, SecurityEvent, User, utcnow
from app.auth.outbox import enqueue_auth_email
from app.db import get_session

router = APIRouter(prefix="/v1/users", tags=["users"])


class NewUser(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    username: str = Field(pattern=r"^[A-Za-z0-9._@+-]{3,64}$")
    email: str = Field(min_length=5, max_length=254)
    role: str

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("display name is required")
        return normalized

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", normalized):
            raise ValueError("valid email is required")
        return normalized


class Patch(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    role: str | None = None
    is_active: bool | None = None


def _check_role(role: str | None, portal: str):
    allowed = PORTAL_ROLES[portal]
    if role is not None and role not in allowed:
        raise HTTPException(422, f"role must be one of {sorted(allowed)} for the {portal} portal")


def _log(db, request, ctx, kind, target):
    db.add(SecurityEvent(kind=kind, user_id=target, actor_id=ctx.user.id,
                         ip=request.client.host if request.client else None,
                         portal=ctx.session.portal, tenant_id=ctx.session.tenant_id))


def _out(u: User, m: Membership):
    return {"id": u.id, "username": u.username, "display_name": u.display_name, "email": u.email, "role": m.role, "portal": m.portal,
            "is_active": u.is_active, "must_change_password": u.must_change_password}


def _member(db, ctx, user_id):
    row = db.execute(select(User, Membership).join(Membership, Membership.user_id == User.id).where(
        User.id == user_id, Membership.tenant_id == ctx.session.tenant_id, Membership.portal == ctx.session.portal)).first()
    if row is None:
        raise HTTPException(404, "not found")
    return row


@router.get("")
def list_users(ctx: Ctx = Depends(portal_admin), db: Session = Depends(get_session)):
    rows = db.execute(select(User, Membership).join(Membership, Membership.user_id == User.id).where(
        Membership.tenant_id == ctx.session.tenant_id, Membership.portal == ctx.session.portal).order_by(User.username)).all()
    return [_out(u, m) for u, m in rows]


@router.post("", status_code=201)
def create_user(body: NewUser, request: Request, ctx: Ctx = Depends(portal_admin), db: Session = Depends(get_session)):
    _check_role(body.role, ctx.session.portal)
    activation_token = secrets.token_urlsafe(32)
    email = str(body.email).strip().lower()
    if db.scalar(select(User.id).where((User.username == email) | (User.email == body.username.lower()))):
        raise HTTPException(409, "username and contact email must not collide with another account")
    try:
        u = User(username=body.username.lower(), display_name=body.display_name.strip(), email=email,
                 password_hash=hasher.hash(secrets.token_urlsafe(48)), must_change_password=True,
                 recovery_token_hash=sha(activation_token),
                 recovery_token_expires_at=utcnow() + timedelta(minutes=20),
                 recovery_token_portal=ctx.session.portal, recovery_token_tenant_id=ctx.session.tenant_id)
        db.add(u)
        db.flush()
        m = Membership(user_id=u.id, tenant_id=ctx.session.tenant_id, role=body.role, portal=ctx.session.portal)
        db.add(m)
        enqueue_auth_email(db, email, activation_token, "activation", ctx.session.tenant_id)
        _log(db, request, ctx, "user_created", u.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "username or email unavailable")
    return {**_out(u, m), "activation_email_queued": True, "expires_in_seconds": 1200}


@router.patch("/{user_id}")
def update_user(user_id: int, body: Patch, request: Request, ctx: Ctx = Depends(portal_admin),
                db: Session = Depends(get_session)):
    _check_role(body.role, ctx.session.portal)
    u, m = _member(db, ctx, user_id)
    if u.id == ctx.user.id and (body.is_active is False or (body.role and body.role != "admin")):
        raise HTTPException(409, "you cannot lock yourself out")
    if body.display_name is not None:
        u.display_name = body.display_name.strip()
    if body.role:
        m.role = body.role
    if body.is_active is not None:
        u.is_active = body.is_active
    if body.role or body.is_active is False:
        db.execute(update(AuthSession).where(AuthSession.user_id == u.id, AuthSession.revoked_at.is_(None))
                   .values(revoked_at=utcnow()))
    _log(db, request, ctx, "user_updated", u.id)
    db.commit()
    return _out(u, m)


@router.post("/{user_id}/password/reset")
def reset_password(user_id: int, request: Request, ctx: Ctx = Depends(portal_admin), db: Session = Depends(get_session)):
    user, membership = _member(db, ctx, user_id)
    if not user.email:
        raise HTTPException(409, "user has no registered delivery email")
    token = secrets.token_urlsafe(32)
    user.password_hash = hasher.hash(secrets.token_urlsafe(48))
    user.must_change_password = True
    user.recovery_token_hash = sha(token)
    user.recovery_token_expires_at = utcnow() + timedelta(minutes=20)
    user.recovery_token_portal, user.recovery_token_tenant_id = ctx.session.portal, ctx.session.tenant_id
    user.mfa_enabled, user.mfa_secret_encrypted, user.mfa_last_counter = False, None, None
    user.mfa_pending_expires_at, user.recovery_code_hashes = None, []
    user.failed_count, user.locked_until = 0, None
    db.execute(update(AuthSession).where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
               .values(revoked_at=utcnow()))
    enqueue_auth_email(db, user.email, token, "recovery", ctx.session.tenant_id)
    _log(db, request, ctx, "password_recovery_grant_issued", user.id)
    db.commit()
    return {"id": user.id, "username": user.username, "portal": membership.portal,
            "recovery_email_queued": True, "expires_in_seconds": 1200, "single_use": True}


@router.post("/password/reset-all")
def reset_all_passwords(request: Request, ctx: Ctx = Depends(portal_admin), db: Session = Depends(get_session)):
    rows = db.scalars(select(User).join(Membership, Membership.user_id == User.id).where(
        Membership.tenant_id == ctx.session.tenant_id, Membership.portal == ctx.session.portal)).all()
    if any(not user.email for user in rows):
        raise HTTPException(409, "all users must have a registered delivery email before bulk reset")
    now = utcnow()
    for user in rows:
        token = secrets.token_urlsafe(32)
        user.password_hash = hasher.hash(secrets.token_urlsafe(48))
        user.must_change_password = True
        user.recovery_token_hash = sha(token)
        user.recovery_token_expires_at = now + timedelta(minutes=20)
        user.recovery_token_portal, user.recovery_token_tenant_id = ctx.session.portal, ctx.session.tenant_id
        user.mfa_enabled, user.mfa_secret_encrypted, user.mfa_last_counter = False, None, None
        user.mfa_pending_expires_at, user.recovery_code_hashes = None, []
        user.failed_count, user.locked_until = 0, None
        enqueue_auth_email(db, user.email, token, "recovery", ctx.session.tenant_id)
    user_ids = [user.id for user in rows]
    if user_ids:
        db.execute(update(AuthSession).where(
            AuthSession.user_id.in_(user_ids), AuthSession.revoked_at.is_(None)
        ).values(revoked_at=now))
    _log(db, request, ctx, "portal_recovery_grants_issued", ctx.user.id)
    db.commit()
    return {"reset_count": len(rows), "portal": ctx.session.portal,
            "recovery_emails_queued": len(rows), "expires_in_seconds": 1200, "single_use": True}
