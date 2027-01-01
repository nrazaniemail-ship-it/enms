import numpy as np
import pandas as pd
import pytest
from sqlalchemy import select

from app.db import bind_tenant, get_session
from app.enpi.indicators import indicators
from app.enpi.models import EnergyBaseline
from app.main import app
from tests.synthetic_plant import plate_mill_daily
from tests.test_enpi_import_api import H, client, xlsx  # noqa: F401
from tests.test_iso50006_registers import _approved_baseline, _event, _setup

BOB = {**H, "X-Test-User": "bob"}
OTHER = {"X-Tenant-ID": "2", "X-Test-User": "ana"}
COEF = {"const": {"coef": 100.0}, "x": {"coef": 2.0}}


def _df(n=10, **extra):
    idx = pd.date_range("2026-01-01", periods=n)
    x = np.arange(1, n + 1, dtype=float)
    return pd.DataFrame({"x": x, "y": 100 + 2 * x, "t": x * 10, **extra}, index=idx)


def test_known_answer_unit_test():
    r = indicators(COEF, "y", ["x"], "t", _df(4), "month")                                       # actual == expected exactly
    x = np.array([1, 2, 3, 4.0])
    assert r["totals"]["performance_index"] == pytest.approx(1.0)
    assert r["totals"]["simple_ratio"] == pytest.approx((100 + 2 * x).sum() / (x * 10).sum())     # ratio of sums
    mean_of_ratios = np.mean((100 + 2 * x) / (x * 10))
    assert abs(r["totals"]["simple_ratio"] - mean_of_ratios) > 0.05                              # ...and that is NOT the mean of ratios
    assert r["totals"]["expected_ratio"] == pytest.approx(r["totals"]["simple_ratio"])


def test_performance_index_direction_and_zero_denominator():
    df = _df(4)
    df["y"] = df["y"] * 0.9                                                                      # 10% less energy than the model expects
    assert indicators(COEF, "y", ["x"], "t", df, "month")["totals"]["performance_index"] == pytest.approx(0.9)
    df["t"] = 0.0
    z = indicators(COEF, "y", ["x"], "t", df, "month")["totals"]
    assert z["simple_ratio"] is None and z["expected_ratio"] is None and z["performance_index"] is not None   # no ZeroDivisionError


def test_incomplete_rows_leave_numerator_and_denominator_together_and_partial_periods_are_flagged():
    df = _df(40)
    df.loc[df.index[3], "t"] = np.nan                                                            # a missing denominator...
    df.loc[df.index[5], "x"] = np.nan                                                            # ...and a missing driver
    r = indicators(COEF, "y", ["x"], "t", df, "month")
    assert r["skipped_rows"] == 2 and r["days"] == 38
    jan = r["rows"][0]
    keep = df.dropna().loc[:"2026-01-31"]
    assert jan["actual"] == pytest.approx(keep["y"].sum()) and jan["denominator"] == pytest.approx(keep["t"].sum())   # same days both sides
    assert [x["partial"] for x in r["rows"]] == [True, True]                                       # 29 of 31 days, 9 of 28 days
    w = indicators(COEF, "y", ["x"], "t", _df(10), "week")["rows"]                                  # 2026-01-01 is a Thursday
    assert [(x["days"], x["partial"]) for x in w] == [(4, True), (6, True)]                          # Thu-Sun = 4 days, Mon-Sat = 6 days


def test_api_matches_independent_pandas_numbers_and_guards(client):  # noqa: F811
    b, d = _setup(client)
    bl = _approved_baseline(client, b, d)
    rep = plate_mill_daily(80, seed=7, start="2026-01-01")
    post = lambda **kw: client.post("/v1/enpi/indicators", headers=kw.pop("hdr", H), files={"file": ("m.xlsx", xlsx(kw.pop("df", rep)))},  # noqa: E731
                                    data={"baseline_id": kw.pop("bid", bl), "denominator": "slab_t", "period": "month", **kw})
    r = post()
    assert r.status_code == 200
    out = r.json()
    db = next(app.dependency_overrides[get_session]())
    bind_tenant(db, 1)
    coef = db.scalar(select(EnergyBaseline).where(EnergyBaseline.id == bl)).coefficients
    drivers = [k for k in coef if k != "const"]
    exp = coef["const"]["coef"] + sum(coef[k]["coef"] * rep[k] for k in drivers)
    for row in out["rows"]:                                                                      # compare every period with plain pandas
        m = rep.index.to_period("M").astype(str) == row["period"]
        a, e, den = rep.loc[m, "gas_m3"].sum(), exp[m].sum(), rep.loc[m, "slab_t"].sum()
        assert row["simple_ratio"] == pytest.approx(a / den) and row["expected_ratio"] == pytest.approx(e / den)
        assert row["performance_index"] == pytest.approx(a / e) and row["days"] == m.sum()
    assert [x["partial"] for x in out["rows"]] == [False, False, True]                           # Jan, Feb full; March has 21 days
    assert out["baseline"]["id"] == bl and out["computed_by"] == "tester" and len(out["notes"]) == 4
    assert post(denominator="gas_m3").status_code == 422                                          # the denominator may not be the target itself


def test_api_refusals(client):  # noqa: F811
    b, d = _setup(client)
    bl_raw = client.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
                         data={"enpi_id": d, "target": "gas_m3", "drivers": "slab_t,hold_h,charge_temp_c"}).json()["id"]
    f = {"file": ("m.xlsx", xlsx(plate_mill_daily(60, seed=7, start="2026-01-01")))}
    base = {"baseline_id": bl_raw, "denominator": "slab_t", "period": "month"}
    assert client.post("/v1/enpi/indicators", headers=H, files=f, data=base).status_code == 409          # only validated, not approved
    client.post(f"/v1/enpi/baselines/{bl_raw}/approve", headers=H)
    code = lambda **kw: client.post("/v1/enpi/indicators", headers=kw.pop("hdr", H), files=f, data={**base, **kw}).status_code  # noqa: E731
    assert code() == 200 and code(period="year") == 422 and code(denominator="gas_m3") == 422
    assert code(denominator="not_a_column") == 422 and code(baseline_id=999) == 404 and code(hdr=OTHER) == 404


def test_approved_events_are_applied_like_in_monitoring(client):  # noqa: F811
    b, d = _setup(client)
    bl = _approved_baseline(client, b, d)
    rep = plate_mill_daily(60, seed=7, start="2026-01-01")
    ev = _event(client, b, rep.index[20].date(), rep.index[29].date()).json()
    client.post(f"/v1/enpi/events/{ev['id']}/approve", headers=BOB)
    r = client.post("/v1/enpi/indicators", headers=H, files={"file": ("m.xlsx", xlsx(rep))},
                    data={"baseline_id": bl, "denominator": "slab_t", "period": "month"}).json()
    assert r["days"] == 50 and [(e["status"], e["rows"]) for e in r["events"]] == [("applied", 10)]
