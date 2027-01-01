from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from app.config import get_settings
from tests.dbutil import as_tenant, migration_url
from tests.test_enpi_import_api import H, client  # noqa: F401

ANA, BOB = ({**H, "X-Test-User": n} for n in ("ana", "bob"))
NEW = {"name": "ISO 50006", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}


@pytest.fixture(autouse=True)
def sod_on(monkeypatch):
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "true")
    get_settings.cache_clear()


def _project(c):
    return c.post("/v1/projects", headers=ANA, json=NEW).json()["id"]


def _step(c, pid, code, hdr=ANA):
    return next(s for s in c.get(f"/v1/projects/{pid}", headers=hdr).json()["steps"] if s["code"] == code)


def _evidence(c, pid, code, hdr):
    r = c.post(f"/v1/projects/{pid}/steps/{code}/evidence", headers=hdr, json={"kind": "document", "title": "Bills 2025", "reference": "DOC-12"})
    assert r.status_code == 201


def _patch(c, pid, code, body, hdr):
    return c.patch(f"/v1/projects/{pid}/steps/{code}", headers=hdr, json=body)


def test_whoever_worked_on_a_step_cannot_close_it(client):  # noqa: F811
    pid = _project(client)
    assert _patch(client, pid, "S01", {"note": "Collected 12 months of bills."}, ANA).status_code == 200
    _evidence(client, pid, "S01", ANA)
    assert _step(client, pid, "S01")["worked_by"] == "ana"
    r = _patch(client, pid, "S01", {"status": "done"}, ANA)
    assert r.status_code == 403 and r.json()["detail"] == "separation_of_duties"
    assert _step(client, pid, "S01")["status"] == "todo"                                  # nothing changed
    assert _patch(client, pid, "S01", {"status": "done"}, BOB).status_code == 200
    done = _step(client, pid, "S01")
    assert (done["status"], done["worked_by"], done["updated_by"]) == ("done", "ana", "bob")   # the worker is not overwritten


def test_note_and_close_in_one_request_is_still_self_closure(client):  # noqa: F811
    pid = _project(client)
    r = _patch(client, pid, "S01", {"note": "evidence", "status": "done"}, ANA)
    assert r.status_code == 403
    s = _step(client, pid, "S01")
    assert s["status"] == "todo" and not s["note"] and s["worked_by"] is None              # atomic: no partial write


def test_not_applicable_is_guarded_too_and_reopening_makes_you_the_worker(client):  # noqa: F811
    pid = _project(client)
    _patch(client, pid, "S01", {"status": "doing"}, ANA)
    _evidence(client, pid, "S01", ANA)
    assert _patch(client, pid, "S01", {"status": "not_applicable"}, ANA).status_code == 403
    assert _patch(client, pid, "S01", {"status": "done"}, BOB).status_code == 200
    assert _patch(client, pid, "S01", {"status": "doing"}, BOB).status_code == 200         # bob reopens: bob is now the worker
    assert _patch(client, pid, "S01", {"status": "done"}, BOB).status_code == 403
    assert _patch(client, pid, "S01", {"status": "done"}, ANA).status_code == 200


def test_evidence_closes_the_untouched_step_loophole_and_policy_off_frees_it(client):  # noqa: F811
    pid = _project(client)
    assert _patch(client, pid, "S01", {"status": "done"}, ANA).status_code == 422          # nobody worked, no evidence: cannot close
    _evidence(client, pid, "S01", ANA)                                                      # attaching evidence IS work
    assert _patch(client, pid, "S01", {"status": "done"}, ANA).status_code == 403
    assert _patch(client, pid, "S01", {"status": "done"}, BOB).status_code == 200
    _patch(client, pid, "S02", {"note": "my work"}, ANA)
    _evidence(client, pid, "S02", ANA)
    client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False, "reason": "Single engineer on site."})
    assert _patch(client, pid, "S02", {"status": "done"}, ANA).status_code == 200


def test_migration_backfills_worked_by_for_open_steps_only(tmp_path):
    cfg = Config(str(Path(__file__).parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(__file__).parent.parent / "alembic"))
    url = migration_url(tmp_path)
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "0009")
    eng = create_engine(url)
    with eng.begin() as c:
        c.execute(text("INSERT INTO org_project (id, tenant_id, name, standard, edition, template_version, goal, created_by, created_at) "
                       "VALUES (1, 1, 'p', 'iso-50006', 'e', 1, 'implementation', 'x', '2026-01-01 00:00:00')"))
        for i, (st, who) in enumerate([("doing", "ana"), ("done", "bob")], start=1):
            c.execute(text("INSERT INTO project_step (tenant_id, project_id, code, position, phase, phase_title, title, summary, "
                           "depends_on, status, updated_by) VALUES (1, 1, :c, :i, 'A', 'ph', 't', 's', '[]', :s, :u)"),
                      dict(c=f"S0{i}", i=i, s=st, u=who))
    command.upgrade(cfg, "head")
    with eng.connect() as c:
        as_tenant(c, 1)
        rows = dict(c.execute(text("SELECT code, worked_by FROM project_step")).all())
    assert rows == {"S01": "ana", "S02": None}
