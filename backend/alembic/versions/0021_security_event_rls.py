"""Enable tenant RLS for security events and variable definitions."""
from alembic import op

revision, down_revision, branch_labels, depends_on = "0021", "0020", None, None
TABLES = ["security_event", "variable_definition"]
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
    op.execute("CREATE POLICY security_event_insert ON security_event FOR INSERT WITH CHECK (true)")
    op.execute(f"CREATE POLICY security_event_update ON security_event FOR UPDATE USING ({EXPR}) WITH CHECK ({EXPR})")

    op.execute("ALTER TABLE variable_definition ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE variable_definition FORCE ROW LEVEL SECURITY")
    op.execute(f"CREATE POLICY tenant_isolation ON variable_definition USING ({EXPR}) WITH CHECK ({EXPR})")


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("DROP POLICY IF EXISTS security_event_update ON security_event")
    op.execute("DROP POLICY IF EXISTS security_event_insert ON security_event")
    op.execute("DROP POLICY IF EXISTS security_event_read ON security_event")
    op.execute("ALTER TABLE security_event NO FORCE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE security_event DISABLE ROW LEVEL SECURITY")
    op.execute("DROP POLICY IF EXISTS tenant_isolation ON variable_definition")
    op.execute("ALTER TABLE variable_definition NO FORCE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE variable_definition DISABLE ROW LEVEL SECURITY")
