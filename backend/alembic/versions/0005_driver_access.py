"""Add separate driver portal credentials."""

from alembic import op
import sqlalchemy as sa

revision = "0005_driver_access"
down_revision = "0004_add_email_verification_and_route_geometry"
branch_labels = None
depends_on = None


def upgrade():
    if "driver_access" not in sa.inspect(op.get_bind()).get_table_names():
        op.create_table(
            "driver_access",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("driver_id", sa.Integer(), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("username", sa.String(64), nullable=False),
            sa.Column("hashed_password", sa.String(), nullable=False),
            sa.Column("token_nonce", sa.String(), nullable=False),
        )
        op.create_index("ix_driver_access_username", "driver_access", ["username"], unique=True)


def downgrade():
    op.drop_table("driver_access")
