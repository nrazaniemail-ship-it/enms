"""Provision an initial portal administrator: python -m app.auth.cli USERNAME TENANT_ID ROLE PORTAL [PASSWORD]."""
import getpass
import sys

from app.auth.core import READ, hasher
from app.auth.models import Membership, User
from app.db import get_session

if __name__ == "__main__":
    if len(sys.argv) < 5:
        sys.exit("usage: python -m app.auth.cli USERNAME TENANT_ID ROLE center|club [PASSWORD]")
    name, tenant_id, role, portal = sys.argv[1].strip().lower(), int(sys.argv[2]), sys.argv[3], sys.argv[4]
    password = sys.argv[5] if len(sys.argv) > 5 else getpass.getpass("Initial password [1567]: ") or "1567"
    if role not in READ or portal not in {"center", "club"}:
        sys.exit(f"role must be one of {sorted(READ)} and portal must be center or club")
    db = next(get_session())
    existing = db.query(User).filter(User.username == name).first()
    if existing:
        sys.exit("username already exists; use the controlled reset command instead")
    user = User(username=name, password_hash=hasher.hash(password), must_change_password=True)
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=tenant_id, role=role, portal=portal))
    db.commit()
    print("created", name, "for", portal, "with mandatory first-login password change")
