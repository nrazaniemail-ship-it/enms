import pytest

from app.auth import core
from app.auth.models import Membership, User
from app.db import get_session
from app.main import app
from tests.test_enpi_import_api import client  # noqa: F401

PW = "correct-horse-battery"


@pytest.fixture()
def auth(client):  # noqa: F811
    for dep in (core.tenant, core.reader, core.writer, core.approver, core.admin):
        app.dependency_overrides.pop(dep, None)
    db = next(app.dependency_overrides[get_session]())
    for name, tid, role in [("sara", 1, "energy_manager"), ("omid", 2, "operator")]:
        u = User(username=name, password_hash=core.hasher.hash(PW))
        db.add(u)
        db.flush()
        db.add(Membership(user_id=u.id, tenant_id=tid, role=role))
    db.commit()
    client.base_url = "https://testserver"  # Secure cookies
    return client


def login(c, name="sara", pw=PW):
    return c.post("/v1/auth/login", json={"username": name, "password": pw})


def boundary(c, headers):
    return c.post("/v1/enpi/boundaries", headers=headers, data={"code": "M", "name": "m", "carriers": "gas"})


def csrf(c):
    return {"X-CSRF-Token": c.cookies["nemo_csrf"]}


def test_header_alone_gives_no_access(auth):
    assert boundary(auth, {"X-Tenant-ID": "1"}).status_code == 401


def test_csrf_logout_and_revocation(auth):
    assert login(auth).status_code == 200
    assert boundary(auth, {}).status_code == 403
    assert boundary(auth, csrf(auth)).status_code == 201
    stolen = auth.cookies["nemo_session"]
    assert auth.post("/v1/auth/logout", headers=csrf(auth)).status_code == 204
    auth.cookies.set("nemo_session", stolen)
    assert auth.get("/v1/auth/me").status_code == 401


def test_operator_cannot_write(auth):
    login(auth, "omid")
    assert boundary(auth, csrf(auth)).status_code == 403


def test_lockout_hides_cause(auth):
    for _ in range(5):
        assert login(auth, pw="wrong").status_code == 401
    assert login(auth).json() == {"detail": "invalid credentials"}
