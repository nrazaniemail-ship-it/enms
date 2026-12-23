import pytest
from sqlalchemy import func, select

from app.auth.models import SecurityEvent
from app.config import get_settings
from app.db import get_session
from app.main import app
from tests.test_enpi_import_api import H, client, xlsx  # noqa: F401
from tests.synthetic_plant import plate_mill_daily

ANA = {**H, "X-Test-User": "ana"}
T2 = {"X-Tenant-ID": "2", "X-Test-User": "ana"}


@pytest.fixture(autouse=True)
def sod_default_on(monkeypatch):
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "true")
    get_settings.cache_clear()


def _validated(c, hdr=ANA, _n=iter(range(1000))):
    n = next(_n)                                     # unique codes: duplicates are (correctly) 409
    b = c.post("/v1/enpi/boundaries", headers=hdr, data={"code": f"M{n}", "name": "m", "carriers": "gas"}).json()["id"]
    d = c.post("/v1/enpi/definitions", headers=hdr, data={"code": f"G{n}", "name": "g", "boundary_id": b,
                                                        "expression_type": "statistical_model"}).json()["id"]
    r = c.post("/v1/enpi/baselines", headers=hdr, files={"file": ("a.xlsx", xlsx(plate_mill_daily(180, seed=1)))},
               data={"enpi_id": d, "target": "gas_m3", "drivers": "slab_t,hold_h,charge_temp_c"})
    return r.json()["id"]


def test_default_then_per_organisation_override(client):  # noqa: F811
    assert client.get("/v1/policy", headers=ANA).json()["source"] == "default"
    bid = _validated(client)
    assert client.post(f"/v1/enpi/baselines/{bid}/approve", headers=ANA).status_code == 403
    off = client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False,
                                                     "reason": "Plant has a single energy manager until March."})
    assert off.status_code == 200 and off.json()["source"] == "organisation" and off.json()["updated_by"] == "ana"
    assert client.post(f"/v1/enpi/baselines/{bid}/approve", headers=ANA).status_code == 200   # this organisation: allowed
    assert client.get("/v1/policy", headers=T2).json()["segregation_of_duties"] is True          # another one: still enforced
    client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": True})
    assert client.post(f"/v1/enpi/baselines/{_validated(client)}/approve", headers=ANA).status_code == 403


def test_switching_off_needs_a_reason_and_every_change_is_logged(client):  # noqa: F811
    assert client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False}).status_code == 422
    assert client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False, "reason": "short"}).status_code == 422
    assert client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False, "reason": "x" * 12}).status_code == 200
    assert client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": True}).status_code == 200
    db = next(app.dependency_overrides[get_session]())
    assert db.scalar(select(func.count()).select_from(SecurityEvent).where(SecurityEvent.kind == "policy_changed")) == 2
