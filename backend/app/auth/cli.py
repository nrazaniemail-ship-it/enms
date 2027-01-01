"""Create a portal admin: python -m app.auth.cli USERNAME TENANT_ID ROLE [center|club]."""
import getpass
import sys

from app.auth.core import PORTAL_ROLES, hasher
from app.auth.models import Membership, User
from app.db import get_session

if __name__ == "__main__":
    if len(sys.argv) not in {4, 5}:
        sys.exit("usage: python -m app.auth.cli USERNAME TENANT_ID ROLE [center|club]")
    name, tenant_id, role = sys.argv[1].strip().lower(), int(sys.argv[2]), sys.argv[3]
    portal = sys.argv[4] if len(sys.argv) == 5 else "club"
    password = getpass.getpass("bootstrap password (12+ characters): ")
    if portal not in PORTAL_ROLES or role not in PORTAL_ROLES[portal] or len(password) < 12:
        allowed = sorted(PORTAL_ROLES.get(portal, set()))
        sys.exit(f"role must be one of {allowed} for portal {portal}, and password 12+ characters")
    db = next(get_session())
    user = User(username=name, password_hash=hasher.hash(password))
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=tenant_id, role=role, portal=portal))
    db.commit()
    print("created", name, "for", portal)
