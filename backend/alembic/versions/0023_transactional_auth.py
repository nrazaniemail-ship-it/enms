"""Durable auth outbox, replay-aware sessions and distributed login throttling."""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0023", "0022", None, None


def upgrade():
    op.add_column("auth_session", sa.Column("family_id", sa.String(36), nullable=True))
    op.add_column("auth_session", sa.Column("purpose", sa.String(24), nullable=False, server_default="standard"))
    op.add_column("auth_session", sa.Column("replaced_by_id", sa.BigInteger(), nullable=True))
    op.create_foreign_key("fk_auth_session_replaced_by", "auth_session", "auth_session", ["replaced_by_id"], ["id"])
    op.create_index("ix_auth_session_family", "auth_session", ["family_id"])
    op.execute("UPDATE auth_session SET family_id = CAST(id AS VARCHAR(36)) WHERE family_id IS NULL")

    op.create_table(
        "auth_outbox",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer, "sqlite"), primary_key=True, autoincrement=True),
        sa.Column("kind", sa.String(40), nullable=False),
        sa.Column("recipient", sa.String(254), nullable=False),
        sa.Column("payload_encrypted", sa.Text(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("available_at", sa.DateTime(), nullable=False),
        sa.Column("locked_at", sa.DateTime(), nullable=True),
        sa.Column("sent_at", sa.DateTime(), nullable=True),
        sa.Column("last_error", sa.String(500), nullable=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_auth_outbox_ready", "auth_outbox", ["status", "available_at", "id"])

    op.create_table(
        "auth_login_bucket",
        sa.Column("key_hash", sa.String(64), primary_key=True),
        sa.Column("window_started_at", sa.DateTime(), nullable=False),
        sa.Column("failures", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("blocked_until", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_auth_login_bucket_blocked", "auth_login_bucket", ["blocked_until"])


def downgrade():
    op.drop_index("ix_auth_login_bucket_blocked", table_name="auth_login_bucket")
    op.drop_table("auth_login_bucket")
    op.drop_index("ix_auth_outbox_ready", table_name="auth_outbox")
    op.drop_table("auth_outbox")
    op.drop_index("ix_auth_session_family", table_name="auth_session")
    op.drop_constraint("fk_auth_session_replaced_by", "auth_session", type_="foreignkey")
    op.drop_column("auth_session", "replaced_by_id")
    op.drop_column("auth_session", "purpose")
    op.drop_column("auth_session", "family_id")
