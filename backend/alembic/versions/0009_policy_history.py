"""append-only policy history; existing policies are copied in so history does not start half-way (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0009", "0008", None, None


def upgrade():
    op.create_table("tenant_policy_history",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("segregation_of_duties", sa.Boolean(), nullable=False), sa.Column("previous_value", sa.Boolean(), nullable=False),
        sa.Column("reason", sa.Text()), sa.Column("changed_by", sa.String(64), nullable=False),
        sa.Column("changed_at", sa.DateTime(), nullable=False))
    # Policies saved before this migration: previous value is unknown for them, so it is recorded as "enabled"
    # (the deployment default at the time); the row still shows who/when/why of the last known change.
    op.execute("INSERT INTO tenant_policy_history (tenant_id, segregation_of_duties, previous_value, reason, changed_by, changed_at) "
               "SELECT tenant_id, segregation_of_duties, TRUE, reason, updated_by, updated_at FROM tenant_policy")


def downgrade():
    op.drop_table("tenant_policy_history")
