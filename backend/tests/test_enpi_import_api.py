import io

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.db import Base, get_session
from app.enpi import importer
from app.enpi import models as enpi_models  # noqa: F401
from app.enpi.template_builder import create_template
from app.main import app
from tests.synthetic_plant import TRUE_GAS, plate_mill_daily

H = {"X-Tenant-ID": "1"}
DRV = "slab_t,hold_h,charge_temp_c"
DF = plate_mill_daily(180, seed=1)


def xlsx(df=None) -> bytes:
    return create_template(df)


@pytest.fixture()
def client():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(eng)
    SL = sessionmaker(eng, expire_on_commit=False)

    def override():
        with SL() as s:
            yield s
    app.dependency_overrides[get_session] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def files(b: bytes):
    return {"file": ("data.xlsx", b, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}


def test_template_sample_row_is_ignored_and_roundtrip_works():
    df, issues = importer.read_daily(io.BytesIO(xlsx()))
    assert df.empty and issues == []                       # only the marked sample row exists
    df, issues = importer.read_daily(io.BytesIO(xlsx(DF)))
    assert len(df) == 180 and issues == []
    assert df.gas_m3.iloc[0] == pytest.approx(DF.gas_m3.iloc[0], rel=1e-9)
    assert str(df.index[0].date()) == "2025-03-21"          # Jalali text parsed back to the same Gregorian day


def test_importer_reports_row_level_issues_without_silent_fixes():
    wb = load_workbook(io.BytesIO(xlsx(DF)))
    ws = wb["داده روزانه"]
    ws["C3"] = -5                      # negative tonnage
    ws["K4"] = "abc"                   # not numeric
    ws["B5"] = ws["B4"].value          # duplicate date
    ws["B6"] = "تاریخ بد"               # unparsable date
    buf = io.BytesIO(); wb.save(buf)
    df, issues = importer.read_daily(io.BytesIO(buf.getvalue()))
    codes = {(i.row, i.code) for i in issues}
    assert {(3, "NEGATIVE"), (4, "NOT_NUMERIC"), (5, "DUPLICATE_DATE"), (6, "BAD_DATE")} <= codes
    assert len(df) < 180


def test_missing_required_column_is_reported():
    wb = load_workbook(io.BytesIO(xlsx(DF)))
    wb["داده روزانه"]["K1"] = "ستون اشتباه"
    buf = io.BytesIO(); wb.save(buf)
    df, issues = importer.read_daily(io.BytesIO(buf.getvalue()))
    assert df.empty and any(i.code == "MISSING_COLUMN" for i in issues)


def test_template_download_endpoint(client):
    r = client.get("/v1/enpi/templates/daily", headers=H)
    assert r.status_code == 200 and r.content[:2] == b"PK"


def test_fit_endpoint_returns_accepted_report(client):
    r = client.post("/v1/enpi/baselines/fit", files=files(xlsx(DF)), data={"target": "gas_m3", "drivers": DRV}, headers=H)
    assert r.status_code == 200, r.text
    rep = r.json()["report"]
    assert rep["accepted"] and rep["n_holdout"] > 0
    assert abs(rep["coefficients"]["slab_t"]["coef"] - TRUE_GAS["slab_t"]) < 3 * rep["coefficients"]["slab_t"]["std_err"]


def test_versioned_baseline_save_approve_and_supersede(client):
    b = client.post("/v1/enpi/boundaries", data={"code": "PLATE_GAS", "name": "Reheating furnace gas", "carriers": "natural_gas"}, headers=H).json()["id"]
    e = client.post("/v1/enpi/definitions", data={"code": "GAS_MODEL", "name": "Gas model", "boundary_id": b,
                                                   "expression_type": "statistical_model", "unit": "m3/day"}, headers=H).json()["id"]
    save = lambda df: client.post("/v1/enpi/baselines", files=files(xlsx(df)), headers=H,
                                  data={"enpi_id": e, "target": "gas_m3", "drivers": DRV})
    v1 = save(DF).json()
    assert v1["version"] == 1 and v1["status"] == "validated"
    assert client.post(f"/v1/enpi/baselines/{v1['id']}/approve", data={"approver": "eng.A"}, headers=H).json()["status"] == "approved"
    v2 = save(plate_mill_daily(200, seed=2)).json()
    assert v2["version"] == 2
    client.post(f"/v1/enpi/baselines/{v2['id']}/approve", data={"approver": "eng.A"}, headers=H)
    # tenant isolation and rejected baselines cannot be approved
    assert client.post(f"/v1/enpi/baselines/{v2['id']}/approve", data={"approver": "x"}, headers={"X-Tenant-ID": "2"}).status_code == 404
    bad = save(DF.iloc[:15]).json()
    assert bad["status"] == "rejected"
    assert client.post(f"/v1/enpi/baselines/{bad['id']}/approve", data={"approver": "eng.A"}, headers=H).status_code == 409
