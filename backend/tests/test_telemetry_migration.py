import importlib.util
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError


def test_telemetry_migration_preserves_existing_duplicates_and_enforces_new_keys():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0011_telemetry_packet_identity.py"
    spec = importlib.util.spec_from_file_location("telemetry_packet_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                CREATE TABLE telemetry_events (
                    id INTEGER PRIMARY KEY, owner_user_id INTEGER, company_id INTEGER,
                    truck_id INTEGER NOT NULL, recorded_at DATETIME NOT NULL
                )
            """))
            conn.execute(text("""
                INSERT INTO telemetry_events (owner_user_id, truck_id, recorded_at)
                VALUES (1, 1, '2026-01-01'), (1, 1, '2026-01-01')
            """))
            with Operations.context(MigrationContext.configure(conn)):
                migration.upgrade()
                migration.upgrade()
                assert conn.execute(text("SELECT count(*) FROM telemetry_events")).scalar_one() == 2
                conn.execute(text("""
                    INSERT INTO telemetry_events (owner_user_id, truck_id, recorded_at, packet_key)
                    VALUES (1, 1, '2026-01-02', 'device:gps')
                """))
                with pytest.raises(IntegrityError):
                    conn.execute(text("""
                        INSERT INTO telemetry_events (owner_user_id, truck_id, recorded_at, packet_key)
                        VALUES (1, 2, '2026-01-02', 'device:gps')
                    """))
                migration.downgrade()
    finally:
        engine.dispose()
