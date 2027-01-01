import pytest
from sqlalchemy import select

from app.config import get_settings
from app.db import bind_tenant, get_session
from app.enpi.models import EnergyBaseline
from app.main import app
from app.standards import paths
from tests.synthetic_plant import plate_mill_daily
from tests.test_enpi_import_api import H, client, xlsx  # noqa: F401

ANA, BOB = ({**H, "X-Test-User": n} for n in ("ana", "bob"))
OTHER = {"X-Tenant-ID": "2", "X-Test-User": "ana"}
DRV = "slab_t,hold_h,charge_temp_c"


def _setup(c, hdr=H):
    b = c.post("/v1/enpi/boundaries", headers=hdr, data={"code": "M", "name": "m", "carriers": "gas"}).json()["id"]
    d = c.post("/v1/enpi/definitions", headers=hdr, data={"code": "G", "name": "g", "boundary_id": b,
                                                        "expression_type": "statistical_model"}).json()["id"]
    return b, d


def _fit(c, b, df, hdr=H):
    return c.post("/v1/enpi/baselines/fit", headers=hdr, files={"file": ("a.xlsx", xlsx(df))},
                  data={"target": "gas_m3", "drivers": DRV, "boundary_id": b}).json()["report"]


def _event(c, b, start, end, hdr=ANA, **kw):
    body = {"boundary_id": b, "kind": "outage", "start_date": str(start), "end_date": str(end), "handling": "exclude",
            "note": "Reheating furnace down for refractory repair.", **kw}
    return c.post("/v1/enpi/events", headers=hdr, json=body)


def _outage(df, a=60, z=69, factor=0.3):
    df = df.copy()
    df.iloc[a:z + 1, df.columns.get_loc("gas_m3")] *= factor
    return df, df.index[a].date(), df.index[z].date()


def test_user_needs_and_variables_registers(client):  # noqa: F811
    bad = {"role": "operator", "decision": "short", "frequency": "daily"}
    assert client.post("/v1/enpi/user-needs", headers=H, json=bad).status_code == 422             # a decision must be described
    assert client.post("/v1/enpi/user-needs", headers=H, json={**bad, "decision": "Decide whether to re-tune burners.", "role": "king"}).status_code == 422
    ok = client.post("/v1/enpi/user-needs", headers=ANA, json={**bad, "decision": "Decide whether to re-tune burners.", "preferred_form": "ratio"})
    assert ok.status_code == 201 and ok.json()["created_by"] == "ana"
    assert client.get("/v1/enpi/user-needs", headers=OTHER).json() == []
    v = {"code": "slab_t", "name": "Slab tonnage", "kind": "relevant_variable", "unit": "t"}
    vid = client.post("/v1/enpi/variables", headers=H, json=v).json()["id"]
    assert client.post("/v1/enpi/variables", headers=H, json=v).status_code == 409
    assert client.post("/v1/enpi/variables", headers=H, json={**v, "code": "Bad Code"}).status_code == 422
    assert client.patch(f"/v1/enpi/variables/{vid}", headers=H, json={"status": "validated", "note": "no"}).status_code == 422
    assert client.patch(f"/v1/enpi/variables/{vid}", headers=OTHER, json={"status": "validated", "note": "not yours!"}).status_code == 404
    b, d = _setup(client)
    assert client.get("/v1/enpi/variables", headers=H).json()[0]["used_in_approved_baseline"] is False
    bl = client.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
                     data={"enpi_id": d, "target": "gas_m3", "drivers": DRV}).json()["id"]
    client.post(f"/v1/enpi/baselines/{bl}/approve", headers=H)
    row = client.patch(f"/v1/enpi/variables/{vid}", headers=BOB, json={"status": "validated", "note": "Significant in approved EnB."}).json()
    assert (row["status"], row["updated_by"]) == ("validated", "bob")
    assert client.get("/v1/enpi/variables", headers=H).json()[0]["used_in_approved_baseline"] is True   # evidence for the hypothesis


def test_event_validation_and_final_decisions(client, monkeypatch):  # noqa: F811
    b, _ = _setup(client)
    day = "2026-02-01"
    assert _event(client, b, "2026-02-10", day).status_code == 422                                   # ends before it starts
    assert _event(client, b, day, day, handling="adjust").status_code == 422                          # adjust needs a number
    assert _event(client, b, day, day, adjustment=5).status_code == 422                               # exclude must not carry one
    assert _event(client, b, day, day, kind="alien").status_code == 422
    assert _event(client, b, day, day, note="short").status_code == 422                               # no justification
    assert _event(client, 999, day, day).status_code == 404
    assert _event(client, b, day, day, hdr=OTHER).status_code == 404                                  # another tenant's boundary
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "true")
    get_settings.cache_clear()
    e = _event(client, b, day, day).json()
    assert e["status"] == "pending" and e["created_by"] == "ana"
    assert client.post(f"/v1/enpi/events/{e['id']}/approve", headers=ANA).json()["detail"] == "separation_of_duties"
    ok = client.post(f"/v1/enpi/events/{e['id']}/approve", headers=BOB).json()
    assert (ok["status"], ok["approved_by"]) == ("approved", "bob")
    assert client.post(f"/v1/enpi/events/{e['id']}/approve", headers=BOB).status_code == 409           # decisions are final
    assert client.post(f"/v1/enpi/events/{e['id']}/reject", headers=BOB, json={"reason": "changed my mind"}).status_code == 409
    e2 = _event(client, b, day, day).json()
    assert client.post(f"/v1/enpi/events/{e2['id']}/reject", headers=BOB, json={"reason": "no"}).status_code == 422
    rj = client.post(f"/v1/enpi/events/{e2['id']}/reject", headers=BOB, json={"reason": "Not an outage: planned stop."}).json()
    assert rj["status"] == "rejected" and client.post(f"/v1/enpi/events/{e2['id']}/approve", headers=BOB).status_code == 409
    assert client.patch(f"/v1/enpi/events/{e['id']}", headers=BOB, json={}).status_code in (404, 405)   # no route edits history
    assert client.delete(f"/v1/enpi/events/{e['id']}", headers=BOB).status_code in (404, 405)
    assert [x["status"] for x in client.get("/v1/enpi/events", headers=H).json()] == ["rejected", "approved"]
    assert client.get("/v1/enpi/events", headers=OTHER).json() == []


def test_approved_exclusion_fixes_the_baseline_without_failing_data_quality(client):  # noqa: F811
    b, _ = _setup(client)
    clean = plate_mill_daily(180, seed=1)
    dirty, a, z = _outage(clean)
    cv_dirty = _fit(client, b, dirty)["metrics"]["cv_rmse"]
    ev = _event(client, b, a, z).json()
    pending = _fit(client, b, dirty)
    assert pending["metrics"]["cv_rmse"] == cv_dirty                                                   # pending changes nothing...
    assert pending["policy"]["non_routine_events"] == [{"event_id": ev["id"], "kind": "outage", "status": "pending_approval", "rows": 10}]
    client.post(f"/v1/enpi/events/{ev['id']}/approve", headers=BOB)
    fixed = _fit(client, b, dirty)
    log = fixed["policy"]["non_routine_events"]
    assert (log[0]["status"], log[0]["rows"], log[0]["approved_by"]) == ("applied", 10, "bob")
    assert fixed["metrics"]["cv_rmse"] < cv_dirty / 2                                                  # the outage no longer poisons the model
    assert next(c for c in fixed["checks"] if c["code"] == "DATA_QUALITY")["passed"] is True          # exclusion is NOT "missing data"
    assert fixed["n_train"] < pending["n_train"] and fixed["accepted"] is True                       # 10 days left out of the training set


def test_adjusting_event_restores_the_clean_baseline_and_is_stored_with_it(client):  # noqa: F811
    b, d = _setup(client)
    clean = plate_mill_daily(180, seed=1)
    spiked = clean.copy()
    spiked.iloc[60:70, spiked.columns.get_loc("gas_m3")] += 15000
    ref = _fit(client, b, clean)                                      # reference BEFORE the event exists (an approved event is a fact
    ev = _event(client, b, clean.index[60].date(), clean.index[69].date(), handling="adjust", adjustment=-15000).json()  # about those dates and
    client.post(f"/v1/enpi/events/{ev['id']}/approve", headers=BOB)  # would adjust the clean file too)
    adj = _fit(client, b, spiked)
    assert adj["metrics"]["cv_rmse"] == pytest.approx(ref["metrics"]["cv_rmse"], rel=1e-6)           # exactly undone
    saved = client.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", xlsx(spiked))},
                        data={"enpi_id": d, "target": "gas_m3", "drivers": DRV}).json()
    db = next(app.dependency_overrides[get_session]())
    bind_tenant(db, 1)
    stored = db.scalar(select(EnergyBaseline).where(EnergyBaseline.id == saved["id"])).policy["non_routine_events"]
    assert stored[0]["handling"] == "adjust" and stored[0]["adjustment"] == -15000 and stored[0]["rows"] == 10   # not hidden


def _approved_baseline(c, b, d):
    bl = c.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
                data={"enpi_id": d, "target": "gas_m3", "drivers": DRV}).json()["id"]
    assert c.post(f"/v1/enpi/baselines/{bl}/approve", headers=H).status_code == 200
    return bl


def _monitor(c, bl, df, path="monitoring"):
    return c.post(f"/v1/enpi/{path}", headers=H, files={"file": ("m.xlsx", xlsx(df))}, data={"baseline_id": bl, "price_irr_per_unit": "40000"})


def test_monitoring_applies_only_approved_events_of_the_same_boundary(client):  # noqa: F811
    b, d = _setup(client)
    bl = _approved_baseline(client, b, d)
    rep, a, z = _outage(plate_mill_daily(60, seed=7, start="2026-01-01"), a=20, z=29)
    raw = _monitor(client, bl, rep).json()
    assert raw["totals"]["verdict"] == "saving" and raw["totals"]["saving_pct"] > 0.05             # the outage looks like a huge "saving"
    assert raw["assumptions"]["non_routine_events_applied"] is False
    ev = _event(client, b, a, z).json()
    pend = _monitor(client, bl, rep).json()
    assert pend["assumptions"]["non_routine_events_pending"] == 1 and pend["totals"]["saving"] == raw["totals"]["saving"]
    client.post(f"/v1/enpi/events/{ev['id']}/approve", headers=BOB)
    b2 = client.post("/v1/enpi/boundaries", headers=H, data={"code": "OTHER", "name": "x", "carriers": "gas"}).json()["id"]
    _event(client, b2, a, z)                                                                           # other boundary: must not apply
    fixed = _monitor(client, bl, rep).json()
    assert fixed["days"] == 50 and fixed["assumptions"]["non_routine_events_applied"] is True
    assert [x["status"] for x in fixed["events"]] == ["applied"] and fixed["totals"]["verdict"] == "indeterminate"   # no false saving
    saved = _monitor(client, bl, rep, "monitoring/reports").json()                                     # and the saved report keeps the log
    assert client.get(f"/v1/enpi/monitoring/reports/{saved['id']}", headers=H).json()["result"]["events"][0]["rows"] == 10


def test_quality_history_and_traceable_enpi_values(client):  # noqa: F811
    b, d = _setup(client)
    bl = _approved_baseline(client, b, d)
    q = client.get("/v1/enpi/data-quality", headers=H).json()
    assert {r["column_code"] for r in q} == {"gas_m3", "slab_t", "hold_h", "charge_temp_c"} and all(r["passed"] for r in q)
    assert all(r["boundary_id"] == b and 0.95 <= r["completeness"] <= 1 for r in q)
    assert client.get("/v1/enpi/data-quality", headers=OTHER).json() == []
    r1 = _monitor(client, bl, plate_mill_daily(60, seed=7, start="2026-01-01", gas_factor=0.93), "monitoring/reports").json()
    r2 = _monitor(client, bl, plate_mill_daily(60, seed=8, start="2026-06-01", gas_factor=0.93), "monitoring/reports").json()
    vals = client.get(f"/v1/enpi/definitions/{d}/values", headers=H).json()
    assert [v["period_start"] for v in vals] == ["2026-01-01", "2026-06-01"]                           # a history per EnPI
    assert vals[0]["change"] == pytest.approx(r1["saving_energy"], abs=1e-3) and vals[0]["baseline_id"] == bl
    detail = client.get(f"/v1/enpi/monitoring/reports/{r1['id']}", headers=H).json()
    assert vals[0]["inputs_hash"] == detail["input_sha256"] and r2["id"] != r1["id"]                  # traceable to the exact input file
    assert client.get(f"/v1/enpi/definitions/{d}/values", headers=OTHER).status_code == 404


def test_path_v3_points_at_real_tools_and_the_system_sees_the_facts(client):  # noqa: F811
    assert paths.ISO_50006["version"] == 3
    pid = client.post("/v1/projects", headers=H, json={"name": "ISO 50006", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}).json()
    steps = lambda: {s["code"]: s for s in client.get(f"/v1/projects/{pid['id']}", headers=H).json()["steps"]}  # noqa: E731
    s = steps()
    assert client.get(f"/v1/projects/{pid['id']}", headers=H).json()["template_version"] == 3
    assert [s[c]["route"] for c in ("S02", "S04", "S05", "S06", "S11")] == ["/org/registers#needs", "/org/registers#flows", "/org/registers#variables",
                                                                         "/org/import", "/org/registers#events"]
    assert not any(s[c]["suggested_done"] for c in ("S02", "S04", "S05", "S06"))
    client.post("/v1/enpi/user-needs", headers=H, json={"role": "operator", "decision": "Decide whether to re-tune burners.", "frequency": "daily"})
    client.post("/v1/enpi/variables", headers=H, json={"code": "slab_t", "name": "Slab tonnage", "kind": "relevant_variable"})
    b, d = _setup(client)
    client.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
                data={"enpi_id": d, "target": "gas_m3", "drivers": DRV})
    client.post("/v1/enpi/flows", headers=H, json={"boundary_id": b, "carrier": "gas", "name": "Reheating furnace burners", "kind": "use",
                                                    "unit": "m3", "annual_quantity": "1200000", "method": "estimated"})
    s = steps()
    assert all(s[c]["suggested_done"] for c in ("S02", "S04", "S05", "S06"))                           # suggested, still a person's decision
    assert all(s[c]["status"] == "todo" for c in ("S02", "S04", "S05", "S06"))
