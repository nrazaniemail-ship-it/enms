"""project_step.ref_standard"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0006", "0005", None, None


def upgrade():
    op.add_column("project_step", sa.Column("ref_standard", sa.String(32), nullable=True))


def downgrade():
    op.drop_column("project_step", "ref_standard")
