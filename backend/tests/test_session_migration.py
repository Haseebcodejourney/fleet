import importlib.util
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, text


def test_session_migration_revokes_old_inactive_users_and_tracks_updates():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0009_user_session_version.py"
    spec = importlib.util.spec_from_file_location("session_version_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                CREATE TABLE users (
                    id INTEGER PRIMARY KEY, role VARCHAR, is_admin BOOLEAN, is_active BOOLEAN,
                    company_id INTEGER, account_type VARCHAR, hashed_password VARCHAR,
                    login_code VARCHAR, login_code_expires INTEGER
                )
            """))
            conn.execute(text("""
                INSERT INTO users VALUES
                    (1, 'admin', 1, 1, NULL, 'individual', 'hash', '123456', 2000000000),
                    (2, 'user', 0, 0, NULL, 'individual', 'hash', NULL, NULL)
            """))
            with Operations.context(MigrationContext.configure(conn)):
                migration.upgrade()
            rows = conn.execute(text("SELECT is_suspended, session_version FROM users ORDER BY id")).all()
            assert rows == [(0, 0), (1, 0)]
            conn.execute(text("UPDATE users SET role = 'user' WHERE id = 1"))
            assert conn.execute(text("SELECT session_version FROM users WHERE id = 1")).scalar_one() == 1
            assert conn.execute(text("SELECT login_code FROM users WHERE id = 1")).scalar_one() is None
            conn.execute(text("UPDATE users SET is_active = 0 WHERE id = 1"))
            assert conn.execute(text("SELECT is_suspended, session_version FROM users WHERE id = 1")).one() == (1, 2)
    finally:
        engine.dispose()


def test_account_expiry_migration_replaces_existing_trigger():
    versions = Path(__file__).resolve().parents[1] / "alembic" / "versions"

    def load(filename):
        spec = importlib.util.spec_from_file_location(filename, versions / filename)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    original = load("0009_user_session_version.py")
    migration = load("0010_account_expiry_revocation.py")
    engine = create_engine("sqlite://")
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                CREATE TABLE users (
                    id INTEGER PRIMARY KEY, role VARCHAR, is_admin BOOLEAN, is_active BOOLEAN,
                    company_id INTEGER, account_type VARCHAR, hashed_password VARCHAR,
                    login_code VARCHAR, login_code_expires INTEGER
                )
            """))
            conn.execute(text("INSERT INTO users VALUES (1, 'user', 0, 1, NULL, 'individual', 'hash', NULL, NULL)"))
            with Operations.context(MigrationContext.configure(conn)):
                original.upgrade()
                migration.upgrade()
                conn.execute(text("UPDATE users SET is_suspended = 1 WHERE id = 1"))
                assert conn.execute(text("SELECT session_version FROM users WHERE id = 1")).scalar_one() == 1
                conn.execute(text("UPDATE users SET account_expires_at = '2030-01-01' WHERE id = 1"))
                assert conn.execute(text("SELECT session_version FROM users WHERE id = 1")).scalar_one() == 2
                migration.downgrade()
                conn.execute(text("UPDATE users SET role = 'admin' WHERE id = 1"))
                assert conn.execute(text("SELECT session_version FROM users WHERE id = 1")).scalar_one() == 3
    finally:
        engine.dispose()
