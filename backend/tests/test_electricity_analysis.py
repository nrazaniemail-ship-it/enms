from decimal import Decimal as D

from app.services.electricity import validate_electricity_bill
from app.services.electricity_analysis import analyze_series, cost_breakdown, diff_variance
from tests.synthetic import electricity_series

S = electricity_series()
A = analyze_series(S)
F = {f["code"]: f for f in A["findings"]}


def test_all_synthetic_periods_validate():
    for b in S:
        # DEMAND_WITHIN_ALLOWED legitimately fails in the period that has a real exceedance event
        bad = [r.rule_code for r in validate_electricity_bill(b) if not r.passed and r.rule_code != "DEMAND_WITHIN_ALLOWED"]
        assert not bad, (b.label, bad)


def test_cost_breakdown_sums_to_current_bill():
    for b in S:
        items = cost_breakdown(b)
        assert sum(i["amount"] for i in items) == b.current_bill_irr
        assert abs(sum(i["share"] for i in items) - 1) < D("0.000001")


def test_variance_identity_and_free_board_term():
    v = diff_variance(S[0], S[1])
    assert abs(v["volume"] + v["mix"] + v["market"] + v["other"] - v["actual"]) < D("0.01")
    assert abs(v["other"] + D(36_000) * D(14_420)) < D(10)          # free-board term only in period 1
    for i in (1, 2, 3):
        assert abs(diff_variance(S[i], S[i + 1])["other"]) < D(10)


def test_season_change_is_flagged_only_when_season_changes():
    assert A["schedule_change"] == [False, False, False, False, True]
    assert "TOU_SEASON_SCHEDULE" in F
    assert diff_variance(S[3], S[4])["season_changed"] is True


def test_demand_exceeded_finding_matches_bill():
    assert F["DEMAND_EXCEEDED"]["impact_irr"] == S[0].components_irr["exceed"]
    assert A["demand"]["headroom"][0] < 0 < A["demand"]["headroom"][2]


def test_fuel_rate_jump_impact():
    exp = (S[4].fuel_rate - S[3].fuel_rate) * S[4].kwh_total
    assert F["FUEL_RATE_JUMP"]["impact_irr"] == exp


def test_arrears_pattern_detected_on_four_paid_periods():
    assert F["UNRECONCILED_ARREARS"]["impact_irr"] == S[0].arrears_irr * 4


def test_jahesh_sourcing_and_unit_cost_warning():
    assert F["JAHESH_SOURCING"]["impact_irr"] == S[4].components_irr["jahesh_art16"]
    assert "UNIT_COST_NOT_COMPARABLE" in F


def test_findings_sorted_by_absolute_impact():
    imp = [abs(f["impact_irr"]) for f in A["findings"] if f["impact_irr"] is not None]
    assert imp == sorted(imp, reverse=True)


def test_chain_identities_hold_on_synthetic_series():
    from app.services.electricity import validate_chain
    for p, c in zip(S, S[1:]):
        failed = [r.rule_code for r in validate_chain(p, c) if not r.passed]
        assert not failed, failed


def test_energy_balance_rule_and_chain_detect_breaks():
    from dataclasses import replace
    from app.services.electricity import validate_chain, validate_electricity_bill
    bad = replace(S[0], surplus_kwh=S[0].surplus_kwh + 5_000)
    assert not next(r for r in validate_electricity_bill(bad) if r.rule_code == "ENERGY_BALANCE").passed
    broken = replace(S[1], debit_irr=S[1].debit_irr + 7)
    assert not next(r for r in validate_chain(S[0], broken) if r.rule_code == "ROUNDING_CHAIN").passed


def test_adjustment_equals_revisions_and_is_explained():
    from app.services.electricity import revisions
    assert revisions(S[3], S[4]) == S[4].adj_post_irr
    assert "بازنگری" in F["ADJUSTMENT_POST_TAX"]["detail"]


def test_contract_balance_asymmetry_found_with_cost():
    f = F["CONTRACT_BALANCE_ASYMMETRY"]
    assert f["impact_irr"] > 0 and "برابر" in f["detail"]
