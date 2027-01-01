"""Daily energy meters, readings, schedules and data alerts with tenant RLS."""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0018", "0017", None, None
TABLES = ["energy_meter", "meter_submission_schedule", "daily_energy_reading", "energy_data_alert"]
EXPR = "tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint"


def upgrade():
    pk = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
    op.create_table("energy_meter",
        sa.Column("id", pk, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("boundary_id", sa.BigInteger(), sa.ForeignKey("energy_boundary.id"), nullable=False, index=True),
        sa.Column("code", sa.String(48), nullable=False), sa.Column("name", sa.String(160), nullable=False),
        sa.Column("carrier", sa.String(32), nullable=False), sa.Column("unit", sa.String(16), nullable=False),
        sa.Column("min_daily_value", sa.Numeric(20, 4)), sa.Column("max_daily_value", sa.Numeric(20, 4)),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_by", sa.String(64), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("tenant_id", "code", name="uq_energy_meter_tenant_code"))
    op.create_table("meter_submission_schedule",
        sa.Column("id", pk, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("meter_id", sa.BigInteger(), sa.ForeignKey("energy_meter.id"), nullable=False, index=True),
        sa.Column("shift_code", sa.String(24), nullable=False), sa.Column("due_time", sa.String(5), nullable=False),
        sa.Column("due_after_days", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("timezone", sa.String(64), nullable=False, server_default="Asia/Tehran"),
        sa.Column("weekdays", sa.JSON(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.UniqueConstraint("tenant_id", "meter_id", "shift_code", name="uq_meter_schedule_shift"))
    op.create_table("daily_energy_reading",
        sa.Column("id", pk, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("meter_id", sa.BigInteger(), sa.ForeignKey("energy_meter.id"), nullable=False, index=True),
        sa.Column("reading_date", sa.Date(), nullable=False, index=True), sa.Column("shift_code", sa.String(24), nullable=False),
        sa.Column("value", sa.Numeric(20, 4), nullable=False), sa.Column("unit", sa.String(16), nullable=False),
        sa.Column("source", sa.String(16), nullable=False, server_default="manual"), sa.Column("note", sa.Text()),
        sa.Column("submitted_by", sa.String(64), nullable=False), sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("tenant_id", "meter_id", "reading_date", "shift_code", name="uq_daily_reading_meter_date_shift"))
    op.create_table("energy_data_alert",
        sa.Column("id", pk, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("meter_id", sa.BigInteger(), sa.ForeignKey("energy_meter.id"), nullable=False, index=True),
        sa.Column("reading_date", sa.Date(), nullable=False, index=True), sa.Column("shift_code", sa.String(24), nullable=False),
        sa.Column("code", sa.String(32), nullable=False), sa.Column("severity", sa.String(12), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="open"),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False), sa.Column("note", sa.Text()),
        sa.Column("resolved_by", sa.String(64)),
        sa.UniqueConstraint("tenant_id", "meter_id", "reading_date", "shift_code", "code", name="uq_energy_alert_dedupe"))
    if op.get_bind().dialect.name == "postgresql":
        for table in TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
            op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
            op.execute(f"CREATE POLICY tenant_isolation ON {table} USING ({EXPR}) WITH CHECK ({EXPR})")


def downgrade():
    for table in reversed(TABLES):
        op.drop_table(table)
