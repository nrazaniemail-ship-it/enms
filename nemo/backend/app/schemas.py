from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field


class LineIn(BaseModel):
    line_code: str
    quantity: Decimal | None = None
    unit: str | None = None
    unit_price_irr: Decimal | None = None
    amount_irr: Decimal | None = None
    reading_prev: Decimal | None = None
    reading_curr: Decimal | None = None
    multiplier: Decimal | None = None


class BillIn(BaseModel):
    carrier: str = Field(pattern="^(electricity|gas|water)$")
    subscriber_id: str
    issuer: str | None = None
    tariff_group: str | None = None
    contract_demand_kw: Decimal | None = None
    max_demand_kw: Decimal | None = None
    document_id: int | None = None
    period_start: date  # Gregorian; Jalali kept only for display/audit
    period_end: date
    period_start_jalali: str | None = None
    period_end_jalali: str | None = None
    reading_type: str | None = Field(default=None, pattern="^(actual|estimated|unknown)$")
    consumption_qty: Decimal | None = None
    consumption_unit: str | None = None
    total_irr: Decimal
    arrears_irr: Decimal | None = None
    meter_rollover: Decimal | None = None
    lines: list[LineIn]


class ValidationOut(BaseModel):
    rule_code: str
    passed: bool
    expected: Decimal | None
    actual: Decimal | None
    severity: str


class RecommendationOut(BaseModel):
    rule_code: str
    title: str
    rationale: str
    est_saving_irr_month: Decimal | None
    confidence: str
    assumptions: dict


class BillOut(BaseModel):
    id: int
    status: str
    billing_days: int
    validations: list[ValidationOut]
    recommendations: list[RecommendationOut]
