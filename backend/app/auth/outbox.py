"""Encrypted transactional email outbox. The raw activation token is never exposed by HTTP."""
import json
from datetime import timedelta
from urllib.parse import quote

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import AuthOutbox, utcnow
from app.config import get_settings


def _fernet():
    key = get_settings().outbox_encryption_key
    if not key:
        raise HTTPException(503, "Transactional email outbox encryption is not configured")
    try:
        return Fernet(key.encode())
    except Exception as exc:
        raise HTTPException(503, "Transactional email outbox encryption key is invalid") from exc


def email_outbox_ready() -> bool:
    try:
        _fernet()
        return True
    except HTTPException:
        return False


def enqueue_auth_email(db: Session, recipient: str, token: str, purpose: str,
                       tenant_id: int | None = None) -> None:
    cfg = get_settings()
    if not cfg.public_app_url.startswith("https://"):
        raise HTTPException(503, "A public HTTPS application URL is required for email links")
    base = cfg.public_app_url.rstrip("/")
    link = f"{base}/reset-password?purpose={quote(purpose)}#token={quote(token)}"
    subject = ("Nemo — activate your account" if purpose == "activation"
               else "Nemo — verify your new email" if purpose == "email_change"
               else "Nemo — password recovery")
    instruction = ("Use this one-time link to verify your new email address. It expires in 20 minutes."
                    if purpose == "email_change" else
                    "Use this one-time link to set your Nemo password. It expires in 20 minutes.")
    payload = {"subject": subject, "text": f"{instruction}\n\n{link}\n\nIf you did not request this, ignore this message."}
    encrypted = _fernet().encrypt(json.dumps(payload, separators=(",", ":")).encode()).decode()
    db.add(AuthOutbox(kind=f"auth_{purpose}", recipient=recipient,
                      payload_encrypted=encrypted, status="pending",
                      available_at=utcnow(), tenant_id=tenant_id, created_at=utcnow()))


def decrypt_outbox_payload(row: AuthOutbox) -> dict:
    try:
        return json.loads(_fernet().decrypt(row.payload_encrypted.encode()))
    except (InvalidToken, ValueError, json.JSONDecodeError) as exc:
        raise RuntimeError("outbox payload cannot be decrypted") from exc


def claim_batch(db: Session, limit: int = 20):
    now = utcnow()
    rows = db.scalars(select(AuthOutbox).where(
        AuthOutbox.status == "pending", AuthOutbox.available_at <= now
    ).order_by(AuthOutbox.id).with_for_update(skip_locked=True).limit(limit)).all()
    for row in rows:
        row.status, row.locked_at = "sending", now
    db.commit()
    return [row.id for row in rows]
