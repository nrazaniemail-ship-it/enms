import pytest
from sqlalchemy import func, select

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from app.auth.models import SecurityEvent
from app.config import get_settings
from tests.dbutil import as_tenant, migration_url
from app.db import bind_tenant, get_session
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
    # The audit table is RLS-protected; the assertion must run in the same tenant context.
    bind_tenant(db, 1)
    assert db.scalar(select(func.count()).select_from(SecurityEvent).where(SecurityEvent.kind == "policy_changed")) == 2


def test_history_keeps_every_reason_even_after_switching_back(client):  # noqa: F811
    client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False, "reason": "Single manager until March."})
    client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": True, "reason": "Second manager hired in March."})
    h = client.get("/v1/policy/history", headers=ANA).json()
    assert [(x["previous_value"], x["segregation_of_duties"], x["reason"]) for x in h] == [
        (False, True, "Second manager hired in March."), (True, False, "Single manager until March.")]
    assert all(x["changed_by"] == "ana" and x["changed_at"] for x in h)
    assert client.get("/v1/policy", headers=ANA).json()["reason"] == "Second manager hired in March."
    assert client.get("/v1/policy/history", headers=T2).json() == []                      # other organisation sees nothing


def test_migration_copies_existing_policies_into_history(tmp_path):
    cfg = Config(str(Path(__file__).parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(__file__).parent.parent / "alembic"))
    url = migration_url(tmp_path)
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "0008")
    eng = create_engine(url)
    with eng.begin() as c:
        c.execute(text("INSERT INTO tenant_policy VALUES (7, FALSE, 'Legacy reason text', 'olduser', '2026-01-02 03:04:05')"))
    command.upgrade(cfg, "head")
    with eng.connect() as c:
        as_tenant(c, 7)
        row = c.execute(text("SELECT tenant_id, segregation_of_duties, reason, changed_by FROM tenant_policy_history")).one()
    assert (row[0], bool(row[1]), row[2], row[3]) == (7, False, "Legacy reason text", "olduser")
