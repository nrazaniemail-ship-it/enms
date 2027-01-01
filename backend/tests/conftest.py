"""Domain tests bypass login and pick a tenant by header; test_auth.py removes these overrides."""
from types import SimpleNamespace

import pytest
from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.auth import core
from app.db import bind_tenant, get_session
from app.main import app


def _tenant(x_tenant_id: int = Header(...), db: Session = Depends(get_session)) -> int:
    bind_tenant(db, x_tenant_id)                      # same as real auth: the database sees only this organisation
    return x_tenant_id


def _ctx(x_tenant_id: int = Header(...), x_test_user: str = Header("tester"),
         x_portal: str = Header("club", alias="X-Portal"), db: Session = Depends(get_session)):
    bind_tenant(db, x_tenant_id)
    return SimpleNamespace(session=SimpleNamespace(tenant_id=x_tenant_id, portal=x_portal),
                           user=SimpleNamespace(username=x_test_user, id=0), role="admin")


@pytest.fixture(autouse=True)
def fake_identity():
    app.dependency_overrides.update({core.tenant: _tenant, core.reader: _tenant,
                                     core.writer: _ctx, core.approver: _ctx, core.admin: _ctx, core.portal_admin: _ctx})
    yield
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def fresh_settings(monkeypatch):
    """Settings are cached; clear before and after so an env override never leaks into another test."""
    from app.config import get_settings
    monkeypatch.setenv("EMP_SEGREGATION_OF_DUTIES", "false")
    monkeypatch.setenv("EMP_AUTH_THROTTLE_KEY", "test-only-auth-throttle-key-never-use-in-production")
    monkeypatch.setenv("EMP_OUTBOX_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
    monkeypatch.setenv("EMP_PUBLIC_APP_URL", "https://nemo.example.test")   # domain tests use one identity; SoD tests turn it on
    get_settings.cache_clear()
    yield
    monkeypatch.undo()
    get_settings.cache_clear()


def pytest_report_header(config):
    """First lines of every test log (local and CI): which code and which library versions are really under test."""
    try:
        import importlib.metadata as md
        import app.main as m
        paths = sorted(m.app.openapi()["paths"])
        return [f"nemo: app.main={m.__file__} routes={len(paths)} v1-routes={sum(p.startswith('/v1') for p in paths)} "
                f"fastapi={md.version('fastapi')} starlette={md.version('starlette')} sqlalchemy={md.version('sqlalchemy')}"]
    except Exception as exc:                                              # a header must never hide the real failure
        return [f"nemo: could not inspect the app: {exc!r}"]
