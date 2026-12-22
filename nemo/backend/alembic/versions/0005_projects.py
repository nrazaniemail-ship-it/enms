"""standard-driven projects (frozen DDL)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0005", "0004", None, None
ID = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade():
    op.create_table("org_project",
        sa.Column("id", ID, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("name", sa.String(160), nullable=False), sa.Column("standard", sa.String(32), nullable=False),
        sa.Column("edition", sa.String(96), nullable=False), sa.Column("template_version", sa.Integer(), nullable=False),
        sa.Column("goal", sa.String(16), nullable=False), sa.Column("target_date", sa.Date()),
        sa.Column("created_by", sa.String(64), nullable=False), sa.Column("created_at", sa.DateTime(), nullable=False))
    op.create_table("project_step",
        sa.Column("id", ID, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("project_id", sa.BigInteger(), sa.ForeignKey("org_project.id"), nullable=False, index=True),
        sa.Column("code", sa.String(16), nullable=False), sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("phase", sa.String(2), nullable=False), sa.Column("phase_title", sa.String(64), nullable=False),
        sa.Column("clause", sa.String(16)), sa.Column("title", sa.String(200), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False), sa.Column("depends_on", sa.JSON(), nullable=False),
        sa.Column("route", sa.String(64)), sa.Column("check", sa.String(32)),
        sa.Column("status", sa.String(16), nullable=False), sa.Column("note", sa.Text()),
        sa.Column("updated_by", sa.String(64)), sa.Column("updated_at", sa.DateTime()),
        sa.UniqueConstraint("project_id", "code"))


def downgrade():
    op.drop_table("project_step")
    op.drop_table("org_project")
