"""Initial schema from docs/03-database.md (app/schema.sql)

Revision ID: 0001
"""
from pathlib import Path

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

SCHEMA = Path(__file__).resolve().parents[2] / "app" / "schema.sql"


def upgrade():
    op.get_bind().exec_driver_sql(SCHEMA.read_text())


def downgrade():
    for t in ("reminders", "transaction_events", "transactions", "pending_proposals", "customers", "users", "shops"):
        op.execute(f"DROP TABLE IF EXISTS {t} CASCADE")
