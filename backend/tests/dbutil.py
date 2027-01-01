"""Test database factory. Default: in-memory SQLite. With NEMO_TEST_DATABASE_URL set, the same tests run on a real
PostgreSQL (the schema is dropped and rebuilt for every test, so the URL must point at a throw-away database)."""
import os

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import close_all_sessions
from sqlalchemy.pool import StaticPool

ADMIN_URL = os.environ.get("NEMO_TEST_DATABASE_URL")
APP_ROLE, APP_PASSWORD = "nemo_rls_test", "nemo_rls_test_pw"
_cache: dict = {}


def _subject_to_rls(url: str) -> bool:
    eng = create_engine(url)
    try:
        with eng.connect() as c:
            return c.execute(text("SELECT NOT (rolsuper OR rolbypassrls) FROM pg_roles WHERE rolname = current_user")).scalar()
    finally:
        eng.dispose()


def _app_url() -> str:
    """The URL the application-under-test connects with. A superuser or BYPASSRLS role is exempt from Row-Level Security
    (even with FORCE), so if the supplied role is one (GitHub's postgres service makes POSTGRES_USER a superuser) the tests
    create and use a separate ordinary role. The supplied URL is then only the administrator used for set-up."""
    if "url" not in _cache:
        if _subject_to_rls(ADMIN_URL):
            _cache["url"] = ADMIN_URL
        else:
            eng = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT")
            with eng.connect() as c:
                exists = c.execute(text("SELECT 1 FROM pg_roles WHERE rolname = :r"), {"r": APP_ROLE}).scalar()
                verb = "ALTER" if exists else "CREATE"
                c.execute(text(f"{verb} ROLE {APP_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB PASSWORD '{APP_PASSWORD}'"))
                c.execute(text(f"GRANT CONNECT ON DATABASE {make_url(ADMIN_URL).database} TO {APP_ROLE}"))
            eng.dispose()
            _cache["url"] = make_url(ADMIN_URL).set(username=APP_ROLE, password=APP_PASSWORD).render_as_string(hide_password=False)
    return _cache["url"]


PG = ADMIN_URL
APP_URL = _app_url if ADMIN_URL else None      # call it: APP_URL()


def _reset_schema() -> None:
    eng = create_engine(ADMIN_URL)
    with eng.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE"))
        c.execute(text("CREATE SCHEMA public"))
        if _app_url() != ADMIN_URL:
            c.execute(text(f"ALTER SCHEMA public OWNER TO {APP_ROLE}"))       # tables created by the app role belong to it
    eng.dispose()


def make_engine():
    if PG:
        close_all_sessions()
        _reset_schema()
        return create_engine(_app_url())
    return create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)


def release(engine) -> None:
    """Call at fixture teardown: open sessions would hold locks and block the next test's schema reset."""
    close_all_sessions()
    engine.dispose()


def migration_url(tmp_path) -> str:
    if PG:
        close_all_sessions()
        _reset_schema()
        return _app_url()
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
        rls.apply_security_event(engine)


def as_tenant(conn, tenant_id: int) -> None:
    """Inside a connection's transaction, act as one organisation (PostgreSQL RLS); no-op elsewhere."""
    if conn.dialect.name == "postgresql":
        conn.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": str(tenant_id)})
