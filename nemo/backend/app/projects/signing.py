"""Ed25519 signing of audit packs. Uses the `cryptography` library; no custom crypto.

What is signed binds the digest to ONE tenant, project and pack id (domain-separated), so a valid signature cannot be
moved to another pack. The private key never touches the database: only the deployment secret store holds it."""
import base64
import hashlib
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from app.config import get_settings

CONTEXT = b"nemo-audit-pack/v1\n"


def message(tenant_id: int, project_id: int, pack_id: int, digest: str) -> bytes:
    return CONTEXT + f"tenant={tenant_id}\nproject={project_id}\npack={pack_id}\ndigest={digest}\n".encode()


def _raw(pub: Ed25519PublicKey) -> bytes:
    return pub.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)


def key_id(pub: Ed25519PublicKey) -> str:
    return hashlib.sha256(_raw(pub)).hexdigest()[:16]


def public_b64(pub: Ed25519PublicKey) -> str:
    return base64.b64encode(_raw(pub)).decode()


def _private() -> Ed25519PrivateKey | None:
    raw = get_settings().signing_key
    if not raw:
        return None
    key = serialization.load_pem_private_key(base64.b64decode(raw), password=None)
    if not isinstance(key, Ed25519PrivateKey):
        raise ValueError("EMP_SIGNING_KEY must be an Ed25519 private key")
    return key


def keyring() -> dict[str, Ed25519PublicKey]:
    """Current public key plus retired ones, by key id."""
    pubs = []
    if (priv := _private()) is not None:
        pubs.append(priv.public_key())
    for b in filter(None, (x.strip() for x in get_settings().signing_public_keys_old.split(","))):
        pubs.append(Ed25519PublicKey.from_public_bytes(base64.b64decode(b)))
    return {key_id(p): p for p in pubs}


def current_key_id() -> str | None:
    priv = _private()
    return key_id(priv.public_key()) if priv else None


def sign(tenant_id: int, project_id: int, pack_id: int, digest: str) -> tuple[str, str] | None:
    priv = _private()
    if priv is None:
        return None
    return base64.b64encode(priv.sign(message(tenant_id, project_id, pack_id, digest))).decode(), key_id(priv.public_key())


def verify(tenant_id: int, project_id: int, pack_id: int, digest: str, signature: str | None, kid: str | None) -> str:
    """-> 'unsigned' | 'unknown_key' | 'invalid' | 'valid'"""
    if not signature or not kid:
        return "unsigned"
    pub = keyring().get(kid)
    if pub is None:
        return "unknown_key"
    try:
        pub.verify(base64.b64decode(signature), message(tenant_id, project_id, pack_id, digest))
        return "valid"
    except (InvalidSignature, ValueError):
        return "invalid"


if __name__ == "__main__":
    if sys.argv[1:] == ["generate"]:
        k = Ed25519PrivateKey.generate()
        pem = k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
        print("# Put the FIRST line in the deployment secret store ONLY. Never commit it or put it in the database.")
        print("EMP_SIGNING_KEY=" + base64.b64encode(pem).decode())
        print(f"# public key (give to auditors; safe to share): {public_b64(k.public_key())}")
        print(f"# key id: {key_id(k.public_key())}")
    else:
        sys.exit("usage: python -m app.projects.signing generate")
