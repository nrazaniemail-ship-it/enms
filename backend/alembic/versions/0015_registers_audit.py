"""audit columns for the ISO 50006 registers (frozen DDL; all nullable, existing rows predate them)"""
import sqlalchemy as sa
from alembic import op

revision, down_revision, branch_labels, depends_on = "0015", "0014", None, None

COLS = {
    "enpi_user_need": [("created_by", sa.String(64)), ("created_at", sa.DateTime())],
    "variable_definition": [("status_note", sa.Text()), ("created_by", sa.String(64)), ("created_at", sa.DateTime()),
                            ("updated_by", sa.String(64)), ("updated_at", sa.DateTime())],
    "non_routine_event": [("created_by", sa.String(64)), ("created_at", sa.DateTime()), ("approved_at", sa.DateTime()),
                          ("rejected_by", sa.String(64)), ("rejected_at", sa.DateTime()), ("reject_reason", sa.Text())],
}


def upgrade():
    for table, cols in COLS.items():
        for name, typ in cols:
            op.add_column(table, sa.Column(name, typ, nullable=True))


def downgrade():
    for table, cols in COLS.items():
        for name, _ in reversed(cols):
            op.drop_column(table, name)
