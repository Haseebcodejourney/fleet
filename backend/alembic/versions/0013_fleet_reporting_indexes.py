"""Index fleet reporting filters and latest inspections."""

from alembic import op

from app.database import create_fleet_reporting_indexes


revision = "0013_fleet_reporting_indexes"
down_revision = "0012_active_trip_assignments"
branch_labels = None
depends_on = None


def upgrade():
    create_fleet_reporting_indexes(op.get_bind())


def downgrade():
    for name, table in (
        ("ix_alerts_company_created_at", "alerts"),
        ("ix_eld_dvirs_company_truck_inspected", "eld_dvirs"),
        ("ix_eld_dvirs_owner_truck_inspected", "eld_dvirs"),
        ("ix_eld_ifta_company_month", "eld_ifta_mileage"),
        ("ix_eld_ifta_owner_month", "eld_ifta_mileage"),
        ("ix_ifta_records_company_period_start", "ifta_records"),
        ("ix_ifta_records_owner_period_start", "ifta_records"),
    ):
        op.drop_index(name, table_name=table)
