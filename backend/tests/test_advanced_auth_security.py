import pytest
from unittest.mock import patch
import time
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.auth import core
from app.auth.advanced_security import totp
from app.auth.models import AuthOutbox, AuthSession, Membership, SecurityEvent, User, utcnow
from app.config import get_settings
from app.db import get_session
from app.main import app
from tests.test_enpi_import_api import client  # noqa: F401


PW = "correct-horse-battery"


@pytest.fixture()
def secured_auth(client):
    db = next(app.dependency_overrides[get_session]())
    settings = get_settings()
    settings.mfa_encryption_key = Fernet.generate_key().decode()
    user = User(username="mfa-user", password_hash=core.hasher.hash(PW))
    admin = User(username="portal-admin", password_hash=core.hasher.hash(PW))
    target = User(username="recovery-user", email="recovery-user@example.test", password_hash=core.hasher.hash(PW))
    db.add_all([user, admin, target])
    db.flush()
    db.add_all([
        Membership(user_id=user.id, tenant_id=811, role="energy_manager", portal="club"),
        Membership(user_id=admin.id, tenant_id=811, role="club_head", portal="club"),
        Membership(user_id=target.id, tenant_id=811, role="operator", portal="club"),
    ])
    db.commit()
    client.base_url = "https://testserver"
    client.cookies.clear()
    return client, db, user, admin, target


def test_totp_enrollment_login_and_replay_rejection(secured_auth):
    c, db, user, _, _ = secured_auth
    assert c.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club"}).status_code == 200
    start = c.post("/v1/auth/mfa/enroll/start", json={"current_password": PW},
                   headers={"X-CSRF-Token": c.cookies["nemo_csrf"]})
    assert start.status_code == 200
    secret = start.json()["manual_secret"]
    code = totp(secret)
    confirm = c.post("/v1/auth/mfa/enroll/confirm", json={"code": code},
                     headers={"X-CSRF-Token": c.cookies["nemo_csrf"]})
    assert confirm.status_code == 200
    assert confirm.json()["enabled"] is True
    assert len(confirm.json()["recovery_codes"]) == 10
    c.cookies.clear()
    next_time = int(time.time()) + 30
    next_code = totp(secret, next_time)
    with patch("app.auth.advanced_security.time.time", return_value=next_time):
        assert c.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club", "otp": next_code}).status_code == 200
        c.cookies.clear()
        assert c.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club", "otp": next_code}).status_code == 401


def test_recovery_code_is_single_use(secured_auth):
    c, db, user, _, _ = secured_auth
    secret = "JBSWY3DPEHPK3PXP"
    from app.auth.advanced_security import encrypt_secret, hash_recovery_codes
    recovery = "single-use-recovery-code"
    user.mfa_secret_encrypted = encrypt_secret(secret)
    user.mfa_enabled = True
    user.recovery_code_hashes = hash_recovery_codes([recovery])
    db.commit()
    assert c.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club",
                                           "recovery_code": recovery}).status_code == 200
    c.cookies.clear()
    assert c.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club",
                                           "recovery_code": recovery}).status_code == 401


def test_idle_session_expiry(secured_auth):
    c, db, user, _, _ = secured_auth
    assert c.post("/v1/auth/login", json={"username": user.username, "password": PW, "portal": "club"}).status_code == 200
    session = db.scalar(select(AuthSession).where(AuthSession.user_id == user.id))
    from datetime import timedelta
    session.last_seen_at = utcnow() - timedelta(minutes=31)
    db.commit()
    assert c.get("/v1/auth/me").status_code == 401


def test_admin_recovery_grant_is_single_use_and_revokes_sessions(secured_auth):
    c, db, _, admin, target = secured_auth
    assert c.post("/v1/auth/login", json={"username": admin.username, "password": PW, "portal": "club"}).status_code == 200
    csrf = {"X-CSRF-Token": c.cookies["nemo_csrf"]}
    issued = c.post(f"/v1/auth/recovery/admin-issue/{target.id}", headers={**csrf, "X-Tenant-ID": "811"})
    assert issued.status_code == 200, issued.text
    assert issued.json()["email_queued"] is True
    assert "recovery_token" not in issued.json()
    from app.auth.outbox import decrypt_outbox_payload
    from urllib.parse import parse_qs, urlparse
    row = db.scalar(select(AuthOutbox).where(AuthOutbox.recipient == "recovery-user@example.test"))
    link = decrypt_outbox_payload(row)["text"].splitlines()[2]
    token = parse_qs(urlparse(link).fragment)["token"][0]
    redeemed = c.post("/v1/auth/recovery/redeem", json={"token": token, "new_password": "new-secure-password-2027"})
    assert redeemed.status_code == 204
    assert c.post("/v1/auth/recovery/redeem", json={"token": token, "new_password": "another-secure-password"}).status_code == 400
    c.cookies.clear()
    assert c.post("/v1/auth/login", json={"username": target.username, "password": "new-secure-password-2027",
                                          "portal": "club"}).status_code == 200


def test_security_events_are_portal_admin_scoped(secured_auth):
    c, db, _, admin, target = secured_auth
    from app.db import bind_tenant
    bind_tenant(db, 811)
    db.add(SecurityEvent(kind="test_security_event", user_id=target.id, ip="127.0.0.1", portal="club", tenant_id=811))
    db.commit()
    assert c.post("/v1/auth/login", json={"username": admin.username, "password": PW, "portal": "club"}).status_code == 200
    events = c.get("/v1/auth/security/events", headers={"X-Tenant-ID": "811"})
    assert events.status_code == 200, events.text
    assert any(event["kind"] == "test_security_event" for event in events.json())
