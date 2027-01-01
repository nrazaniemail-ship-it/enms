"""project_evidence (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0011", "0010", None, None


def upgrade():
    op.create_table("project_evidence",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("project_id", sa.BigInteger(), sa.ForeignKey("org_project.id"), nullable=False, index=True),
        sa.Column("step_code", sa.String(16), nullable=False), sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("title", sa.String(160), nullable=False), sa.Column("reference", sa.String(500), nullable=False),
        sa.Column("added_by", sa.String(64), nullable=False), sa.Column("added_at", sa.DateTime(), nullable=False),
        sa.Column("voided_by", sa.String(64)), sa.Column("voided_at", sa.DateTime()), sa.Column("void_reason", sa.Text()))


def downgrade():
    op.drop_table("project_evidence")
