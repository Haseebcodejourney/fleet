"""create persisted contact inquiries

Revision ID: 0005_contact_inquiries
Revises: 0004_add_email_verification_and_route_geometry
Create Date: 2026-12-01 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = "0005_contact_inquiries"
down_revision = "0004_add_email_verification_and_route_geometry"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "contact_inquiries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("fleet_size", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("role", sa.String(length=120), nullable=False),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("company", sa.String(length=160), nullable=False),
        sa.Column("help", sa.String(length=100), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="new", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_contact_inquiries_email", "contact_inquiries", ["email"])
    op.create_index("ix_contact_inquiries_created_at", "contact_inquiries", ["created_at"])


def downgrade():
    op.drop_index("ix_contact_inquiries_created_at", table_name="contact_inquiries")
    op.drop_index("ix_contact_inquiries_email", table_name="contact_inquiries")
    op.drop_table("contact_inquiries")
