from tests.synthetic_plant import plate_mill_daily
from tests.test_enpi_import_api import H, client, xlsx  # noqa: F401
from tests.test_monitoring import _approved_baseline

OTHER = {"X-Tenant-ID": "2"}
BASIS = "Estimate from the reheating-furnace combustion tuning trial."


def _approved(c):
    bid = _approved_baseline(c)
    assert c.post(f"/v1/enpi/baselines/{bid}/approve", headers=H).status_code == 200
    return bid


def _save(c, bid, factor, start="2026-01-01", seed=7, path="reports", price="40000"):
    f = xlsx(plate_mill_daily(60, seed=seed, start=start, gas_factor=factor))
    return c.post(f"/v1/enpi/monitoring/{path}", headers=H, files={"file": ("m.xlsx", f)},
                  data={"baseline_id": bid, "price_irr_per_unit": price})


def _entry(c, amount=5_000_000):
    r = c.post("/v1/value/entries", headers=H, json={"title": "Furnace tuning", "basis": BASIS, "amount_irr_month": amount})
    assert r.status_code == 201
    return r.json()["id"]


def _validated(c):
    eid = _entry(c)
    assert c.post(f"/v1/value/entries/{eid}/validate", headers=H).status_code == 200
    return eid


def test_saved_report_is_traceable_matches_preview_and_is_tenant_scoped(client):  # noqa: F811
    bid = _approved(client)
    saved = _save(client, bid, 0.93)
    assert saved.status_code == 201
    s = saved.json()
    assert s["verdict"] == "saving" and s["baseline_version"] == 1 and s["created_by"] == "tester"
    detail = client.get(f"/v1/enpi/monitoring/reports/{s['id']}", headers=H).json()
    assert len(detail["input_sha256"]) == 64 and len(detail["result"]["series"]) == 60
    assert detail["result"]["totals"]["saving_irr"] == s["saving_irr"]               # stored = computed
    f = xlsx(plate_mill_daily(60, seed=7, start="2026-01-01", gas_factor=0.93))
    prev = client.post("/v1/enpi/monitoring", headers=H, files={"file": ("m.xlsx", f)},
                       data={"baseline_id": bid, "price_irr_per_unit": "40000"}).json()
    assert prev["totals"]["saving_irr"] == s["saving_irr"]                           # preview == saved
    assert client.get("/v1/enpi/monitoring/reports", headers=OTHER).json() == []
    assert client.get(f"/v1/enpi/monitoring/reports/{s['id']}", headers=OTHER).status_code == 404


def test_ledger_lifecycle_and_guards(client):  # noqa: F811
    bid = _approved(client)
    assert client.post("/v1/value/entries", headers=H, json={"title": "x", "basis": "short", "amount_irr_month": 1}).status_code == 422
    eid = _entry(client)
    good = _save(client, bid, 0.93).json()
    noise = _save(client, bid, 1.0).json()
    assert noise["verdict"] == "indeterminate"
    assert client.post(f"/v1/value/entries/{eid}/realize", headers=H, json={"report_id": good["id"]}).status_code == 409  # not validated yet
    assert client.post(f"/v1/value/entries/{eid}/validate", headers=H).status_code == 200
    assert client.post(f"/v1/value/entries/{eid}/validate", headers=H).status_code == 409                               # no repeat
    assert client.post(f"/v1/value/entries/{eid}/realize", headers=H, json={"report_id": noise["id"]}).status_code == 422  # noise is not value
    r = client.post(f"/v1/value/entries/{eid}/realize", headers=H, json={"report_id": good["id"]})
    e = r.json()
    assert r.status_code == 200 and e["status"] == "realized" and e["realized_by"] == "tester"
    assert 0 < e["realized_irr"] < e["realized_best_irr"] == good["saving_irr"]        # conservative < best estimate
    assert e["realized_irr"] == good["saving_irr_low"] and e["realized_days"] == 60


def test_one_saving_is_never_counted_twice(client):  # noqa: F811
    bid = _approved(client)
    good = _save(client, bid, 0.93).json()
    e1, e2, e3 = _validated(client), _validated(client), _validated(client)
    assert client.post(f"/v1/value/entries/{e1}/realize", headers=H, json={"report_id": good["id"]}).status_code == 200
    assert client.post(f"/v1/value/entries/{e2}/realize", headers=H, json={"report_id": good["id"]}).status_code == 409   # same report
    overlap = _save(client, bid, 0.93, start="2026-02-15", seed=8).json()
    assert client.post(f"/v1/value/entries/{e2}/realize", headers=H, json={"report_id": overlap["id"]}).status_code == 409  # overlapping dates
    later = _save(client, bid, 0.93, start="2026-06-01", seed=9).json()
    assert client.post(f"/v1/value/entries/{e3}/realize", headers=H, json={"report_id": later["id"]}).status_code == 200
    s = client.get("/v1/value/summary", headers=H).json()
    assert s["realized"]["count"] == 2 and s["validated"]["count"] == 1
    assert s["realized"]["realized_irr"] == good["saving_irr_low"] + later["saving_irr_low"]
    assert client.get("/v1/value/summary", headers=OTHER).json()["realized"]["count"] == 0
    assert client.post(f"/v1/value/entries/{e3}/validate", headers=OTHER).status_code == 404
