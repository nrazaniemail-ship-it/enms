import base64
import json
import subprocess
import sys
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from app.config import get_settings
from app.db import bind_tenant, get_session
from app.main import app
from app.projects.audit import digest_of
from app.projects.models import AuditPack
from tests.test_enpi_import_api import H, client  # noqa: F401

ANA = {**H, "X-Test-User": "ana"}
OTHER = {"X-Tenant-ID": "2", "X-Test-User": "ana"}
TOOL = Path(__file__).parent.parent / "tools" / "verify_pack.py"


def new_key():
    k = Ed25519PrivateKey.generate()
    pem = k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    pub = base64.b64encode(k.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)).decode()
    return base64.b64encode(pem).decode(), pub


def use_key(monkeypatch, key_b64=None, old=""):
    if key_b64:
        monkeypatch.setenv("EMP_SIGNING_KEY", key_b64)
    else:
        monkeypatch.delenv("EMP_SIGNING_KEY", raising=False)
    monkeypatch.setenv("EMP_SIGNING_PUBLIC_KEYS_OLD", old)
    get_settings.cache_clear()


def make_pack(c):
    pid = c.post("/v1/projects", headers=ANA, json={"name": "Pack test", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}).json()["id"]
    r = c.post(f"/v1/projects/{pid}/audit-packs", headers=ANA)
    assert r.status_code == 201
    return pid, r.json()


def status(c, pack_id, hdr=ANA):
    return c.get(f"/v1/audit-packs/{pack_id}", headers=hdr).json()


def test_signed_pack_is_valid_and_a_forged_database_edit_is_caught(client, monkeypatch):  # noqa: F811
    use_key(monkeypatch, new_key()[0])
    pid, made = make_pack(client)
    assert made["signed"] is True and len(made["key_id"]) == 16
    assert status(client, made["id"])["signature_status"] == "valid"
    # attacker with FULL database access rewrites the content AND recomputes the digest...
    db = next(app.dependency_overrides[get_session]())
    bind_tenant(db, 1)
    row = db.get(AuditPack, made["id"])
    row.content = {**row.content, "findings": [], "progress": {"done": 13, "total": 13}}
    row.digest = digest_of(row.content)
    db.commit()
    s = status(client, made["id"])
    assert s["integrity_ok"] is True                    # the hash alone is fooled...
    assert s["signature_status"] == "invalid"           # ...the signature is not: the key is not in the database
    assert "امضا نامعتبر" in client.get(f"/v1/audit-packs/{made['id']}/html", headers=ANA).text


def test_a_signature_cannot_be_moved_to_another_pack(client, monkeypatch):  # noqa: F811
    use_key(monkeypatch, new_key()[0])
    pid, a = make_pack(client)
    b = client.post(f"/v1/projects/{pid}/audit-packs", headers=ANA).json()
    db = next(app.dependency_overrides[get_session]())
    bind_tenant(db, 1)
    ra, rb = db.get(AuditPack, a["id"]), db.get(AuditPack, b["id"])
    rb.content, rb.digest = ra.content, ra.digest                                   # same content and digest...
    rb.signature, rb.key_id = ra.signature, ra.key_id                               # ...and A's valid signature
    db.commit()
    assert status(client, a["id"])["signature_status"] == "valid"
    assert status(client, b["id"])["signature_status"] == "invalid"                 # bound to the pack id


def test_key_rotation_keeps_old_packs_verifiable_only_if_the_old_public_key_is_kept(client, monkeypatch):  # noqa: F811
    k1, pub1 = new_key()
    k2, _ = new_key()
    use_key(monkeypatch, k1)
    _, old = make_pack(client)
    use_key(monkeypatch, k2)
    assert status(client, old["id"])["signature_status"] == "unknown_key"
    use_key(monkeypatch, k2, old=pub1)
    assert status(client, old["id"])["signature_status"] == "valid"
    assert make_pack(client)[1]["key_id"] != old["key_id"]


def test_unsigned_when_no_key_configured(client, monkeypatch):  # noqa: F811
    use_key(monkeypatch, None)
    _, made = make_pack(client)
    assert made["signed"] is False and status(client, made["id"])["signature_status"] == "unsigned"
    assert client.get("/v1/signing-key", headers=ANA).json()["configured"] is False
    assert "امضا نشده" in client.get(f"/v1/audit-packs/{made['id']}/html", headers=ANA).text


def test_offline_verifier_accepts_the_genuine_bundle_and_rejects_every_tamper(client, monkeypatch, tmp_path):  # noqa: F811
    key, pub = new_key()
    use_key(monkeypatch, key)
    _, made = make_pack(client)
    assert client.get("/v1/signing-key", headers=ANA).json()["public_key"] == pub
    bundle = client.get(f"/v1/audit-packs/{made['id']}/export", headers=ANA).json()
    assert client.get(f"/v1/audit-packs/{made['id']}/export", headers=OTHER).status_code == 404

    def run(b, key_b64=pub):
        f = tmp_path / "b.json"
        f.write_text(json.dumps(b, ensure_ascii=False), encoding="utf-8")
        return subprocess.run([sys.executable, str(TOOL), str(f), key_b64], capture_output=True, text=True)

    ok = run(bundle)
    assert ok.returncode == 0 and "authentic" in ok.stdout
    assert run({**bundle, "content": {**bundle["content"], "findings": []}}).returncode == 1                  # content changed
    forged = {**bundle, "content": {**bundle["content"], "findings": []}}
    forged["digest"] = digest_of(forged["content"])
    assert run(forged).returncode == 1                                                                         # digest recomputed too
    assert run({**bundle, "tenant_id": 2}).returncode == 1                                                     # moved to another tenant
    assert run({**bundle, "pack_id": bundle["pack_id"] + 1}).returncode == 1
    assert run(bundle, new_key()[1]).returncode == 1                                                           # wrong public key
    assert run({**bundle, "signature": None}).returncode == 1
