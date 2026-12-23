"""per-organisation policy (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0008", "0007", None, None


def upgrade():
    op.create_table("tenant_policy",
        sa.Column("tenant_id", sa.BigInteger(), primary_key=True, autoincrement=False),
        sa.Column("segregation_of_duties", sa.Boolean(), nullable=False), sa.Column("reason", sa.Text()),
        sa.Column("updated_by", sa.String(64), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=False))


def downgrade():
    op.drop_table("tenant_policy")
