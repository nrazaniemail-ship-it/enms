"""Test database factory. Default: in-memory SQLite. With NEMO_TEST_DATABASE_URL set, the same tests run on a real
PostgreSQL (the schema is dropped and rebuilt for every test, so the URL must point at a throw-away database)."""
import os

from sqlalchemy import create_engine, text
from sqlalchemy.orm import close_all_sessions
from sqlalchemy.pool import StaticPool

PG = os.environ.get("NEMO_TEST_DATABASE_URL")


def _reset_schema(url: str) -> None:
    eng = create_engine(url)
    with eng.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE"))
        c.execute(text("CREATE SCHEMA public"))
    eng.dispose()


def make_engine():
    if PG:
        close_all_sessions()
        _reset_schema(PG)
        return create_engine(PG)
    return create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)


def release(engine) -> None:
    """Call at fixture teardown: open sessions would hold locks and block the next test's schema reset."""
    close_all_sessions()
    engine.dispose()


def migration_url(tmp_path) -> str:
    if PG:
        close_all_sessions()
        _reset_schema(PG)
        return PG
    return f"sqlite:///{tmp_path / 'm.db'}"


def prepare(engine) -> None:
    """create_all, then (PostgreSQL only) the same RLS the migrations install, so the whole suite runs under RLS."""
    from app import models, rls  # noqa: F401
    from app.auth import models as _a, policy as _p  # noqa: F401
    from app.db import Base
    from app.enpi import models as _e  # noqa: F401
    from app.projects import models as _pr  # noqa: F401
    from app.value import models as _v  # noqa: F401
    Base.metadata.create_all(engine)
    if not os.environ.get("NEMO_TEST_DISABLE_RLS"):          # mutation switch: proves the RLS tests are not vacuous
        rls.apply(engine, rls.tenant_tables(Base.metadata))


def as_tenant(conn, tenant_id: int) -> None:
    """Inside a connection's transaction, act as one organisation (PostgreSQL RLS); no-op elsewhere."""
    if conn.dialect.name == "postgresql":
        conn.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": str(tenant_id)})
