"""Add compliance depots and access assignments."""

import sqlalchemy as sa
from alembic import op


revision = "0016_compliance_access"
down_revision = "0015_vehicle_eld_connections"
branch_labels = None
depends_on = None


def upgrade():
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "compliance_depots" not in existing:
        op.create_table(
            "compliance_depots",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("company_id", sa.Integer(), sa.ForeignKey("companies.id")),
            sa.Column("owner_user_id", sa.Integer(), sa.ForeignKey("users.id")),
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.UniqueConstraint("company_id", "name", name="uq_compliance_company_depot_name"),
            sa.UniqueConstraint("owner_user_id", "name", name="uq_compliance_owner_depot_name"),
        )
    op.create_index("ix_compliance_depots_company_id", "compliance_depots", ["company_id"], if_not_exists=True)
    op.create_index("ix_compliance_depots_owner_user_id", "compliance_depots", ["owner_user_id"], if_not_exists=True)
    if "compliance_role_assignments" not in existing:
        op.create_table(
            "compliance_role_assignments",
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("company_id", sa.Integer(), sa.ForeignKey("companies.id")),
            sa.Column("role", sa.String(30), nullable=False),
        )
    if "compliance_user_depots" not in existing:
        op.create_table(
            "compliance_user_depots",
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("depot_id", sa.Integer(), sa.ForeignKey("compliance_depots.id", ondelete="CASCADE"), primary_key=True),
        )
    if "compliance_driver_depots" not in existing:
        op.create_table(
            "compliance_driver_depots",
            sa.Column("driver_id", sa.Integer(), sa.ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("depot_id", sa.Integer(), sa.ForeignKey("compliance_depots.id", ondelete="CASCADE"), primary_key=True),
        )
    if "compliance_vehicle_depots" not in existing:
        op.create_table(
            "compliance_vehicle_depots",
            sa.Column("truck_id", sa.Integer(), sa.ForeignKey("trucks.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("depot_id", sa.Integer(), sa.ForeignKey("compliance_depots.id", ondelete="CASCADE"), nullable=False),
        )


def downgrade():
    op.drop_table("compliance_vehicle_depots")
    op.drop_table("compliance_driver_depots")
    op.drop_table("compliance_user_depots")
    op.drop_table("compliance_role_assignments")
    op.drop_index("ix_compliance_depots_owner_user_id", table_name="compliance_depots")
    op.drop_index("ix_compliance_depots_company_id", table_name="compliance_depots")
    op.drop_table("compliance_depots")
