"""Add steel supply-chain position to implementation projects."""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0017", "0016", None, None


def upgrade():
    op.add_column("org_project", sa.Column("supply_chain_position", sa.String(48), nullable=True))


def downgrade():
    op.drop_column("org_project", "supply_chain_position")
