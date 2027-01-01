"""portal-scoped memberships and mandatory first-login password rotation"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0019", "0018", None, None


def upgrade():
    op.add_column("app_user", sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("membership", sa.Column("portal", sa.String(16), nullable=False, server_default="club"))
    op.add_column("auth_session", sa.Column("portal", sa.String(16), nullable=False, server_default="club"))
    op.create_index("ix_membership_portal_tenant", "membership", ["portal", "tenant_id"])
    op.create_index("ix_auth_session_portal", "auth_session", ["portal"])
    # Existing sessions predate the derived CSRF token format and must re-authenticate.
    op.execute("UPDATE auth_session SET revoked_at = CURRENT_TIMESTAMP WHERE revoked_at IS NULL")


def downgrade():
    op.drop_index("ix_auth_session_portal", table_name="auth_session")
    op.drop_index("ix_membership_portal_tenant", table_name="membership")
    op.drop_column("auth_session", "portal")
    op.drop_column("membership", "portal")
    op.drop_column("app_user", "must_change_password")
