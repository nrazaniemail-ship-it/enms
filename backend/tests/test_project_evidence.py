from tests.test_enpi_import_api import H, client  # noqa: F401

OTHER = {"X-Tenant-ID": "2"}
NEW = {"name": "ISO 50006", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}
DOC = {"kind": "document", "title": "Bills 2025", "reference": "DOC-12"}


def _project(c):
    return c.post("/v1/projects", headers=H, json=NEW).json()["id"]


def _ev(c, pid, code, body=DOC, hdr=H):
    return c.post(f"/v1/projects/{pid}/steps/{code}/evidence", headers=hdr, json=body)


def _patch(c, pid, code, body, hdr=H):
    return c.patch(f"/v1/projects/{pid}/steps/{code}", headers=hdr, json=body)


def _step(c, pid, code):
    return next(s for s in c.get(f"/v1/projects/{pid}", headers=H).json()["steps"] if s["code"] == code)


def test_done_needs_live_evidence_and_voiding_removes_it(client):  # noqa: F811
    pid = _project(client)
    r = _patch(client, pid, "S01", {"status": "done"})
    assert r.status_code == 422 and r.json()["detail"] == "evidence_required"
    assert _ev(client, pid, "S01", {"kind": "link", "title": "Portal", "reference": "ftp://x"}).status_code == 422
    first = _ev(client, pid, "S01").json()["id"]
    assert _ev(client, pid, "S01", {"kind": "link", "title": "Portal", "reference": "https://example.org/a"}).status_code == 201
    void = lambda i, why="Wrong year attached.": client.post(f"/v1/projects/{pid}/steps/S01/evidence/{i}/void", headers=H, json={"reason": why})  # noqa: E731
    assert void(first, "no").status_code == 422                                   # a reason is mandatory
    assert void(first).status_code == 200 and void(first).status_code == 409      # voided once
    assert void(9999).status_code == 404
    second = [e["id"] for e in _step(client, pid, "S01")["evidence"] if not e["voided"]][0]
    assert void(second).status_code == 200
    assert _patch(client, pid, "S01", {"status": "done"}).status_code == 422      # only voided evidence left
    assert _ev(client, pid, "S01").status_code == 201
    assert _patch(client, pid, "S01", {"status": "done"}).status_code == 200
    ev = _step(client, pid, "S01")["evidence"]
    assert [e["voided"] for e in ev] == [True, True, False] and ev[0]["void_reason"] == "Wrong year attached."   # history kept
    assert _ev(client, pid, "S01").status_code == 409                              # a closed step's file is frozen
    assert client.post(f"/v1/projects/{pid}/steps/S01/evidence/{second}/void", headers=H, json={"reason": "late change"}).status_code == 409


def test_not_applicable_needs_a_written_justification(client):  # noqa: F811
    pid = _project(client)
    r = _patch(client, pid, "S01", {"status": "not_applicable"})
    assert r.status_code == 422 and r.json()["detail"] == "justification_required"
    assert _patch(client, pid, "S01", {"status": "not_applicable", "note": "too short"}).status_code == 422
    ok = _patch(client, pid, "S01", {"status": "not_applicable", "note": "No other site; scope is one plant."})
    assert ok.status_code == 200 and _step(client, pid, "S01")["note"].startswith("No other site")


def test_system_seen_facts_count_as_evidence_and_are_labelled(client):  # noqa: F811
    pid = _project(client)
    _ev(client, pid, "S02")
    assert _patch(client, pid, "S02", {"status": "done"}).status_code == 200
    assert _patch(client, pid, "S03", {"status": "done"}).status_code == 422       # no boundary in the system yet
    client.post("/v1/enpi/boundaries", headers=H, data={"code": "M", "name": "m", "carriers": "gas"})
    assert _patch(client, pid, "S03", {"status": "done"}).status_code == 200       # the system sees it: no manual upload needed
    ev = _step(client, pid, "S03")["evidence"]
    assert [(e["kind"], e["reference"]) for e in ev] == [("system", "boundary_exists")]


def test_evidence_is_tenant_scoped(client):  # noqa: F811
    pid = _project(client)
    assert _ev(client, pid, "S01", hdr=OTHER).status_code == 404
    e = _ev(client, pid, "S01").json()["id"]
    assert client.post(f"/v1/projects/{pid}/steps/S01/evidence/{e}/void", headers=OTHER, json={"reason": "not yours"}).status_code == 404
