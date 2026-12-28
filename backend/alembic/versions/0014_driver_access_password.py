"""Store an encrypted copy of driver dashboard passwords for owner/admin viewing."""

import sqlalchemy as sa
from alembic import op


revision = "0014_driver_access_password"
down_revision = "0013_fleet_reporting_indexes"
branch_labels = None
depends_on = None


def upgrade():
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("driver_access")}
    if "password_encrypted" not in columns:
        op.add_column("driver_access", sa.Column("password_encrypted", sa.String(), nullable=True))


def downgrade():
    op.drop_column("driver_access", "password_encrypted")
