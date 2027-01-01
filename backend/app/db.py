"""SQLAlchemy engine/session plumbing."""
from collections.abc import Iterator

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str | None = None):
    url = url or get_settings().database_url
    kwargs = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {}
    return create_engine(url, future=True, **kwargs)


_engine = None
_SessionLocal: sessionmaker[Session] | None = None


def get_session() -> Iterator[Session]:
    global _engine, _SessionLocal
    if _SessionLocal is None:
        _engine = make_engine()
        _SessionLocal = sessionmaker(_engine, expire_on_commit=False)
    with _SessionLocal() as session:
        yield session


# --- PostgreSQL Row-Level Security: which organisation is this transaction acting for? -----------------------------
# The tenant is kept in `session.info` and (re)applied as a TRANSACTION-LOCAL setting at the start of every
# transaction on that session. Transaction-local means it vanishes on commit/rollback, so a pooled connection can
# never carry one request's tenant into another. If nothing was bound, the setting is empty and the policies match
# no row at all (fail closed). SQLite has no RLS: everything here is a no-op there.

def _apply_tenant(connection, tenant_id: int) -> None:
    if connection.dialect.name == "postgresql":
        connection.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": str(int(tenant_id))})


def bind_tenant(db: Session, tenant_id: int) -> None:
    db.info["tenant_id"] = int(tenant_id)
    _apply_tenant(db.connection(), tenant_id)


@event.listens_for(Session, "after_begin")
def _rebind_tenant(session: Session, transaction, connection) -> None:
    tid = session.info.get("tenant_id")
    if tid is not None:
        _apply_tenant(connection, tid)
