"""If every API test fails with 404, the cause is almost never the tests: the application that got imported has no routes.
This test says so directly, with what was imported and where from, instead of 24 confusing failures."""
import app.main as m

REQUIRED = ["/health", "/v1/auth/login", "/v1/bills", "/v1/enpi/baselines", "/v1/enpi/monitoring", "/v1/projects", "/v1/standards",
            "/v1/value/entries", "/v1/policy", "/v1/enpi/events", "/v1/audit-packs/{pack_id}"]


def test_the_imported_application_has_the_expected_routes():
    have = set(m.app.openapi()["paths"])        # not app.routes: newer FastAPI keeps included routers as opaque objects
    missing = [p for p in REQUIRED if p not in have]
    assert not missing, (f"app imported from {m.__file__} has {len(have)} routes and lacks {missing}. "
                         f"Is another 'app' package shadowing backend/app, or are files missing from the checkout?")
