from tests.test_enpi_import_api import H, client, files, xlsx  # noqa: F401
from tests.synthetic_plant import plate_mill_daily

OTHER = {"X-Tenant-ID": "2"}


def _enpi(c, hdr=H, code="E1"):
    b = c.post("/v1/enpi/boundaries", headers=hdr, data={"code": "M" + code, "name": "mill", "carriers": "gas, elec"})
    d = c.post("/v1/enpi/definitions", headers=hdr, data={"code": code, "name": "gas", "boundary_id": b.json()["id"],
                                                       "expression_type": "statistical_model"})
    return b, d


def test_create_list_and_duplicates(client):  # noqa: F811
    b, d = _enpi(client)
    assert b.status_code == d.status_code == 201
    assert client.get("/v1/enpi/boundaries", headers=H).json()[0]["carriers"] == ["gas", "elec"]
    assert client.get("/v1/enpi/definitions", headers=H).json()[0]["code"] == "E1"
    assert client.post("/v1/enpi/boundaries", headers=H, data={"code": "ME1", "name": "x", "carriers": "gas"}).status_code == 409
    bid = b.json()["id"]
    assert client.post("/v1/enpi/definitions", headers=H, data={"code": "E2", "name": "x", "boundary_id": bid,
                                                              "expression_type": "magic"}).status_code == 422
    assert client.get("/v1/enpi/boundaries", headers=OTHER).json() == []


def test_baseline_history_lists_all_versions(client):  # noqa: F811
    _, d = _enpi(client)
    f = xlsx(plate_mill_daily(180, seed=1))
    for _ in range(2):
        r = client.post("/v1/enpi/baselines", headers=H, files={"file": ("a.xlsx", f)},
                        data={"enpi_id": d.json()["id"], "target": "gas_m3", "drivers": "slab_t"})
        assert r.status_code == 201
    rows = client.get("/v1/enpi/baselines", headers=H).json()
    assert [r["version"] for r in rows] == [2, 1] and rows[0]["created_by"] == "tester"
    assert client.get("/v1/enpi/baselines", headers=OTHER).json() == []


def test_empty_driver_column_is_422_not_500(client):  # noqa: F811
    f = xlsx(plate_mill_daily(180, seed=1))  # the generator leaves mill_run_h empty
    r = client.post("/v1/enpi/baselines/fit", headers=H, files={"file": ("a.xlsx", f)},
                    data={"target": "elec_kwh", "drivers": "plate_t,mill_run_h"})
    assert r.status_code == 422 and r.json()["detail"]["columns"] == ["mill_run_h"]
