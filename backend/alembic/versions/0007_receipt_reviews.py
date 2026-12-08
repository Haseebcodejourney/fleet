"""Record who reviewed a receipt and why it was rejected."""

from alembic import op
import sqlalchemy as sa

revision = "0007_receipt_reviews"
down_revision = "0006_driver_receipts"
branch_labels = None
depends_on = None


def upgrade():
    if "receipt_reviews" not in sa.inspect(op.get_bind()).get_table_names():
        op.create_table(
            "receipt_reviews",
            sa.Column("receipt_id", sa.Integer(), sa.ForeignKey("receipts.id"), primary_key=True),
            sa.Column("reviewer_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("reason", sa.String(500)),
        )


def downgrade():
    op.drop_table("receipt_reviews")
