"""Rule-based bill recommendations (electricity first). Numbers come from rules, never an LLM.

All savings are monthly IRR, scaled from the bill period to 30 days. Every recommendation carries
its assumptions (tariff inputs, shift fraction...) so a manager can edit and re-run them.
Verify tariff structures against the current official source before relying on the estimates.
"""
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Sequence

from app.services.validation import LineData

THIRTY = Decimal(30)


@dataclass(frozen=True)
class RecommendationData:
    rule_code: str
    title: str
    rationale: str
    est_saving_irr_month: Decimal | None
    confidence: str
    assumptions: dict = field(default_factory=dict)


@dataclass(frozen=True)
class RecoAssumptions:
    peak_share_threshold: Decimal = Decimal("0.25")   # share of kWh in peak band that triggers advice
    peak_shift_fraction: Decimal = Decimal("0.10")    # fraction of peak kWh assumed shiftable
    pf_penalty_removable_fraction: Decimal = Decimal("0.9")  # share of PF penalty a capacitor bank removes
    usage_spike_ratio: Decimal = Decimal("1.3")       # vs previous-bill daily average


def _to_month(amount: Decimal, billing_days: int) -> Decimal:
    return (amount * THIRTY / Decimal(billing_days)).quantize(Decimal(1))


def electricity_recommendations(lines: Sequence[LineData], billing_days: int,
                                reading_type: str | None, contract_demand_kw: Decimal | None,
                                max_demand_kw: Decimal | None,
                                prev_daily_kwh: Decimal | None = None,
                                total_kwh: Decimal | None = None,
                                a: RecoAssumptions = RecoAssumptions()) -> list[RecommendationData]:
    out: list[RecommendationData] = []
    by = {l.line_code: l for l in lines}

    pf = by.get("PF_ADJ")
    if pf and pf.amount_irr and pf.amount_irr > 0:  # positive = penalty
        saving = _to_month(pf.amount_irr * a.pf_penalty_removable_fraction, billing_days)
        out.append(RecommendationData(
            "PF_PENALTY", "جریمه‌ی ضریب توان در قبض",
            "قبض شامل جریمه‌ی ضریب توان است. نصب یا اصلاح خازن/جبران‌ساز می‌تواند بخش عمده‌ی آن را حذف کند.",
            saving, "medium",
            {"penalty_irr_in_bill": str(pf.amount_irr), "removable_fraction": str(a.pf_penalty_removable_fraction),
             "billing_days": billing_days}))

    if contract_demand_kw and max_demand_kw and max_demand_kw > contract_demand_kw:
        out.append(RecommendationData(
            "DEMAND_OVER_CONTRACT", "دیماند بیش از قدرت قراردادی",
            f"دیماند ثبت‌شده ({max_demand_kw} kW) از قدرت قراردادی ({contract_demand_kw} kW) بیشتر است. "
            "بررسی peak shaving یا بازنگری قرارداد لازم است.",
            None, "medium", {"max_demand_kw": str(max_demand_kw), "contract_demand_kw": str(contract_demand_kw)}))

    peak, low = by.get("ENERGY_PEAK"), by.get("ENERGY_LOW")
    if peak and low and peak.quantity and peak.unit_price_irr and low.unit_price_irr:
        total = sum((l.quantity or Decimal(0) for l in lines if l.line_code.startswith("ENERGY_")), Decimal(0))
        if total > 0 and peak.quantity / total > a.peak_share_threshold and peak.unit_price_irr > low.unit_price_irr:
            saving = _to_month(a.peak_shift_fraction * peak.quantity * (peak.unit_price_irr - low.unit_price_irr),
                               billing_days)
            out.append(RecommendationData(
                "PEAK_SHARE_HIGH", "سهم بالای مصرف در ساعات پیک",
                "با جابجایی بخشی از بار پیک به ساعات کم‌باری می‌توان هزینه را کاهش داد.",
                saving, "low",
                {"peak_share": str((peak.quantity / total).quantize(Decimal('0.001'))),
                 "shift_fraction_assumed": str(a.peak_shift_fraction),
                 "peak_price_irr_kwh": str(peak.unit_price_irr), "low_price_irr_kwh": str(low.unit_price_irr)}))

    if reading_type == "estimated":
        out.append(RecommendationData(
            "ESTIMATED_READING", "قرائت تخمینی",
            "مصرف این دوره بر اساس تخمین محاسبه شده است. قرائت واقعی را پیگیری کنید تا اختلاف در دوره‌ی بعد جبران نشود.",
            None, "high", {}))

    if prev_daily_kwh and total_kwh and prev_daily_kwh > 0:
        ratio = (total_kwh / Decimal(billing_days)) / prev_daily_kwh
        if ratio > a.usage_spike_ratio:
            out.append(RecommendationData(
                "USAGE_SPIKE", "جهش مصرف نسبت به قبض قبل",
                "میانگین مصرف روزانه نسبت به قبض قبلی جهش دارد. علت (تولید بیشتر، نشتی، خطای کنتور) بررسی شود.",
                None, "medium", {"ratio": str(ratio.quantize(Decimal('0.01'))), "threshold": str(a.usage_spike_ratio)}))
    return out
