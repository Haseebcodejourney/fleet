"""Revoke user sessions when security-sensitive account attributes change."""

from alembic import op
import sqlalchemy as sa

from app.database import create_sqlite_user_session_trigger


revision = "0009_user_session_version"
down_revision = "0008_receipt_truck_link"
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    columns = {column["name"] for column in sa.inspect(conn).get_columns("users")}
    if "session_version" not in columns:
        op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))
    if "is_suspended" not in columns:
        op.add_column("users", sa.Column("is_suspended", sa.Boolean(), nullable=False, server_default=sa.false()))
        op.execute("UPDATE users SET is_suspended = true WHERE is_active IS NOT true")

    if conn.dialect.name == "sqlite":
        create_sqlite_user_session_trigger(conn)
    elif conn.dialect.name == "postgresql":
        op.execute("""
            CREATE FUNCTION revoke_user_sessions() RETURNS trigger AS $$
            BEGIN
                IF OLD.role IS DISTINCT FROM NEW.role
                   OR OLD.is_admin IS DISTINCT FROM NEW.is_admin
                   OR OLD.is_active IS DISTINCT FROM NEW.is_active
                   OR OLD.company_id IS DISTINCT FROM NEW.company_id
                   OR OLD.account_type IS DISTINCT FROM NEW.account_type
                   OR OLD.hashed_password IS DISTINCT FROM NEW.hashed_password THEN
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
        op.execute("""
            CREATE TRIGGER users_revoke_sessions BEFORE UPDATE ON users
            FOR EACH ROW EXECUTE FUNCTION revoke_user_sessions()
        """)
    else:
        raise RuntimeError(f"Unsupported database for session revocation: {conn.dialect.name}")


def downgrade():
    conn = op.get_bind()
    op.execute("DROP TRIGGER IF EXISTS users_revoke_sessions" +
               (" ON users" if conn.dialect.name == "postgresql" else ""))
    if conn.dialect.name == "postgresql":
        op.execute("DROP FUNCTION IF EXISTS revoke_user_sessions()")
    op.drop_column("users", "session_version")
