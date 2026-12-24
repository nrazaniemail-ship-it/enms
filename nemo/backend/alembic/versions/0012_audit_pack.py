"""audit_pack (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0012", "0011", None, None


def upgrade():
    op.create_table("audit_pack",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("project_id", sa.BigInteger(), sa.ForeignKey("org_project.id"), nullable=False, index=True),
        sa.Column("digest", sa.String(64), nullable=False), sa.Column("content", sa.JSON(), nullable=False),
        sa.Column("created_by", sa.String(64), nullable=False), sa.Column("created_at", sa.DateTime(), nullable=False))


def downgrade():
    op.drop_table("audit_pack")
