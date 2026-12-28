"""Add expiration for compliance role assignments."""

import sqlalchemy as sa
from alembic import op

revision = "0020_readonly_compliance_roles"
down_revision = "0019_compliance_audit"
branch_labels = None
depends_on = None


def upgrade():
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("compliance_role_assignments")}
    if "expires_at" not in columns:
        op.add_column(
            "compliance_role_assignments",
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade():
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("compliance_role_assignments")}
    if "expires_at" in columns:
        op.drop_column("compliance_role_assignments", "expires_at")
