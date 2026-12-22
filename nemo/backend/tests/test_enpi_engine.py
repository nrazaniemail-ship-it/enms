import numpy as np
import pandas as pd
import pytest

from app.enpi import ISO_50006_CLAUSES, load_plan
from app.enpi.adjustments import NonRoutineEvent, apply_events
from app.enpi.quality import assess
from app.enpi.stats import (POLICIES, check_acceptance, cusum, fit_baseline, is_accepted, normalized_energy,
                            performance_change, predict, validate_holdout)
from tests.synthetic_plant import TRUE_GAS, plate_mill_daily

DRV = ["slab_t", "hold_h", "charge_temp_c"]
DF = plate_mill_daily(180, seed=1)
BASE, REPORT = DF.iloc[:120], DF.iloc[120:]
POL = POLICIES["daily"]


def code(checks, c):
    return next(x for x in checks if x.code == c)


def test_baseline_recovers_true_coefficients_and_is_accepted():
    fit = fit_baseline(BASE, "gas_m3", DRV)
    for k, v in TRUE_GAS.items():
        if k != "const":
            assert abs(fit.coef[k] - v) <= 3 * fit.std_err[k], k   # within 3 standard errors of the truth
    hold = validate_holdout(fit, REPORT)
    checks = check_acceptance(fit, POL, hold)
    assert is_accepted(checks), [c for c in checks if not c.passed]
    assert fit.adj_r2 > 0.95 and fit.cv_rmse < 0.05


def test_insufficient_data_is_blocked():
    fit = fit_baseline(BASE.iloc[:15], "gas_m3", DRV)
    assert not code(check_acceptance(fit, POL), "N_OBS").passed


def test_collinear_driver_fails_vif():
    d = BASE.copy()
    d["slab_copy"] = d.slab_t * 1.0001 + np.random.default_rng(3).normal(0, 0.5, len(d))
    fit = fit_baseline(d, "gas_m3", DRV + ["slab_copy"])
    assert not is_accepted(check_acceptance(fit, POL))
    assert any(c.code.startswith("VIF") and not c.passed for c in check_acceptance(fit, POL))


def test_irrelevant_driver_is_rejected_by_significance():
    fit = fit_baseline(BASE, "gas_m3", DRV + ["noise_driver"])
    assert not code(check_acceptance(fit, POL), "DRIVER_SIGNIFICANT:noise_driver").passed


def test_improvement_is_found_with_interval_not_single_number():
    fit = fit_baseline(BASE, "gas_m3", DRV)
    better = plate_mill_daily(180, seed=1, gas_factor=0.95).iloc[120:]  # same conditions, 5% less gas
    expected = predict(fit, better)["mean"].sum()
    saving_pct = (expected - better.gas_m3.sum()) / expected
    assert 0.03 < saving_pct < 0.07
    one = performance_change(fit, float(better.gas_m3.iloc[0]), better.iloc[0][DRV].to_dict())
    assert one["low"] < one["change"] < one["high"]


def test_normalization_identity_and_sign():
    fit = fit_baseline(BASE, "gas_m3", DRV)
    x = BASE.iloc[0][DRV].to_dict()
    assert normalized_energy(fit, 100.0, x, x) == pytest.approx(100.0)
    bigger = dict(x, slab_t=x["slab_t"] + 500)
    assert normalized_energy(fit, 100.0, x, bigger) > 100.0  # reference has more production -> higher energy


def test_cusum_detects_persistent_drift():
    s = cusum([1.0] * 10)
    assert s[-1] == 10.0


def test_non_routine_events_need_approval():
    ev = [NonRoutineEvent("gas_curtailment", pd.Timestamp("2025-04-01").date(), pd.Timestamp("2025-04-05").date(), "exclude"),
          NonRoutineEvent("outage", pd.Timestamp("2025-05-01").date(), pd.Timestamp("2025-05-02").date(), "adjust", 500.0, "eng.A")]
    out, log = apply_events(BASE, "gas_m3", ev)
    assert log[0]["status"] == "pending_approval" and len(out) == len(BASE)       # pending: nothing applied
    ev2 = [NonRoutineEvent(ev[0].kind, ev[0].start, ev[0].end, "exclude", approved_by="eng.A")]
    out2, log2 = apply_events(BASE, "gas_m3", ev2)
    assert len(out2) == len(BASE) - 5 and log2[0]["status"] == "applied"


def test_quality_flags():
    s = pd.DataFrame({"x": [1, 1, 1, 1, 1, 1, np.nan, -2.0]}, index=pd.date_range("2025-01-01", periods=8))
    r = assess(s, "x", expected_rows=10)
    assert not r.passed and {"INCOMPLETE", "NEGATIVE_VALUES", "FLATLINE"} <= set(r.flags)


def test_plan_covers_every_clause_once_and_has_gates():
    plan = load_plan()
    seen = [c for p in plan.phases for c in p.clauses]
    assert sorted(seen) == sorted(ISO_50006_CLAUSES) and len(seen) == len(set(seen))
    assert all(p.exit_gate and p.economic_hook for p in plan.phases)
    starts = [p.weeks[0] for p in plan.phases]
    assert starts == sorted(starts)
