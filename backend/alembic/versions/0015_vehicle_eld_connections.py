"""Associate ELD connections with individual vehicles."""

import sqlalchemy as sa
from alembic import op


revision = "0015_vehicle_eld_connections"
down_revision = "0014_driver_access_password"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("eld_connections")}
    if "truck_id" not in columns:
        op.add_column("eld_connections", sa.Column("truck_id", sa.Integer(), nullable=True))
        if bind.dialect.name != "sqlite":
            op.create_foreign_key("fk_eld_connections_truck_id", "eld_connections", "trucks", ["truck_id"], ["id"])
    if "external_vehicle_id" not in columns:
        op.add_column("eld_connections", sa.Column("external_vehicle_id", sa.String(), nullable=True))
    op.create_index("uq_eld_connections_truck_id", "eld_connections", ["truck_id"], unique=True, if_not_exists=True)
    op.create_index("uq_eld_company_vehicle", "eld_connections", ["company_id", "provider", "external_vehicle_id"],
                    unique=True, if_not_exists=True,
                    sqlite_where=sa.text("truck_id IS NOT NULL AND company_id IS NOT NULL"),
                    postgresql_where=sa.text("truck_id IS NOT NULL AND company_id IS NOT NULL"))
    op.create_index("uq_eld_owner_vehicle", "eld_connections", ["owner_user_id", "provider", "external_vehicle_id"],
                    unique=True, if_not_exists=True,
                    sqlite_where=sa.text("truck_id IS NOT NULL AND company_id IS NULL"),
                    postgresql_where=sa.text("truck_id IS NOT NULL AND company_id IS NULL"))


def downgrade():
    op.drop_index("uq_eld_owner_vehicle", table_name="eld_connections")
    op.drop_index("uq_eld_company_vehicle", table_name="eld_connections")
    op.drop_index("uq_eld_connections_truck_id", table_name="eld_connections")
    if op.get_bind().dialect.name != "sqlite":
        op.drop_constraint("fk_eld_connections_truck_id", "eld_connections", type_="foreignkey")
    with op.batch_alter_table("eld_connections") as batch:
        batch.drop_column("external_vehicle_id")
        batch.drop_column("truck_id")
