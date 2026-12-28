"""Deduplicate telemetry packets without modifying existing history."""

from alembic import op
import sqlalchemy as sa

from app.database import create_telemetry_packet_indexes


revision = "0011_telemetry_packet_identity"
down_revision = "0010_account_expiry_revocation"
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    columns = {column["name"] for column in sa.inspect(conn).get_columns("telemetry_events")}
    if "device_id" not in columns:
        op.add_column("telemetry_events", sa.Column("device_id", sa.String(200), nullable=True))
    if "packet_key" not in columns:
        op.add_column("telemetry_events", sa.Column("packet_key", sa.String(210), nullable=True))
    create_telemetry_packet_indexes(conn)


def downgrade():
    op.drop_index("uq_telemetry_company_packet", table_name="telemetry_events")
    op.drop_index("uq_telemetry_owner_packet", table_name="telemetry_events")
    op.drop_column("telemetry_events", "packet_key")
    op.drop_column("telemetry_events", "device_id")
