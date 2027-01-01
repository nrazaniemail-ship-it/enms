"""Run with: python -m app.auth.outbox_worker. Delivery is at-least-once."""
import smtplib
import time
from datetime import timedelta
from email.message import EmailMessage

from sqlalchemy import select

from app.auth.models import AuthOutbox, utcnow
from app.auth.outbox import decrypt_outbox_payload
from app.config import get_settings
from app.db import make_engine
from sqlalchemy.orm import sessionmaker


def _send(recipient: str, payload: dict) -> None:
    cfg = get_settings()
    if not cfg.smtp_host or not cfg.smtp_from:
        raise RuntimeError("SMTP_HOST and SMTP_FROM must be configured")
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = cfg.smtp_from, recipient, payload["subject"]
    message.set_content(payload["text"])
    with smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=cfg.smtp_timeout_seconds) as smtp:
        if cfg.smtp_starttls:
            smtp.starttls()
        if cfg.smtp_username:
            smtp.login(cfg.smtp_username, cfg.smtp_password or "")
        smtp.send_message(message)


def run_once(batch_size: int = 20, engine=None) -> int:
    factory = sessionmaker(engine or make_engine(), expire_on_commit=False)
    with factory() as db:
        now = utcnow()
        rows = db.scalars(select(AuthOutbox).where(
            ((AuthOutbox.status == "pending") & (AuthOutbox.available_at <= now))
            | ((AuthOutbox.status == "sending") & (AuthOutbox.locked_at < now - timedelta(minutes=5)))
        ).order_by(AuthOutbox.id).with_for_update(skip_locked=True).limit(batch_size)).all()
        sent = 0
        for row in rows:
            row.status, row.locked_at = "sending", now
            db.flush()
            try:
                _send(row.recipient, decrypt_outbox_payload(row))
                row.status, row.sent_at, row.locked_at, row.last_error = "sent", utcnow(), None, None
                sent += 1
            except Exception as exc:
                row.attempts += 1
                row.last_error = str(exc)[:500]
                row.locked_at = None
                if row.attempts >= 8:
                    row.status = "failed"
                else:
                    row.status = "pending"
                    row.available_at = utcnow() + timedelta(seconds=min(3600, 2 ** row.attempts * 15))
        db.commit()
        return sent


if __name__ == "__main__":
    engine = make_engine()
    while True:
        run_once(engine=engine)
        time.sleep(5)
