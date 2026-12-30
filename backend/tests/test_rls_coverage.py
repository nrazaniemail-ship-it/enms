"""Runs on every database: a new tenant-owned table cannot be added without also getting RLS in a migration."""
import runpy
from pathlib import Path

from app import rls
from app.db import Base
from tests.test_api import models  # noqa: F401  (imports all model modules via the app)


def test_migration_list_equals_the_tenant_tables_in_the_models():
    from app.auth import models as _a, policy as _p  # noqa: F401
    from app.enpi import models as _e  # noqa: F401
    from app.projects import models as _pr  # noqa: F401
    from app.value import models as _v  # noqa: F401
    frozen = []
    for mig in sorted((Path(__file__).parent.parent / "alembic" / "versions").glob("*.py")):
        frozen += runpy.run_path(str(mig)).get("TABLES", [])          # 0014 and every later migration that installs RLS
    assert sorted(frozen) == rls.tenant_tables(Base.metadata), (
        "a tenant_id table was added/removed: add a NEW migration that enables RLS for it (never edit one that already ran)")
