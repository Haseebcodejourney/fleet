"""Store manually submitted driver receipts."""

from alembic import op
import sqlalchemy as sa

revision = "0006_driver_receipts"
down_revision = "0005_driver_access"
branch_labels = None
depends_on = None


def upgrade():
    if "receipts" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "receipts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("driver_id", sa.Integer(), sa.ForeignKey("drivers.id"), nullable=False),
        sa.Column("vendor", sa.String(160), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("receipt_date", sa.Date(), nullable=False),
        sa.Column("expense_type", sa.String(30), nullable=False),
        sa.Column("truck_number", sa.String(64)),
        sa.Column("photo", sa.LargeBinary(), nullable=False),
        sa.Column("photo_type", sa.String(20), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
    )
    op.create_index("ix_receipts_driver_id", "receipts", ["driver_id"])


def downgrade():
    op.drop_table("receipts")
