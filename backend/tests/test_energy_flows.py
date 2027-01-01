from decimal import Decimal

import pytest

from tests.test_enpi_import_api import H, client  # noqa: F401

OTHER = {"X-Tenant-ID": "2", "X-Test-User": "ana"}
ANA = {**H, "X-Test-User": "ana"}


def _boundary(c, carriers="gas,electricity", hdr=H):
    return c.post("/v1/enpi/boundaries", headers=hdr, data={"code": "MILL", "name": "mill", "carriers": carriers}).json()["id"]


def _flow(c, b, kind, qty, name="Flow x", carrier="gas", unit="m3", method="estimated", hdr=H, **kw):
    return c.post("/v1/enpi/flows", headers=hdr, json={"boundary_id": b, "carrier": carrier, "name": name, "kind": kind, "unit": unit,
                                                      "annual_quantity": str(qty), "method": method, **kw})


def test_validation(client):  # noqa: F811
    b = _boundary(client)
    def why(r):                                                                                  # the field(s) the 422 is about
        assert r.status_code == 422
        d = r.json()["detail"]
        return {e["loc"][-1] for e in d} if isinstance(d, list) else d
    assert why(_flow(client, b, "use", 0)) == {"annual_quantity"}                              # a flow has a positive quantity
    assert why(_flow(client, b, "use", -5)) == {"annual_quantity"}
    assert why(_flow(client, b, "sink", 5)) == {"kind"}                                        # unknown kind
    assert why(_flow(client, b, "use", 5, method="guess")) == {"method"}
    assert why(_flow(client, b, "use", 5, name="x")) == {"name"}
    assert "metered flow must name its meter" in str(_flow(client, b, "use", 5, method="metered").json())   # metered must name the meter
    assert _flow(client, b, "use", 5, method="metered", meter_ref="GM-12").status_code == 201
    wrong = _flow(client, b, "use", 5, carrier="oxygen")                                      # carrier is not part of this boundary
    assert wrong.status_code == 422 and "boundary's carriers" in wrong.json()["detail"]
    assert _flow(client, 999, "use", 5).status_code == 404
    assert _flow(client, b, "use", 5, hdr=OTHER).status_code == 404                             # another tenant's boundary


def test_balance_is_exact_ignores_retired_and_refuses_to_mix_units(client):  # noqa: F811
    b = _boundary(client)
    _flow(client, b, "input", "1000000.500", "Grid gas supply")
    u1 = _flow(client, b, "use", "700000.250", "Reheating furnace").json()["id"]
    _flow(client, b, "use", "100000", "Boilers")
    _flow(client, b, "recovered", "50000", "Waste-heat recovery")
    r = client.get("/v1/enpi/flows", headers=H).json()
    g = next(x for x in r["balances"] if x["carrier"] == "gas")
    assert (g["input"], g["use"], g["recovered"]) == (1000000.5, 800000.25, 50000.0)
    assert g["unaccounted"] == pytest.approx(150000.25) and g["unaccounted_pct"] == pytest.approx(150000.25 / 1000000.5)
    assert g["status"] == "ok" and "threshold" in r["note"]                                       # no invented pass/fail limit
    assert client.post(f"/v1/enpi/flows/{u1}/retire", headers=ANA, json={"reason": "no"}).status_code == 422
    done = client.post(f"/v1/enpi/flows/{u1}/retire", headers=ANA, json={"reason": "Furnace replaced, flow re-measured."}).json()
    assert done["retired_by"] == "ana" and client.post(f"/v1/enpi/flows/{u1}/retire", headers=ANA, json={"reason": "again please"}).status_code == 409
    after = client.get("/v1/enpi/flows", headers=H).json()
    gas = next(x for x in after["balances"] if x["carrier"] == "gas")
    assert gas["use"] == 100000.0 and gas["unaccounted"] == pytest.approx(850000.5)               # retired flow no longer counts
    assert [f["status"] for f in after["flows"]].count("retired") == 1                           # ...but stays in the history
    _flow(client, b, "use", 5, "Mixed", unit="kWh")                                               # same carrier, other unit
    mixed = next(x for x in client.get("/v1/enpi/flows", headers=H).json()["balances"] if x["carrier"] == "gas")
    assert mixed["status"] == "mixed_units" and mixed["unaccounted"] is None and mixed["unit"] is None   # never silently added up


def test_tenant_isolation_and_no_input_status(client):  # noqa: F811
    b = _boundary(client)
    f = _flow(client, b, "use", 10).json()["id"]
    assert client.get("/v1/enpi/flows", headers=OTHER).json()["flows"] == []
    assert client.post(f"/v1/enpi/flows/{f}/retire", headers=OTHER, json={"reason": "not yours at all"}).status_code == 404
    assert client.get("/v1/enpi/flows", headers=H).json()["balances"][0]["status"] == "no_input"
