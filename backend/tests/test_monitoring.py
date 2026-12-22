from decimal import Decimal

import numpy as np
import pytest

from app.enpi.monitoring import monitor
from tests.synthetic_plant import plate_mill_daily
from tests.test_enpi_import_api import H, client, xlsx  # noqa: F401

DRV = "slab_t,hold_h,charge_temp_c"
COEF = {"const": {"coef": 100.0}, "x": {"coef": 2.0}}


def _df(n=30, bias=0.0, noise=0.0, seed=0):
    import pandas as pd
    rng = np.random.default_rng(seed)
    x = np.arange(n, dtype=float) + 10
    return pd.DataFrame({"x": x, "y": 100 + 2 * x + bias + rng.normal(0, noise, n)},
                        index=pd.date_range("2026-01-01", periods=n))


def test_saving_sign_money_and_interval_are_exact_on_known_data():
    r = monitor(COEF, 5.0, "y", ["x"], _df(bias=-10.0), Decimal("1000"))   # uses 10 units/day LESS than the model
    t = r["totals"]
    assert t["saving"] == pytest.approx(300.0) and t["saving_irr"] == 300_000
    assert t["saving_low"] == pytest.approx(300 - 1.96 * 5 * 30 ** 0.5) and t["verdict"] == "saving"
    assert r["assumptions"]["price_irr_per_unit"] == "1000" and r["totals"]["saving_pct"] > 0


def test_noise_is_not_reported_as_saving():
    r = monitor(COEF, 5.0, "y", ["x"], _df(bias=0.4, noise=5.0, seed=3), Decimal("1000"))
    assert r["totals"]["verdict"] == "indeterminate"


def test_persistent_overuse_alert_carries_cost_and_covers_its_days():
    df = _df(bias=0.0)
    df.iloc[10:20, 1] += 20                                                  # 10 days, +20 units each (4 RMSE)
    alerts = monitor(COEF, 5.0, "y", ["x"], df, Decimal("1000"))["alerts"]
    assert len(alerts) == 1 and alerts[0]["kind"] == "persistent"            # no extra single-day alerts inside the episode
    a = alerts[0]
    assert (a["direction"], a["start"], a["end"], a["days"]) == ("over", "2026-01-11", "2026-01-20", 10)
    assert a["energy"] == pytest.approx(200.0) and a["cost_impact_irr"] == 200_000


def test_false_alarm_rate_on_pure_noise_is_low():
    """Measured: ~13% of 60-day noise-only series raise a CUSUM alert (theory ~12%); a naive 7-day same-side run rule
    raises ~37%. The bound below fails loudly if someone loosens the rule."""
    sims = 200
    alarms = sum(any(a["kind"] == "persistent" for a in
                     monitor(COEF, 5.0, "y", ["x"], _df(n=60, noise=5.0, seed=s), Decimal("1"))["alerts"])
                 for s in range(sims))
    assert alarms / sims < 0.20


def test_real_step_change_is_one_episode_not_a_day_by_day_flood():
    df = _df(n=60)
    df.iloc[30:, 1] -= 14                                                    # lasting improvement of ~2.8 RMSE
    alerts = monitor(COEF, 5.0, "y", ["x"], df, Decimal("1000"))["alerts"]
    assert [a["kind"] for a in alerts] == ["persistent"] and alerts[0]["direction"] == "under"
    assert alerts[0]["cost_impact_irr"] < 0                                  # negative = money saved


def test_incomplete_rows_are_counted_not_filled():
    df = _df()
    df.iloc[3, 1] = np.nan
    r = monitor(COEF, 5.0, "y", ["x"], df, Decimal("1"))
    assert r["days"] == 29 and r["skipped_rows"] == 1


def _approved_baseline(c):
    b = c.post("/v1/enpi/boundaries", headers=H, data={"code": "M", "name": "m", "carriers": "gas"}).json()["id"]
    d = c.post("/v1/enpi/definitions", headers=H, data={"code": "G", "name": "g", "boundary_id": b,
                                                      "expression_type": "statistical_model"}).json()["id"]
    r = c.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
               data={"enpi_id": d, "target": "gas_m3", "drivers": DRV})
    assert r.json()["status"] == "validated"
    return r.json()["id"]


def _run(c, bid, factor, price="40000", seed=7, n=60):
    f = xlsx(plate_mill_daily(n, seed=seed, start="2026-01-01", gas_factor=factor))
    return c.post("/v1/enpi/monitoring", headers=H, files={"file": ("m.xlsx", f)},
                  data={"baseline_id": bid, "price_irr_per_unit": price})


def test_api_requires_approved_baseline_and_explicit_price(client):  # noqa: F811
    bid = _approved_baseline(client)
    assert _run(client, bid, 0.95).status_code == 409                       # still only validated
    assert client.post(f"/v1/enpi/baselines/{bid}/approve", headers=H).status_code == 200
    assert _run(client, bid, 0.95, price="0").status_code == 422
    assert _run(client, bid, 0.95, price="abc").status_code == 422
    assert _run(client, 999, 0.95).status_code == 404
    assert _run(client, bid, 0.95, ).status_code == 200


def test_api_detects_real_saving_and_overuse_and_isolates_tenants(client):  # noqa: F811
    bid = _approved_baseline(client)
    client.post(f"/v1/enpi/baselines/{bid}/approve", headers=H)
    save = _run(client, bid, 0.93).json()
    assert save["totals"]["verdict"] == "saving" and save["totals"]["saving_irr"] > 0
    assert 0.04 < save["totals"]["saving_pct"] < 0.10 and save["baseline"]["approved_by"] == "tester"
    over = _run(client, bid, 1.10).json()
    assert over["totals"]["verdict"] == "overuse" and any(a["direction"] == "over" for a in over["alerts"])
    f = xlsx(plate_mill_daily(30, seed=7))
    other = client.post("/v1/enpi/monitoring", headers={"X-Tenant-ID": "2"}, files={"file": ("m.xlsx", f)},
                        data={"baseline_id": bid, "price_irr_per_unit": "1"})
    assert other.status_code == 404
