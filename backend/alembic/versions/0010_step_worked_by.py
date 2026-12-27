"""project_step.worked_by (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0010", "0009", None, None


def upgrade():
    op.add_column("project_step", sa.Column("worked_by", sa.String(64), nullable=True))
    # Open steps: the last updater was the person working on them. Closed steps stay NULL (the closer is not the worker).
    op.execute("UPDATE project_step SET worked_by = updated_by WHERE status NOT IN ('done', 'not_applicable')")


def downgrade():
    op.drop_column("project_step", "worked_by")
