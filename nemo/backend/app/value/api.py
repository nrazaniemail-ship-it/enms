"""Saved monitoring reports and the value ledger (identified -> validated -> realized).

Realized value is the LOWER bound of the 95% interval of a statistically significant saving, so the ledger never
claims more than the data supports. A report backs at most one realized entry, and realized periods of the same
baseline may not overlap, so one saving cannot be counted twice."""
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.enpi import compute_monitoring
from app.auth.core import Ctx, approver, reader, writer
from app.auth.models import utcnow
from app.auth.policy import sod_enabled
from app.db import get_session
from app.enpi.models import EnpiValue
from app.value.models import MonitoringReport, ValueEntry

router = APIRouter(tags=["value"])


class NewEntry(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    basis: str = Field(min_length=10, max_length=4000)      # how the estimate was made: no basis, no entry
    amount_irr_month: int = Field(gt=0)


class Realize(BaseModel):
    report_id: int


def _report_row(r: MonitoringReport):
    return dict(id=r.id, enpi_id=r.enpi_id, baseline_id=r.baseline_id, baseline_version=r.baseline_version, target=r.target,
                period_start=r.period_start, period_end=r.period_end, days=r.days, price_irr_per_unit=r.price_irr_per_unit,
                verdict=r.verdict, saving_energy=r.saving_energy, saving_irr=r.saving_irr, saving_irr_low=r.saving_irr_low,
                saving_irr_high=r.saving_irr_high, created_by=r.created_by, created_at=r.created_at.isoformat())


def _entry_row(e: ValueEntry):
    return {c.name: getattr(e, c.name) for c in ValueEntry.__table__.columns if not c.name.endswith("_at")} | {
        "created_at": e.created_at.isoformat()}


@router.post("/v1/enpi/monitoring/reports", status_code=201)
async def save_report(file: UploadFile, baseline_id: int = Form(...), price_irr_per_unit: str = Form(...),
                      ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    out, b, price, sha = await compute_monitoring(file, baseline_id, price_irr_per_unit, ctx, db)
    t = out["totals"]
    r = MonitoringReport(tenant_id=ctx.session.tenant_id, enpi_id=b.enpi_id, baseline_id=b.id, baseline_version=b.version,
                         target=b.target_code, period_start=date.fromisoformat(out["period"][0]), period_end=date.fromisoformat(out["period"][1]), days=out["days"],
                         price_irr_per_unit=str(price), verdict=t["verdict"], saving_energy=t["saving"], saving_irr=t["saving_irr"],
                         saving_irr_low=t["saving_irr_low"], saving_irr_high=t["saving_irr_high"], result=out, input_sha256=sha,
                         created_by=ctx.user.username)

    db.add(r)
    d = lambda x: Decimal(str(round(x, 4)))  # noqa: E731
    db.add(EnpiValue(tenant_id=ctx.session.tenant_id, enpi_id=b.enpi_id, baseline_id=b.id, period_start=r.period_start,
                     period_end=r.period_end, actual=d(t["actual"]), expected=d(t["expected"]), change=d(t["saving"]),
                     change_low=d(t["saving_low"]), change_high=d(t["saving_high"]), inputs_hash=sha))
    db.commit()
    return _report_row(r)


@router.get("/v1/enpi/monitoring/reports")
def list_reports(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(MonitoringReport).where(MonitoringReport.tenant_id == tenant_id).order_by(MonitoringReport.id.desc()))
    return [_report_row(r) for r in rows]


@router.get("/v1/enpi/monitoring/reports/{report_id}")
def get_report(report_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    r = db.get(MonitoringReport, report_id)
    if r is None or r.tenant_id != tenant_id:
        raise HTTPException(404, "not found")
    return {**_report_row(r), "input_sha256": r.input_sha256, "result": r.result}


@router.post("/v1/value/entries", status_code=201)
def add_entry(body: NewEntry, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    e = ValueEntry(tenant_id=ctx.session.tenant_id, created_by=ctx.user.username, **body.model_dump())
    db.add(e)
    db.commit()
    return _entry_row(e)


@router.get("/v1/value/entries")
def list_entries(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(ValueEntry).where(ValueEntry.tenant_id == tenant_id).order_by(ValueEntry.id.desc()))
    return [_entry_row(e) for e in rows]


def _sod(db: Session, ctx: Ctx, *others: str | None) -> None:
    if sod_enabled(db, ctx.session.tenant_id) and ctx.user.username in others:
        raise HTTPException(403, "separation_of_duties")


def _entry(db, ctx, entry_id, expect: str) -> ValueEntry:
    e = db.get(ValueEntry, entry_id)
    if e is None or e.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "not found")
    if e.status != expect:
        raise HTTPException(409, f"entry must be {expect} (it is {e.status})")
    return e


@router.post("/v1/value/entries/{entry_id}/validate")
def validate(entry_id: int, ctx: Ctx = Depends(approver), db: Session = Depends(get_session)):
    e = _entry(db, ctx, entry_id, "identified")
    _sod(db, ctx, e.created_by)                      # whoever wrote the estimate cannot validate it
    e.status, e.validated_by, e.validated_at = "validated", ctx.user.username, utcnow()
    db.commit()
    return _entry_row(e)


@router.post("/v1/value/entries/{entry_id}/realize")
def realize(entry_id: int, body: Realize, ctx: Ctx = Depends(approver), db: Session = Depends(get_session)):
    e = _entry(db, ctx, entry_id, "validated")
    r = db.get(MonitoringReport, body.report_id)
    if r is None or r.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "report not found")
    _sod(db, ctx, e.created_by, r.created_by)         # nor book value from numbers they produced
    if r.verdict != "saving":
        raise HTTPException(422, "only a statistically significant saving can be realized")
    if r.saving_irr_low <= 0:
        raise HTTPException(422, "lower bound of the saving is not positive")
    if db.scalar(select(ValueEntry.id).where(ValueEntry.report_id == r.id, ValueEntry.status == "realized")):
        raise HTTPException(409, "this report already backs a realized entry")
    clash = db.scalar(select(MonitoringReport.id).join(ValueEntry, ValueEntry.report_id == MonitoringReport.id).where(
        ValueEntry.tenant_id == e.tenant_id, ValueEntry.status == "realized", MonitoringReport.baseline_id == r.baseline_id,
        MonitoringReport.period_start <= r.period_end, MonitoringReport.period_end >= r.period_start))
    if clash:
        raise HTTPException(409, "period overlaps a realized saving of the same baseline; it would be counted twice")
    e.status, e.report_id, e.realized_irr, e.realized_best_irr = "realized", r.id, r.saving_irr_low, r.saving_irr
    e.realized_days, e.realized_by, e.realized_at = r.days, ctx.user.username, utcnow()
    db.commit()
    return _entry_row(e)


@router.get("/v1/value/summary")
def summary(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.execute(select(ValueEntry.status, func.count(), func.coalesce(func.sum(ValueEntry.amount_irr_month), 0),
                             func.coalesce(func.sum(ValueEntry.realized_irr), 0), func.coalesce(func.sum(ValueEntry.realized_best_irr), 0))
                      .where(ValueEntry.tenant_id == tenant_id).group_by(ValueEntry.status)).all()
    by = {s: dict(count=c, estimate_irr_month=m, realized_irr=ri, realized_best_irr=rb) for s, c, m, ri, rb in rows}
    zero = dict(count=0, estimate_irr_month=0, realized_irr=0, realized_best_irr=0)
    return {s: by.get(s, zero) for s in ("identified", "validated", "realized")} | {
        "note": "estimates are per month and may overlap; realized is the conservative lower bound over each report's own period"}
