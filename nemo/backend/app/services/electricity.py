"""Industrial electricity bill (Iranian regional-company layout with 'ma-be-tafavot' settlement).

Units: energy kWh, reactive kVArh, demand kW, money IRR. Structure verified on five real bills;
rates are bill parameters (tariff, market price, fuel rate) and change over time: never hard-code them.
NOTE: bilateral/exchange/production-leap energy purchase prices are NOT on this bill, so bill cost per kWh
is not the full electricity cost.

settlement per band  = eligible_kWh x (tariff - avg_market_price) + free_board_kWh x free_board_rate
period_price         = sum(settlement) + fuel + article-16 + demand-exceed + supplied-energy + standing + credit
current_bill         = period_price + price_adjustment + VAT(10% of that) + levy
payable              = current_bill + arrears + post_tax_adjustment + debit - thousand-Rial rounding
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal as D
from math import sqrt

from app.services.recommendations import RecommendationData
from app.services.validation import RuleResult, _close

Z = D(0)
BANDS = ("peak", "mid", "low")


@dataclass(frozen=True)
class ElectricityBill:
    period_start: date
    period_end: date
    kwh_peak: D
    kwh_mid: D
    kwh_low: D
    kwh_total: D
    kvarh: D
    power_factor: D
    contract_kw: D
    allowed_kw: D
    max_demand_kw: D
    tariff_peak: D            # IRR/kWh (regulated TOU tariff)
    tariff_mid: D
    tariff_low: D
    avg_market_price: D       # IRR/kWh, متوسط نرخ بازار
    diff_peak_irr: D          # مابه‌التفاوت اجرای مقررات by band
    diff_mid_irr: D
    diff_low_irr: D
    components_irr: dict      # signed lines of 'بهای برق دوره': standing, market_credit, fuel, jahesh_art16, supplied_energy, exceed
    period_price_irr: D       # بهای برق دوره
    vat_irr: D
    levy_irr: D               # عوارض برق
    current_bill_irr: D       # بهای صورتحساب دوره جاری
    arrears_irr: D            # معوقات
    debit_irr: D              # بدهکاری/بستانکاری
    rounding_irr: D           # کسر هزار ریال
    total_irr: D
    jahesh_kwh: D = Z         # consumption subject to article 16
    jahesh_rate: D = Z
    # --- fields added after analysing five real bills (all optional, default = absent) ---
    eligible: tuple | None = None            # (peak, mid, low) kWh subject to settlement; None = full band kWh
    free_board_kwh: tuple = (Z, Z, Z)        # (peak, mid, low) kWh bought on the free board
    free_board_rate: D = Z                   # IRR/kWh differential applied to free-board kWh
    jahesh_purchase_kwh: D = Z               # energy bought under the production-leap law (offsets article-16 charge)
    exceed_kw: D = Z                         # kW above contract demand
    adj_pre_irr: D = Z                       # price adjustment added before VAT
    adj_post_irr: D = Z                      # adjustment applied after tax (e.g. credits)
    fuel_rate: D = Z                         # IRR/kWh power-plant fuel cost rate
    max_demand_at: str = ""
    season: str = ""                         # TOU band schedule label (warm/cool): bands change seasonally
    label: str = ""
    paid_irr: D | None = None
    bilateral_kwh: D | None = None           # purchases outside this bill (their price is NOT on the bill)
    bourse_kwh: D | None = None
    supplied_kwh: D = Z                      # shortfall supplied by the regional company at max-market x1.3
    surplus_kwh: D | None = None             # bought but not consumed (credited cheaply)
    history: tuple = ()                      # ((period_label, amount_irr as printed on THIS bill), ...)

    @property
    def days(self) -> int:
        return (self.period_end - self.period_start).days

    @property
    def diff_total(self) -> D:
        return self.diff_peak_irr + self.diff_mid_irr + self.diff_low_irr


def validate_electricity_bill(b: ElectricityBill) -> list[RuleResult]:
    out = []
    s = b.kwh_peak + b.kwh_mid + b.kwh_low
    out.append(RuleResult("TOU_SUM_EQ_TOTAL", s == b.kwh_total, b.kwh_total, s, Z, "block"))
    pf = 1 / D(sqrt(1 + float(b.kvarh / b.kwh_total) ** 2))
    out.append(RuleResult("PF_FROM_KVARH", abs(pf - b.power_factor) <= D("0.0002"), pf, b.power_factor, D("0.0002"), "warn"))
    elig = b.eligible if b.eligible is not None else (b.kwh_peak, b.kwh_mid, b.kwh_low)
    for code, el, fb, tariff, diff in zip(("PEAK", "MID", "LOW"), elig, b.free_board_kwh,
                                          (b.tariff_peak, b.tariff_mid, b.tariff_low),
                                          (b.diff_peak_irr, b.diff_mid_irr, b.diff_low_irr)):
        e = el * (tariff - b.avg_market_price) + fb * b.free_board_rate
        out.append(RuleResult(f"DIFF_EQ_TARIFF_MINUS_MARKET:{code}", _close(e, diff, D("0.00001"), D("1")), e, diff, D("0.00001"), "warn"))
    parts = b.diff_total + sum(b.components_irr.values(), Z)
    out.append(RuleResult("PERIOD_PRICE_SUM", _close(parts, b.period_price_irr, D(0), D("5")), parts, b.period_price_irr, D("5"), "block"))
    base = b.period_price_irr + b.adj_pre_irr
    out.append(RuleResult("VAT_10_PCT", _close(b.vat_irr, base * D("0.10"), D(0), D("2")), base * D("0.10"), b.vat_irr, D("2"), "warn"))
    cur = base + b.vat_irr + b.levy_irr
    out.append(RuleResult("CURRENT_BILL_SUM", _close(cur, b.current_bill_irr, D(0), D("5")), cur, b.current_bill_irr, D("5"), "block"))
    tot = b.current_bill_irr + b.arrears_irr + b.adj_post_irr + b.debit_irr - b.rounding_irr
    out.append(RuleResult("TOTAL_RECONCILES", abs(tot - b.total_irr) <= D(1000), tot, b.total_irr, D(1000), "block"))
    out.append(RuleResult("DEMAND_WITHIN_ALLOWED", b.max_demand_kw <= b.allowed_kw, b.allowed_kw, b.max_demand_kw, Z, "warn"))
    has_pen = b.components_irr.get("exceed", Z) > 0
    out.append(RuleResult("EXCEED_PENALTY_CONSISTENT", has_pen == (b.max_demand_kw > b.allowed_kw), D(has_pen), D(b.max_demand_kw > b.allowed_kw), Z, "warn"))
    if b.surplus_kwh is not None:
        purchased = (b.bilateral_kwh or Z) + (b.bourse_kwh or Z) + b.jahesh_purchase_kwh + sum(b.free_board_kwh, Z)
        exp = max(Z, purchased + b.supplied_kwh - b.kwh_total)
        out.append(RuleResult("ENERGY_BALANCE", abs(exp - b.surplus_kwh) <= 1, exp, b.surplus_kwh, D(1), "warn"))
    if b.jahesh_kwh:
        e = b.jahesh_kwh * b.jahesh_rate
        amt = b.components_irr.get("jahesh_art16", Z)
        ok = _close(e, amt, D("0.00001"), D(5)) or (amt == 0 and b.jahesh_purchase_kwh > 0)
        out.append(RuleResult("JAHESH_QTY_X_RATE", ok, e, amt, D("0.00001"), "warn"))
    return out


@dataclass(frozen=True)
class ElecAssumptions:
    shift_fraction: D = D("0.10")      # share of peak kWh assumed movable to the low band
    demand_headroom_alert: D = D("0.10")


def electricity_bill_recommendations(b: ElectricityBill, a: ElecAssumptions = ElecAssumptions()
                                     ) -> list[RecommendationData]:
    out: list[RecommendationData] = []
    month = D(30) / D(b.days)
    spread = b.tariff_peak - b.tariff_low
    if spread > 0 and b.kwh_peak > 0:
        sav = (a.shift_fraction * b.kwh_peak * spread * month).quantize(D(1))
        out.append(RecommendationData(
            "PEAK_SHIFT", "جابجایی بخشی از مصرف پیک به کم‌باری",
            "هر کیلووات‌ساعت جابجاشده از پیک به کم‌باری، اختلاف نرخ تعرفه را کم می‌کند. امکان‌پذیری فرایندی (زمان‌بندی ذوب، "
            "توقف‌ها) و شرایط قرارداد دوجانبه باید بررسی شود. ساعات پیک فصلی است؛ سهم پیک را فقط با همان فصل مقایسه کنید.",
            sav, "low", {"shift_fraction_assumed": str(a.shift_fraction), "kwh_peak": str(b.kwh_peak),
                         "spread_irr_per_kwh": str(spread), "excl_vat": True, "season": b.season,
                         "caveat": "bilateral contract price structure not on this bill"}))
    headroom = 1 - b.max_demand_kw / b.allowed_kw
    if headroom < a.demand_headroom_alert:
        out.append(RecommendationData(
            "DEMAND_HEADROOM_LOW", "حاشیه‌ی دیماند کم است",
            f"حداکثر دیماند {b.max_demand_kw} kW از {b.allowed_kw} kW مجاز؛ حاشیه حدود {(headroom*100):.1f}٪. "
            "هشدار لحظه‌ای دیماند (مثلاً در ۹۷٪) ریسک تجاوز از قدرت را کم می‌کند.",
            None, "medium", {"headroom_pct": str((headroom * 100).quantize(D("0.1"))),
                             "threshold_pct": str(a.demand_headroom_alert * 100)}))
    j = b.components_irr.get("jahesh_art16", Z)
    if j > 0 and b.jahesh_kwh > 0:
        out.append(RecommendationData(
            "JAHESH_SURCHARGE_REVIEW", "مابه‌التفاوت ماده ۱۶ جهش تولید: سهم هزینه بسیار بیشتر از سهم انرژی",
            f"این بخش {(b.jahesh_kwh / b.kwh_total * 100):.1f}٪ انرژی است ولی {(j / b.current_bill_irr * 100):.1f}٪ بهای صورتحساب جاری. "
            "علت مشمول شدن و امکان کاهش (مثلاً گواهی تولید/صرفه‌جویی که روی قبض صفر است) را با منبع رسمی بررسی کنید.",
            None, "low", {"jahesh_kwh": str(b.jahesh_kwh), "jahesh_irr": str(j), "rate_irr_per_kwh": str(b.jahesh_rate)}))
    return out


def overpayment_pattern(history: list[tuple[str, D, D]], arrears_irr: D, tol_irr: D = D(1000),
                        min_periods: int = 3) -> RecommendationData | None:
    """history = [(period, period_amount, paid_amount)]. If each recent payment exceeds the period amount
    by ~ the arrears that still shows as unpaid, arrears may be paid repeatedly but not applied."""
    hits = [p for p, amt, paid in history if abs((paid - amt) - arrears_irr) <= tol_irr]
    if len(hits) < min_periods:
        return None
    return RecommendationData(
        "UNRECONCILED_ARREARS", "پرداخت‌ها با معوقات نمایش‌داده‌شده تطبیق ندارد",
        f"در {len(hits)} دوره پرداخت دقیقاً به‌اندازه‌ی «مبلغ دوره + معوقات» بوده، اما همان معوقات هنوز بدهی نمایش داده می‌شود. "
        "حساب پرداخت‌ها را با شرکت برق تطبیق دهید.",
        arrears_irr * len(hits), "low",
        {"periods": hits, "arrears_irr": str(arrears_irr), "note": "upper bound if all were duplicate payments; unverified"})


def revisions(prev: ElectricityBill, cur: ElectricityBill) -> D:
    """Sum of amount changes to periods printed in both bills' payment history (retroactive revisions,
    e.g. when final rates are issued). The after-tax adjustment of the later bill equals this sum."""
    old = dict(prev.history)
    return sum((amt - old[per] for per, amt in cur.history if per in old), Z)


def validate_chain(prev: ElectricityBill, cur: ElectricityBill) -> list[RuleResult]:
    """Identities that link consecutive bills: continuity, rounding remainder carried as next debit,
    and adjustment == sum of revisions to earlier periods."""
    out = [RuleResult("PERIOD_CONTINUITY", prev.period_end == cur.period_start, D(prev.period_end.toordinal()),
                      D(cur.period_start.toordinal()), Z, "warn"),
           RuleResult("ROUNDING_CHAIN", cur.debit_irr == prev.rounding_irr, prev.rounding_irr, cur.debit_irr, Z, "warn")]
    if prev.history and cur.history:
        rev = revisions(prev, cur)
        out.append(RuleResult("ADJUSTMENT_EQ_REVISIONS", abs(cur.adj_post_irr - rev) <= 5, rev, cur.adj_post_irr, D(5), "warn"))
    return out
