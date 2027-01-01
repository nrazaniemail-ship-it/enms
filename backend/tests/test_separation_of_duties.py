import pytest

from app.config import get_settings
from tests.test_enpi_import_api import H, client  # noqa: F401
from tests.test_enpi_import_api import xlsx
from tests.test_value_ledger import BASIS
from tests.synthetic_plant import plate_mill_daily

ANA, BOB, CAT = ({**H, "X-Test-User": n} for n in ("ana", "bob", "cat"))


@pytest.fixture(autouse=True)
def sod_on(monkeypatch):
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "true")
    get_settings.cache_clear()


def _validated_baseline(c):
    b = c.post("/v1/enpi/boundaries", headers=ANA, data={"code": "M", "name": "m", "carriers": "gas"}).json()["id"]
    d = c.post("/v1/enpi/definitions", headers=ANA, data={"code": "G", "name": "g", "boundary_id": b,
                                                        "expression_type": "statistical_model"}).json()["id"]
    r = c.post("/v1/enpi/baselines", headers=ANA, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
               data={"enpi_id": d, "target": "gas_m3", "drivers": "slab_t,hold_h,charge_temp_c"})
    assert r.json()["status"] == "validated"
    return r.json()["id"]


def test_creator_cannot_approve_own_baseline_but_a_colleague_can(client):  # noqa: F811
    bid = _validated_baseline(client)
    r = client.post(f"/v1/enpi/baselines/{bid}/approve", headers=ANA)
    assert r.status_code == 403 and r.json()["detail"] == "separation_of_duties"
    assert client.get("/v1/enpi/baselines", headers=ANA).json()[0]["status"] == "validated"   # nothing changed
    ok = client.post(f"/v1/enpi/baselines/{bid}/approve", headers=BOB)
    assert ok.status_code == 200 and ok.json()["approved_by"] == "bob"


def test_switching_the_policy_off_is_explicit(client, monkeypatch):  # noqa: F811
    bid = _validated_baseline(client)
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "false")
    get_settings.cache_clear()
    assert client.post(f"/v1/enpi/baselines/{bid}/approve", headers=ANA).status_code == 200


def test_value_ledger_needs_three_independent_people(client):  # noqa: F811
    bid = _approved_baseline_by_bob(client)
    report = client.post("/v1/enpi/monitoring/reports", headers=CAT, files={"file": ("m.xlsx", xlsx(
        plate_mill_daily(60, seed=7, start="2026-01-01", gas_factor=0.93)))},
        data={"baseline_id": bid, "price_irr_per_unit": "40000"}).json()
    eid = client.post("/v1/value/entries", headers=ANA, json={"title": "Tuning", "basis": BASIS, "amount_irr_month": 5_000_000}).json()["id"]
    assert client.post(f"/v1/value/entries/{eid}/validate", headers=ANA).json()["detail"] == "separation_of_duties"
    assert client.post(f"/v1/value/entries/{eid}/validate", headers=BOB).status_code == 200
    body = {"report_id": report["id"]}
    assert client.post(f"/v1/value/entries/{eid}/realize", headers=ANA, json=body).status_code == 403   # wrote the estimate
    assert client.post(f"/v1/value/entries/{eid}/realize", headers=CAT, json=body).status_code == 403   # produced the numbers
    assert client.post(f"/v1/value/entries/{eid}/realize", headers=BOB, json=body).status_code == 200


def _approved_baseline_by_bob(c):
    bid = _validated_baseline(c)
    assert c.post(f"/v1/enpi/baselines/{bid}/approve", headers=BOB).status_code == 200
    return bid
