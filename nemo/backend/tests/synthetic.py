from dataclasses import replace
"""Synthetic bills with the SAME structure/rules as real Iranian industrial gas and electricity bills,
but invented quantities. Safe for a public repository. Amounts are derived so all validation rules hold."""
from datetime import date
from decimal import Decimal as D, ROUND_HALF_UP
from math import sqrt

from app.services.electricity import ElectricityBill
from app.services.gas import GasBill
from app.services.jalali import jalali_to_date


def r(x) -> D:
    return D(x).quantize(D(1), ROUND_HALF_UP)


def gas_bill(start: str, end: str, reading_prev: int, m3: int, price: D, t_price: D, past=0, debit=0,
             total_delta=0, capacity=45000) -> GasBill:
    G = r(D(m3) * price); A = r(G * D("0.10")); V = r(G * D("0.15"))
    T = r(D(m3) * t_price); VT = r(T * D("0.10"))
    comp = G + A + V + T + VT + D(past) + D(debit)
    total = (comp // 1000) * 1000 + D(total_delta)
    return GasBill(period_start=jalali_to_date(start), period_end=jalali_to_date(end), reading_prev=reading_prev,
                   reading_curr=reading_prev + m3, consumption_m3=m3, gas_price_irr=G, levy_irr=A, vat_gas_irr=V,
                   transport_irr=T, vat_transport_irr=VT, total_irr=total, past_debt_irr=D(past),
                   debit_irr=D(debit), capacity=D(capacity))


def gas_series() -> list[GasBill]:
    b1 = gas_bill("05/07/01", "05/07/16", 50_000_000, 612_340, D(17_000), D(2_300), total_delta=15_000)  # misread demo
    b2 = gas_bill("05/07/16", "05/08/01", b1.reading_curr, 705_118, D(17_010), D(2_300), debit=1_250_000)
    b3 = gas_bill("05/08/01", "05/08/16", b2.reading_curr, 689_902, D(18_030), D(2_438), past=1_900_000_000)
    return [b1, b2, b3]


def electricity_bill(kwh=(702_300, 1_684_200, 1_013_500), kvarh=1_150_000, max_demand="9420.5",
                     arrears=8_000_000_000) -> ElectricityBill:
    peak, mid, low = (D(x) for x in kwh)
    total = peak + mid + low
    tariffs = (D(46720), D(23360), D(11680)); market = D("5076.56")
    diffs = [r(q * (t - market)) for q, t in zip((peak, mid, low), tariffs)]
    jk = D(120_000)
    comps = {"standing": D(148_573), "market_credit": D(-110_000_000), "fuel": r(total * D("1351.82")),
             "jahesh_art16": r(jk * D(95_557)), "supplied_energy": D(4_100_000)}
    period = sum(diffs, D(0)) + sum(comps.values(), D(0))
    vat = r(period * D("0.10")); levy = r(period * D("0.1435")); cur = period + vat + levy
    subtotal = cur + D(arrears) + D(120)
    tot = (subtotal // 1000) * 1000
    pf = D(1 / sqrt(1 + (kvarh / float(total)) ** 2)).quantize(D("0.00000001"))
    return ElectricityBill(
        period_start=jalali_to_date("1405/07/01"), period_end=jalali_to_date("1405/08/01"),
        kwh_peak=peak, kwh_mid=mid, kwh_low=low, kwh_total=total, kvarh=D(kvarh), power_factor=pf,
        contract_kw=D(10000), allowed_kw=D(10000), max_demand_kw=D(max_demand),
        tariff_peak=tariffs[0], tariff_mid=tariffs[1], tariff_low=tariffs[2], avg_market_price=market,
        diff_peak_irr=diffs[0], diff_mid_irr=diffs[1], diff_low_irr=diffs[2], components_irr=comps,
        period_price_irr=period, vat_irr=vat, levy_irr=levy, current_bill_irr=cur, arrears_irr=D(arrears),
        debit_irr=D(120), rounding_irr=subtotal - tot, total_irr=tot, jahesh_kwh=jk, jahesh_rate=D(95_557))


def _period(label, start, end, season, kwh, kv_ratio, maxd, at, *, exceed_kw=0, exceed_rate=118_000_000, market="5100",
            fuel_rate="1351.82", j_subject=130_000, j_rate=62_000, purchase=0, free_board=(0, 0, 0), free_rate=14_420,
            bilateral=0, bourse=0, supplied_kwh=0, supplied_rate=9_300, surplus_rate=2_650, adj_pre=0, adj_post=0,
            levy_rate=3_550, arrears=8_000_000_000, debit=120, paid=True, allowed=6000) -> ElectricityBill:
    peak, mid, low = (D(x) for x in kwh)
    total = peak + mid + low
    tariffs = (D(46720), D(23360), D(11680)); mk = D(market)
    pur = (D(purchase) * D("0.25"), D(purchase) * D("0.50"), D(purchase) * D("0.25"))
    fb = tuple(D(x) for x in free_board)
    elig = tuple(q - p - f for q, p, f in zip((peak, mid, low), pur, fb))
    diffs = [r(e * (t - mk) + f * D(free_rate)) for e, t, f in zip(elig, tariffs, fb)]
    jirr = D(0) if purchase else r(D(j_subject) * D(j_rate))
    purchased = D(bilateral) + D(bourse) + D(purchase) + sum(fb)
    surplus = max(D(0), purchased + D(supplied_kwh) - total)
    credit = -r(surplus * D(surplus_rate)); supplied = r(D(supplied_kwh) * D(supplied_rate))
    comps = {"standing": D(148_573), "market_credit": credit, "fuel": r(total * D(fuel_rate)),
             "jahesh_art16": jirr, "supplied_energy": supplied, "exceed": r(D(exceed_kw) * D(exceed_rate))}
    period = sum(diffs, D(0)) + sum(comps.values(), D(0))
    base = period + D(adj_pre)
    vat = r(base * D("0.10")); levy = r(total * D(levy_rate)); cur = base + vat + levy
    subtotal = cur + D(arrears) + D(adj_post) + D(debit)
    tot = (subtotal // 1000) * 1000
    kvarh = total * D(str(kv_ratio))
    pf = D(1 / sqrt(1 + float(kvarh / total) ** 2)).quantize(D("0.00000001"))
    return ElectricityBill(
        period_start=jalali_to_date(start), period_end=jalali_to_date(end), kwh_peak=peak, kwh_mid=mid, kwh_low=low,
        kwh_total=total, kvarh=r(kvarh), power_factor=pf, contract_kw=D(allowed), allowed_kw=D(allowed),
        max_demand_kw=D(str(maxd)), tariff_peak=tariffs[0], tariff_mid=tariffs[1], tariff_low=tariffs[2],
        avg_market_price=mk, diff_peak_irr=diffs[0], diff_mid_irr=diffs[1], diff_low_irr=diffs[2],
        components_irr=comps, period_price_irr=period, vat_irr=vat, levy_irr=levy, current_bill_irr=cur,
        arrears_irr=D(arrears), debit_irr=D(debit), rounding_irr=subtotal - tot, total_irr=tot,
        jahesh_kwh=D(j_subject), jahesh_rate=D(j_rate), eligible=elig, free_board_kwh=fb,
        free_board_rate=D(free_rate), jahesh_purchase_kwh=D(purchase), exceed_kw=D(exceed_kw), adj_pre_irr=D(adj_pre),
        adj_post_irr=D(adj_post), fuel_rate=D(fuel_rate), max_demand_at=at, season=season, label=label,
        paid_irr=tot if paid else None, bilateral_kwh=D(bilateral), bourse_kwh=D(bourse),
        supplied_kwh=D(supplied_kwh), surplus_kwh=surplus)


REVISIONS = (D(-2_300_000_000), D(-800_000_000))  # later revision of the first two periods' printed amounts


def electricity_series() -> list[ElectricityBill]:
    """Five consecutive synthetic periods exhibiting the patterns seen on real bills (invented numbers):
    demand exceedance, over-purchase, article-16 purchases that zero the surcharge, shortfall supplied at a high
    price, a seasonal TOU schedule change with a fuel-rate jump, retroactive revisions and rounding carry-over."""
    specs = [
        dict(label="1405/04", start="1405/04/01", end="1405/05/01", season="warm", kwh=(660_000, 1_640_000, 900_000),
             kv_ratio=0.29, maxd=6110, at="18:10", exceed_kw=110, purchase=700_000, free_board=(9_000, 18_000, 9_000),
             bilateral=1_200_000, bourse=2_000_000, adj_pre=300_000_000, levy_rate=3_950),
        dict(label="1405/05", start="1405/05/01", end="1405/06/01", season="warm", kwh=(700_000, 1_700_000, 880_000),
             kv_ratio=0.30, maxd=5880, at="14:20", market="5090", j_subject=131_000, j_rate=65_500,
             purchase=1_500_000, bourse=2_000_000, levy_rate=3_540),
        dict(label="1405/06", start="1405/06/01", end="1405/07/01", season="warm", kwh=(740_000, 1_690_000, 860_000),
             kv_ratio=0.30, maxd=5430, at="21:05", market="4930", j_subject=130_500, j_rate=83_000,
             bilateral=3_150_000, supplied_kwh=140_000, levy_rate=3_520),
        dict(label="1405/07", start="1405/07/01", end="1405/08/01", season="warm", kwh=(690_000, 1_660_000, 950_000),
             kv_ratio=0.31, maxd=5690, at="09:40", j_subject=129_000, j_rate=96_000, bilateral=3_250_000,
             bourse=80_000, levy_rate=3_510),
        dict(label="1405/08", start="1405/08/01", end="1405/09/01", season="cool", kwh=(255_000, 1_660_000, 1_185_000),
             kv_ratio=0.305, maxd=5560, at="03:50", market="7560", fuel_rate="7000", j_subject=122_000, j_rate=103_000,
             bourse=3_180_000, adj_post=int(sum(REVISIONS)), levy_rate=3_680, paid=False),
    ]
    bills: list[ElectricityBill] = []
    for sp in specs:
        debit = int(bills[-1].rounding_irr) if bills else 120   # rounding remainder is carried as next debit
        bills.append(_period(sp.pop("label"), sp.pop("start"), sp.pop("end"), sp.pop("season"), sp.pop("kwh"),
                             sp.pop("kv_ratio"), sp.pop("maxd"), sp.pop("at"), debit=debit, **sp))
    out = []
    for i, b in enumerate(bills):
        rows = []
        for j in range(i + 1):
            shown = bills[j].current_bill_irr + (REVISIONS[j] if (i == 4 and j < 2) else 0)
            rows.append((bills[j].label, shown))
        out.append(replace(b, history=tuple(rows)))
    return out
