"""Natural-gas bill rules (Iranian industrial gas bill layout, as seen on sample bills).

Units: consumption in m3 (meter units, reference conditions NOT printed on the bill: store them
as a plant parameter before converting to GJ); money in IRR (Rial). Rates are assumptions taken
from three sample bills and MUST be verified against the current official tariff/regulation.
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal as D

from app.services.recommendations import RecommendationData
from app.services.validation import RuleResult, _close

ZERO = D(0)


@dataclass(frozen=True)
class GasRates:
    levy_rate: D = D("0.10")          # عوارض گازرسانی as share of gas price (observed 10.0%)
    vat_gas_rate: D = D("0.15")       # VAT on gas price (observed 15.0%; verify)
    vat_transport_rate: D = D("0.10")  # VAT on transmission & distribution (observed 10.0%)
    abs_irr: D = D("5")               # bills round to whole Rial in components
    total_tol_irr: D = D("1000")      # totals are rounded to thousand Rial (کسر/مانده هزار ریال)
    price_change_threshold: D = D("0.03")
    capacity_assumed_per_day: bool = True  # ظرفیت unit not printed: ASSUMED m3/day, confirm with contract


@dataclass(frozen=True)
class GasBill:
    period_start: date            # previous reading date
    period_end: date              # current reading date
    reading_prev: int
    reading_curr: int
    consumption_m3: int
    gas_price_irr: D              # بهای گاز مصرفی
    levy_irr: D                   # عوارض گازرسانی
    vat_gas_irr: D                # مالیات بر ارزش افزوده (on gas)
    transport_irr: D              # هزینه انتقال و توزیع
    vat_transport_irr: D          # مالیات بر ارزش افزوده انتقال و توزیع
    total_irr: D                  # مبلغ قابل پرداخت
    past_debt_irr: D = ZERO       # بدهی گذشته
    debit_irr: D = ZERO           # بدهکاری (بستانکاری negative)
    capacity: D | None = None     # ظرفیت

    @property
    def days(self) -> int:
        return (self.period_end - self.period_start).days

    @property
    def gas_price_per_m3(self) -> D:
        return self.gas_price_irr / D(self.consumption_m3)

    @property
    def transport_per_m3(self) -> D:
        return self.transport_irr / D(self.consumption_m3)


def validate_gas_bill(b: GasBill, r: GasRates = GasRates()) -> list[RuleResult]:
    def rate(code, part, base, rt):
        e = base * rt
        return RuleResult(code, _close(part, e, D("0"), r.abs_irr), e, part, r.abs_irr, "warn")

    delta = D(b.reading_curr - b.reading_prev)
    components = (b.gas_price_irr + b.levy_irr + b.vat_gas_irr + b.transport_irr + b.vat_transport_irr
                  + b.past_debt_irr + b.debit_irr)
    return [
        RuleResult("READING_DIFF_EQ_M3", delta >= 0 and delta == D(b.consumption_m3), delta,
                   D(b.consumption_m3), ZERO, "block"),
        rate("LEVY_RATE", b.levy_irr, b.gas_price_irr, r.levy_rate),
        rate("VAT_GAS_RATE", b.vat_gas_irr, b.gas_price_irr, r.vat_gas_rate),
        rate("VAT_TRANSPORT_RATE", b.vat_transport_irr, b.transport_irr, r.vat_transport_rate),
        RuleResult("TOTAL_RECONCILES", abs(components - b.total_irr) <= r.total_tol_irr, components,
                   b.total_irr, r.total_tol_irr, "block"),
        RuleResult("PERIOD_DAYS_SANE", 5 <= b.days <= 70, D(5), D(b.days), D(70), "warn"),
    ]


def validate_continuity(prev: GasBill, cur: GasBill) -> list[RuleResult]:
    """Consecutive bills must chain: reading and date continuity (a gap = a missing bill)."""
    return [
        RuleResult("READING_CONTINUITY", prev.reading_curr == cur.reading_prev, D(prev.reading_curr),
                   D(cur.reading_prev), ZERO, "block"),
        RuleResult("PERIOD_CONTINUITY", prev.period_end == cur.period_start, D(prev.period_end.toordinal()),
                   D(cur.period_start.toordinal()), ZERO, "warn"),
    ]


def gas_recommendations(cur: GasBill, prev: GasBill | None = None, r: GasRates = GasRates()
                        ) -> list[RecommendationData]:
    out: list[RecommendationData] = []
    daily = D(cur.consumption_m3) / D(cur.days)
    if prev:
        old, new = prev.gas_price_per_m3, cur.gas_price_per_m3
        if old > 0 and (new - old) / old > r.price_change_threshold:
            monthly_m3 = D(cur.consumption_m3) * D(30) / D(cur.days)
            exposure = ((new - old) + (cur.transport_per_m3 - prev.transport_per_m3)) * monthly_m3
            out.append(RecommendationData(
                "GAS_PRICE_INCREASE", "افزایش نرخ گاز نسبت به قبض قبل",
                "نرخ بهای گاز و هزینه انتقال و توزیع نسبت به قبض قبلی بالا رفته است. اثر ماهانه را در بودجه و "
                "مدل هزینه به‌روز کنید و با تعرفه‌ی رسمی تطبیق دهید.",
                exposure.quantize(D(1)), "medium",
                {"price_prev_irr_m3": str(old.quantize(D("0.01"))), "price_cur_irr_m3": str(new.quantize(D("0.01"))),
                 "basis": "difference (gas + transport, before VAT/levy) x consumption scaled to 30 days"}))
    if cur.capacity and daily > cur.capacity:
        out.append(RecommendationData(
            "CAPACITY_EXCEEDED", "میانگین مصرف روزانه بالاتر از ظرفیت قراردادی",
            "میانگین روزانه از ظرفیت چاپ‌شده بیشتر است. واحد ظرفیت روی قبض نیست (فرض: m3/day)؛ شرایط قرارداد "
            "و ریسک جریمه یا محدودیت را بررسی کنید.",
            None, "low", {"avg_daily_m3": str(daily.quantize(D(1))), "capacity": str(cur.capacity),
                          "unit_assumed": "m3/day"}))
    if cur.past_debt_irr > 0:
        out.append(RecommendationData(
            "UNPAID_BALANCE", "بدهی گذشته در قبض",
            "قبض بدهی پرداخت‌نشده دارد و روی قبض هشدار قطع گاز در صورت تأخیر چاپ شده است. تسویه را پیگیری کنید.",
            None, "high", {"past_debt_irr": str(cur.past_debt_irr)}))
    return out
