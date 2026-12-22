"""who performed an admin action"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0004", "0003", None, None


def upgrade():
    op.add_column("security_event", sa.Column("actor_id", sa.BigInteger(), nullable=True))


def downgrade():
    op.drop_column("security_event", "actor_id")
