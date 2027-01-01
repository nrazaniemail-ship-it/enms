import pytest
from sqlalchemy import select

from app.auth import core
from app.auth.models import AuthOutbox, Membership, User
from app.db import get_session
from app.main import app
from tests.test_enpi_import_api import client  # noqa: F401

PW = "correct-horse-battery"


@pytest.fixture()
def auth(client):  # noqa: F811
    for dep in (core.tenant, core.reader, core.writer, core.approver, core.admin, core.portal_admin):
        app.dependency_overrides.pop(dep, None)
    db = next(app.dependency_overrides[get_session]())
    for name, tid, role in [("boss", 1, "admin"), ("sara", 1, "energy_manager"), ("other", 2, "admin")]:
        u = User(username=name, display_name=name.title(), email=f"{name}@example.test",
                 password_hash=core.hasher.hash(PW))
        db.add(u)
        db.flush()
        db.add(Membership(user_id=u.id, tenant_id=tid, role=role))
    db.commit()
    client.base_url = "https://testserver"
    return client


def login(c, name):
    c.cookies.clear()
    assert c.post("/v1/auth/login", json={"username": name, "password": PW}).status_code == 200
    return {"X-CSRF-Token": c.cookies["nemo_csrf"]}


def ids(c):
    return {u["username"]: u["id"] for u in c.get("/v1/users").json()}


def test_only_admin_and_only_own_tenant(auth):
    login(auth, "sara")
    assert auth.get("/v1/users").status_code == 403
    h = login(auth, "boss")
    assert set(ids(auth)) == {"boss", "sara"}
    sara_id = ids(auth)["sara"]
    other_h = login(auth, "other")
    assert set(ids(auth)) == {"other"}
    assert auth.patch(f"/v1/users/{sara_id}", json={"role": "operator"}, headers=other_h).status_code == 404
    login(auth, "boss")
    assert auth.get("/v1/users").json()[0]["role"] in core.READ and h


def test_create_validates_and_hides_foreign_usernames(auth):
    h = login(auth, "boss")
    ok = auth.post("/v1/users", json={"username": "Reza", "display_name": "Reza User",
        "email": "reza@example.test", "role": "operator"}, headers=h)
    assert ok.status_code == 201 and ok.json()["username"] == "reza"
    assert ok.json()["display_name"] == "Reza User"
    assert ok.json()["must_change_password"] is True
    assert ok.json()["activation_email_queued"] is True
    assert "recovery_token" not in ok.json()
    assert auth.post("/v1/users", json={"username": "x1y", "display_name": "X One",
        "email": "x1y@example.test", "role": "operator"}, headers=h).status_code == 201
    assert auth.post("/v1/users", json={"username": "newbie", "display_name": "Newbie",
        "email": "newbie@example.test", "role": "god"}, headers=h).status_code == 422
    assert auth.post("/v1/users", json={"username": "other", "display_name": "Other Duplicate",
        "email": "other2@example.test", "role": "operator"}, headers=h).status_code == 409


def test_deactivation_kills_live_sessions_and_self_lockout_blocked(auth):
    sara_h = login(auth, "sara")
    sara_cookies = dict(auth.cookies)
    h = login(auth, "boss")
    sid = ids(auth)["sara"]
    assert auth.patch(f"/v1/users/{ids(auth)['boss']}", json={"role": "operator"}, headers=h).status_code == 409
    assert auth.patch(f"/v1/users/{sid}", json={"is_active": False}, headers=h).status_code == 200
    auth.cookies.clear()
    for k, v in sara_cookies.items():
        auth.cookies.set(k, v)
    assert auth.get("/v1/auth/me").status_code == 401 and sara_h


def test_portal_wide_reset_revokes_sessions_and_forces_change(auth):
    h = login(auth, "boss")
    response = auth.post("/v1/users/password/reset-all", headers=h)
    assert response.status_code == 200
    assert response.json()["reset_count"] == 2
    assert response.json()["recovery_emails_queued"] == 2
    assert "recovery_grants" not in response.json() and "recovery_token" not in response.text
    db = next(app.dependency_overrides[get_session]())
    from app.auth.outbox import decrypt_outbox_payload
    from urllib.parse import parse_qs, urlparse
    row = db.scalar(select(AuthOutbox).where(AuthOutbox.recipient == "boss@example.test"))
    link = decrypt_outbox_payload(row)["text"].splitlines()[2]
    boss_grant = parse_qs(urlparse(link).fragment)["token"][0]
    auth.cookies.clear()
    assert auth.post("/v1/auth/login", json={"username": "boss", "password": PW, "portal": "club"}).status_code == 401
    assert auth.post("/v1/auth/login", json={"username": "boss", "password": "1567", "portal": "club"}).status_code == 401
    redeemed = auth.post("/v1/auth/recovery/redeem", json={"token": boss_grant, "new_password": "a-new-strong-password-2027"})
    assert redeemed.status_code == 204
    assert auth.post("/v1/auth/recovery/redeem", json={"token": boss_grant, "new_password": "another-new-strong-password"}).status_code == 400
    assert auth.post("/v1/auth/login", json={"username": "boss", "password": "a-new-strong-password-2027", "portal": "club"}).status_code == 200


def test_center_head_can_manage_only_center_members(auth):
    db = next(app.dependency_overrides[get_session]())
    user = User(username="center-boss", display_name="Center Boss", email="center-boss@example.test",
                password_hash=core.hasher.hash(PW))
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=99, role="center_head", portal="center"))
    db.commit()
    auth.cookies.clear()
    assert auth.post("/v1/auth/login", json={"username": "center-boss", "password": PW, "portal": "center"}).status_code == 200
    headers = {"X-CSRF-Token": auth.cookies["nemo_csrf"]}
    created = auth.post("/v1/users", json={"username": "assessor.login", "display_name": "Assessor Profile",
        "email": "assessor@example.org", "role": "assessor"}, headers=headers)
    assert created.status_code == 201
    assert created.json()["portal"] == "center"
    assert created.json()["username"] == "assessor.login"
    assert created.json()["display_name"] == "Assessor Profile"
    assert created.json()["must_change_password"] is True
    assert created.json()["activation_email_queued"] is True
    assert "recovery_token" not in created.json()
    assert auth.get("/v1/users").json()[0]["portal"] == "center"


def test_role_assignment_is_restricted_to_the_current_portal(auth):
    db = next(app.dependency_overrides[get_session]())
    center_admin = User(username="center-role-admin", password_hash=core.hasher.hash(PW))
    db.add(center_admin)
    db.flush()
    db.add(Membership(user_id=center_admin.id, tenant_id=199, role="center_head", portal="center"))
    db.commit()

    # A club administrator cannot grant Center privileges in the Club portal.
    club_headers = login(auth, "boss")
    assert auth.post("/v1/users", json={"username": "club-assessor", "display_name": "Club Assessor",
        "email": "club-assessor@example.test", "role": "assessor"}, headers=club_headers).status_code == 422
    assert auth.patch(f"/v1/users/{ids(auth)['sara']}", json={"role": "center_head"}, headers=club_headers).status_code == 422

    # A Center administrator cannot grant the global admin/Club roles in Center.
    auth.cookies.clear()
    assert auth.post("/v1/auth/login", json={"username": "center-role-admin", "password": PW, "portal": "center"}).status_code == 200
    center_headers = {"X-CSRF-Token": auth.cookies["nemo_csrf"]}
    assert auth.post("/v1/users", json={"username": "center-admin-escalation", "display_name": "Center Escalation",
        "email": "center-escalation@example.test", "role": "admin"}, headers=center_headers).status_code == 422
    assert auth.post("/v1/users", json={"username": "center-club-escalation", "display_name": "Club Escalation",
        "email": "club-escalation@example.test", "role": "club_head"}, headers=center_headers).status_code == 422
