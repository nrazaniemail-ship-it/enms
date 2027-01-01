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
