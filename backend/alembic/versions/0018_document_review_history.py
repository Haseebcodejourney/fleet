"""Add document revisions and retain current review history."""

import sqlalchemy as sa
from alembic import op

revision = "0018_document_review_history"
down_revision = "0017_compliance_documents"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table in ("driver_documents", "compliance_vehicle_documents"):
        if "revision" not in {column["name"] for column in inspector.get_columns(table)}:
            op.add_column(table, sa.Column("revision", sa.String(32), nullable=False, server_default="initial"))
    if "compliance_document_review_history" not in inspector.get_table_names():
        op.create_table(
            "compliance_document_review_history",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("kind", sa.String(10), nullable=False),
            sa.Column("record_id", sa.Integer(), nullable=False),
            sa.Column("doc_type", sa.String(80), nullable=False),
            sa.Column("document_id", sa.Integer(), nullable=False),
            sa.Column("document_revision", sa.String(32), nullable=False),
            sa.Column("verification_status", sa.String(20), nullable=False),
            sa.Column("review_note", sa.String(1000)),
            sa.Column("reviewed_by_user_id", sa.Integer()),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=False),
        )
    op.execute("""INSERT INTO compliance_document_review_history
        (kind, record_id, doc_type, document_id, document_revision, verification_status, review_note, reviewed_by_user_id, reviewed_at)
        SELECT 'vehicle', d.truck_id, d.doc_type, d.id, d.revision, d.verification_status, d.review_note, d.reviewed_by_user_id, d.reviewed_at
        FROM compliance_vehicle_documents d WHERE d.reviewed_at IS NOT NULL AND d.verification_status IN ('verified', 'rejected')
        AND NOT EXISTS (SELECT 1 FROM compliance_document_review_history h WHERE h.kind = 'vehicle'
            AND h.record_id = d.truck_id AND h.document_id = d.id AND h.reviewed_at = d.reviewed_at)""")
    op.execute("""INSERT INTO compliance_document_review_history
        (kind, record_id, doc_type, document_id, document_revision, verification_status, review_note, reviewed_by_user_id, reviewed_at)
        SELECT 'driver', d.driver_id, d.doc_type, d.id, d.revision, r.verification_status, r.review_note, r.reviewed_by_user_id, r.reviewed_at
        FROM driver_documents d JOIN compliance_driver_document_reviews r ON r.document_id = d.id
        WHERE r.reviewed_at IS NOT NULL AND r.verification_status IN ('verified', 'rejected')
        AND NOT EXISTS (SELECT 1 FROM compliance_document_review_history h WHERE h.kind = 'driver'
            AND h.record_id = d.driver_id AND h.document_id = d.id AND h.reviewed_at = r.reviewed_at)""")


def downgrade():
    op.drop_table("compliance_document_review_history")
    op.drop_column("compliance_vehicle_documents", "revision")
    op.drop_column("driver_documents", "revision")
