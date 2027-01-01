"""Per-organisation security policy. A tenant without a row follows the deployment default (EMP_* settings)."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, DateTime, String, Text, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.auth.core import Ctx, admin, reader
from app.auth.models import SecurityEvent, utcnow
from app.config import get_settings
from app.db import Base, get_session
from app.models import PK


class TenantPolicy(Base):
    __tablename__ = "tenant_policy"
    tenant_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    segregation_of_duties: Mapped[bool] = mapped_column(Boolean)
    reason: Mapped[str | None] = mapped_column(Text)            # why it was last changed (required when switching off)
    updated_by: Mapped[str] = mapped_column(String(64))
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class TenantPolicyHistory(Base):
    """Append-only: one row per change, kept even after the policy is switched back. No update/delete path exists."""
    __tablename__ = "tenant_policy_history"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    segregation_of_duties: Mapped[bool] = mapped_column(Boolean)       # value after the change
    previous_value: Mapped[bool] = mapped_column(Boolean)              # effective value before it (default included)
    reason: Mapped[str | None] = mapped_column(Text)
    changed_by: Mapped[str] = mapped_column(String(64))
    changed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


def sod_enabled(db: Session, tenant_id: int) -> bool:
    row = db.get(TenantPolicy, tenant_id)
    return row.segregation_of_duties if row else get_settings().segregation_of_duties


class PolicyIn(BaseModel):
    segregation_of_duties: bool
    reason: str | None = Field(default=None, max_length=1000)


router = APIRouter(prefix="/v1/policy", tags=["policy"])


def _out(db: Session, tenant_id: int) -> dict:
    row = db.get(TenantPolicy, tenant_id)
    return dict(segregation_of_duties=sod_enabled(db, tenant_id), source="organisation" if row else "default",
                reason=row.reason if row else None, updated_by=row.updated_by if row else None,
                updated_at=row.updated_at.isoformat() if row else None)


@router.get("")
def get_policy(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    return _out(db, tenant_id)


@router.put("")
def set_policy(body: PolicyIn, request: Request, ctx: Ctx = Depends(admin), db: Session = Depends(get_session)):
    if not body.segregation_of_duties and len((body.reason or "").strip()) < 10:
        raise HTTPException(422, "a reason (at least 10 characters) is required to switch separation of duties off")
    tid = ctx.session.tenant_id
    before = sod_enabled(db, tid)
    row = db.get(TenantPolicy, tid)
    if row is None:
        row = TenantPolicy(tenant_id=tid)
        db.add(row)
    row.segregation_of_duties, row.reason = body.segregation_of_duties, (body.reason or "").strip() or None
    row.updated_by, row.updated_at = ctx.user.username, utcnow()
    db.add(TenantPolicyHistory(tenant_id=tid, segregation_of_duties=body.segregation_of_duties, previous_value=before,
                               reason=row.reason, changed_by=ctx.user.username, changed_at=row.updated_at))
    db.add(SecurityEvent(kind="policy_changed", actor_id=ctx.user.id, ip=request.client.host if request.client else None,
                         portal=ctx.session.portal, tenant_id=tid))
    db.commit()
    return _out(db, tid)


@router.get("/history")
def policy_history(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(TenantPolicyHistory).where(TenantPolicyHistory.tenant_id == tenant_id)
                      .order_by(TenantPolicyHistory.id.desc()))
    return [dict(id=h.id, segregation_of_duties=h.segregation_of_duties, previous_value=h.previous_value, reason=h.reason,
                 changed_by=h.changed_by, changed_at=h.changed_at.isoformat()) for h in rows]
