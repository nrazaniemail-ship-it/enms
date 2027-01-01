"""Password hashing and the session/role dependencies. Membership is re-read on every request."""
import hashlib
from dataclasses import dataclass

from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import AuthSession, Membership, User, utcnow
from app.db import bind_tenant, get_session

hasher = PasswordHasher()  # Argon2id, library defaults
COOKIE, CSRF_COOKIE = "nemo_session", "nemo_csrf"
READ = {"admin", "energy_manager", "plant_engineer", "operator", "auditor", "executive", "club_head", "center_head", "lead_assessor", "assessor", "center_staff", "excellence_officer", "declaration_editor"}
WRITE = {"admin", "energy_manager", "plant_engineer", "club_head"}
APPROVE = {"admin", "energy_manager", "club_head"}
PORTAL_ROLES = {
    "center": {"center_head", "lead_assessor", "assessor", "center_staff", "excellence_officer", "declaration_editor"},
    "club": {"admin", "club_head", "energy_manager", "plant_engineer", "operator", "auditor", "executive"},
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
    if not s or s.revoked_at or s.expires_at <= utcnow():
        raise HTTPException(401, "not authenticated")
    user = db.get(User, s.user_id)
    m = db.scalar(select(Membership).where(Membership.user_id == s.user_id, Membership.tenant_id == s.tenant_id, Membership.portal == s.portal))
    if not user.is_active or m is None or m.portal != s.portal:
        raise HTTPException(401, "not authenticated")
    if user.must_change_password and not (request.url.path.endswith("/password/change") or request.url.path.endswith("/me") or request.url.path.endswith("/logout")):
        raise HTTPException(403, "password change required", headers={"X-Nemo-Auth-Action": "change-password"})
    csrf_token = sha("nemo-csrf:" + token)
    if request.method not in {"GET", "HEAD", "OPTIONS"} and sha(request.headers.get("x-csrf-token", "")) != s.csrf_hash:
        raise HTTPException(403, "CSRF check failed")
    bind_tenant(db, s.tenant_id)      # from here on, PostgreSQL itself only shows this organisation's rows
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
    """Tenant of a user allowed to write. Never taken from client input."""
    return ctx.session.tenant_id
