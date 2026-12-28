"""Add compliance requirements, templates, and document reviews."""

import sqlalchemy as sa
from alembic import op


revision = "0017_compliance_documents"
down_revision = "0016_compliance_access"
branch_labels = None
depends_on = None


def upgrade():
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "compliance_requirements" not in existing:
        op.create_table(
            "compliance_requirements",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("truck_id", sa.Integer(), sa.ForeignKey("trucks.id", ondelete="CASCADE")),
            sa.Column("driver_id", sa.Integer(), sa.ForeignKey("drivers.id", ondelete="CASCADE")),
            sa.Column("doc_type", sa.String(80), nullable=False),
            sa.Column("warning_days", sa.Integer(), nullable=False),
            sa.Column("expiry_required", sa.Boolean(), nullable=False),
            sa.CheckConstraint("(truck_id IS NULL) != (driver_id IS NULL)", name="ck_compliance_requirement_target"),
            sa.UniqueConstraint("truck_id", "doc_type", name="uq_compliance_vehicle_requirement"),
            sa.UniqueConstraint("driver_id", "doc_type", name="uq_compliance_driver_requirement"),
        )
    op.create_index("ix_compliance_requirements_truck_id", "compliance_requirements", ["truck_id"], if_not_exists=True)
    op.create_index("ix_compliance_requirements_driver_id", "compliance_requirements", ["driver_id"], if_not_exists=True)
    if "compliance_templates" not in existing:
        op.create_table(
            "compliance_templates",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("company_id", sa.Integer(), sa.ForeignKey("companies.id")),
            sa.Column("owner_user_id", sa.Integer(), sa.ForeignKey("users.id")),
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("kind", sa.String(10), nullable=False),
            sa.UniqueConstraint("company_id", "name", "kind", name="uq_compliance_company_template"),
            sa.UniqueConstraint("owner_user_id", "name", "kind", name="uq_compliance_owner_template"),
        )
    op.create_index("ix_compliance_templates_company_id", "compliance_templates", ["company_id"], if_not_exists=True)
    op.create_index("ix_compliance_templates_owner_user_id", "compliance_templates", ["owner_user_id"], if_not_exists=True)
    if "compliance_template_items" not in existing:
        op.create_table(
            "compliance_template_items",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("template_id", sa.Integer(), sa.ForeignKey("compliance_templates.id", ondelete="CASCADE"), nullable=False),
            sa.Column("doc_type", sa.String(80), nullable=False),
            sa.Column("warning_days", sa.Integer(), nullable=False),
            sa.Column("expiry_required", sa.Boolean(), nullable=False),
            sa.UniqueConstraint("template_id", "doc_type", name="uq_compliance_template_item"),
        )
    op.create_index("ix_compliance_template_items_template_id", "compliance_template_items", ["template_id"], if_not_exists=True)
    if "compliance_vehicle_documents" not in existing:
        op.create_table(
            "compliance_vehicle_documents",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("truck_id", sa.Integer(), sa.ForeignKey("trucks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("doc_type", sa.String(80), nullable=False),
            sa.Column("original_filename", sa.String(), nullable=False),
            sa.Column("stored_filename", sa.String(), nullable=False, unique=True),
            sa.Column("expiry_date", sa.Date()),
            sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("verification_status", sa.String(20), nullable=False),
            sa.Column("review_note", sa.String(1000)),
            sa.Column("reviewed_by_user_id", sa.Integer(), sa.ForeignKey("users.id")),
            sa.Column("reviewed_at", sa.DateTime(timezone=True)),
            sa.UniqueConstraint("truck_id", "doc_type", name="uq_compliance_vehicle_document"),
        )
    op.create_index("ix_compliance_vehicle_documents_truck_id", "compliance_vehicle_documents", ["truck_id"], if_not_exists=True)
    if "compliance_driver_document_reviews" not in existing:
        op.create_table(
            "compliance_driver_document_reviews",
            sa.Column("document_id", sa.Integer(), sa.ForeignKey("driver_documents.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("verification_status", sa.String(20), nullable=False),
            sa.Column("review_note", sa.String(1000)),
            sa.Column("reviewed_by_user_id", sa.Integer(), sa.ForeignKey("users.id")),
            sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        )


def downgrade():
    op.drop_table("compliance_driver_document_reviews")
    op.drop_table("compliance_vehicle_documents")
    op.drop_table("compliance_template_items")
    op.drop_table("compliance_templates")
    op.drop_table("compliance_requirements")
