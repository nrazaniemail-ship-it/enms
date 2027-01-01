from app.standards import catalog, paths
from tests.test_api import good_bill  # noqa: F401
from tests.test_enpi_import_api import H, client  # noqa: F401

OTHER = {"X-Tenant-ID": "2"}
NEW = {"name": "ISO 50006 کارخانه", "standard": "iso-50006", "goal": "implementation"}


def test_catalog_is_consistent():
    slugs = [c["slug"] for c in catalog.CATALOG]
    assert len(slugs) == len(set(slugs))
    assert [c["slug"] for c in catalog.CATALOG if c["certifiable"]] == ["iso-50001"]  # only 50001 is certifiable
    assert all(c["verified_on"] for c in catalog.CATALOG if c["verified"])
    for slug, path in paths.PATHS.items():
        steps = path["steps"]
        codes = [x["code"] for x in steps]
        assert len(codes) == len(set(codes)) and catalog.get(slug)["path_available"]
        assert all(set(x["depends_on"]) <= set(codes) and x["code"] not in x["depends_on"] for x in steps)
        assert all(d < x["code"] for x in steps for d in x["depends_on"])  # no forward references, so no cycles
        # a step that is always created must never wait for a goal-specific step
        goal_only = {x["code"] for x in steps if x["only_goal"]}
        assert all(not (set(x["depends_on"]) & goal_only) for x in steps if not x["only_goal"])
        assert all(x["ref_standard"] in (None, *paths.PATHS) for x in steps)
    assert {c["slug"] for c in catalog.CATALOG if c["path_available"]} == set(paths.PATHS) | paths.STARTER_SLUGS
    assert all(paths.path_for(c["slug"]) for c in catalog.CATALOG if c["path_available"])
    assert all(c["path_level"] == ("detailed" if c["slug"] in paths.PATHS else "starter")
               for c in catalog.CATALOG if c["path_available"])


def test_iso50001_certification_goal_adds_steps(client):  # noqa: F811
    def make(goal):
        pid = client.post("/v1/projects", headers=H, json={"name": "پروژه ۵۰۰۰۱", "standard": "iso-50001", "goal": goal}).json()["id"]
        return client.get(f"/v1/projects/{pid}", headers=H).json()
    assert make("implementation")["progress"]["total"] == 25
    cert = make("certification")
    assert cert["progress"]["total"] == 28 and cert["steps"][-1]["phase_title"] == "اخذ گواهینامه"
    # 50001 step S08 points to the 50006 how-to; once a 50006 project exists it is linked
    s08 = next(x for x in cert["steps"] if x["code"] == "S08")
    assert s08["ref_standard"] == "iso-50006" and s08["ref_project_id"] is None
    p6 = client.post("/v1/projects", headers=H, json=NEW).json()["id"]
    cert = client.get(f"/v1/projects/{cert['id']}", headers=H).json()
    assert next(x for x in cert["steps"] if x["code"] == "S08")["ref_project_id"] == p6


def test_project_rules(client):  # noqa: F811
    assert client.post("/v1/projects", headers=H, json={**NEW, "goal": "certification"}).status_code == 422
    starter = client.post("/v1/projects", headers=H, json={**NEW, "standard": "iso-50005"})
    assert starter.status_code == 201
    starter_detail = client.get(f"/v1/projects/{starter.json()['id']}", headers=H).json()
    assert starter_detail["template_kind"] == "starter" and starter_detail["progress"]["total"] == 4
    assert client.post("/v1/projects", headers=H, json={**NEW, "standard": "iso-50003"}).status_code == 422  # certification-body standard is not an org implementation package
    assert client.post("/v1/projects", headers=H, json={**NEW, "standard": "nope"}).status_code == 404
    r = client.post("/v1/projects", headers=H, json=NEW)
    assert r.status_code == 201
    pid = r.json()["id"]
    d = client.get(f"/v1/projects/{pid}", headers=H).json()
    assert d["progress"] == {"done": 0, "total": 13} and d["edition"] == "ISO 50006:2023"
    assert client.get(f"/v1/projects/{pid}", headers=OTHER).status_code == 404
    assert client.get("/v1/projects", headers=OTHER).json() == []


def test_dependencies_and_signals(client):  # noqa: F811
    pid = client.post("/v1/projects", headers=H, json=NEW).json()["id"]
    url = lambda c: f"/v1/projects/{pid}/steps/{c}"  # noqa: E731

    def evidence(code):
        r = client.post(f"/v1/projects/{pid}/steps/{code}/evidence", headers=H, json={"kind": "document", "title": "doc", "reference": "DOC-1"})
        assert r.status_code == 201

    blocked = client.patch(url("S03"), headers=H, json={"status": "done"})
    assert blocked.status_code == 409 and blocked.json()["detail"]["unmet"] == ["S02"]
    evidence("S02")
    assert client.patch(url("S02"), headers=H, json={"status": "done", "note": "ok"}).status_code == 200
    evidence("S03")
    assert client.patch(url("S03"), headers=H, json={"status": "done"}).status_code == 200
    assert client.patch(url("S03"), headers=H, json={"status": "bogus"}).status_code == 422
    assert client.patch(url("S03"), headers=OTHER, json={"status": "done"}).status_code == 404
    # a boundary in the system suggests (but does not complete) step S03
    client.post("/v1/enpi/boundaries", headers=H, data={"code": "M", "name": "m", "carriers": "gas"})
    s = {x["code"]: x for x in client.get(f"/v1/projects/{pid}", headers=H).json()["steps"]}
    assert s["S03"]["status"] == "done" and s["S07"]["suggested_done"] is False
    client.patch(url("S03"), headers=H, json={"status": "todo"})
    s = {x["code"]: x for x in client.get(f"/v1/projects/{pid}", headers=H).json()["steps"]}
    assert s["S03"]["suggested_done"] is True and s["S03"]["status"] == "todo"

def test_standards_catalog_and_paths_are_public(client):  # noqa: F811
    # Standards are public reference metadata; project operations remain protected.
    from app.auth import core
    from app.main import app
    app.dependency_overrides.pop(core.reader, None)
    catalogue = client.get("/v1/standards")
    assert catalogue.status_code == 200
    entries = {item["slug"]: item for item in catalogue.json()}
    assert "iso-50001" in entries and "iso-50006" in entries
    assert client.get("/v1/standards/iso-50006").json()["path"]["steps"]
    assert client.get("/v1/standards/iso-50001").json()["path"]["steps"]
    assert client.get("/v1/standards/iso-50004").json()["path"]["kind"] == "starter"
    assert client.get("/v1/standards/not-a-standard").status_code == 404

