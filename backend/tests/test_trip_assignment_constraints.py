import importlib.util
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError


def migration_module():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0012_active_trip_assignments.py"
    spec = importlib.util.spec_from_file_location("active_trip_migration", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def create_legacy_table(conn):
    conn.execute(text("""
        CREATE TABLE trips (
            id INTEGER PRIMARY KEY, truck_id INTEGER NOT NULL,
            driver_id INTEGER NOT NULL, status VARCHAR NOT NULL
        )
    """))


@pytest.mark.parametrize("assignments", [[(1, 1), (1, 2)], [(1, 1), (2, 1)]])
def test_concurrent_assignments_are_constrained(tmp_path, assignments):
    engine = create_engine(f"sqlite:///{tmp_path / 'trips.db'}", connect_args={"timeout": 10})
    try:
        with engine.begin() as conn:
            create_legacy_table(conn)
            with Operations.context(MigrationContext.configure(conn)):
                migration_module().upgrade()

        barrier = Barrier(2)

        def assign(assignment):
            with engine.connect() as conn:
                assert conn.execute(text("SELECT count(*) FROM trips")).scalar_one() == 0
                barrier.wait(timeout=10)
                try:
                    conn.execute(
                        text("INSERT INTO trips (truck_id, driver_id, status) VALUES (:truck, :driver, 'scheduled')"),
                        {"truck": assignment[0], "driver": assignment[1]},
                    )
                    conn.commit()
                    return "created"
                except IntegrityError:
                    conn.rollback()
                    return "conflict"

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(assign, assignments))
        assert sorted(results) == ["conflict", "created"]
        with engine.connect() as conn:
            assert conn.execute(text("SELECT count(*) FROM trips")).scalar_one() == 1
    finally:
        engine.dispose()


def test_migration_rejects_existing_conflicts_without_changing_trips():
    engine = create_engine("sqlite://")
    try:
        with engine.begin() as conn:
            create_legacy_table(conn)
            conn.execute(text("""
                INSERT INTO trips (truck_id, driver_id, status)
                VALUES (1, 1, 'scheduled'), (2, 1, 'in_progress')
            """))
        with engine.connect() as conn:
            with Operations.context(MigrationContext.configure(conn)):
                with pytest.raises(IntegrityError):
                    migration_module().upgrade()
            conn.rollback()
            assert conn.execute(text("SELECT count(*) FROM trips")).scalar_one() == 2
    finally:
        engine.dispose()


def test_migration_allows_history_and_downgrade():
    engine = create_engine("sqlite://")
    try:
        with engine.begin() as conn:
            create_legacy_table(conn)
            conn.execute(text("""
                INSERT INTO trips (truck_id, driver_id, status)
                VALUES (1, 1, 'completed'), (1, 1, 'cancelled'), (1, 1, 'scheduled')
            """))
            with Operations.context(MigrationContext.configure(conn)):
                migration = migration_module()
                migration.upgrade()
                migration.upgrade()
                with pytest.raises(IntegrityError):
                    conn.execute(text("UPDATE trips SET status = 'in_progress' WHERE status = 'completed'"))
                migration.downgrade()
                conn.execute(text("UPDATE trips SET status = 'in_progress' WHERE status = 'completed'"))
    finally:
        engine.dispose()
