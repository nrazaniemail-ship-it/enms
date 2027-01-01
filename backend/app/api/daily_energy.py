"""Daily meter capture and idempotent due-date alert evaluation."""
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.core import Ctx, reader, writer
from app.db import get_session
from app.enpi.models import EnergyBoundary
from app.enpi.daily_models import DailyEnergyReading, EnergyDataAlert, EnergyMeter, MeterSubmissionSchedule

router = APIRouter(prefix="/v1/daily-energy", tags=["daily-energy"])


class MeterIn(BaseModel):
    boundary_id: int
    code: str = Field(min_length=2, max_length=48)
    name: str = Field(min_length=2, max_length=160)
    carrier: str = Field(min_length=2, max_length=32)
    unit: str = Field(min_length=1, max_length=16)
    min_daily_value: Decimal | None = Field(default=None, ge=0, max_digits=20, decimal_places=4)
    max_daily_value: Decimal | None = Field(default=None, ge=0, max_digits=20, decimal_places=4)


class ScheduleIn(BaseModel):
    shift_code: str = Field(min_length=1, max_length=24)
    due_time: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    due_after_days: int = Field(default=1, ge=0, le=7)
    timezone: str = Field(default="Asia/Tehran", min_length=1, max_length=64)
    weekdays: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7], min_length=1, max_length=7)


class ReadingIn(BaseModel):
    meter_id: int
    reading_date: date
    shift_code: str = Field(min_length=1, max_length=24)
    value: Decimal = Field(ge=0, max_digits=20, decimal_places=4)
    unit: str = Field(min_length=1, max_length=16)
    source: str = Field(default="manual", pattern="^(manual|import|integration)$")
    note: str | None = Field(default=None, max_length=2000)


class AlertPatch(BaseModel):
    status: str = Field(pattern="^(acknowledged|resolved|dismissed)$")
    note: str | None = Field(default=None, max_length=2000)


def _meter(db: Session, meter_id: int, tenant_id: int) -> EnergyMeter:
    m = db.get(EnergyMeter, meter_id)
    if m is None or m.tenant_id != tenant_id:
        raise HTTPException(404, "meter not found")
    return m


@router.get("/meters")
def list_meters(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(EnergyMeter).where(EnergyMeter.tenant_id == tenant_id).order_by(EnergyMeter.code))
    out = []
    for m in rows:
        schedules = db.scalars(select(MeterSubmissionSchedule).where(
            MeterSubmissionSchedule.tenant_id == tenant_id, MeterSubmissionSchedule.meter_id == m.id))
        out.append(dict(id=m.id, boundary_id=m.boundary_id, code=m.code, name=m.name, carrier=m.carrier,
                        unit=m.unit, min_daily_value=str(m.min_daily_value) if m.min_daily_value is not None else None,
                        max_daily_value=str(m.max_daily_value) if m.max_daily_value is not None else None, active=m.active, schedules=[dict(id=s.id, shift_code=s.shift_code,
                        due_time=s.due_time, due_after_days=s.due_after_days, timezone=s.timezone,
                        weekdays=s.weekdays, active=s.active) for s in schedules]))
    return out


@router.post("/meters", status_code=201)
def create_meter(body: MeterIn, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    if body.min_daily_value is not None and body.max_daily_value is not None and body.min_daily_value > body.max_daily_value:
        raise HTTPException(422, "minimum daily value cannot exceed maximum")
    boundary = db.get(EnergyBoundary, body.boundary_id)
    if boundary is None or boundary.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "energy boundary not found")
    m = EnergyMeter(tenant_id=ctx.session.tenant_id, created_by=ctx.user.username,
                    created_at=datetime.now(timezone.utc), **body.model_dump())
    db.add(m)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "meter code already exists")
    return {"id": m.id}


@router.put("/meters/{meter_id}/schedules/{shift_code}")
def save_schedule(meter_id: int, shift_code: str, body: ScheduleIn, ctx: Ctx = Depends(writer),
                  db: Session = Depends(get_session)):
    m = _meter(db, meter_id, ctx.session.tenant_id)
    if shift_code != body.shift_code or any(d not in range(1, 8) for d in body.weekdays):
        raise HTTPException(422, "invalid shift code or weekdays")
    try:
        ZoneInfo(body.timezone)
    except ZoneInfoNotFoundError:
        raise HTTPException(422, "unknown timezone")
    row = db.scalar(select(MeterSubmissionSchedule).where(
        MeterSubmissionSchedule.tenant_id == m.tenant_id,
        MeterSubmissionSchedule.meter_id == m.id,
        MeterSubmissionSchedule.shift_code == shift_code))
    if row is None:
        row = MeterSubmissionSchedule(tenant_id=m.tenant_id, meter_id=m.id, **body.model_dump())
        db.add(row)
    else:
        for k, v in body.model_dump().items():
            setattr(row, k, v)
    db.commit()
    return {"id": row.id}


@router.post("/readings", status_code=201)
def create_reading(body: ReadingIn, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    m = _meter(db, body.meter_id, ctx.session.tenant_id)
    if body.unit != m.unit:
        raise HTTPException(422, {"message": "unit_mismatch", "expected": m.unit})
    schedule = db.scalar(select(MeterSubmissionSchedule).where(
        MeterSubmissionSchedule.tenant_id == m.tenant_id, MeterSubmissionSchedule.meter_id == m.id,
        MeterSubmissionSchedule.shift_code == body.shift_code, MeterSubmissionSchedule.active.is_(True)))
    if schedule is None:
        raise HTTPException(422, "no active schedule for this meter and shift")
    submitted_at = datetime.now(timezone.utc)
    row = DailyEnergyReading(tenant_id=m.tenant_id, submitted_by=ctx.user.username,
                             submitted_at=submitted_at, **body.model_dump())
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "reading already exists for this meter, date and shift")
    alert = db.scalar(select(EnergyDataAlert).where(
        EnergyDataAlert.tenant_id == m.tenant_id, EnergyDataAlert.meter_id == m.id,
        EnergyDataAlert.reading_date == body.reading_date, EnergyDataAlert.shift_code == body.shift_code,
        EnergyDataAlert.code == "DAILY_MISSING"))
    if alert and alert.status in ("open", "acknowledged"):
        alert.status, alert.updated_at = "resolved", submitted_at
        alert.resolved_by = ctx.user.username
        alert.note = "Resolved automatically when the missing reading was submitted."
    if m.min_daily_value is not None and body.value < m.min_daily_value:
        db.add(EnergyDataAlert(tenant_id=m.tenant_id, meter_id=m.id, reading_date=body.reading_date,
                               shift_code=body.shift_code, code="DAILY_LOW", severity="warning", status="open",
                               due_at=submitted_at, created_at=submitted_at, updated_at=submitted_at,
                               note=f"مصرف ثبت‌شده کمتر از حد پایین تعریف‌شده ({m.min_daily_value} {m.unit}) است."))
    if m.max_daily_value is not None and body.value > m.max_daily_value:
        db.add(EnergyDataAlert(tenant_id=m.tenant_id, meter_id=m.id, reading_date=body.reading_date,
                               shift_code=body.shift_code, code="DAILY_SPIKE", severity="critical", status="open",
                               due_at=submitted_at, created_at=submitted_at, updated_at=submitted_at,
                               note=f"مصرف ثبت‌شده از حد بالای تعریف‌شده ({m.max_daily_value} {m.unit}) عبور کرده است."))
    if not (alert and alert.status in ("open", "acknowledged")):
        due_local = datetime.combine(body.reading_date + timedelta(days=schedule.due_after_days),
                                     time(*map(int, schedule.due_time.split(":"))),
                                     tzinfo=ZoneInfo(schedule.timezone))
        if submitted_at > due_local.astimezone(timezone.utc):
            db.add(EnergyDataAlert(tenant_id=m.tenant_id, meter_id=m.id, reading_date=body.reading_date,
                                   shift_code=body.shift_code, code="DAILY_LATE", severity="warning",
                                   status="open", due_at=due_local.astimezone(timezone.utc), created_at=submitted_at,
                                   updated_at=submitted_at, note="قرائت پس از موعد مقرر ثبت شده است."))
    db.commit()
    return {"id": row.id}


@router.get("/readings")
def list_readings(from_date: date | None = None, to_date: date | None = None,
                  tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    q = select(DailyEnergyReading).where(DailyEnergyReading.tenant_id == tenant_id)
    if from_date: q = q.where(DailyEnergyReading.reading_date >= from_date)
    if to_date: q = q.where(DailyEnergyReading.reading_date <= to_date)
    rows = db.scalars(q.order_by(DailyEnergyReading.reading_date.desc(), DailyEnergyReading.id.desc()).limit(500))
    return [dict(id=r.id, meter_id=r.meter_id, reading_date=r.reading_date, shift_code=r.shift_code,
                 value=str(r.value), unit=r.unit, source=r.source, note=r.note,
                 submitted_by=r.submitted_by, submitted_at=r.submitted_at.isoformat()) for r in rows]


@router.get("/alerts")
def list_alerts(status: str | None = None, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    q = select(EnergyDataAlert, EnergyMeter).join(EnergyMeter, EnergyMeter.id == EnergyDataAlert.meter_id).where(
        EnergyDataAlert.tenant_id == tenant_id)
    if status: q = q.where(EnergyDataAlert.status == status)
    rows = db.execute(q.order_by(EnergyDataAlert.created_at.desc()).limit(500)).all()
    return [dict(id=a.id, meter_id=a.meter_id, meter_code=m.code, meter_name=m.name, reading_date=a.reading_date,
                 shift_code=a.shift_code, code=a.code, severity=a.severity, status=a.status, due_at=a.due_at.isoformat(),
                 created_at=a.created_at.isoformat(), note=a.note) for a, m in rows]


@router.patch("/alerts/{alert_id}")
def update_alert(alert_id: int, body: AlertPatch, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    a = db.get(EnergyDataAlert, alert_id)
    if a is None or a.tenant_id != ctx.session.tenant_id:
        raise HTTPException(404, "alert not found")
    a.status, a.updated_at = body.status, datetime.now(timezone.utc)
    a.resolved_by = ctx.user.username if body.status in ("resolved", "dismissed") else a.resolved_by
    a.note = body.note
    db.commit()
    return {"id": a.id, "status": a.status}


@router.post("/alerts/evaluate")
def evaluate_due_alerts(ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    """Idempotent scheduler target. Invoke every 15 minutes from a trusted scheduler."""
    now = datetime.now(timezone.utc)
    schedules = db.scalars(select(MeterSubmissionSchedule).join(
        EnergyMeter, EnergyMeter.id == MeterSubmissionSchedule.meter_id).where(
        MeterSubmissionSchedule.tenant_id == ctx.session.tenant_id,
        MeterSubmissionSchedule.active.is_(True), EnergyMeter.active.is_(True))).all()
    created = 0
    for s in schedules:
        try:
            tz = ZoneInfo(s.timezone)
        except ZoneInfoNotFoundError:
            continue
        local_now = now.astimezone(tz)
        for lag in range(s.due_after_days, s.due_after_days + 31):
            target = local_now.date() - timedelta(days=lag)
            if target.isoweekday() not in s.weekdays:
                continue
            hh, mm = map(int, s.due_time.split(":"))
            due = datetime.combine(target + timedelta(days=s.due_after_days), time(hh, mm), tzinfo=tz)
            if local_now < due:
                continue
            exists = db.scalar(select(DailyEnergyReading.id).where(
                DailyEnergyReading.tenant_id == s.tenant_id, DailyEnergyReading.meter_id == s.meter_id,
                DailyEnergyReading.reading_date == target, DailyEnergyReading.shift_code == s.shift_code).limit(1))
            if exists:
                continue
            alert = EnergyDataAlert(tenant_id=s.tenant_id, meter_id=s.meter_id, reading_date=target,
                                    shift_code=s.shift_code, code="DAILY_MISSING", severity="warning",
                                    status="open", due_at=due.astimezone(timezone.utc), created_at=now, updated_at=now,
                                    note="قرائت روزانه تا موعد تعیین‌شده ثبت نشده است.")
            try:
                with db.begin_nested():
                    db.add(alert)
                    db.flush()
                created += 1
            except IntegrityError:
                pass  # another worker created the same alert; uniqueness makes the run idempotent
    # Escalate unresolved missing-data alerts after 24 hours past their deadline.
    overdue = db.scalars(select(EnergyDataAlert).where(
        EnergyDataAlert.tenant_id == ctx.session.tenant_id,
        EnergyDataAlert.code == "DAILY_MISSING", EnergyDataAlert.status == "open",
        EnergyDataAlert.due_at <= now - timedelta(hours=24)))
    for alert in overdue:
        if alert.severity != "critical":
            alert.severity = "critical"
            alert.updated_at = now
            alert.note = "ثبت داده بیش از ۲۴ ساعت از موعد گذشته است؛ نیازمند پیگیری مدیر انرژی."
    db.commit()
    return {"created": created, "evaluated_at": now.isoformat()}
