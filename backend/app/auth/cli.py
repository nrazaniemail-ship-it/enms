"""Create a user: python -m app.auth.cli USERNAME TENANT_ID ROLE (password is prompted)."""
import getpass
import sys

from app.auth.core import READ, hasher
from app.auth.models import Membership, User
from app.db import get_session

if __name__ == "__main__":
    name, tenant_id, role = sys.argv[1].strip().lower(), int(sys.argv[2]), sys.argv[3]
    password = getpass.getpass("password (12+ chars): ")
    if role not in READ or len(password) < 12:
        sys.exit(f"role must be one of {sorted(READ)} and password 12+ characters")
    db = next(get_session())
    user = User(username=name, password_hash=hasher.hash(password))
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, tenant_id=tenant_id, role=role))
    db.commit()
    print("created", name)
