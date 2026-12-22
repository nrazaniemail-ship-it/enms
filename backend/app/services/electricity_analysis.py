"""Multi-period electricity bill analysis (the 'assessment' layer on top of single-bill validation).

Design lessons from five real consecutive bills:
  * bill cost/kWh is NOT comparable across months (market purchases are paid off-bill; rates change);
  * TOU band hours change by season, so peak share must only be compared within the same season;
  * a single demand exceedance can cost more than all TOU optimisation: demand control comes first;
  * regulatory rate changes (fuel rate, tariffs) dominate bill-to-bill variance: separate them from behaviour;
  * payments vs arrears must be reconciled across periods.
All impacts are IRR per month unless stated, with explicit assumptions.
"""
from dataclasses import dataclass
from decimal import Decimal as D
from statistics import mean, pstdev

from app.services.electricity import BANDS, Z, ElectricityBill, overpayment_pattern, revisions


def _k(b): return dict(zip(BANDS, (b.kwh_peak, b.kwh_mid, b.kwh_low)))
def _t(b): return dict(zip(BANDS, (b.tariff_peak, b.tariff_mid, b.tariff_low)))
def _el(b): return dict(zip(BANDS, b.eligible)) if b.eligible is not None else _k(b)


@dataclass(frozen=True)
class AnalysisAssumptions:
    alert_fraction_of_allowed: D = D("0.97")   # demand alarm level
    season_share_jump: D = D("0.08")           # abs change in peak share that signals a band-schedule change
    fuel_jump_ratio: D = D("2")
    unit_cost_cv_alert: D = D("0.15")
    shift_fraction: D = D("0.10")


def cost_breakdown(b: ElectricityBill) -> list[dict]:
    c = b.components_irr
    items = [("DIFF", "مابه‌التفاوت اجرای مقررات", b.diff_total),
             ("FUEL", "هزینه سوخت نیروگاهی", c.get("fuel", Z)),
             ("JAHESH", "ماده ۱۶ جهش تولید", c.get("jahesh_art16", Z)),
             ("EXCEED", "تجاوز از قدرت", c.get("exceed", Z)),
             ("SUPPLIED", "انرژی تأمین‌شده", c.get("supplied_energy", Z)),
             ("OTHER", "آبونمان، بستانکاری و تعدیل", c.get("standing", Z) + c.get("market_credit", Z) + b.adj_pre_irr),
             ("VAT", "مالیات", b.vat_irr), ("LEVY", "عوارض برق", b.levy_irr)]
    return [{"code": k, "label": l, "amount": a, "share": a / b.current_bill_irr} for k, l, a in items]


def diff_variance(p: ElectricityBill, c: ElectricityBill) -> dict:
    """Split the change of the settlement line into volume, TOU-mix and market-price effects.
    diff = N x (Tbar - m) so  d(diff) = dN x (Tbar_p - m_p) + N_c x dTbar - N_c x dm  (exact);
    'other' is the free-board term. NOTE: a 'mix' effect that coincides with a season change is a band-schedule
    effect, not plant behaviour."""
    def st(b):
        e, t = _el(b), _t(b)
        n = sum(e.values(), Z)
        return n, sum((e[x] * t[x] for x in BANDS), Z) / n, b.avg_market_price
    np_, tp, mp = st(p)
    nc, tc, mc = st(c)
    volume, mix, market = (nc - np_) * (tp - mp), nc * (tc - tp), -nc * (mc - mp)
    actual = c.diff_total - p.diff_total
    return {"from": p.label, "to": c.label, "volume": volume, "mix": mix, "market": market,
            "other": actual - volume - mix - market, "actual": actual,
            "season_changed": p.season != c.season,
            "bill_delta": c.current_bill_irr - p.current_bill_irr,
            "fuel": c.components_irr.get("fuel", Z) - p.components_irr.get("fuel", Z),
            "jahesh": c.components_irr.get("jahesh_art16", Z) - p.components_irr.get("jahesh_art16", Z),
            "exceed": c.components_irr.get("exceed", Z) - p.components_irr.get("exceed", Z)}


def analyze_series(series: list[ElectricityBill], a: AnalysisAssumptions = AnalysisAssumptions()) -> dict:
    labels = [b.label for b in series]
    unit = [b.current_bill_irr / b.kwh_total for b in series]
    share = {x: [_k(b)[x] / b.kwh_total for b in series] for x in BANDS}
    change = [False] + [abs(share["peak"][i] - share["peak"][i - 1]) > a.season_share_jump and
                        series[i].season != series[i - 1].season for i in range(1, len(series))]
    demand = {"max": [b.max_demand_kw for b in series], "allowed": [b.allowed_kw for b in series],
              "headroom": [1 - b.max_demand_kw / b.allowed_kw for b in series],
              "load_factor": [b.kwh_total / (b.max_demand_kw * b.days * 24) for b in series]}
    last = series[-1]
    f: list[dict] = []

    # 1) demand exceedance
    ex = [b for b in series if b.components_irr.get("exceed", Z) > 0]
    if ex:
        tot = sum((b.components_irr["exceed"] for b in ex), Z)
        rate = tot / sum((b.exceed_kw for b in ex), Z)
        f.append({"code": "DEMAND_EXCEEDED", "severity": "high", "impact_irr": tot,
                  "title": "تجاوز از قدرت قراردادی",
                  "detail": f"{len(ex)} دوره تجاوز داشته؛ نرخ ضمنی حدود {int(rate):,} ریال بر kW تجاوز. هشدار در "
                            f"{int(a.alert_fraction_of_allowed * 100)}٪ قدرت مجاز و قطع بار انتخابی مقدم بر هر بهینه‌سازی دیگری است.",
                  "basis": "مجموع مبلغ تجاوز در دوره‌های دارای تجاوز؛ نرخ = مبلغ تقسیم بر kW تجاوز"})
    else:
        hr = demand["headroom"][-1]
        if hr < D("0.10"):
            f.append({"code": "DEMAND_HEADROOM_LOW", "severity": "medium", "impact_irr": None,
                      "title": "حاشیه‌ی دیماند کم است",
                      "detail": f"حاشیه {float(hr)*100:.1f}٪؛ هشدار لحظه‌ای فعال کنید.", "basis": ""})

    # 2) regulatory fuel-rate jump
    for i in range(1, len(series)):
        p, c = series[i - 1], series[i]
        if p.fuel_rate > 0 and c.fuel_rate / p.fuel_rate >= a.fuel_jump_ratio:
            f.append({"code": "FUEL_RATE_JUMP", "severity": "high", "impact_irr": (c.fuel_rate - p.fuel_rate) * c.kwh_total,
                      "title": "جهش نرخ سوخت نیروگاهی (مقرراتی)",
                      "detail": f"نرخ از {float(p.fuel_rate):,.2f} به {float(c.fuel_rate):,.2f} ریال بر kWh رسیده. "
                                "پیام قبض را برای تغییرات بعدی تعرفه بخوانید و بودجه و پیش‌بینی را بازنگری کنید.",
                      "basis": "اختلاف نرخ × مصرف همان دوره"})

    # 3) article-16 sourcing
    avoided = [(b.label, b.jahesh_kwh * b.jahesh_rate) for b in series if b.components_irr.get("jahesh_art16", Z) == 0 and b.jahesh_purchase_kwh > 0]
    if last.components_irr.get("jahesh_art16", Z) > 0 and avoided:
        f.append({"code": "JAHESH_SOURCING", "severity": "medium", "impact_irr": last.components_irr["jahesh_art16"],
                  "title": "ماده ۱۶ جهش تولید: خرید جهش تولید در برخی دوره‌ها مبلغ را صفر کرده",
                  "detail": f"در {len(avoided)} دوره با خرید جهش تولید، مبلغ ماده ۱۶ صفر شد (اجتناب‌شده حدود {int(sum(v for _, v in avoided)):,} ریال)؛ "
                            "در دوره‌ی آخر پرداخت می‌شود. هزینه‌ی خرید روی قبض نیست؛ اقتصاد خالص را با صورتحساب خرید بسنجید.",
                  "basis": "کل مبلغ ماده ۱۶ در آخرین دوره"})

    # 4) arrears vs payments
    hist = [(b.label, b.current_bill_irr, b.paid_irr) for b in series if b.paid_irr is not None]
    r = overpayment_pattern(hist, last.arrears_irr, tol_irr=D(2000), min_periods=3)
    if r:
        f.append({"code": "UNRECONCILED_ARREARS", "severity": "high", "impact_irr": r.est_saving_irr_month,
                  "title": "پرداخت‌ها با معوقات تطبیق ندارد", "detail": r.rationale, "basis": "سقف: همه‌ی پرداخت‌های تکراری باشند (تأییدنشده)"})

    # 5) TOU: seasonal band schedule + peak shift value (within season)
    if any(change):
        i = change.index(True)
        f.append({"code": "TOU_SEASON_SCHEDULE", "severity": "info", "impact_irr": None,
                  "title": "ساعات پیک فصلی است",
                  "detail": f"سهم پیک از {float(share['peak'][i-1])*100:.1f}٪ به {float(share['peak'][i])*100:.1f}٪ رسیده، همزمان با تغییر فصل؛ "
                            "این رفتار کارخانه نیست. سهم پیک را فقط با همان فصل مقایسه کنید.", "basis": ""})
    spread = last.tariff_peak - last.tariff_low
    f.append({"code": "PEAK_SHIFT", "severity": "low", "impact_irr": a.shift_fraction * last.kwh_peak * spread * 30 / last.days,
              "title": "جابجایی ۱۰٪ پیک به کم‌باری (با ساعات پیک فصل جاری)",
              "detail": "امکان‌پذیری فرایندی و قرارداد دوجانبه را بررسی کنید.", "basis": "۱۰٪ پیک × (تعرفه پیک − کم‌باری)، بدون مالیات"})

    # 6) comparability of unit cost
    cv = D(pstdev([float(x) for x in unit]) / mean([float(x) for x in unit])).quantize(D("0.001"))
    if cv > a.unit_cost_cv_alert:
        f.append({"code": "UNIT_COST_NOT_COMPARABLE", "severity": "info", "impact_irr": None,
                  "title": "هزینه‌ی هر kWh روی قبض قابل‌مقایسه نیست",
                  "detail": f"ضریب تغییرات {float(cv):.2f}. خریدهای دوجانبه، بورس و جهش تولید روی این قبض نیست؛ برای هزینه‌ی واقعی "
                            "صورتحساب خرید را اضافه کنید.", "basis": ""})

    # 7) post-tax adjustment
    if last.adj_post_irr != 0:
        rev = revisions(series[-2], last) if len(series) > 1 and series[-2].history and last.history else None
        why = ("برابر مجموع بازنگری مبلغ دوره‌های قبل در سابقه‌ی چاپ‌شده است (نرخ‌های قطعی). پرداخت‌های قبلی را با مبالغ بازنگری‌شده تطبیق دهید."
               if rev is not None and abs(rev - last.adj_post_irr) <= 5 else "علت را با شرکت برق تطبیق دهید.")
        f.append({"code": "ADJUSTMENT_POST_TAX", "severity": "info", "impact_irr": last.adj_post_irr,
                  "title": "تعدیل پس از مالیات در آخرین قبض", "detail": why, "basis": "سابقه‌ی چاپ‌شده‌ی دوره‌ها"})

    # 8) purchase accuracy: shortfall is supplied dearly, surplus is credited cheaply
    sf = [b for b in series if b.supplied_kwh > 0 and b.components_irr.get("supplied_energy", Z) > 0]
    su = [b for b in series if b.surplus_kwh and b.components_irr.get("market_credit", Z) < 0]
    if sf and su:
        sp = sum((b.components_irr["supplied_energy"] / b.supplied_kwh for b in sf), Z) / len(sf)
        cp = sum((-b.components_irr["market_credit"] / b.surplus_kwh for b in su), Z) / len(su)
        cost = sum((b.components_irr["supplied_energy"] for b in sf), Z) / len(series)
        f.append({"code": "CONTRACT_BALANCE_ASYMMETRY", "severity": "medium", "impact_irr": cost,
                  "title": "عدم تقارن کسری و مازاد خرید انرژی",
                  "detail": f"هر kWh کسری حدود {float(sp / cp):.1f} برابر نرخ بازگشت هر kWh مازاد هزینه دارد "
                            f"({int(sp):,} در برابر {int(cp):,} ریال). پیش‌بینی مصرف را با داده‌ی تولید بهتر و حاشیه‌ی خرید را حساب‌شده کنید.",
                  "basis": "میانگین ماهانه‌ی هزینه‌ی انرژی تأمین‌شده توسط شرکت برق"})

    f.sort(key=lambda x: -(abs(x["impact_irr"]) if x["impact_irr"] is not None else -1))
    return {"labels": labels, "unit_cost": unit, "kwh": [b.kwh_total for b in series],
            "season": [b.season for b in series], "share": share, "schedule_change": change, "demand": demand,
            "pf": [b.power_factor for b in series],
            "breakdown": [cost_breakdown(b) for b in series],
            "variance": [diff_variance(series[i - 1], series[i]) for i in range(1, len(series))],
            "findings": f}
