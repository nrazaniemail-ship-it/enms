"""PostgreSQL Row-Level Security on tenant-owned tables (frozen list; no-op on other databases)

Future DATA migrations on PostgreSQL must run as a role with BYPASSRLS (or bind app.tenant_id first), because the
policies are FORCEd and would otherwise hide every row from the migration."""
from alembic import op

revision, down_revision, branch_labels, depends_on = "0014", "0013", None, None

TABLES = ["audit_pack", "bill", "bill_document", "bill_extracted_field", "bill_line", "bill_recommendation",
          "bill_validation_result", "data_quality_result", "energy_baseline", "energy_boundary", "enpi_definition",
          "enpi_user_need", "enpi_value", "monitoring_report", "non_routine_event", "org_project", "project_evidence",
          "project_step", "tenant_policy", "tenant_policy_history", "utility_account", "value_entry", "variable_definition"]
EXPR = "tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint"


def upgrade():
    if op.get_bind().dialect.name != "postgresql":
        return
    for t in TABLES:
        op.execute(f"ALTER TABLE {t} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {t} FORCE ROW LEVEL SECURITY")
        op.execute(f"CREATE POLICY tenant_isolation ON {t} USING ({EXPR}) WITH CHECK ({EXPR})")


def downgrade():
    if op.get_bind().dialect.name != "postgresql":
        return
    for t in TABLES:
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {t}")
        op.execute(f"ALTER TABLE {t} NO FORCE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {t} DISABLE ROW LEVEL SECURITY")
