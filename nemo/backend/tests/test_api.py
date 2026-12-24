from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.db import Base, get_session
from app.main import app
from tests.dbutil import make_engine, migration_url, release

H = {"X-Tenant-ID": "1"}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("EMP_STORAGE_DIR", str(tmp_path))
    from app.config import get_settings
    get_settings.cache_clear()
    eng = make_engine()
    Base.metadata.create_all(eng)
    SL = sessionmaker(eng, expire_on_commit=False)

    def override():
        with SL() as s:
            yield s
    app.dependency_overrides[get_session] = override
    yield TestClient(app)
    app.dependency_overrides.clear()
    release(eng)
    get_settings.cache_clear()


def good_bill():
    return {
        "carrier": "electricity", "subscriber_id": "123", "contract_demand_kw": "1000",
        "period_start": "2026-11-01", "period_end": "2026-11-30", "reading_type": "actual",
        "consumption_qty": "1000", "total_irr": "1700000",
        "lines": [
            {"line_code": "ENERGY_PEAK", "quantity": "300", "unit_price_irr": "2000", "amount_irr": "600000"},
            {"line_code": "ENERGY_LOW", "quantity": "700", "unit_price_irr": "500", "amount_irr": "350000"},
            {"line_code": "PF_ADJ", "amount_irr": "500000"},
            {"line_code": "TAX", "amount_irr": "250000"},
        ],
    }


def test_valid_bill_is_approved_with_recommendations(client):
    r = client.post("/v1/bills", json=good_bill(), headers=H)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "approved" and body["billing_days"] == 30
    assert {x["rule_code"] for x in body["recommendations"]} >= {"PF_PENALTY", "PEAK_SHARE_HIGH"}
    assert client.get(f"/v1/bills/{body['id']}", headers=H).status_code == 200
    assert client.get(f"/v1/bills/{body['id']}", headers={"X-Tenant-ID": "2"}).status_code == 404


def test_inconsistent_bill_is_blocked_and_gets_no_recommendations(client):
    b = good_bill()
    b["total_irr"] = "9999999"
    body = client.post("/v1/bills", json=b, headers=H).json()
    assert body["status"] == "needs_review"
    assert body["recommendations"] == []
    assert any(v["rule_code"] == "LINES_SUM_EQ_TOTAL" and not v["passed"] for v in body["validations"])


def test_upload_is_idempotent_and_rejects_bad_type(client):
    f = {"file": ("bill.pdf", b"%PDF-1.4 test", "application/pdf")}
    first = client.post("/v1/bills/documents", files=f, headers=H).json()
    second = client.post("/v1/bills/documents", files={"file": ("again.pdf", b"%PDF-1.4 test", "application/pdf")}, headers=H).json()
    assert not first["duplicate"] and second["duplicate"] and first["id"] == second["id"]
    bad = client.post("/v1/bills/documents", files={"file": ("x.exe", b"zzz", "application/octet-stream")}, headers=H)
    assert bad.status_code == 415


def test_migration_matches_models(tmp_path, monkeypatch):
    url = migration_url(tmp_path)
    cfg = Config(str(Path(__file__).parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(__file__).parent.parent / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    tables = set(inspect(create_engine(url)).get_table_names())
    assert set(Base.metadata.tables) <= tables


def test_migrated_schema_matches_models_including_column_types(tmp_path):
    """Run all migrations, then ask Alembic what still differs from the models. On PostgreSQL column types are compared
    too (SQLite types are too loose for that)."""
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext
    from tests.dbutil import PG
    url = migration_url(tmp_path)
    cfg = Config(str(Path(__file__).parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(__file__).parent.parent / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    with create_engine(url).connect() as c:
        diffs = compare_metadata(MigrationContext.configure(c, opts={"compare_type": bool(PG)}), Base.metadata)
    assert diffs == []
