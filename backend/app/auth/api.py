import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.auth.core import COOKIE, CSRF_COOKIE, Ctx, current, hasher, sha, verify
from app.auth.models import AuthSession, Membership, SecurityEvent, User, utcnow
from app.config import get_settings
from app.db import get_session

router = APIRouter(prefix="/v1/auth", tags=["auth"])
_DUMMY = hasher.hash("timing-equaliser")  # unknown users cost the same as wrong passwords


class Login(BaseModel):
    username: str = Field(max_length=64)
    password: str = Field(max_length=256)
    portal: str = Field(default="club", pattern="^(center|club)$")


class Change(BaseModel):
    current_password: str = Field(max_length=256)
    new_password: str = Field(min_length=12, max_length=256)


def _event(db, request, kind, user_id=None):
    db.add(SecurityEvent(kind=kind, user_id=user_id, ip=request.client.host if request.client else None))


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_session)):
    cfg = get_settings()
    if not request.headers.get("content-type", "").startswith("application/json"):
        raise HTTPException(415, "JSON required")  # blocks cross-site form login
    now = utcnow()
    ip = request.client.host if request.client else None
    recent = db.scalar(select(func.count()).select_from(SecurityEvent).where(
        SecurityEvent.kind == "login_failed", SecurityEvent.ip == ip,
        SecurityEvent.at > now - timedelta(minutes=cfg.lock_minutes)))
    if recent >= cfg.ip_max_failures:
        raise HTTPException(429, "too many attempts")
    user = db.scalar(select(User).where(User.username == body.username.strip().lower()))
    ok = verify(user.password_hash if user else _DUMMY, body.password)
    member = user and db.scalar(select(Membership).where(Membership.user_id == user.id, Membership.portal == body.portal).order_by(Membership.id))
    locked = bool(user and user.locked_until and user.locked_until > now)
    if not (ok and user and user.is_active and member) or locked:
        if user and not ok and not locked:
            user.failed_count += 1
            if user.failed_count >= cfg.max_failures:
                user.locked_until, user.failed_count = now + timedelta(minutes=cfg.lock_minutes), 0
        _event(db, request, "login_failed", user.id if user else None)
        db.commit()
        raise HTTPException(401, "invalid credentials")  # same answer for every cause
    user.failed_count, user.locked_until = 0, None
    token = secrets.token_urlsafe(32)
    csrf = sha("nemo-csrf:" + token)
    ttl = cfg.session_hours * 3600
    db.add(AuthSession(user_id=user.id, tenant_id=member.tenant_id, portal=member.portal, token_hash=sha(token), csrf_hash=sha(csrf),
                       expires_at=now + timedelta(seconds=ttl)))
    _event(db, request, "login_ok", user.id)
    db.commit()
    opts = dict(max_age=ttl, secure=cfg.cookie_secure, samesite=cfg.cookie_samesite)
    response.set_cookie(COOKIE, token, httponly=True, **opts)
    response.set_cookie(CSRF_COOKIE, csrf, **opts)
    return {"username": user.username, "role": member.role, "portal": member.portal,
            "must_change_password": user.must_change_password, "csrf_token": csrf}


@router.get("/me")
def me(ctx: Ctx = Depends(current)):
    return {"id": ctx.user.id, "username": ctx.user.username, "role": ctx.role,
            "tenant_id": ctx.session.tenant_id, "portal": ctx.session.portal,
            "must_change_password": ctx.user.must_change_password, "csrf_token": ctx.csrf_token}


def _revoke(db, user_id, only=None):
    q = update(AuthSession).where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
    db.execute((q.where(AuthSession.id == only) if only else q).values(revoked_at=utcnow()))


def _end(db, request, response, ctx, kind, only=None):
    _revoke(db, ctx.user.id, only)
    _event(db, request, kind, ctx.user.id)
    db.commit()
    response.delete_cookie(COOKIE)
    response.delete_cookie(CSRF_COOKIE)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, ctx: Ctx = Depends(current), db: Session = Depends(get_session)):
    _end(db, request, response, ctx, "logout", ctx.session.id)


@router.post("/logout-all", status_code=204)
def logout_all(request: Request, response: Response, ctx: Ctx = Depends(current), db: Session = Depends(get_session)):
    _end(db, request, response, ctx, "logout_all")


@router.post("/password/change", status_code=204)
def change(body: Change, request: Request, response: Response, ctx: Ctx = Depends(current),
           db: Session = Depends(get_session)):
    user = db.get(User, ctx.user.id)
    if not verify(user.password_hash, body.current_password):
        raise HTTPException(400, "wrong current password")
    user.password_hash = hasher.hash(body.new_password)
    user.must_change_password = False
    _end(db, request, response, ctx, "password_changed")  # every session is revoked
