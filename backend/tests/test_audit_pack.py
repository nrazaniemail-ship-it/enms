import pytest
from sqlalchemy import select

from app.config import get_settings
from app.db import bind_tenant, get_session
from app.main import app
from app.projects.models import AuditPack, ProjectStep
from tests.test_enpi_import_api import H, client  # noqa: F401
from tests.test_policy import _validated

ANA, BOB = ({**H, "X-Test-User": n} for n in ("ana", "bob"))
OTHER = {"X-Tenant-ID": "2", "X-Test-User": "ana"}
XSS = "<script>alert(1)</script>"


@pytest.fixture(autouse=True)
def sod_on(monkeypatch):
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "true")
    get_settings.cache_clear()


def _evidence(c, pid, code, hdr, title="Bills 2025"):
    r = c.post(f"/v1/projects/{pid}/steps/{code}/evidence", headers=hdr, json={"kind": "document", "title": title, "reference": "DOC-1"})
    assert r.status_code == 201


def _scenario(c):
    pid = c.post("/v1/projects", headers=ANA, json={"name": "ISO 50006 <b>x</b>", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}).json()["id"]
    _evidence(c, pid, "S01", ANA, title=XSS)
    assert c.patch(f"/v1/projects/{pid}/steps/S01", headers=BOB, json={"status": "done"}).status_code == 200      # proper: ana worked, bob closed
    bid = _validated(c, ANA)
    c.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False, "reason": "Single engineer on site."})
    _evidence(c, pid, "S02", ANA)
    assert c.patch(f"/v1/projects/{pid}/steps/S02", headers=ANA, json={"status": "done"}).status_code == 200      # self-closed (policy off)
    assert c.post(f"/v1/enpi/baselines/{bid}/approve", headers=ANA).status_code == 200                              # self-approved
    db = next(app.dependency_overrides[get_session]())
    bind_tenant(db, 1)
    db.scalar(select(ProjectStep).where(ProjectStep.project_id == pid, ProjectStep.code == "S06")).status = "done"   # legacy: closed, no evidence
    db.commit()
    return pid


def test_pack_records_facts_flags_gaps_and_is_hash_sealed(client):  # noqa: F811
    pid = _scenario(client)
    made = client.post(f"/v1/projects/{pid}/audit-packs", headers=BOB)
    assert made.status_code == 201
    pk = client.get(f"/v1/audit-packs/{made.json()['id']}", headers=BOB).json()
    assert pk["integrity_ok"] is True and pk["digest"] == made.json()["digest"] and len(pk["digest"]) == 64
    codes = {f["code"]: f for f in pk["content"]["findings"]}
    assert {"CLOSED_WITHOUT_EVIDENCE", "SELF_CLOSED", "SELF_APPROVED_BASELINE", "SEPARATION_OF_DUTIES_OFF", "OPEN_STEPS"} <= set(codes)
    assert codes["SELF_CLOSED"]["refs"] == ["S02"] and codes["CLOSED_WITHOUT_EVIDENCE"]["refs"] == ["S06"]   # S01 was closed properly
    s01 = next(s for s in pk["content"]["steps"] if s["code"] == "S01")
    assert (s01["worked_by"], s01["closed_by"]) == ("ana", "bob")
    assert pk["content"]["policy"]["history"][0]["reason"] == "Single engineer on site."


def test_html_escapes_user_text_is_locked_down_and_shows_jalali(client):  # noqa: F811
    pid = _scenario(client)
    pid_pack = client.post(f"/v1/projects/{pid}/audit-packs", headers=BOB).json()["id"]
    r = client.get(f"/v1/audit-packs/{pid_pack}/html", headers=BOB)
    assert r.status_code == 200 and "&lt;script&gt;alert(1)&lt;/script&gt;" in r.text and "<script>" not in r.text
    assert "&lt;b&gt;x&lt;/b&gt;" in r.text                                               # project name escaped too
    assert r.headers["content-security-policy"].startswith("default-src 'none'") and r.headers["x-content-type-options"] == "nosniff"
    assert "۱۴۰" in r.text and "جداسازی وظایف: <span class=\"bad\">خاموش" in r.text      # Jalali year and policy state
    assert client.get(f"/v1/audit-packs/{pid_pack}", headers=BOB).json()["digest"] in r.text               # the seal is printed


def test_tampering_is_detected_and_packs_are_immutable_and_tenant_scoped(client):  # noqa: F811
    pid = _scenario(client)
    pack_id = client.post(f"/v1/projects/{pid}/audit-packs", headers=BOB).json()["id"]
    assert client.delete(f"/v1/audit-packs/{pack_id}", headers=BOB).status_code == 405
    assert client.put(f"/v1/audit-packs/{pack_id}", headers=BOB, json={}).status_code == 405
    assert client.get(f"/v1/audit-packs/{pack_id}", headers=OTHER).status_code == 404
    assert client.get(f"/v1/audit-packs/{pack_id}/html", headers=OTHER).status_code == 404
    assert client.get(f"/v1/projects/{pid}/audit-packs", headers=OTHER).json() == []
    assert client.post(f"/v1/projects/{pid}/audit-packs", headers=OTHER).status_code == 404
    db = next(app.dependency_overrides[get_session]())
    bind_tenant(db, 1)
    row = db.get(AuditPack, pack_id)
    row.content = {**row.content, "findings": []}                                         # someone quietly erases the findings
    db.commit()
    assert client.get(f"/v1/audit-packs/{pack_id}", headers=BOB).json()["integrity_ok"] is False
    assert "دستکاری شده است" in client.get(f"/v1/audit-packs/{pack_id}/html", headers=BOB).text
    assert client.get(f"/v1/projects/{pid}/audit-packs", headers=BOB).json()[0]["integrity_ok"] is False      # the list says so too


def test_jalali_known_dates():
    from datetime import date
    from app.projects.jalali import to_jalali
    assert to_jalali(date(2026, 3, 21)) == (1405, 1, 1) and to_jalali(date(2026, 12, 24)) == (1405, 10, 3)
    assert to_jalali(date(2024, 3, 20)) == (1403, 1, 1) and to_jalali(date(2026, 3, 20)) == (1404, 12, 29)


def test_pack_lists_non_routine_events_and_flags_self_approval_and_pending(client):  # noqa: F811
    b = client.post("/v1/enpi/boundaries", headers=ANA, data={"code": "M", "name": "m", "carriers": "gas"}).json()["id"]
    pid = client.post("/v1/projects", headers=ANA, json={"name": "Pack events", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}).json()["id"]
    ev = lambda note: client.post("/v1/enpi/events", headers=ANA, json={"boundary_id": b, "kind": "outage", "start_date": "2026-02-01",  # noqa: E731
                                                                         "end_date": "2026-02-03", "handling": "exclude", "note": note}).json()["id"]
    good, selfie, pending = ev("Refractory repair, approved."), ev("Self approved outage <b>x</b>."), ev("Waiting for a second person.")
    client.put("/v1/policy", headers=ANA, json={"segregation_of_duties": False, "reason": "Single engineer on site."})
    assert client.post(f"/v1/enpi/events/{selfie}/approve", headers=ANA).status_code == 200            # allowed only because the policy is off
    assert client.post(f"/v1/enpi/events/{good}/approve", headers=BOB).status_code == 200
    pk = client.post(f"/v1/projects/{pid}/audit-packs", headers=BOB).json()["id"]
    c = client.get(f"/v1/audit-packs/{pk}", headers=BOB).json()["content"]
    codes = {f["code"]: f for f in c["findings"]}
    assert codes["SELF_APPROVED_EVENT"]["refs"] == [str(selfie)] and codes["PENDING_EVENTS"]["refs"] == [str(pending)]
    assert set(codes["NON_ROUTINE_EVENTS_APPLIED"]["refs"]) == {str(good), str(selfie)}
    assert [e["status"] for e in c["events"]] == ["approved", "approved", "pending"]
    html = client.get(f"/v1/audit-packs/{pk}/html", headers=BOB).text
    assert "رویدادهای غیرروتین" in html and "&lt;b&gt;x&lt;/b&gt;" in html and "<b>x</b>" not in html   # user text escaped here too
