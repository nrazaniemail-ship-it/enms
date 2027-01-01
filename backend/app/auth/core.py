"""Password hashing and the session/role dependencies. Membership is re-read on every request."""
import hashlib
from dataclasses import dataclass
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.auth.models import AuthSession, Membership, SecurityEvent, User, utcnow
from app.config import get_settings
from app.db import bind_tenant, get_session

# Match Najat Native Authentication's Argon2id work factors exactly.
# Explicit parameters prevent library-default drift.
hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1, hash_len=32, salt_len=16)
COOKIE, CSRF_COOKIE = "nemo_session", "nemo_csrf"
READ = {"admin", "energy_manager", "plant_engineer", "operator", "auditor", "executive", "club_head", "center_head", "lead_assessor", "assessor", "center_staff", "excellence_officer", "declaration_editor"}
WRITE = {"admin", "energy_manager", "plant_engineer", "club_head", "declaration_editor"}
APPROVE = {"admin", "energy_manager", "club_head"}
PORTAL_ROLES = {
    "center": {"center_head", "lead_assessor", "assessor", "center_staff", "excellence_officer", "declaration_editor"},
    "club": {"admin", "club_head", "energy_manager", "plant_engineer", "operator", "auditor", "executive", "declaration_editor"},
}


def sha(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def verify(password_hash: str, password: str) -> bool:
    try:
        return hasher.verify(password_hash, password)
    except (Argon2Error, InvalidHashError):
        return False


@dataclass
class Ctx:
    user: User
    session: AuthSession
    role: str
    portal: str = "club"
    csrf_token: str = ""


def current(request: Request, db: Session = Depends(get_session)) -> Ctx:
    token = request.cookies.get(COOKIE)
    s = token and db.scalar(select(AuthSession).where(AuthSession.token_hash == sha(token)))
    now = utcnow()
    cfg = get_settings()
    if s and s.revoked_at and s.replaced_by_id and s.family_id:
        # A rotated token was presented again: revoke every descendant in its family.
        bind_tenant(db, s.tenant_id)
        db.execute(update(AuthSession).where(AuthSession.family_id == s.family_id,
                    AuthSession.revoked_at.is_(None)).values(revoked_at=now))
        db.add(SecurityEvent(kind="session_replay", user_id=s.user_id, tenant_id=s.tenant_id,
                             portal=s.portal, ip=request.client.host if request.client else None))
        db.commit()
        raise HTTPException(401, "not authenticated")
    if (not s or s.revoked_at or s.expires_at <= now
            or (s.last_seen_at and s.last_seen_at < now - timedelta(minutes=cfg.session_idle_minutes))):
        raise HTTPException(401, "not authenticated")
    user = db.get(User, s.user_id)
    m = db.scalar(select(Membership).where(Membership.user_id == s.user_id, Membership.tenant_id == s.tenant_id, Membership.portal == s.portal))
    if not user or not user.is_active or m is None or m.portal != s.portal:
        raise HTTPException(401, "not authenticated")
    if s.purpose == "password_change" and not (
            request.url.path.endswith("/password/change") or request.url.path.endswith("/me")
            or request.url.path.endswith("/logout")):
        raise HTTPException(403, "password change required", headers={"X-Nemo-Auth-Action": "change-password"})
    if user.must_change_password and s.purpose != "password_change":
        raise HTTPException(403, "password change required", headers={"X-Nemo-Auth-Action": "change-password"})
    csrf_token = sha("nemo-csrf:" + token)
    if request.method not in {"GET", "HEAD", "OPTIONS"} and sha(request.headers.get("x-csrf-token", "")) != s.csrf_hash:
        raise HTTPException(403, "CSRF check failed")
    # Refresh activity at most once per minute to bound write amplification.
    if not s.last_seen_at or (now - s.last_seen_at).total_seconds() >= 60:
        s.last_seen_at, s.last_ip = now, request.client.host if request.client else None
        db.flush()
    bind_tenant(db, s.tenant_id)
    return Ctx(user, s, m.role, csrf_token=csrf_token)


def _require(roles: set[str]):
    def dep(ctx: Ctx = Depends(current)) -> Ctx:
        if ctx.role not in roles:
            raise HTTPException(403, "forbidden")
        return ctx
    return dep


approver = _require(APPROVE)
admin = _require({"admin"})
portal_admin = _require({"admin", "center_head", "club_head"})
_reader, writer = _require(READ), _require(WRITE)


def reader(ctx: Ctx = Depends(_reader)) -> int:
    return ctx.session.tenant_id


def tenant(ctx: Ctx = Depends(writer)) -> int:
    return ctx.session.tenant_id
