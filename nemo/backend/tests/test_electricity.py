"""Synthetic fixture (same structure as a real bill, invented quantities)."""
from decimal import Decimal as D

from app.services.electricity import (ElectricityBill, electricity_bill_recommendations,
                                      overpayment_pattern, validate_electricity_bill)
from tests.synthetic import electricity_bill

B = electricity_bill()


def ok(res, code):
    return next(r for r in res if r.rule_code == code).passed


def test_sample_bill_passes_all_checks():
    res = validate_electricity_bill(B)
    assert B.days == 30
    assert all(r.passed for r in res), [r.rule_code for r in res if not r.passed]


def test_detects_tou_mismatch_and_demand_exceedance():
    bad = ElectricityBill(**{**B.__dict__, "kwh_total": B.kwh_total - 900, "max_demand_kw": D(10500)})
    res = validate_electricity_bill(bad)
    assert not ok(res, "TOU_SUM_EQ_TOTAL") and not ok(res, "DEMAND_WITHIN_ALLOWED")


def test_recommendations_on_sample_bill():
    recs = {r.rule_code: r for r in electricity_bill_recommendations(B)}
    assert recs["PEAK_SHIFT"].est_saving_irr_month == (D("0.10") * B.kwh_peak * D(35040)).quantize(D(1))
    assert "DEMAND_HEADROOM_LOW" in recs and "JAHESH_SURCHARGE_REVIEW" in recs


def test_overpayment_pattern_from_payment_history():
    hist = [(f"1405/{i}", D(100_000_000_000 + i * 5_000_000_000), D(100_000_000_000 + i * 5_000_000_000) + B.arrears_irr) for i in range(2, 7)]
    r = overpayment_pattern(hist, B.arrears_irr)
    assert r and r.est_saving_irr_month == B.arrears_irr * 5
    assert overpayment_pattern(hist[:2], B.arrears_irr) is None
