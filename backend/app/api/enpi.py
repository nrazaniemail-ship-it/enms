import hashlib
import io
import logging
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.core import Ctx, approver as approver_ctx, reader, tenant, writer
from app.auth.policy import sod_enabled
from app.config import get_settings
from app.db import get_session
from app.enpi import events as events_mod
from app.enpi import importer, indicators as indicators_mod, monitoring, template_builder, workflow
from app.enpi.models import DataQualityResult, EnergyBaseline, EnergyBoundary, EnpiDefinition

log = logging.getLogger("enpi")
router = APIRouter(prefix="/v1/enpi", tags=["enpi"])


async def _read_hashed(file: UploadFile):
    limit = get_settings().max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, "file too large")
    df, issues = importer.read_daily(io.BytesIO(data))
    return df, issues, hashlib.sha256(data).hexdigest()


async def _read(file: UploadFile):
    df, issues, _ = await _read_hashed(file)
    return df, issues


def _owned(db: Session, model, row_id: int, tenant_id: int):
    """404 (not 403) so another tenant's ids are not disclosed. Returns the row."""
    row = db.get(model, row_id)
    if row is None or row.tenant_id != tenant_id:
        raise HTTPException(404, "not found")
    return row


EXPRESSION_TYPES = {"value", "ratio", "statistical_model", "engineering_model"}


def _commit_or_409(db: Session, message: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, message)


@router.get("/boundaries")
def list_boundaries(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(EnergyBoundary).where(EnergyBoundary.tenant_id == tenant_id).order_by(EnergyBoundary.code))
    return [dict(id=b.id, code=b.code, name=b.name, carriers=b.carriers) for b in rows]


@router.get("/definitions")
def list_definitions(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(EnpiDefinition).where(EnpiDefinition.tenant_id == tenant_id).order_by(EnpiDefinition.code))
    return [dict(id=d.id, code=d.code, name=d.name, boundary_id=d.boundary_id,
                 expression_type=d.expression_type, unit=d.unit) for d in rows]


@router.get("/baselines")
def list_baselines(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    """All versions, newest first. Rejected and superseded versions stay visible (history is never edited)."""
    rows = db.scalars(select(EnergyBaseline).where(EnergyBaseline.tenant_id == tenant_id)
                      .order_by(EnergyBaseline.id.desc()))
    return [dict(id=b.id, enpi_id=b.enpi_id, version=b.version, status=b.status, target=b.target_code,
                 period_start=b.period_start, period_end=b.period_end, n_obs=b.n_obs,
                 adj_r2=b.metrics.get("adj_r2"), cv_rmse=b.metrics.get("cv_rmse"),
                 created_by=b.created_by, approved_by=b.approved_by) for b in rows]


def _require_usable(df, target: str, drivers: list[str], issues) -> None:
    """422 (not 500) when columns are missing, empty, or leave too few complete rows to fit."""
    cols = [target, *drivers]
    if df.empty or any(c not in df for c in cols):
        raise HTTPException(422, {"message": "missing columns or no valid rows", "issues": _issues(issues)})
    empty = [c for c in cols if df[c].notna().sum() == 0]
    if empty:
        raise HTTPException(422, {"message": "columns have no data", "columns": empty, "issues": _issues(issues)})
    complete = int(df[cols].notna().all(axis=1).sum())
    if complete <= len(drivers) + 1:
        raise HTTPException(422, {"message": "too few complete rows to fit a model", "complete_rows": complete,
                                  "issues": _issues(issues)})


def _issues(issues):
    return [i.__dict__ for i in issues]


@router.post("/imports/daily")
async def validate_import(file: UploadFile, tenant_id: int = Depends(tenant)):
    """Validate the plant daily-data template without storing anything."""
    df, issues = await _read(file)
    return {"rows": len(df), "issues": _issues(issues),
            "period": [str(df.index.min().date()), str(df.index.max().date())] if len(df) else None}


@router.post("/baselines/fit")
async def fit_only(file: UploadFile, target: str = Form(...), drivers: str = Form(...), granularity: str = Form("daily"),
                   boundary_id: int | None = Form(None), ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    """Preview only. With `boundary_id`, approved non-routine events of that boundary are applied to the training data."""
    tenant_id = ctx.session.tenant_id
    df, issues = await _read(file)
    drv = [d.strip() for d in drivers.split(",") if d.strip()]
    _require_usable(df, target, drv, issues)
    ev_log, excluded = [], frozenset()
    if boundary_id is not None:
        _owned(db, EnergyBoundary, boundary_id, tenant_id)
        df, ev_log, excluded = events_mod.apply_registered(db, tenant_id, boundary_id, df, target)
        _require_usable(df, target, drv, issues)
    rep = workflow.build_baseline(df, target, drv, granularity, excluded_dates=excluded)
    rep.policy["non_routine_events"] = ev_log
    return {"report": rep.as_dict(), "issues": _issues(issues)}


@router.post("/boundaries", status_code=201)
def create_boundary(code: str = Form(...), name: str = Form(...), carriers: str = Form(...),
                    tenant_id: int = Depends(tenant), db: Session = Depends(get_session)):
    b = EnergyBoundary(tenant_id=tenant_id, code=code, name=name,
                       carriers=[c.strip() for c in carriers.split(",") if c.strip()])
    db.add(b)
    _commit_or_409(db, "boundary code already exists")
    return {"id": b.id}


@router.post("/definitions", status_code=201)
def create_definition(code: str = Form(...), name: str = Form(...), boundary_id: int = Form(...),
                      expression_type: str = Form(...), unit: str = Form(""), tenant_id: int = Depends(tenant),
                      db: Session = Depends(get_session)):
    _owned(db, EnergyBoundary, boundary_id, tenant_id)
    if expression_type not in EXPRESSION_TYPES:
        raise HTTPException(422, f"expression_type must be one of {sorted(EXPRESSION_TYPES)}")
    d = EnpiDefinition(tenant_id=tenant_id, code=code, name=name, boundary_id=boundary_id,
                       expression_type=expression_type, unit=unit or None)
    db.add(d)
    _commit_or_409(db, "EnPI code already exists")
    return {"id": d.id}


@router.post("/baselines", status_code=201)
async def fit_and_save(file: UploadFile, enpi_id: int = Form(...), target: str = Form(...), drivers: str = Form(...),
                       granularity: str = Form("daily"), 
                       ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    tenant_id = ctx.session.tenant_id
    definition = _owned(db, EnpiDefinition, enpi_id, tenant_id)
    df, issues = await _read(file)
    drv = [d.strip() for d in drivers.split(",") if d.strip()]
    _require_usable(df, target, drv, issues)
    df, ev_log, excluded = events_mod.apply_registered(db, tenant_id, definition.boundary_id, df, target)   # clause 9
    _require_usable(df, target, drv, issues)
    rep = workflow.build_baseline(df, target, drv, granularity, excluded_dates=excluded)
    rep.policy["non_routine_events"] = ev_log                       # the adjustment is stored with the baseline, not hidden
    for q in rep.quality:                                          # clause 5.6: keep the data-quality verdict that the baseline rested on
        db.add(DataQualityResult(tenant_id=tenant_id, boundary_id=definition.boundary_id, column_code=q["column"],
                                 period_start=df.index.min().date(), period_end=df.index.max().date(),
                                 completeness=Decimal(str(round(q["completeness"], 4))), flags=list(q["flags"]), passed=bool(q["passed"])))
    b = workflow.save_baseline(db, tenant_id, enpi_id, rep, ctx.user.username)
    log.info("baseline saved", extra={"ctx": {"baseline_id": b.id, "status": b.status, "version": b.version}})
    return {"id": b.id, "version": b.version, "status": b.status, "accepted": rep.accepted}


@router.post("/baselines/{baseline_id}/approve")
def approve(baseline_id: int, ctx: Ctx = Depends(approver_ctx),
            db: Session = Depends(get_session)):
    try:
        b = workflow.approve_baseline(db, ctx.session.tenant_id, baseline_id, ctx.user.username,
                                     enforce_sod=sod_enabled(db, ctx.session.tenant_id))
    except LookupError:
        raise HTTPException(404, "baseline not found")
    except workflow.SeparationOfDuties:
        raise HTTPException(403, "separation_of_duties")
    except ValueError as e:
        raise HTTPException(409, str(e))
    return {"id": b.id, "status": b.status, "approved_by": b.approved_by}


@router.get("/templates/daily")
def download_template():
    """Plant data-request workbook (Persian, RTL) with guide, daily data, events and meters sheets."""
    return Response(template_builder.create_template(),
                    media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="nemo-daily-data-template.xlsx"'})


async def compute_monitoring(file: UploadFile, baseline_id: int, price_irr_per_unit: str, ctx: Ctx, db: Session):
    """Shared by the preview and the saved report so both run exactly the same calculation.
    Returns (result, baseline, price, sha256 of the uploaded file)."""
    tenant_id = ctx.session.tenant_id
    try:
        price = Decimal(price_irr_per_unit)
    except InvalidOperation:
        price = Decimal(0)
    if not price.is_finite() or price <= 0:
        raise HTTPException(422, "price_irr_per_unit must be a positive number")
    b = db.get(EnergyBaseline, baseline_id)
    if b is None or b.tenant_id != tenant_id:
        raise HTTPException(404, "not found")
    if b.status != "approved":
        raise HTTPException(409, "monitoring uses an approved baseline only")
    drivers = [k for k in b.coefficients if k != "const"]
    df, issues, sha = await _read_hashed(file)
    missing = [c for c in [b.target_code, *drivers] if c not in df or df[c].notna().sum() == 0]
    if df.empty or missing:
        raise HTTPException(422, {"message": "file has no usable data for this baseline", "columns": missing,
                                  "issues": _issues(issues)})
    boundary_id = db.get(EnpiDefinition, b.enpi_id).boundary_id
    df, ev_log, _ = events_mod.apply_registered(db, tenant_id, boundary_id, df, b.target_code)         # clause 9
    try:
        out = monitoring.monitor(b.coefficients, b.metrics["rmse"], b.target_code, drivers, df, price)
    except ValueError:
        raise HTTPException(422, {"message": "no complete rows", "columns": [b.target_code, *drivers]})
    out["events"] = ev_log
    out["assumptions"]["non_routine_events_applied"] = any(x["status"] == "applied" for x in ev_log)
    out["assumptions"]["non_routine_events_pending"] = sum(x["status"] == "pending_approval" for x in ev_log)
    out["baseline"] = dict(id=b.id, enpi_id=b.enpi_id, version=b.version, target=b.target_code, drivers=drivers,
                           approved_by=b.approved_by, period_start=str(b.period_start), period_end=str(b.period_end))
    out["computed_by"], out["computed_at"] = ctx.user.username, datetime.now(timezone.utc).isoformat()
    return out, b, price, sha


@router.post("/indicators")
async def enpi_indicators(file: UploadFile, baseline_id: int = Form(...), denominator: str = Form(...), period: str = Form("month"),
                          ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    """Simple ratio, model-expected ratio and performance index per week/month, against an APPROVED baseline.
    Approved non-routine events are applied exactly as in monitoring. Nothing is stored."""
    tenant_id = ctx.session.tenant_id
    b = db.get(EnergyBaseline, baseline_id)
    if b is None or b.tenant_id != tenant_id:
        raise HTTPException(404, "not found")
    if b.status != "approved":
        raise HTTPException(409, "indicators use an approved baseline only")
    if period not in ("week", "month"):
        raise HTTPException(422, "period must be week or month")
    if denominator == b.target_code:
        raise HTTPException(422, "the denominator must differ from the target")
    drivers = [k for k in b.coefficients if k != "const"]
    df, issues = await _read(file)
    missing = [c for c in [b.target_code, *drivers, denominator] if c not in df or df[c].notna().sum() == 0]
    if df.empty or missing:
        raise HTTPException(422, {"message": "file has no usable data for this baseline", "columns": missing, "issues": _issues(issues)})
    df, ev_log, _ = events_mod.apply_registered(db, tenant_id, db.get(EnpiDefinition, b.enpi_id).boundary_id, df, b.target_code)
    try:
        out = indicators_mod.indicators(b.coefficients, b.target_code, drivers, denominator, df, period)
    except ValueError:
        raise HTTPException(422, {"message": "no complete rows", "columns": [b.target_code, *drivers, denominator]})
    out["events"] = ev_log
    out["baseline"] = dict(id=b.id, enpi_id=b.enpi_id, version=b.version, approved_by=b.approved_by)
    out["computed_by"], out["computed_at"] = ctx.user.username, datetime.now(timezone.utc).isoformat()
    return out


@router.post("/monitoring")
async def monitor_consumption(file: UploadFile, baseline_id: int = Form(...), price_irr_per_unit: str = Form(...),
                              ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    """Preview: compare a reporting-period file with an APPROVED baseline. Nothing is stored.
    The price is an explicit user assumption (Rial per unit of the target) and is echoed back in the result."""
    out, *_ = await compute_monitoring(file, baseline_id, price_irr_per_unit, ctx, db)
    return out
