from tests.test_api import good_bill
from tests.test_enpi_import_api import client  # noqa: F401

H1, H2 = {"X-Tenant-ID": "1"}, {"X-Tenant-ID": "2"}


def test_list_is_tenant_scoped_masked_and_paged(client):  # noqa: F811
    for _ in range(3):
        assert client.post("/v1/bills", json=good_bill(), headers=H1).status_code == 201
    r = client.get("/v1/bills?limit=2", headers=H1)
    assert r.headers["X-Total-Count"] == "3" and len(r.json()) == 2
    assert r.json()[0]["subscriber"] == "••••" + "123"[-4:] and "123" not in r.text.replace("••••123", "")
    assert client.get("/v1/bills", headers=H2).json() == []


def test_oversize_upload_rejected(client, monkeypatch):  # noqa: F811
    monkeypatch.setenv("EMP_MAX_UPLOAD_MB", "0")
    from app.config import get_settings
    get_settings.cache_clear()
    r = client.post("/v1/bills/documents", headers=H1, files={"file": ("a.pdf", b"x")})
    assert r.status_code == 413
