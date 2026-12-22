"""Bill assessment module tables. Money is IRR (Rial) as integer-valued Numeric(20,0).
Every table carries tenant_id (row-level security to be added on PostgreSQL)."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (JSON, BigInteger, Boolean, CheckConstraint, Date, DateTime,
                        ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, func)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

PK = BigInteger().with_variant(Integer, "sqlite")


class UtilityAccount(Base):
    __tablename__ = "utility_account"
    __table_args__ = (UniqueConstraint("tenant_id", "carrier", "subscriber_id"),
                      CheckConstraint("carrier in ('electricity','gas','water')"))
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    site_id: Mapped[int | None] = mapped_column(BigInteger)
    carrier: Mapped[str] = mapped_column(String(16))
    issuer: Mapped[str | None] = mapped_column(String(120))
    subscriber_id: Mapped[str] = mapped_column(String(64))  # sensitive: encrypt at rest later
    tariff_group: Mapped[str | None] = mapped_column(String(64))
    contract_demand_kw: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))


class BillDocument(Base):
    __tablename__ = "bill_document"
    __table_args__ = (UniqueConstraint("tenant_id", "file_sha256"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    account_id: Mapped[int | None] = mapped_column(ForeignKey("utility_account.id"))
    file_sha256: Mapped[str] = mapped_column(String(64))
    storage_uri: Mapped[str] = mapped_column(Text)
    source_type: Mapped[str] = mapped_column(String(16))  # pdf_text|pdf_scan|photo|portal_export|manual
    status: Mapped[str] = mapped_column(String(16), default="uploaded")
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Bill(Base):
    __tablename__ = "bill"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    document_id: Mapped[int | None] = mapped_column(ForeignKey("bill_document.id"))
    account_id: Mapped[int] = mapped_column(ForeignKey("utility_account.id"))
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    period_start_jalali: Mapped[str | None] = mapped_column(String(16))
    period_end_jalali: Mapped[str | None] = mapped_column(String(16))
    reading_type: Mapped[str | None] = mapped_column(String(12))
    consumption_qty: Mapped[Decimal | None] = mapped_column(Numeric(18, 4))
    consumption_unit: Mapped[str | None] = mapped_column(String(16))
    total_irr: Mapped[Decimal] = mapped_column(Numeric(20, 0))
    arrears_irr: Mapped[Decimal | None] = mapped_column(Numeric(20, 0))
    status: Mapped[str] = mapped_column(String(16), default="needs_review")  # approved only if no blocking failures
    pipeline_version: Mapped[str] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    lines: Mapped[list["BillLine"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    validations: Mapped[list["BillValidationResult"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    recommendations: Mapped[list["BillRecommendation"]] = relationship(cascade="all, delete-orphan", lazy="selectin")

    @property
    def billing_days(self) -> int:
        return (self.period_end - self.period_start).days + 1


class BillLine(Base):
    __tablename__ = "bill_line"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    bill_id: Mapped[int] = mapped_column(ForeignKey("bill.id", ondelete="CASCADE"), index=True)
    line_code: Mapped[str] = mapped_column(String(32))
    quantity: Mapped[Decimal | None] = mapped_column(Numeric(18, 4))
    unit: Mapped[str | None] = mapped_column(String(16))
    unit_price_irr: Mapped[Decimal | None] = mapped_column(Numeric(18, 4))
    amount_irr: Mapped[Decimal | None] = mapped_column(Numeric(20, 0))
    reading_prev: Mapped[Decimal | None] = mapped_column(Numeric(18, 4))
    reading_curr: Mapped[Decimal | None] = mapped_column(Numeric(18, 4))
    multiplier: Mapped[Decimal | None] = mapped_column(Numeric(12, 4))


class BillExtractedField(Base):
    """OCR provenance for the review UI (populated once the OCR stage exists)."""
    __tablename__ = "bill_extracted_field"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("bill_document.id", ondelete="CASCADE"))
    field_name: Mapped[str] = mapped_column(String(64))
    raw_text: Mapped[str | None] = mapped_column(Text)
    parsed_value: Mapped[str | None] = mapped_column(Text)
    confidence: Mapped[Decimal | None] = mapped_column(Numeric(4, 3))
    bbox: Mapped[dict | list | None] = mapped_column(JSON)
    corrected_value: Mapped[str | None] = mapped_column(Text)


class BillValidationResult(Base):
    __tablename__ = "bill_validation_result"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    bill_id: Mapped[int] = mapped_column(ForeignKey("bill.id", ondelete="CASCADE"), index=True)
    rule_code: Mapped[str] = mapped_column(String(48))
    passed: Mapped[bool] = mapped_column(Boolean)
    expected: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    actual: Mapped[Decimal | None] = mapped_column(Numeric(20, 4))
    tolerance: Mapped[Decimal | None] = mapped_column(Numeric(10, 4))
    severity: Mapped[str] = mapped_column(String(8))  # info|warn|block


class BillRecommendation(Base):
    __tablename__ = "bill_recommendation"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    bill_id: Mapped[int] = mapped_column(ForeignKey("bill.id", ondelete="CASCADE"), index=True)
    rule_code: Mapped[str] = mapped_column(String(48))
    title: Mapped[str] = mapped_column(Text)
    rationale: Mapped[str] = mapped_column(Text)
    est_saving_irr_month: Mapped[Decimal | None] = mapped_column(Numeric(20, 0))
    confidence: Mapped[str] = mapped_column(String(8))
    assumptions: Mapped[dict] = mapped_column(JSON)  # never hide an assumption
    status: Mapped[str] = mapped_column(String(12), default="proposed")
