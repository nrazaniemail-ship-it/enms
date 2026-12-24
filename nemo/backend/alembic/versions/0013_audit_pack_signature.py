"""audit_pack signature columns (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0013", "0012", None, None


def upgrade():
    op.add_column("audit_pack", sa.Column("signature", sa.String(128), nullable=True))
    op.add_column("audit_pack", sa.Column("key_id", sa.String(16), nullable=True))
    op.add_column("audit_pack", sa.Column("signed_at", sa.DateTime(), nullable=True))


def downgrade():
    op.drop_column("audit_pack", "signed_at")
    op.drop_column("audit_pack", "key_id")
    op.drop_column("audit_pack", "signature")
