"""Export synthetic demo data + analysis results as JSON for the static web prototype.
Run from backend/:  python -m scripts.export_ui_demo > demo.json
The JSON shape is also the contract of a future GET /v1/electricity/analysis endpoint."""
import json
import sys
from decimal import Decimal

from app.services.electricity import electricity_bill_recommendations, validate_chain, validate_electricity_bill
from app.services.electricity_analysis import analyze_series
from tests.synthetic import electricity_series, gas_series

PER = ["۱۴۰۵/۰۴/۰۱ تا ۱۴۰۵/۰۵/۰۱", "۱۴۰۵/۰۵/۰۱ تا ۱۴۰۵/۰۶/۰۱", "۱۴۰۵/۰۶/۰۱ تا ۱۴۰۵/۰۷/۰۱",
       "۱۴۰۵/۰۷/۰۱ تا ۱۴۰۵/۰۸/۰۱", "۱۴۰۵/۰۸/۰۱ تا ۱۴۰۵/۰۹/۰۱"]
RULE_FA = {
    "TOU_SUM_EQ_TOTAL": "جمع پیک و میان‌باری و کم‌باری = مصرف کل",
    "PF_FROM_KVARH": "ضریب توان با kVArh می‌خواند",
    "PERIOD_PRICE_SUM": "جمع اجزای بهای برق دوره",
    "VAT_10_PCT": "مالیات = ۱۰٪ (بها + تعدیل پیش از مالیات)",
    "CURRENT_BILL_SUM": "بهای جاری = بها + تعدیل + مالیات + عوارض",
    "TOTAL_RECONCILES": "مبلغ کل با معوقات، تعدیل پس از مالیات و گرد کردن می‌خواند",
    "DEMAND_WITHIN_ALLOWED": "دیماند در حد مجاز",
    "EXCEED_PENALTY_CONSISTENT": "مبلغ تجاوز با دیماند سازگار است",
    "JAHESH_QTY_X_RATE": "ماده ۱۶ = kWh × نرخ (یا صفر با خرید جهش تولید)",
    "ENERGY_BALANCE": "ترازنامه‌ی انرژی: مازاد = خریدها + تأمین‌شده − مصرف",
    "PERIOD_CONTINUITY": "تاریخ شروع این دوره = پایان دوره‌ی قبل",
    "ROUNDING_CHAIN": "بدهکاری = کسر هزار ریال قبض قبل",
    "ADJUSTMENT_EQ_REVISIONS": "تعدیل پس از مالیات = بازنگری مبلغ دوره‌های قبل",
}
BAND_FA = {"PEAK": "پیک", "MID": "میان‌باری", "LOW": "کم‌باری"}


def rule_label(code: str) -> str:
    if code.startswith("DIFF_EQ_TARIFF_MINUS_MARKET:"):
        return f"مابه‌التفاوت {BAND_FA[code.split(':')[1]]} = kWh مشمول × (تعرفه − نرخ بازار)"
    return RULE_FA[code]


def conv(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    raise TypeError(type(o))


def elec_bill_json(i, b, prev=None):
    c = b.components_irr
    rows = [["مابه‌التفاوت اجرای مقررات", b.diff_total], ["هزینه سوخت نیروگاهی", c["fuel"]],
            ["ماده ۱۶ جهش تولید", c["jahesh_art16"]], ["تجاوز از قدرت", c["exceed"]],
            ["انرژی تأمین‌شده", c["supplied_energy"]],
            ["آبونمان و بستانکاری خرید خارج بازار", c["standing"] + c["market_credit"]],
            ["بهای برق دوره", b.period_price_irr], ["تعدیل پیش از مالیات", b.adj_pre_irr],
            ["مالیات بر ارزش افزوده", b.vat_irr], ["عوارض برق", b.levy_irr],
            ["بهای صورتحساب جاری", b.current_bill_irr], ["معوقات", b.arrears_irr],
            ["تعدیل پس از مالیات", b.adj_post_irr], ["بدهکاری", b.debit_irr]]
    return {"id": i + 1, "label": b.label, "per": PER[i], "season": b.season, "kt": b.kwh_total,
            "kp": b.kwh_peak, "km": b.kwh_mid, "kl": b.kwh_low, "maxd": b.max_demand_kw, "maxd_at": b.max_demand_at,
            "allowed": b.allowed_kw, "pf": b.power_factor, "total": b.total_irr, "rows": rows,
            "val": [[rule_label(r.rule_code), r.passed, r.severity, ""]
                    for r in validate_electricity_bill(b) + (validate_chain(prev, b) if prev else [])],
            "recos": [{"t": r.title, "d": r.rationale, "v": r.est_saving_irr_month, "m": "فرض: ۱۰٪ پیک؛ بدون مالیات"
                       if r.rule_code == "PEAK_SHIFT" else ""} for r in electricity_bill_recommendations(b)]}


def main():
    gas = []
    for i, b in enumerate(gas_series()):
        gas.append(dict(id=11 + i, days=b.days, rp=b.reading_prev, rc=b.reading_curr, m3=b.consumption_m3,
                        G=b.gas_price_irr, A=b.levy_irr, V=b.vat_gas_irr, T=b.transport_irr, VT=b.vat_transport_irr,
                        past=b.past_debt_irr, deb=b.debit_irr, total=b.total_irr, cap=b.capacity))
    series = electricity_series()
    out = {"gas": gas, "elec": {"bills": [elec_bill_json(i, b, series[i - 1] if i else None) for i, b in enumerate(series)],
                                "analysis": analyze_series(series)}}
    json.dump(out, sys.stdout, default=conv, ensure_ascii=False)


if __name__ == "__main__":
    main()
