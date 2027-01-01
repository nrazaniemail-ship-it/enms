"""Enable tenant RLS for security events and variable definitions."""
from alembic import op

revision, down_revision, branch_labels, depends_on = "0021", "0020", None, None
TABLES = ["security_event"]
EXPR = "tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint"


def upgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    # Security events are emitted before authentication too. Allow inserts from the
    # trusted application DB role, including tenant-less failed-login events, while
    # restricting reads to the currently bound tenant.
    op.execute("ALTER TABLE security_event ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE security_event FORCE ROW LEVEL SECURITY")
    op.execute(f"CREATE POLICY security_event_read ON security_event FOR SELECT USING ({EXPR})")
    # Pre-authentication IP throttling may read only failed-login rows for the
    # source IP explicitly bound by the login handler, never the global event log.
    op.execute("CREATE POLICY security_event_ip_throttle ON security_event FOR SELECT USING ((kind = 'login_failed' OR tenant_id IS NULL) AND ip = nullif(current_setting('app.client_ip', true), ''))")
    op.execute(f"CREATE POLICY security_event_insert ON security_event FOR INSERT WITH CHECK (tenant_id IS NULL OR {EXPR})")
    op.execute(f"CREATE POLICY security_event_update ON security_event FOR UPDATE USING ({EXPR}) WITH CHECK ({EXPR})")



def downgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("DROP POLICY IF EXISTS security_event_update ON security_event")
    op.execute("DROP POLICY IF EXISTS security_event_insert ON security_event")
    op.execute("DROP POLICY IF EXISTS security_event_ip_throttle ON security_event")
    op.execute("DROP POLICY IF EXISTS security_event_read ON security_event")
    op.execute("ALTER TABLE security_event NO FORCE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE security_event DISABLE ROW LEVEL SECURITY")
