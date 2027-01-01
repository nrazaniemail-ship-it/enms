from datetime import timedelta

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.auth.models import AuthOutbox, utcnow
from app.auth import outbox_worker


def test_outbox_worker_retries_transient_smtp_failure(monkeypatch):
    engine = create_engine("sqlite://")
    AuthOutbox.__table__.create(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        row = AuthOutbox(kind="auth_recovery", recipient="person@example.test",
                         payload_encrypted="ciphertext", status="pending",
                         attempts=0, available_at=utcnow(), created_at=utcnow())
        db.add(row)
        db.commit()
        row_id = row.id

    monkeypatch.setattr(outbox_worker, "make_engine", lambda: engine)
    monkeypatch.setattr(outbox_worker, "decrypt_outbox_payload", lambda _row: {"subject": "test", "text": "test"})
    attempts = []

    def transient_failure(_recipient, _payload):
        attempts.append("failed")
        raise RuntimeError("temporary SMTP outage")

    monkeypatch.setattr(outbox_worker, "_send", transient_failure)
    assert outbox_worker.run_once() == 0
    with factory() as db:
        row = db.get(AuthOutbox, row_id)
        assert row.status == "pending"
        assert row.attempts == 1
        assert row.last_error == "temporary SMTP outage"
        row.available_at = utcnow() - timedelta(seconds=1)
        db.commit()

    monkeypatch.setattr(outbox_worker, "_send", lambda _recipient, _payload: attempts.append("sent"))
    assert outbox_worker.run_once() == 1
    with factory() as db:
        row = db.get(AuthOutbox, row_id)
        assert row.status == "sent"
        assert row.attempts == 1
        assert row.sent_at is not None
    assert attempts == ["failed", "sent"]

def test_smtp_adapter_uses_starttls_and_authentication(monkeypatch):
    import smtplib
    from app.auth.outbox_worker import _send
    from app.config import get_settings

    monkeypatch.setenv("EMP_SMTP_HOST", "smtp.example.test")
    monkeypatch.setenv("EMP_SMTP_PORT", "587")
    monkeypatch.setenv("EMP_SMTP_USERNAME", "nemo@example.test")
    monkeypatch.setenv("EMP_SMTP_PASSWORD", "test-only-password")
    monkeypatch.setenv("EMP_SMTP_FROM", "nemo@example.test")
    monkeypatch.setenv("EMP_SMTP_STARTTLS", "true")
    get_settings.cache_clear()
    state = {"starttls": False, "login": None, "message": None}

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            assert (host, port, timeout) == ("smtp.example.test", 587, 15)
        def __enter__(self): return self
        def __exit__(self, *_args): return False
        def starttls(self): state["starttls"] = True
        def login(self, username, password): state["login"] = (username, password)
        def send_message(self, message): state["message"] = message

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    _send("recipient@example.test", {"subject": "Nemo test", "text": "test body"})
    assert state["starttls"] is True
    assert state["login"] == ("nemo@example.test", "test-only-password")
    assert state["message"]["To"] == "recipient@example.test"
    assert state["message"]["Subject"] == "Nemo test"
    get_settings.cache_clear()
