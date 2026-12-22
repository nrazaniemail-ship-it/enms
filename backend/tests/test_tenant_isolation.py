from tests.test_enpi_import_api import H, client  # noqa: F401

OTHER = {"X-Tenant-ID": "2"}


def test_cannot_attach_definition_to_foreign_boundary(client):  # noqa: F811
    b = client.post("/v1/enpi/boundaries", headers=H,
                    data={"code": "M1", "name": "mill", "carriers": "gas"}).json()["id"]
    r = client.post("/v1/enpi/definitions", headers=OTHER,
                    data={"code": "E1", "name": "x", "boundary_id": b, "expression_type": "ratio"})
    assert r.status_code == 404
