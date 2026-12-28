"""Prevent multiple active trips for the same truck or driver."""

from alembic import op

from app.database import create_active_trip_indexes


revision = "0012_active_trip_assignments"
down_revision = "0011_telemetry_packet_identity"
branch_labels = None
depends_on = None


def upgrade():
    create_active_trip_indexes(op.get_bind())


def downgrade():
    op.drop_index("uq_trips_active_driver", table_name="trips")
    op.drop_index("uq_trips_active_truck", table_name="trips")
