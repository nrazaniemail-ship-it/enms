#!/usr/bin/env python3
"""Offline verifier for a Nemo audit-pack bundle. Needs only `pip install cryptography` and a public key you obtained
out of band (not from the same system that produced the pack). It does not talk to Nemo.

usage: verify_pack.py BUNDLE.json PUBLIC_KEY_BASE64     exit 0 = authentic, 1 = not authentic, 2 = usage"""
import base64
import hashlib
import json
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

CONTEXT = b"nemo-audit-pack/v1\n"


def main(path: str, pub_b64: str) -> int:
    b = json.load(open(path, encoding="utf-8"))
    digest = hashlib.sha256(json.dumps(b["content"], sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    if digest != b["digest"]:
        print("FAIL: content does not match its digest")
        return 1
    if not b.get("signature"):
        print("FAIL: bundle is not signed")
        return 1
    pub = Ed25519PublicKey.from_public_bytes(base64.b64decode(pub_b64))
    msg = CONTEXT + f"tenant={b['tenant_id']}\nproject={b['project_id']}\npack={b['pack_id']}\ndigest={digest}\n".encode()
    try:
        pub.verify(base64.b64decode(b["signature"]), msg)
    except InvalidSignature:
        print("FAIL: signature is not valid for this key, pack, project and tenant")
        return 1
    print(f"OK: pack {b['pack_id']} (project {b['project_id']}) is authentic; signed by key {b.get('key_id')}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:3]) if len(sys.argv) == 3 else (print(__doc__) or 2))
