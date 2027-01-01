"""PostgreSQL Row-Level Security for tenant-owned tables (defence in depth behind the application's own checks).

Identity tables are deliberately NOT covered: they are read BEFORE the organisation is known (login looks a user up,
`current()` looks a session up by its token hash), so a tenant policy would make login impossible. They stay protected
by application-level checks only. Business data is covered."""
from sqlalchemy import MetaData

IDENTITY_TABLES = {"auth_session", "membership", "security_event"}  # dedicated pre-auth-safe RLS is installed by migration 0021     # (app_user and security_event have no tenant_id at all)
SETTING = "app.tenant_id"
_EXPR = f"tenant_id = nullif(current_setting('{SETTING}', true), '')::bigint"   # NULL (= no row) when nothing is bound


def tenant_tables(metadata: MetaData) -> list[str]:
    return sorted(t.name for t in metadata.tables.values() if "tenant_id" in t.c and t.name not in IDENTITY_TABLES)


def statements(table: str) -> list[str]:
    return [f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY",
            f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY",      # the table owner is subject to the policy too
            f"CREATE POLICY tenant_isolation ON {table} USING ({_EXPR}) WITH CHECK ({_EXPR})"]


def apply(engine, tables: list[str]) -> None:
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as c:
        for t in tables:
            for sql in statements(t):
                c.exec_driver_sql(sql)

def apply_security_event(engine) -> None:
    """Install the dedicated pre-auth-safe policy set used by migration 0021."""
    if engine.dialect.name != "postgresql":
        return
    expr = "tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint"
    with engine.begin() as c:
        c.exec_driver_sql("ALTER TABLE security_event ENABLE ROW LEVEL SECURITY")
        c.exec_driver_sql("ALTER TABLE security_event FORCE ROW LEVEL SECURITY")
        c.exec_driver_sql(f"CREATE POLICY security_event_read ON security_event FOR SELECT USING ({expr})")
        c.exec_driver_sql("CREATE POLICY security_event_ip_throttle ON security_event FOR SELECT USING (kind = 'login_failed' AND ip = nullif(current_setting('app.client_ip', true), ''))")
        c.exec_driver_sql(f"CREATE POLICY security_event_insert ON security_event FOR INSERT WITH CHECK (tenant_id IS NULL OR {expr})")
        c.exec_driver_sql(f"CREATE POLICY security_event_update ON security_event FOR UPDATE USING ({expr}) WITH CHECK ({expr})")
