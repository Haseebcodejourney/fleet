"""Merge heads and link receipts to the truck they belong to."""

from alembic import op
import sqlalchemy as sa

revision = "0008_receipt_truck_link"
down_revision = ("0005_contact_inquiries", "0007_receipt_reviews")
branch_labels = None
depends_on = None


def upgrade():
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("receipts")}
    with op.batch_alter_table("receipts") as batch:
        if "truck_id" not in columns:
            batch.add_column(sa.Column("truck_id", sa.Integer(), sa.ForeignKey("trucks.id")))
            batch.create_index("ix_receipts_truck_id", ["truck_id"])
        if "created_at" not in columns:
            batch.add_column(sa.Column("created_at", sa.DateTime()))
        if "extracted_data" not in columns:
            batch.add_column(sa.Column("extracted_data", sa.Text()))


def downgrade():
    with op.batch_alter_table("receipts") as batch:
        batch.drop_index("ix_receipts_truck_id")
        batch.drop_column("truck_id")
        batch.drop_column("created_at")
        batch.drop_column("extracted_data")
