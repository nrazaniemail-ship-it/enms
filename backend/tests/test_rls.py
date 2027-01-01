"""Row-Level Security: the database must stop cross-organisation access even when the application code is WRONG.
PostgreSQL only (skipped on SQLite)."""
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, text, update
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, sessionmaker

from app import rls
from app.auth.core import reader
from app.auth.models import SecurityEvent
from app.db import Base, bind_tenant, get_session
from app.main import app
from app.projects.models import OrgProject
from tests.dbutil import PG, make_engine, prepare, release
from tests import dbutil
from tests.test_enpi_import_api import H, client  # noqa: F401

pytestmark = pytest.mark.skipif(not PG, reason="needs NEMO_TEST_DATABASE_URL (a real PostgreSQL)")


def _project(tenant: int, name: str) -> OrgProject:
    return OrgProject(tenant_id=tenant, name=name, standard="iso-50006", edition="e", template_version=1,
                      goal="implementation", created_by="x")


@pytest.fixture()
def pg():
    eng = make_engine()
    prepare(eng)
    SL = sessionmaker(eng, expire_on_commit=False)
    for tid, name in ((1, "alpha"), (2, "beta"), (2, "gamma")):
        with SL() as s:
            bind_tenant(s, tid)
            s.add(_project(tid, name))
            s.commit()
    yield eng, SL
    release(eng)


def names(db: Session) -> list[str]:
    return sorted(p.name for p in db.scalars(select(OrgProject)))      # NOTE: no tenant filter, on purpose


def test_the_role_is_really_subject_to_rls_and_every_tenant_table_is_covered(pg):
    eng, _ = pg
    with eng.connect() as c:
        assert c.execute(text("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user")).scalar() is False
        rows = {r[0]: (r[1], r[2]) for r in c.execute(text("SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relkind = 'r'"))}
        pols = {r[0] for r in c.execute(text("SELECT tablename FROM pg_policies WHERE policyname = 'tenant_isolation'"))}
    expected = set(rls.tenant_tables(Base.metadata))
    assert expected and all(rows[t] == (True, True) for t in expected) and pols == expected
    assert not any(rows[t][0] for t in (rls.IDENTITY_TABLES - {"security_event"}))
    assert rows["security_event"] == (True, True)
    with eng.connect() as c:
        event_policies = {r[0] for r in c.execute(text(
            "SELECT policyname FROM pg_policies WHERE tablename = 'security_event'"
        ))}
    assert {"security_event_read", "security_event_ip_throttle", "security_event_insert", "security_event_update"} <= event_policies


def test_a_forgotten_filter_cannot_leak_and_an_unbound_session_sees_nothing(pg):
    _, SL = pg
    with SL() as s:
        bind_tenant(s, 1)
        assert names(s) == ["alpha"]                                  # the query has no WHERE tenant_id, the database adds it
    with SL() as s:
        bind_tenant(s, 2)
        assert names(s) == ["beta", "gamma"]
    with SL() as s:
        assert names(s) == []                                         # nothing bound: fail closed
        s.add(_project(1, "sneaky"))
        with pytest.raises(DBAPIError):                               # and it cannot write either
            s.commit()


def test_cannot_write_into_or_touch_another_organisation(pg):
    _, SL = pg
    with SL() as s:
        bind_tenant(s, 1)
        s.add(_project(2, "planted"))                                 # WITH CHECK: tenant_id must be my own
        with pytest.raises(DBAPIError) as e:
            s.commit()
        assert "row-level security" in str(e.value)
    with SL() as s:
        bind_tenant(s, 1)
        assert s.execute(update(OrgProject).values(name="hacked").where(OrgProject.name == "beta")).rowcount == 0
        assert s.execute(delete(OrgProject).where(OrgProject.name == "gamma")).rowcount == 0
        s.commit()
    with SL() as s:
        bind_tenant(s, 2)
        assert names(s) == ["beta", "gamma"]                          # untouched


def test_binding_survives_a_commit_in_the_middle_of_a_request(pg):
    _, SL = pg
    with SL() as s:
        bind_tenant(s, 1)
        s.add(_project(1, "second"))
        s.commit()                                                    # the transaction ends here; the next one must re-bind
        assert names(s) == ["alpha", "second"]


def test_the_tenant_does_not_leak_through_the_connection_pool():
    from sqlalchemy import create_engine
    from sqlalchemy.pool import QueuePool
    base = make_engine()
    prepare(base)
    eng = create_engine(dbutil._app_url(), poolclass=QueuePool, pool_size=1, max_overflow=0)      # one physical connection, reused
    SL = sessionmaker(eng, expire_on_commit=False)
    try:
        with SL() as s:
            bind_tenant(s, 1)
            s.add(_project(1, "alpha"))
            s.commit()
            pid = s.execute(text("SELECT pg_backend_pid()")).scalar()
        with SL() as s2:                                                # same backend, NOT bound
            assert s2.execute(text("SELECT pg_backend_pid()")).scalar() == pid
            assert names(s2) == []
    finally:
        eng.dispose()
        release(base)


def test_end_to_end_a_leaky_endpoint_is_contained_by_the_database(pg, client):  # noqa: F811
    for h, n in ((H, "mine"), ({"X-Tenant-ID": "2"}, "theirs")):
        assert client.post("/v1/projects", headers=h, json={"name": f"proj {n}", "standard": "iso-50006", "supply_chain_position": "steelmaking", "goal": "implementation"}).status_code == 201
    mini = FastAPI()
    mini.dependency_overrides = app.dependency_overrides             # same test identity stubs as the real app
    @mini.get("/leaky")
    def leaky(_: int = Depends(reader), db: Session = Depends(get_session)):
        return sorted(p.name for p in db.scalars(select(OrgProject)))   # the bug: forgot `.where(tenant_id == ...)`
    assert TestClient(mini).get("/leaky", headers=H).json() == ["proj mine"]
    assert TestClient(mini).get("/leaky", headers={"X-Tenant-ID": "2"}).json() == ["proj theirs"]


def test_security_event_rls_allows_pre_auth_null_events_and_isolates_tenants(pg):
    _, SL = pg
    # Failed attempts for unknown users have no tenant yet; they remain insertable
    # and visible only to the IP-throttle query for that exact source IP.
    with SL() as s:
        s.execute(text("SELECT set_config('app.client_ip', '192.0.2.10', true)"))
        s.add(SecurityEvent(kind="login_failed", ip="192.0.2.10", tenant_id=None, portal="club"))
        s.commit()

    with SL() as s:
        bind_tenant(s, 1)
        s.add(SecurityEvent(kind="login_ok", ip="192.0.2.11", tenant_id=1, portal="club"))
        s.commit()
    with SL() as s:
        bind_tenant(s, 2)
        s.add(SecurityEvent(kind="login_ok", ip="192.0.2.12", tenant_id=2, portal="center"))
        s.commit()

    with SL() as s:
        bind_tenant(s, 1)
        rows = s.scalars(select(SecurityEvent)).all()
        assert [(row.kind, row.tenant_id) for row in rows] == [("login_ok", 1)]

    with SL() as s:
        s.execute(text("SELECT set_config('app.client_ip', '192.0.2.10', true)"))
        rows = s.scalars(select(SecurityEvent).where(SecurityEvent.kind == "login_failed")).all()
        assert len(rows) == 1 and rows[0].tenant_id is None

    with SL() as s:
        bind_tenant(s, 1)
        s.add(SecurityEvent(kind="forged", tenant_id=2, portal="club"))
        with pytest.raises(DBAPIError, match="row-level security"):
            s.commit()

    with SL() as s:
        s.add(SecurityEvent(kind="forged_unbound", tenant_id=3, portal="club"))
        with pytest.raises(DBAPIError, match="row-level security"):
            s.commit()
