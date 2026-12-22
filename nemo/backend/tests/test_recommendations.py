from decimal import Decimal as D

from app.services.recommendations import electricity_recommendations
from app.services.validation import LineData


def codes(recs):
    return {r.rule_code for r in recs}


def test_pf_penalty_saving_scaled_to_30_days_with_assumptions():
    lines = [LineData("PF_ADJ", amount_irr=D(1_000_000))]
    recs = electricity_recommendations(lines, billing_days=60, reading_type="actual",
                                       contract_demand_kw=None, max_demand_kw=None)
    r = recs[0]
    assert r.rule_code == "PF_PENALTY"
    assert r.est_saving_irr_month == D(450_000)  # 1M * 0.9 * 30/60
    assert "removable_fraction" in r.assumptions


def test_peak_shift_estimate():
    lines = [LineData("ENERGY_PEAK", quantity=D(300), unit_price_irr=D(2000)),
             LineData("ENERGY_LOW", quantity=D(700), unit_price_irr=D(500))]
    recs = electricity_recommendations(lines, 30, "actual", None, None)
    r = next(x for x in recs if x.rule_code == "PEAK_SHARE_HIGH")
    assert r.est_saving_irr_month == D(45_000)  # 0.1 * 300 * 1500


def test_no_peak_advice_below_threshold():
    lines = [LineData("ENERGY_PEAK", quantity=D(100), unit_price_irr=D(2000)),
             LineData("ENERGY_LOW", quantity=D(900), unit_price_irr=D(500))]
    assert "PEAK_SHARE_HIGH" not in codes(electricity_recommendations(lines, 30, "actual", None, None))


def test_demand_estimated_and_spike():
    recs = electricity_recommendations([], 30, "estimated", D(1000), D(1200),
                                       prev_daily_kwh=D(100), total_kwh=D(4500))
    assert codes(recs) == {"DEMAND_OVER_CONTRACT", "ESTIMATED_READING", "USAGE_SPIKE"}
