"""ISO 50006 registers: who uses which indicator (5.2), relevant variables and static factors (5.5),
non-routine events with approval (9), data-quality history (5.6) and traceable EnPI values (10)."""
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.enpi import EXPRESSION_TYPES, _owned
from app.auth.core import Ctx, approver, reader, writer
from app.auth.models import utcnow
from app.auth.policy import sod_enabled
from app.db import get_session
from app.enpi import events as ev
from app.enpi.models import (DataQualityResult, EnergyBoundary, EnergyFlow, EnpiDefinition, EnpiUserNeed, EnpiValue,
                             NonRoutineEventRow, VariableDefinition)

router = APIRouter(prefix="/v1/enpi", tags=["iso-50006 registers"])
ROLES = "operator|energy_manager|production_manager|executive|auditor"
KINDS = {"outage", "gas_curtailment", "strike", "equipment_change", "scrap_quality", "other"}


def _row(obj, skip=()):
    return {c.name: (v.isoformat() if hasattr(v := getattr(obj, c.name), "isoformat") else float(v) if isinstance(v, Decimal) else v)
            for c in obj.__table__.columns if c.name not in skip}


class UserNeedIn(BaseModel):
    role: str = Field(pattern=f"^({ROLES})$")
    decision: str = Field(min_length=10, max_length=2000)        # the decision the indicator must support
    frequency: str = Field(pattern="^(shift|daily|weekly|monthly)$")
    preferred_form: str | None = None


class VariableIn(BaseModel):
    code: str = Field(pattern=r"^[a-z][a-z0-9_]{1,47}$")
    name: str = Field(min_length=2, max_length=160)
    kind: str = Field(pattern="^(relevant_variable|static_factor)$")
    unit: str | None = Field(default=None, max_length=24)
    source: str | None = Field(default=None, max_length=160)


class VariableStatus(BaseModel):
    status: str = Field(pattern="^(hypothesis|validated|rejected)$")
    note: str = Field(min_length=5, max_length=1000)              # a status change must say why


class EventIn(BaseModel):
    boundary_id: int
    kind: str
    start_date: date
    end_date: date
    handling: str = Field(pattern="^(exclude|adjust)$")
    adjustment: Decimal | None = None                              # target units per day, ADDED to the target
    note: str = Field(min_length=10, max_length=2000)             # justification: why this is non-routine

    @model_validator(mode="after")
    def _check(self):
        if self.kind not in KINDS:
            raise ValueError(f"kind must be one of {sorted(KINDS)}")
        if self.end_date < self.start_date:
            raise ValueError("end_date is before start_date")
        if self.handling == "adjust" and not self.adjustment:
            raise ValueError("an adjusting event needs a non-zero adjustment")
        if self.handling == "exclude" and self.adjustment:
            raise ValueError("an excluding event must not carry an adjustment")
        return self


class Reject(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)


@router.post("/user-needs", status_code=201)
def add_need(body: UserNeedIn, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    if body.preferred_form and body.preferred_form not in EXPRESSION_TYPES:
        raise HTTPException(422, f"preferred_form must be one of {sorted(EXPRESSION_TYPES)}")
    n = EnpiUserNeed(tenant_id=ctx.session.tenant_id, created_by=ctx.user.username, created_at=utcnow(), **body.model_dump())
    db.add(n)
    db.commit()
    return _row(n)


@router.get("/user-needs")
def list_needs(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    return [_row(n) for n in db.scalars(select(EnpiUserNeed).where(EnpiUserNeed.tenant_id == tenant_id).order_by(EnpiUserNeed.id))]


@router.post("/variables", status_code=201)
def add_variable(body: VariableIn, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    v = VariableDefinition(tenant_id=ctx.session.tenant_id, created_by=ctx.user.username, created_at=utcnow(), **body.model_dump())
    db.add(v)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "variable code already exists")
    return _row(v)


@router.get("/variables")
def list_variables(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    """Each variable is shown with whether an APPROVED baseline actually uses it (evidence for validating a hypothesis)."""
    from app.enpi.models import EnergyBaseline
    used = {k for b in db.scalars(select(EnergyBaseline).where(EnergyBaseline.tenant_id == tenant_id, EnergyBaseline.status == "approved"))
            for k in b.coefficients if k != "const"}
    rows = db.scalars(select(VariableDefinition).where(VariableDefinition.tenant_id == tenant_id).order_by(VariableDefinition.id))
    return [{**_row(v), "used_in_approved_baseline": v.code in used} for v in rows]


@router.patch("/variables/{variable_id}")
def set_variable_status(variable_id: int, body: VariableStatus, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    v = db.get(VariableDefinition, variable_id)
    if v is None or v.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "not found")
    v.status, v.status_note, v.updated_by, v.updated_at = body.status, body.note, ctx.user.username, utcnow()
    db.commit()
    return _row(v)


@router.post("/events", status_code=201)
def add_event(body: EventIn, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    _owned(db, EnergyBoundary, body.boundary_id, ctx.session.tenant_id)
    e = NonRoutineEventRow(tenant_id=ctx.session.tenant_id, created_by=ctx.user.username, created_at=utcnow(), **body.model_dump())
    db.add(e)
    db.commit()
    return {**_row(e), "status": ev.status_of(e)}


@router.get("/events")
def list_events(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(NonRoutineEventRow).where(NonRoutineEventRow.tenant_id == tenant_id).order_by(NonRoutineEventRow.id.desc()))
    return [{**_row(e), "status": ev.status_of(e)} for e in rows]


def _pending(db: Session, ctx: Ctx, event_id: int) -> NonRoutineEventRow:
    e = db.get(NonRoutineEventRow, event_id)
    if e is None or e.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "not found")
    if ev.status_of(e) != "pending":
        raise HTTPException(409, f"event is already {ev.status_of(e)}; decisions are final")
    return e


@router.post("/events/{event_id}/approve")
def approve_event(event_id: int, ctx: Ctx = Depends(approver), db: Session = Depends(get_session)):
    e = _pending(db, ctx, event_id)
    if e.created_by == ctx.user.username and sod_enabled(db, ctx.session.tenant_id):
        raise HTTPException(403, "separation_of_duties")
    e.approved_by, e.approved_at = ctx.user.username, utcnow()
    db.commit()
    return {**_row(e), "status": ev.status_of(e)}


@router.post("/events/{event_id}/reject")
def reject_event(event_id: int, body: Reject, ctx: Ctx = Depends(approver), db: Session = Depends(get_session)):
    e = _pending(db, ctx, event_id)
    e.rejected_by, e.rejected_at, e.reject_reason = ctx.user.username, utcnow(), body.reason
    db.commit()
    return {**_row(e), "status": ev.status_of(e)}


@router.get("/data-quality")
def data_quality(boundary_id: int | None = None, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    q = select(DataQualityResult).where(DataQualityResult.tenant_id == tenant_id).order_by(DataQualityResult.id.desc()).limit(200)
    if boundary_id is not None:
        q = q.where(DataQualityResult.boundary_id == boundary_id)
    return [_row(r) for r in db.scalars(q)]


@router.get("/definitions/{enpi_id}/values")
def enpi_values(enpi_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    """Period values of one EnPI, each traceable to a baseline and an input-file hash. Positive change = less energy than the model."""
    _owned(db, EnpiDefinition, enpi_id, tenant_id)
    rows = db.scalars(select(EnpiValue).where(EnpiValue.tenant_id == tenant_id, EnpiValue.enpi_id == enpi_id).order_by(EnpiValue.period_start))
    return [_row(v) for v in rows]


class FlowIn(BaseModel):
    boundary_id: int
    carrier: str = Field(min_length=2, max_length=32)
    name: str = Field(min_length=2, max_length=160)
    kind: str = Field(pattern="^(input|use|recovered)$")
    unit: str = Field(min_length=1, max_length=16)
    annual_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=3)
    method: str = Field(pattern="^(metered|calculated|estimated)$")
    meter_ref: str | None = Field(default=None, max_length=64)
    note: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def _metered_needs_a_meter(self):
        if self.method == "metered" and not (self.meter_ref or "").strip():
            raise ValueError("a metered flow must name its meter")
        return self


class Retire(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)


@router.post("/flows", status_code=201)
def add_flow(body: FlowIn, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    b = _owned(db, EnergyBoundary, body.boundary_id, ctx.session.tenant_id)
    if body.carrier not in (b.carriers or []):
        raise HTTPException(422, f"carrier must be one of this boundary's carriers: {b.carriers}")
    f = EnergyFlow(tenant_id=ctx.session.tenant_id, created_by=ctx.user.username, created_at=utcnow(), **body.model_dump())
    db.add(f)
    db.commit()
    return _row(f)


@router.get("/flows")
def list_flows(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    """Active flows plus, per boundary and carrier, the balance: inputs - uses - recovered = unaccounted.
    Mixed units for one carrier are NOT added together (the balance is then marked unavailable)."""
    rows = list(db.scalars(select(EnergyFlow).where(EnergyFlow.tenant_id == tenant_id).order_by(EnergyFlow.id)))
    bal: dict = {}
    for f in (r for r in rows if r.retired_at is None):
        g = bal.setdefault((f.boundary_id, f.carrier), dict(boundary_id=f.boundary_id, carrier=f.carrier, units=set(),
                                                           input=Decimal(0), use=Decimal(0), recovered=Decimal(0)))
        g["units"].add(f.unit)
        g[f.kind] += f.annual_quantity
    balances = []
    for g in bal.values():
        ok = len(g["units"]) == 1
        un = g["input"] - g["use"] - g["recovered"]
        balances.append(dict(boundary_id=g["boundary_id"], carrier=g["carrier"], unit=next(iter(g["units"])) if ok else None,
                             input=float(g["input"]), use=float(g["use"]), recovered=float(g["recovered"]),
                             unaccounted=float(un) if ok else None,
                             unaccounted_pct=float(un / g["input"]) if ok and g["input"] > 0 else None,
                             status="mixed_units" if not ok else "no_input" if g["input"] <= 0 else "ok"))
    return {"flows": [_row(f) | {"status": "retired" if f.retired_at else "active"} for f in rows], "balances": balances,
            "note": "there is no pass/fail threshold on the unaccounted share: agree one with the plant before using it"}


@router.post("/flows/{flow_id}/retire")
def retire_flow(flow_id: int, body: Retire, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    f = db.get(EnergyFlow, flow_id)
    if f is None or f.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "not found")
    if f.retired_at is not None:
        raise HTTPException(409, "already retired")
    f.retired_by, f.retired_at, f.retire_reason = ctx.user.username, utcnow(), body.reason
    db.commit()
    return _row(f)
