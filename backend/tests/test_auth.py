import pytest

from app.auth import core
from app.auth.models import Membership, User
from app.db import get_session
from app.main import app
from tests.test_enpi_import_api import client  # noqa: F401

PW = "correct-horse-battery"


@pytest.fixture()
def auth(client):  # noqa: F811
    for dep in (core.tenant, core.reader, core.writer, core.approver, core.admin, core.portal_admin):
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
    assert auth.post("/v1/auth/logout").status_code == 403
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


def test_email_is_not_a_login_identifier(auth):
    db = next(app.dependency_overrides[get_session]())
    user = User(username="email-only-contact", email="contact@example.test", password_hash=core.hasher.hash(PW))
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=92, role="energy_manager", portal="club"))
    db.commit()
    assert auth.post("/v1/auth/login", json={"email": "contact@example.test", "password": PW, "portal": "club"}).status_code == 422
    auth.cookies.clear()
    assert auth.post("/v1/auth/login", json={"username": "email-only-contact", "password": PW, "portal": "club"}).status_code == 200


def test_login_is_scoped_to_selected_portal(auth):
    db = next(app.dependency_overrides[get_session]())
    user = User(username="center-user", password_hash=core.hasher.hash(PW))
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=90, role="center_head", portal="center"))
    db.commit()
    auth.cookies.clear()
    assert auth.post("/v1/auth/login", json={"username": "center-user", "password": PW, "portal": "club"}).status_code == 401
    auth.cookies.clear()
    response = auth.post("/v1/auth/login", json={"username": "center-user", "password": PW, "portal": "center"})
    assert response.status_code == 200
    assert response.json()["portal"] == "center"
    assert auth.get("/v1/auth/me").json()["portal"] == "center"


def test_temporary_password_requires_rotation_before_domain_access(auth):
    db = next(app.dependency_overrides[get_session]())
    user = User(username="temp-user", password_hash=core.hasher.hash("1567"), must_change_password=True)
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=91, role="energy_manager", portal="club"))
    db.commit()
    auth.cookies.clear()
    response = auth.post("/v1/auth/login", json={"username": "temp-user", "password": "1567", "portal": "club"})
    assert response.status_code == 200 and response.json()["must_change_password"] is True
    assert auth.get("/v1/auth/me").status_code == 200
    blocked = boundary(auth, csrf(auth))
    assert blocked.status_code == 403
    assert blocked.headers.get("x-nemo-auth-action") == "change-password"
    changed = auth.post("/v1/auth/password/change", json={"current_password": "1567", "new_password": "a-strong-new-password"}, headers=csrf(auth))
    assert changed.status_code == 204
    auth.cookies.clear()
    again = auth.post("/v1/auth/login", json={"username": "temp-user", "password": "a-strong-new-password", "portal": "club"})
    assert again.status_code == 200 and again.json()["must_change_password"] is False

def test_portal_bulk_reset_is_tenant_and_portal_scoped(auth):
    from app.auth.models import AuthSession

    db = next(app.dependency_overrides[get_session]())
    admin_user = User(username="club-admin", password_hash=core.hasher.hash(PW))
    club_user = User(username="club-member", password_hash=core.hasher.hash(PW))
    center_user = User(username="center-member", password_hash=core.hasher.hash(PW))
    other_tenant_user = User(username="other-club-member", password_hash=core.hasher.hash(PW))
    dual_portal_user = User(username="dual-portal-member", password_hash=core.hasher.hash(PW))
    db.add_all([admin_user, club_user, center_user, other_tenant_user, dual_portal_user])
    db.flush()
    db.add_all([
        Membership(user_id=admin_user.id, tenant_id=50, role="club_head", portal="club"),
        Membership(user_id=club_user.id, tenant_id=50, role="operator", portal="club"),
        Membership(user_id=center_user.id, tenant_id=50, role="assessor", portal="center"),
        Membership(user_id=other_tenant_user.id, tenant_id=51, role="operator", portal="club"),
        Membership(user_id=dual_portal_user.id, tenant_id=50, role="club_head", portal="club"),
        Membership(user_id=dual_portal_user.id, tenant_id=52, role="center_head", portal="center"),
    ])
    db.commit()

    from fastapi.testclient import TestClient
    center_client = TestClient(app, base_url="https://testserver")
    center_login = center_client.post("/v1/auth/login", json={
        "username": "dual-portal-member", "password": PW, "portal": "center"
    })
    assert center_login.status_code == 200

    response = auth.post("/v1/auth/login", json={"username": "club-admin", "password": PW, "portal": "club"})
    assert response.status_code == 200
    result = auth.post("/v1/users/password/reset-all", headers=csrf(auth))
    assert result.status_code == 200
    assert result.json()["reset_count"] == 3
    grants = result.json()["recovery_grants"]
    assert len(grants) == 3 and all(len(item["recovery_token"]) >= 40 for item in grants)

    db.expire_all()
    for user_id in (admin_user.id, club_user.id):
        user = db.get(User, user_id)
        assert user.must_change_password is False
        assert not core.verify(user.password_hash, PW)
        assert not core.verify(user.password_hash, "1567")
        assert user.recovery_token_hash is not None
    for user_id in (center_user.id, other_tenant_user.id):
        user = db.get(User, user_id)
        assert user.must_change_password is False
        assert core.verify(user.password_hash, PW)
    dual = db.get(User, dual_portal_user.id)
    assert dual.must_change_password is False
    assert not core.verify(dual.password_hash, PW)
    assert dual.recovery_token_hash is not None
    # The affected account's Center session is also revoked because credentials are global per user.
    assert center_client.get("/v1/auth/me").status_code == 401

    # The reset revokes the administrator's own session too.
    assert auth.get("/v1/auth/me").status_code == 401


def test_new_portal_user_gets_single_use_activation_grant(auth):
    db = next(app.dependency_overrides[get_session]())
    admin_user = User(username="center-admin", password_hash=core.hasher.hash(PW))
    db.add(admin_user)
    db.flush()
    db.add(Membership(user_id=admin_user.id, tenant_id=70, role="center_head", portal="center"))
    db.commit()

    assert auth.post("/v1/auth/login", json={"username": "center-admin", "password": PW, "portal": "center"}).status_code == 200
    created = auth.post("/v1/users", json={"username": "new-assessor", "role": "assessor"}, headers=csrf(auth))
    assert created.status_code == 201
    assert created.json()["portal"] == "center"
    assert created.json()["must_change_password"] is False
    activation = created.json()["recovery_token"]
    assert len(activation) >= 40
    assert auth.post("/v1/auth/recovery/redeem", json={"token": activation, "new_password": "new-assessor-strong-password"}).status_code == 204

    auth.cookies.clear()
    login_response = auth.post("/v1/auth/login", json={"username": "new-assessor", "password": "new-assessor-strong-password", "portal": "center"})
    assert login_response.status_code == 200
    assert login_response.json()["must_change_password"] is False
    assert auth.post("/v1/auth/login", json={"username": "new-assessor", "password": "new-assessor-strong-password", "portal": "club"}).status_code == 401


def test_portal_sessions_are_separate_and_bound_to_their_memberships(auth):
    from fastapi.testclient import TestClient

    db = next(app.dependency_overrides[get_session]())
    user = User(username="dual-portal-user", password_hash=core.hasher.hash(PW))
    db.add(user)
    db.flush()
    db.add_all([
        Membership(user_id=user.id, tenant_id=301, role="club_head", portal="club"),
        Membership(user_id=user.id, tenant_id=302, role="center_head", portal="center"),
    ])
    db.commit()

    club_client = TestClient(app, base_url="https://testserver")
    center_client = TestClient(app, base_url="https://testserver")
    club_login = club_client.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club"})
    center_login = center_client.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "center"})
    assert club_login.status_code == center_login.status_code == 200
    assert club_client.get("/v1/auth/me").json()["portal"] == "club"
    assert center_client.get("/v1/auth/me").json()["portal"] == "center"
    assert club_client.cookies["nemo_session"] != center_client.cookies["nemo_session"]

    # Each cookie remains tied to its original membership; switching the browser's intended portal
    # cannot mutate the server-side session's tenant or role.
    assert club_client.get("/v1/users").status_code == 200
    assert center_client.get("/v1/users").status_code == 200
    assert club_client.get("/v1/auth/me").json()["tenant_id"] == 301
    assert center_client.get("/v1/auth/me").json()["tenant_id"] == 302


def test_login_requires_json_and_throttles_ip_failures(auth):
    from app.config import get_settings

    settings = get_settings()
    original_limit = settings.ip_max_failures
    settings.ip_max_failures = 2
    try:
        form = auth.post("/v1/auth/login", data={"username": "missing", "password": "wrong"})
        assert form.status_code == 422  # FastAPI rejects form payloads before the JSON-only handler runs
        for _ in range(2):
            response = auth.post("/v1/auth/login", json={"username": "missing", "password": "wrong"})
            assert response.status_code == 401
        limited = auth.post("/v1/auth/login", json={"username": "missing", "password": "wrong"})
        assert limited.status_code == 429
    finally:
        settings.ip_max_failures = original_limit
