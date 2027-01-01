"""Add email as the canonical login identifier while preserving legacy usernames."""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0022", "0021", None, None


def upgrade():
    op.add_column("app_user", sa.Column("email", sa.String(length=254), nullable=True))
    op.create_index("uq_app_user_email", "app_user", ["email"], unique=True)


def downgrade():
    op.drop_index("uq_app_user_email", table_name="app_user")
    op.drop_column("app_user", "email")
