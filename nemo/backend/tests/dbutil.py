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
