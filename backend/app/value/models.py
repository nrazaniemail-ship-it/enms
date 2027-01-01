from datetime import date, datetime

from sqlalchemy import JSON, BigInteger, Date, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.auth.models import utcnow
from app.db import Base
from app.models import PK


class MonitoringReport(Base):
    """Immutable record of one monitoring calculation. There is no update or delete path."""
    __tablename__ = "monitoring_report"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    enpi_id: Mapped[int] = mapped_column(BigInteger)
    baseline_id: Mapped[int] = mapped_column(BigInteger, index=True)
    baseline_version: Mapped[int] = mapped_column(Integer)
    target: Mapped[str] = mapped_column(String(32))
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    days: Mapped[int] = mapped_column(Integer)
    price_irr_per_unit: Mapped[str] = mapped_column(String(32))
    verdict: Mapped[str] = mapped_column(String(16))
    saving_energy: Mapped[float] = mapped_column(Float)
    saving_irr: Mapped[int] = mapped_column(BigInteger)
    saving_irr_low: Mapped[int] = mapped_column(BigInteger)
    saving_irr_high: Mapped[int] = mapped_column(BigInteger)
    result: Mapped[dict] = mapped_column(JSON)
    input_sha256: Mapped[str] = mapped_column(String(64))
    created_by: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ValueEntry(Base):
    __tablename__ = "value_entry"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    title: Mapped[str] = mapped_column(String(160))
    basis: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="identified")  # identified | validated | realized
    amount_irr_month: Mapped[int] = mapped_column(BigInteger)              # the estimate, per month
    report_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    realized_irr: Mapped[int | None] = mapped_column(BigInteger)           # conservative: lower bound of the 95% interval
    realized_best_irr: Mapped[int | None] = mapped_column(BigInteger)
    realized_days: Mapped[int | None] = mapped_column(Integer)
    created_by: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    validated_by: Mapped[str | None] = mapped_column(String(64))
    validated_at: Mapped[datetime | None] = mapped_column(DateTime)
    realized_by: Mapped[str | None] = mapped_column(String(64))
    realized_at: Mapped[datetime | None] = mapped_column(DateTime)
