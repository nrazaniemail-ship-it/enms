"""energy_flow (ISO 50006 clause 5.4) with Row-Level Security (frozen DDL; RLS only on PostgreSQL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0016", "0015", None, None
TABLES = ["energy_flow"]     # tables whose RLS this migration installs (the coverage test unions these lists)
EXPR = "tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint"


def upgrade():
    op.create_table("energy_flow",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("boundary_id", sa.BigInteger(), sa.ForeignKey("energy_boundary.id"), nullable=False, index=True),
        sa.Column("carrier", sa.String(32), nullable=False), sa.Column("name", sa.String(160), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False), sa.Column("unit", sa.String(16), nullable=False),
        sa.Column("annual_quantity", sa.Numeric(18, 3), nullable=False), sa.Column("method", sa.String(12), nullable=False),
        sa.Column("meter_ref", sa.String(64)), sa.Column("note", sa.Text()), sa.Column("created_by", sa.String(64)),
        sa.Column("created_at", sa.DateTime()), sa.Column("retired_by", sa.String(64)), sa.Column("retired_at", sa.DateTime()),
        sa.Column("retire_reason", sa.Text()))
    if op.get_bind().dialect.name == "postgresql":
        for t in TABLES:
            op.execute(f"ALTER TABLE {t} ENABLE ROW LEVEL SECURITY")
            op.execute(f"ALTER TABLE {t} FORCE ROW LEVEL SECURITY")
            op.execute(f"CREATE POLICY tenant_isolation ON {t} USING ({EXPR}) WITH CHECK ({EXPR})")


def downgrade():
    op.drop_table("energy_flow")          # dropping the table drops its policy
