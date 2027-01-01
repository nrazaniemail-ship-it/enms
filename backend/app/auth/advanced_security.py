"""TOTP and single-use recovery primitives. Secrets are encrypted at rest; proofs are never logged."""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.config import get_settings


def _fernet():
    key = get_settings().mfa_encryption_key
    if not key:
        raise HTTPException(503, "MFA is not configured")
    try:
        return Fernet(key.encode())
    except Exception as exc:
        raise HTTPException(503, "MFA encryption key is invalid") from exc


def new_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def encrypt_secret(secret: str) -> str:
    return _fernet().encrypt(secret.encode()).decode()


def decrypt_secret(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except (InvalidToken, ValueError) as exc:
        raise HTTPException(503, "MFA secret cannot be decrypted") from exc


def totp(secret: str, at: int | None = None) -> str:
    counter = int((time.time() if at is None else at) // 30)
    key = base64.b32decode(secret + "=" * ((8 - len(secret) % 8) % 8))
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 15
    value = (struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7fffffff) % 1_000_000
    return f"{value:06d}"


def matching_totp_counter(secret: str, code: str, at: int | None = None,
                         last_counter: int | None = None) -> int | None:
    if len(code) != 6 or not code.isdigit():
        return None
    counter = int((time.time() if at is None else at) // 30)
    for candidate in (counter - 1, counter, counter + 1):
        if (last_counter is None or candidate > last_counter) and hmac.compare_digest(totp(secret, candidate * 30), code):
            return candidate
    return None


def verify_totp(secret: str, code: str, at: int | None = None,
                last_counter: int | None = None) -> bool:
    return matching_totp_counter(secret, code, at, last_counter) is not None


def new_recovery_codes(count: int = 10) -> list[str]:
    return [secrets.token_urlsafe(12) for _ in range(count)]


def hash_recovery_codes(codes: list[str]) -> list[str]:
    return [hashlib.sha256(code.encode()).hexdigest() for code in codes]


def consume_recovery_code(user, code: str) -> bool:
    digest = hashlib.sha256(code.encode()).hexdigest()
    hashes = list(user.recovery_code_hashes or [])
    for index, stored in enumerate(hashes):
        if hmac.compare_digest(stored, digest):
            hashes.pop(index)
            user.recovery_code_hashes = hashes
            return True
    return False
