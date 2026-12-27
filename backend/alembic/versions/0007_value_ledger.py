"""monitoring reports and value ledger (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0007", "0006", None, None
ID = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
BI = sa.BigInteger()


def upgrade():
    op.create_table("monitoring_report",
        sa.Column("id", ID, primary_key=True, autoincrement=True), sa.Column("tenant_id", BI, nullable=False, index=True),
        sa.Column("enpi_id", BI, nullable=False), sa.Column("baseline_id", BI, nullable=False, index=True),
        sa.Column("baseline_version", sa.Integer(), nullable=False), sa.Column("target", sa.String(32), nullable=False),
        sa.Column("period_start", sa.Date(), nullable=False), sa.Column("period_end", sa.Date(), nullable=False),
        sa.Column("days", sa.Integer(), nullable=False), sa.Column("price_irr_per_unit", sa.String(32), nullable=False),
        sa.Column("verdict", sa.String(16), nullable=False), sa.Column("saving_energy", sa.Float(), nullable=False),
        sa.Column("saving_irr", BI, nullable=False), sa.Column("saving_irr_low", BI, nullable=False),
        sa.Column("saving_irr_high", BI, nullable=False), sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("input_sha256", sa.String(64), nullable=False), sa.Column("created_by", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False))
    op.create_table("value_entry",
        sa.Column("id", ID, primary_key=True, autoincrement=True), sa.Column("tenant_id", BI, nullable=False, index=True),
        sa.Column("title", sa.String(160), nullable=False), sa.Column("basis", sa.Text(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False), sa.Column("amount_irr_month", BI, nullable=False),
        sa.Column("report_id", BI, index=True), sa.Column("realized_irr", BI), sa.Column("realized_best_irr", BI),
        sa.Column("realized_days", sa.Integer()), sa.Column("created_by", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False), sa.Column("validated_by", sa.String(64)),
        sa.Column("validated_at", sa.DateTime()), sa.Column("realized_by", sa.String(64)), sa.Column("realized_at", sa.DateTime()))


def downgrade():
    op.drop_table("value_entry")
    op.drop_table("monitoring_report")
