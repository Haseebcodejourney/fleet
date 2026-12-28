"""Add compliance audit events and historical depot assignments."""

import sqlalchemy as sa
from alembic import op

revision = "0019_compliance_audit"
down_revision = "0018_document_review_history"
branch_labels = None
depends_on = None


def upgrade():
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "compliance_audit_events" not in existing:
        op.create_table(
            "compliance_audit_events",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("company_id", sa.Integer()),
            sa.Column("owner_user_id", sa.Integer()),
            sa.Column("kind", sa.String(10), nullable=False),
            sa.Column("record_id", sa.Integer(), nullable=False),
            sa.Column("record_name", sa.String(), nullable=False),
            sa.Column("action", sa.String(40), nullable=False),
            sa.Column("actor_type", sa.String(10)),
            sa.Column("actor_id", sa.Integer()),
            sa.Column("actor_name", sa.String()),
            sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("reason", sa.String(1000)),
            sa.Column("doc_type", sa.String(80)),
            sa.Column("document_id", sa.Integer()),
            sa.Column("stored_filename", sa.String()),
            sa.Column("original_filename", sa.String()),
            sa.Column("details", sa.Text()),
        )
    if "compliance_audit_depots" not in existing:
        op.create_table(
            "compliance_audit_depots",
            sa.Column("event_id", sa.Integer(), sa.ForeignKey("compliance_audit_events.id"), primary_key=True),
            sa.Column("depot_id", sa.Integer(), primary_key=True),
            sa.Column("depot_name", sa.String(120), nullable=False),
        )
    for column in ("company_id", "owner_user_id", "occurred_at"):
        op.create_index(f"ix_compliance_audit_events_{column}", "compliance_audit_events", [column], if_not_exists=True)
    op.create_index("ix_compliance_audit_depots_depot_id", "compliance_audit_depots", ["depot_id"], if_not_exists=True)


def downgrade():
    op.drop_table("compliance_audit_depots")
    op.drop_table("compliance_audit_events")
