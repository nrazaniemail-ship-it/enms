"""advanced portal security: MFA, session activity, recovery grants and throttle indexes"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0020", "0019", None, None


def upgrade():
    op.add_column("app_user", sa.Column("mfa_secret_encrypted", sa.String(512), nullable=True))
    op.add_column("app_user", sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("app_user", sa.Column("mfa_last_counter", sa.BigInteger(), nullable=True))
    op.add_column("app_user", sa.Column("mfa_pending_expires_at", sa.DateTime(), nullable=True))
    op.add_column("app_user", sa.Column("recovery_code_hashes", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))
    op.add_column("app_user", sa.Column("recovery_token_hash", sa.String(64), nullable=True))
    op.add_column("app_user", sa.Column("recovery_token_expires_at", sa.DateTime(), nullable=True))
    op.add_column("app_user", sa.Column("recovery_token_portal", sa.String(16), nullable=True))
    op.add_column("app_user", sa.Column("recovery_token_tenant_id", sa.BigInteger(), nullable=True))
    op.add_column("auth_session", sa.Column("last_seen_at", sa.DateTime(), nullable=True))
    op.add_column("auth_session", sa.Column("last_ip", sa.String(64), nullable=True))
    op.add_column("security_event", sa.Column("portal", sa.String(16), nullable=True))
    op.add_column("security_event", sa.Column("tenant_id", sa.BigInteger(), nullable=True))
    op.create_index("ix_auth_session_expiry_revoked", "auth_session", ["expires_at", "revoked_at"])
    op.create_index("ix_auth_session_user_portal_active", "auth_session", ["user_id", "portal", "revoked_at"])
    op.create_index("ix_security_event_kind_at", "security_event", ["kind", "at"])
    op.create_index("ix_security_event_user_at", "security_event", ["user_id", "at"])
    op.create_index("ix_security_event_ip_kind_at", "security_event", ["ip", "kind", "at"])
    op.create_index("ix_security_event_portal_tenant_at", "security_event", ["portal", "tenant_id", "at"])
    op.create_index("ix_app_user_recovery_token", "app_user", ["recovery_token_hash"])


def downgrade():
    op.drop_index("ix_app_user_recovery_token", table_name="app_user")
    op.drop_index("ix_security_event_portal_tenant_at", table_name="security_event")
    op.drop_index("ix_security_event_ip_kind_at", table_name="security_event")
    op.drop_index("ix_security_event_user_at", table_name="security_event")
    op.drop_index("ix_security_event_kind_at", table_name="security_event")
    op.drop_index("ix_auth_session_user_portal_active", table_name="auth_session")
    op.drop_index("ix_auth_session_expiry_revoked", table_name="auth_session")
    op.drop_column("security_event", "tenant_id")
    op.drop_column("security_event", "portal")
    op.drop_column("auth_session", "last_ip")
    op.drop_column("auth_session", "last_seen_at")
    op.drop_column("app_user", "recovery_token_tenant_id")
    op.drop_column("app_user", "recovery_token_portal")
    op.drop_column("app_user", "recovery_token_expires_at")
    op.drop_column("app_user", "recovery_token_hash")
    op.drop_column("app_user", "recovery_code_hashes")
    op.drop_column("app_user", "mfa_pending_expires_at")
    op.drop_column("app_user", "mfa_last_counter")
    op.drop_column("app_user", "mfa_enabled")
    op.drop_column("app_user", "mfa_secret_encrypted")
