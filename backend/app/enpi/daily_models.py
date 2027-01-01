"""Daily meter readings, per-shift submission schedules and actionable data-quality alerts."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import JSON, BigInteger, Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models import PK


class EnergyMeter(Base):
    __tablename__ = "energy_meter"
    __table_args__ = (UniqueConstraint("tenant_id", "code"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    boundary_id: Mapped[int] = mapped_column(ForeignKey("energy_boundary.id"), index=True)
    code: Mapped[str] = mapped_column(String(48))
    name: Mapped[str] = mapped_column(String(160))
    carrier: Mapped[str] = mapped_column(String(32))
    unit: Mapped[str] = mapped_column(String(16))
    min_daily_value: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    max_daily_value: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MeterSubmissionSchedule(Base):
    __tablename__ = "meter_submission_schedule"
    __table_args__ = (UniqueConstraint("tenant_id", "meter_id", "shift_code"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    meter_id: Mapped[int] = mapped_column(ForeignKey("energy_meter.id"), index=True)
    shift_code: Mapped[str] = mapped_column(String(24))
    due_time: Mapped[str] = mapped_column(String(5))  # local HH:MM on the due day
    due_after_days: Mapped[int] = mapped_column(Integer, default=1)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Tehran")
    weekdays: Mapped[list] = mapped_column(JSON)  # ISO weekdays for data date, 1..7
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class DailyEnergyReading(Base):
    __tablename__ = "daily_energy_reading"
    __table_args__ = (UniqueConstraint("tenant_id", "meter_id", "reading_date", "shift_code"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    meter_id: Mapped[int] = mapped_column(ForeignKey("energy_meter.id"), index=True)
    reading_date: Mapped[date] = mapped_column(Date, index=True)
    shift_code: Mapped[str] = mapped_column(String(24))
    value: Mapped[Decimal] = mapped_column(Numeric(20, 4))
    unit: Mapped[str] = mapped_column(String(16))
    source: Mapped[str] = mapped_column(String(16), default="manual")  # manual|import|integration
    note: Mapped[str | None] = mapped_column(Text)
    submitted_by: Mapped[str] = mapped_column(String(64))
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class EnergyDataAlert(Base):
    __tablename__ = "energy_data_alert"
    __table_args__ = (UniqueConstraint("tenant_id", "meter_id", "reading_date", "shift_code", "code"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    meter_id: Mapped[int] = mapped_column(ForeignKey("energy_meter.id"), index=True)
    reading_date: Mapped[date] = mapped_column(Date, index=True)
    shift_code: Mapped[str] = mapped_column(String(24))
    code: Mapped[str] = mapped_column(String(32))
    severity: Mapped[str] = mapped_column(String(12))  # warning|critical
    status: Mapped[str] = mapped_column(String(16), default="open")  # open|acknowledged|resolved|dismissed
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(Text)
    resolved_by: Mapped[str | None] = mapped_column(String(64))
