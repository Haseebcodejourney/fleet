"""Revoke sessions for suspended and expired accounts."""

from alembic import op
import sqlalchemy as sa

from app.database import create_sqlite_user_session_trigger


revision = "0010_account_expiry_revocation"
down_revision = "0009_user_session_version"
branch_labels = None
depends_on = None


def _postgres_function(include_account_expiry: bool) -> None:
    extra_conditions = """
                   OR OLD.is_suspended IS DISTINCT FROM NEW.is_suspended
                   OR OLD.account_expires_at IS DISTINCT FROM NEW.account_expires_at
    """ if include_account_expiry else ""
    op.execute(f"""
        CREATE OR REPLACE FUNCTION revoke_user_sessions() RETURNS trigger AS $$
        BEGIN
            IF OLD.role IS DISTINCT FROM NEW.role
               OR OLD.is_admin IS DISTINCT FROM NEW.is_admin
               OR OLD.is_active IS DISTINCT FROM NEW.is_active
               OR OLD.company_id IS DISTINCT FROM NEW.company_id
               OR OLD.account_type IS DISTINCT FROM NEW.account_type
               OR OLD.hashed_password IS DISTINCT FROM NEW.hashed_password
               {extra_conditions} THEN
                NEW.session_version := OLD.session_version + 1;
                NEW.login_code := NULL;
                NEW.login_code_expires := NULL;
            END IF;
            IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
                NEW.is_suspended := NEW.is_active IS NOT TRUE;
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql
    """)


def upgrade():
    conn = op.get_bind()
    columns = {column["name"] for column in sa.inspect(conn).get_columns("users")}
    if "account_expires_at" not in columns:
        op.add_column("users", sa.Column("account_expires_at", sa.DateTime(timezone=True), nullable=True))
    if conn.dialect.name == "sqlite":
        create_sqlite_user_session_trigger(conn, include_account_expiry=True)
    elif conn.dialect.name == "postgresql":
        _postgres_function(True)
    else:
        raise RuntimeError(f"Unsupported database for session revocation: {conn.dialect.name}")


def downgrade():
    conn = op.get_bind()
    if conn.dialect.name == "sqlite":
        create_sqlite_user_session_trigger(conn)
    elif conn.dialect.name == "postgresql":
        _postgres_function(False)
    else:
        raise RuntimeError(f"Unsupported database for session revocation: {conn.dialect.name}")
    op.drop_column("users", "account_expires_at")
