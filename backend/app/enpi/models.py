"""ISO 50006 registry tables: users/decisions, boundaries, variables, EnPI definitions, baselines (versioned),
non-routine events, computed EnPI values (traceable), data-quality results. Every table carries tenant_id."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (JSON, BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, Numeric,
                        String, Text, UniqueConstraint, func)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models import PK


class EnpiUserNeed(Base):  # clause 5.2: who uses which indicator for which decision
    __tablename__ = "enpi_user_need"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    role: Mapped[str] = mapped_column(String(32))          # operator|energy_manager|production_manager|executive|auditor
    decision: Mapped[str] = mapped_column(Text)
    frequency: Mapped[str] = mapped_column(String(16))     # shift|daily|weekly|monthly
    preferred_form: Mapped[str | None] = mapped_column(String(24))
    created_by: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime | None] = mapped_column(DateTime)


class EnergyBoundary(Base):  # clause 5.3
    __tablename__ = "energy_boundary"
    __table_args__ = (UniqueConstraint("tenant_id", "code"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    code: Mapped[str] = mapped_column(String(48))
    name: Mapped[str] = mapped_column(String(160))
    scope: Mapped[str | None] = mapped_column(Text)
    carriers: Mapped[list] = mapped_column(JSON)


class VariableDefinition(Base):  # clause 5.5: relevant variables and static factors
    __tablename__ = "variable_definition"
    __table_args__ = (UniqueConstraint("tenant_id", "code"),
                      CheckConstraint("kind in ('relevant_variable','static_factor')"),
                      CheckConstraint("status in ('hypothesis','validated','rejected')"))
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    code: Mapped[str] = mapped_column(String(48))
    name: Mapped[str] = mapped_column(String(160))
    kind: Mapped[str] = mapped_column(String(20))
    unit: Mapped[str | None] = mapped_column(String(24))
    source: Mapped[str | None] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(12), default="hypothesis")
    status_note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime | None] = mapped_column(DateTime)
    updated_by: Mapped[str | None] = mapped_column(String(64))
    updated_at: Mapped[datetime | None] = mapped_column(DateTime)


class EnpiDefinition(Base):  # clause 6
    __tablename__ = "enpi_definition"
    __table_args__ = (UniqueConstraint("tenant_id", "code", "version"),
                      CheckConstraint("expression_type in ('value','ratio','statistical_model','engineering_model')"))
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    code: Mapped[str] = mapped_column(String(48))
    version: Mapped[int] = mapped_column(Integer, default=1)
    name: Mapped[str] = mapped_column(String(160))
    boundary_id: Mapped[int] = mapped_column(ForeignKey("energy_boundary.id"))
    expression_type: Mapped[str] = mapped_column(String(20))
    numerator: Mapped[str | None] = mapped_column(String(64))
    denominator: Mapped[str | None] = mapped_column(String(64))
    unit: Mapped[str | None] = mapped_column(String(24))
    normalized: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(12), default="draft")


class EnergyBaseline(Base):  # clause 7 (+8): versioned, approved, never edited in place
    __tablename__ = "energy_baseline"
    __table_args__ = (UniqueConstraint("tenant_id", "enpi_id", "version"),
                      CheckConstraint("status in ('draft','validated','approved','superseded','rejected')"))
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    enpi_id: Mapped[int] = mapped_column(ForeignKey("enpi_definition.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(12), default="draft")
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    granularity: Mapped[str] = mapped_column(String(12))
    target_code: Mapped[str] = mapped_column(String(48))
    n_obs: Mapped[int] = mapped_column(Integer)
    coefficients: Mapped[dict] = mapped_column(JSON)       # {const, driver: {coef, std_err, p}}
    metrics: Mapped[dict] = mapped_column(JSON)            # r2, adj_r2, cv_rmse, nmbe, dw, vif
    acceptance: Mapped[list] = mapped_column(JSON)         # list of checks with pass/fail
    policy: Mapped[dict] = mapped_column(JSON)             # thresholds used (the assumption is stored, not hidden)
    supersedes_id: Mapped[int | None] = mapped_column(ForeignKey("energy_baseline.id"))
    change_reason: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(64))
    approved_by: Mapped[str | None] = mapped_column(String(64))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class NonRoutineEventRow(Base):  # clause 9 maintenance: transparent, approved adjustments
    __tablename__ = "non_routine_event"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    boundary_id: Mapped[int] = mapped_column(ForeignKey("energy_boundary.id"))
    kind: Mapped[str] = mapped_column(String(32))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    handling: Mapped[str] = mapped_column(String(8))       # exclude|adjust
    adjustment: Mapped[Decimal | None] = mapped_column(Numeric(18, 4))
    approved_by: Mapped[str | None] = mapped_column(String(64))
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime | None] = mapped_column(DateTime)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime)
    rejected_by: Mapped[str | None] = mapped_column(String(64))
    rejected_at: Mapped[datetime | None] = mapped_column(DateTime)
    reject_reason: Mapped[str | None] = mapped_column(Text)


class EnpiValue(Base):  # clause 10: every computed number is traceable
    __tablename__ = "enpi_value"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    enpi_id: Mapped[int] = mapped_column(ForeignKey("enpi_definition.id"), index=True)
    baseline_id: Mapped[int | None] = mapped_column(ForeignKey("energy_baseline.id"))
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    actual: Mapped[Decimal] = mapped_column(Numeric(20, 4))
    expected: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    normalized: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    change: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    change_low: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    change_high: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    inputs_hash: Mapped[str | None] = mapped_column(String(64))
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class DataQualityResult(Base):  # clause 5.6
    __tablename__ = "data_quality_result"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    boundary_id: Mapped[int] = mapped_column(ForeignKey("energy_boundary.id"))
    column_code: Mapped[str] = mapped_column(String(48))
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    completeness: Mapped[Decimal] = mapped_column(Numeric(6, 4))
    flags: Mapped[list] = mapped_column(JSON)
    passed: Mapped[bool] = mapped_column(Boolean)


class EnergyFlow(Base):  # clause 5.4: energy flows of a boundary, quantified
    """One flow into, out of, or inside a boundary. Retired rows stay (history); only active ones count in the balance."""
    __tablename__ = "energy_flow"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    boundary_id: Mapped[int] = mapped_column(ForeignKey("energy_boundary.id"), index=True)
    carrier: Mapped[str] = mapped_column(String(32))
    name: Mapped[str] = mapped_column(String(160))
    kind: Mapped[str] = mapped_column(String(12))                # input | use | recovered
    unit: Mapped[str] = mapped_column(String(16))
    annual_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 3))
    method: Mapped[str] = mapped_column(String(12))              # metered | calculated | estimated
    meter_ref: Mapped[str | None] = mapped_column(String(64))
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime | None] = mapped_column(DateTime)
    retired_by: Mapped[str | None] = mapped_column(String(64))
    retired_at: Mapped[datetime | None] = mapped_column(DateTime)
    retire_reason: Mapped[str | None] = mapped_column(Text)
