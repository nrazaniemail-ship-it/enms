"""Domain tests bypass login and pick a tenant by header; test_auth.py removes these overrides."""
from types import SimpleNamespace

import pytest
from fastapi import Header

from app.auth import core
from app.main import app


def _tenant(x_tenant_id: int = Header(...)) -> int:
    return x_tenant_id


def _ctx(x_tenant_id: int = Header(...)):
    return SimpleNamespace(session=SimpleNamespace(tenant_id=x_tenant_id),
                           user=SimpleNamespace(username="tester"), role="admin")


@pytest.fixture(autouse=True)
def fake_identity():
    app.dependency_overrides.update({core.tenant: _tenant, core.reader: _tenant,
                                     core.writer: _ctx, core.approver: _ctx})
    yield
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def fresh_settings(monkeypatch):
    """Settings are cached; clear before and after so an env override never leaks into another test."""
    from app.config import get_settings
    get_settings.cache_clear()
    yield
    monkeypatch.undo()
    get_settings.cache_clear()
