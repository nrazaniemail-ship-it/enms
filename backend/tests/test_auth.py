import pytest
from sqlalchemy import select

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
    admin_user = User(username="club-admin", email="club-admin@example.test", password_hash=core.hasher.hash(PW))
    club_user = User(username="club-member", email="club-member@example.test", password_hash=core.hasher.hash(PW))
    center_user = User(username="center-member", email="center-member@example.test", password_hash=core.hasher.hash(PW))
    other_tenant_user = User(username="other-club-member", email="other-club-member@example.test", password_hash=core.hasher.hash(PW))
    dual_portal_user = User(username="dual-portal-member", email="dual-portal-member@example.test", password_hash=core.hasher.hash(PW))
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
    assert result.json()["recovery_emails_queued"] == 3
    assert "recovery_grants" not in result.json() and "recovery_token" not in result.text

    db.expire_all()
    for user_id in (admin_user.id, club_user.id):
        user = db.get(User, user_id)
        assert user.must_change_password is True
        assert not core.verify(user.password_hash, PW)
        assert not core.verify(user.password_hash, "1567")
        assert user.recovery_token_hash is not None
    for user_id in (center_user.id, other_tenant_user.id):
        user = db.get(User, user_id)
        assert user.must_change_password is False
        assert core.verify(user.password_hash, PW)
    dual = db.get(User, dual_portal_user.id)
    assert dual.must_change_password is True
    assert not core.verify(dual.password_hash, PW)
    assert dual.recovery_token_hash is not None
    # The affected account's Center session is also revoked because credentials are global per user.
    assert center_client.get("/v1/auth/me").status_code == 401

    # The reset revokes the administrator's own session too.
    assert auth.get("/v1/auth/me").status_code == 401


def test_new_portal_user_gets_single_use_email_activation(auth):
    db = next(app.dependency_overrides[get_session]())
    admin_user = User(username="center-admin", password_hash=core.hasher.hash(PW))
    db.add(admin_user)
    db.flush()
    db.add(Membership(user_id=admin_user.id, tenant_id=70, role="center_head", portal="center"))
    db.commit()

    assert auth.post("/v1/auth/login", json={"username": "center-admin", "password": PW, "portal": "center"}).status_code == 200
    created = auth.post("/v1/users", json={"username": "new-assessor", "display_name": "New Assessor", "email": "new-assessor@example.test", "role": "assessor"}, headers=csrf(auth))
    assert created.status_code == 201
    assert created.json()["portal"] == "center"
    assert created.json()["username"] == "new-assessor"
    assert created.json()["display_name"] == "New Assessor"
    assert created.json()["must_change_password"] is True
    assert "recovery_token" not in created.json()
    from app.auth.models import AuthOutbox
    from app.auth.outbox import decrypt_outbox_payload
    from urllib.parse import urlparse, parse_qs
    outbox = db.scalar(select(AuthOutbox).where(AuthOutbox.recipient == "new-assessor@example.test"))
    assert outbox is not None and "token" not in outbox.payload_encrypted
    link = decrypt_outbox_payload(outbox)["text"].splitlines()[2]
    activation = parse_qs(urlparse(link).fragment)["token"][0]
    assert auth.post("/v1/auth/recovery/redeem", json={"token": activation, "new_password": "new-assessor-strong-password"}).status_code == 204

    auth.cookies.clear()
    assert auth.post("/v1/auth/login", json={"username": "New Assessor", "password": "new-assessor-strong-password", "portal": "center"}).status_code == 422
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
    db = next(app.dependency_overrides[get_session]())

    settings = get_settings()
    original_limit = settings.ip_max_failures
    settings.ip_max_failures = 2
    try:
        form = auth.post("/v1/auth/login", data={"username": "missing", "password": "wrong"})
        assert form.status_code == 422  # FastAPI rejects form payloads before the JSON-only handler runs
        for _ in range(2):
            response = auth.post("/v1/auth/login", json={"username": "missing", "password": "wrong"})
            assert response.status_code == 401
        from app.auth.models import AuthLoginBucket
        buckets = db.scalars(select(AuthLoginBucket)).all()
        assert len(buckets) == 1 and len(buckets[0].key_hash) == 64
        assert "missing" not in buckets[0].key_hash
        limited = auth.post("/v1/auth/login", json={"username": "missing", "password": "wrong"})
        assert limited.status_code == 429
    finally:
        settings.ip_max_failures = original_limit

def test_session_rotation_replay_revokes_entire_family(auth):
    from app.auth.models import AuthSession, SecurityEvent
    assert login(auth).status_code == 200
    old_token = auth.cookies["nemo_session"]
    rotated = auth.post("/v1/auth/session/rotate", headers=csrf(auth))
    assert rotated.status_code == 200
    new_token = auth.cookies["nemo_session"]
    assert new_token != old_token
    db = next(app.dependency_overrides[get_session]())
    old = db.scalar(select(AuthSession).where(AuthSession.token_hash == core.sha(old_token)))
    new = db.scalar(select(AuthSession).where(AuthSession.token_hash == core.sha(new_token)))
    assert old.replaced_by_id == new.id and old.family_id == new.family_id
    auth.cookies.set("nemo_session", old_token)
    assert auth.get("/v1/auth/me").status_code == 401
    from app.db import bind_tenant
    bind_tenant(db, old.tenant_id)
    auth.cookies.set("nemo_session", new_token)
    assert auth.get("/v1/auth/me").status_code == 401
    assert db.scalar(select(SecurityEvent).where(SecurityEvent.kind == "session_replay")) is not None


def test_password_change_session_is_ten_minutes_and_restricted(auth):
    from datetime import timedelta
    from app.auth.models import AuthSession
    db = next(app.dependency_overrides[get_session]())
    user = User(username="limited-temp", password_hash=core.hasher.hash("temporary-password"),
                must_change_password=True)
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=777, role="energy_manager", portal="club"))
    db.commit()
    response = auth.post("/v1/auth/login", json={"username": "limited-temp", "password": "temporary-password", "portal": "club"})
    assert response.status_code == 200
    session = db.scalar(select(AuthSession).where(AuthSession.user_id == user.id))
    assert session.purpose == "password_change"
    assert timedelta(0) < session.expires_at - session.created_at <= timedelta(minutes=10)
    assert auth.post("/v1/auth/session/rotate", headers=csrf(auth)).status_code == 403
    assert auth.post("/v1/auth/mfa/enroll/start", json={"current_password": "temporary-password"}, headers=csrf(auth)).status_code == 403
    changed = auth.post("/v1/auth/password/change",
        json={"current_password": "temporary-password", "new_password": "strong-password-for-account"},
        headers=csrf(auth))
    assert changed.status_code == 204


def test_recovery_request_is_non_enumerating_and_token_not_returned(auth):
    from app.auth.models import AuthOutbox
    user = User(username="recover-me", email="recover-me@example.test", password_hash=core.hasher.hash(PW))
    db = next(app.dependency_overrides[get_session]())
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=88, role="operator", portal="club"))
    db.commit()
    known = auth.post("/v1/auth/recovery/request", json={"identifier": "recover-me"})
    unknown = auth.post("/v1/auth/recovery/request", json={"identifier": "no-such-user"})
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert "token" not in known.text
    row = db.scalar(select(AuthOutbox).where(AuthOutbox.recipient == "recover-me@example.test"))
    assert row is not None and row.status == "pending"



def test_email_change_requires_ownership_confirmation(auth):
    from datetime import timedelta
    from app.auth.models import AuthOutbox, utcnow
    from app.auth.outbox import decrypt_outbox_payload
    from urllib.parse import urlparse, parse_qs
    db = next(app.dependency_overrides[get_session]())
    user = db.scalar(select(User).where(User.username == "sara"))
    user.email = "sara-old@example.test"
    user.recovery_token_hash = core.sha("stale-recovery-token")
    user.recovery_token_expires_at = utcnow() + timedelta(minutes=10)
    db.commit()
    assert login(auth).status_code == 200
    requested = auth.post("/v1/auth/email/change/request",
        json={"new_email": "sara-new@example.test", "current_password": PW}, headers=csrf(auth))
    assert requested.status_code == 200 and requested.json()["verification_email_queued"] is True
    db.expire_all()
    assert db.get(User, user.id).email == "sara-old@example.test"
    row = db.scalar(select(AuthOutbox).where(AuthOutbox.recipient == "sara-new@example.test"))
    link = decrypt_outbox_payload(row)["text"].splitlines()[2]
    token = parse_qs(urlparse(link).fragment)["token"][0]
    assert auth.post("/v1/auth/email/change/confirm", json={"token": token}).status_code == 204
    db.expire_all()
    assert db.get(User, user.id).email == "sara-new@example.test"
    assert db.get(User, user.id).pending_email is None
    assert db.get(User, user.id).recovery_token_hash is None


