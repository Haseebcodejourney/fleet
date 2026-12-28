import importlib.util
from datetime import date, datetime, timedelta
from pathlib import Path
from time import perf_counter

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.dependencies import get_current_user
from app.main import app
from app.models.eld_data import EldDvir, EldIftaMileage, EldVehicleStat
from app.models.ifta import IFTARecord
from app.routers import eld
from app.routers.eld import ifta_mileage, vehicle_health
from app.models.truck import Truck
from app.models.user import User


@pytest.fixture
def reporting_fleet():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, expire_on_commit=False)()
    user = User(id=1, company_id=1)
    trucks = [
        Truck(id=i, company_id=1, license_plate=f"V-{i:03}", make="Test", model="Unit",
              year=2020, capacity_tons=10)
        for i in range(1, 121)
    ]
    session.add_all(trucks)
    session.add_all([
        EldVehicleStat(company_id=1, connection_id=1, eld_provider="test", external_id=f"v{i}",
                       truck_id=i, speed_mph=25)
        for i in range(1, 121)
    ])
    session.add_all([
        EldDvir(company_id=1, connection_id=1, eld_provider="test", external_id=f"d{i}-{day}",
                truck_id=i, inspected_at=datetime(2026, 1, 1) + timedelta(days=day),
                status="defects" if day == 39 else "safe")
        for i in range(1, 121) for day in range(40)
    ])
    session.add_all([
        EldIftaMileage(company_id=1, connection_id=1, eld_provider="test",
                       external_id=f"m{i}-{year}-{month}", truck_id=i,
                       month=f"{year}-{month:02}", jurisdiction="NJ", miles=10)
        for i in range(1, 121) for year in range(2020, 2027) for month in range(1, 13)
    ])
    session.add(EldIftaMileage(company_id=2, connection_id=2, eld_provider="test",
                               external_id="private", truck_id=1, month="2026-01",
                               jurisdiction="NJ", miles=10000))
    session.add(EldDvir(company_id=2, connection_id=2, eld_provider="test",
                        external_id="private", truck_id=1, inspected_at=datetime(2030, 1, 1),
                        status="safe"))
    session.commit()

    def database():
        yield session

    app.dependency_overrides[get_db] = database
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        yield TestClient(app), engine
    finally:
        app.dependency_overrides.clear()
        session.close()
        engine.dispose()


def test_fleet_and_mileage_queries_scale_and_preserve_results(reporting_fleet):
    client, engine = reporting_fleet
    statements = []

    def capture(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("SELECT"):
            statements.append(statement.lower())

    event.listen(engine, "before_cursor_execute", capture)
    try:
        start = perf_counter()
        vehicles = client.get("/eld/vehicles")
        vehicle_time = perf_counter() - start
        start = perf_counter()
        report = client.get("/eld/ifta?quarter=2026-Q1")
        report_time = perf_counter() - start
    finally:
        event.remove(engine, "before_cursor_execute", capture)

    assert vehicles.status_code == report.status_code == 200
    assert len(vehicles.json()) == 120
    assert all(v["last_dvir_status"] == "defects" and v["health"] == "critical" for v in vehicles.json())
    data = report.json()
    assert data["total_miles"] == 3600
    assert data["by_month"] == {"2026-01": 1200, "2026-02": 1200, "2026-03": 1200}
    assert len(data["vehicles"]) == 120
    assert "2020-Q1" in data["available_quarters"]
    print(f"\n120 vehicles: fleet {vehicle_time:.3f}s, mileage {report_time:.3f}s; {len(statements)} SELECTs")
    assert vehicle_time < 5
    assert report_time < 5
    assert len(statements) <= 10
    assert any("row_number" in statement and "eld_dvirs" in statement for statement in statements)
    assert any("distinct" in statement and "eld_ifta_mileage" in statement for statement in statements)


def test_reporting_indexes_are_present(reporting_fleet):
    _, engine = reporting_fleet
    indexes = inspect(engine)
    assert ["company_id", "month"] in [i["column_names"] for i in indexes.get_indexes("eld_ifta_mileage")]
    assert ["company_id", "truck_id", "inspected_at"] in [
        i["column_names"] for i in indexes.get_indexes("eld_dvirs")
    ]
    assert ["company_id", "created_at"] in [i["column_names"] for i in indexes.get_indexes("alerts")]
    with engine.connect() as conn:
        plan = conn.execute(text("""
            EXPLAIN QUERY PLAN SELECT month FROM eld_ifta_mileage
            WHERE company_id = 1 AND month IN ('2026-01', '2026-02', '2026-03')
        """)).all()
    assert any("ix_eld_ifta_company_month" in row[3] for row in plan)


def test_reporting_migration_adds_and_removes_indexes():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0013_fleet_reporting_indexes.py"
    spec = importlib.util.spec_from_file_location("reporting_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    try:
        Base.metadata.create_all(engine)
        with engine.begin() as conn:
            with Operations.context(MigrationContext.configure(conn)):
                migration.downgrade()
                assert "ix_eld_ifta_company_month" not in {
                    index["name"] for index in inspect(conn).get_indexes("eld_ifta_mileage")
                }
                migration.upgrade()
                migration.upgrade()
                assert "ix_eld_ifta_company_month" in {
                    index["name"] for index in inspect(conn).get_indexes("eld_ifta_mileage")
                }
                migration.downgrade()
    finally:
        engine.dispose()


def test_personal_reporting_preserves_inspection_and_quarter_results(monkeypatch):
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, expire_on_commit=False)()
    user = User(id=10, company_id=None)
    try:
        session.add(Truck(id=1, owner_user_id=10, license_plate="PERSONAL", make="Test", model="Unit",
                          year=2020, capacity_tons=10))
        session.add(EldVehicleStat(owner_user_id=10, connection_id=1, eld_provider="test",
                                   external_id="v1", truck_id=1))
        session.add_all([
            EldDvir(owner_user_id=10, connection_id=1, eld_provider="test", external_id="null",
                    truck_id=1, inspected_at=None, status="defects"),
            EldDvir(owner_user_id=10, connection_id=1, eld_provider="test", external_id="old",
                    truck_id=1, inspected_at=datetime(2026, 1, 1), status="defects"),
            EldDvir(owner_user_id=10, connection_id=1, eld_provider="test", external_id="latest",
                    truck_id=1, inspected_at=datetime(2026, 2, 1), status="safe"),
            EldDvir(owner_user_id=11, connection_id=2, eld_provider="test", external_id="private",
                    truck_id=1, inspected_at=datetime(2030, 1, 1), status="defects"),
        ])
        session.add_all([
            EldIftaMileage(owner_user_id=10, connection_id=1, eld_provider="test", external_id="q1",
                           truck_id=1, month="2026-01", jurisdiction="NJ", miles=100),
            EldIftaMileage(owner_user_id=10, connection_id=1, eld_provider="test", external_id="q2",
                           truck_id=1, month="2026-04", jurisdiction="NJ", miles=200),
            EldIftaMileage(owner_user_id=11, connection_id=2, eld_provider="test", external_id="private",
                           truck_id=1, month="2026-01", jurisdiction="NJ", miles=1000),
            IFTARecord(owner_user_id=10, truck_id=1, period_start=date(2025, 12, 1),
                       period_end=date(2026, 1, 1), jurisdiction="NJ", miles_driven=100,
                       gallons_purchased=10, tax_rate_per_gallon=0.5),
        ])
        session.commit()
        vehicle = vehicle_health(db=session, current_user=user)[0]
        assert vehicle["last_dvir_status"] == "safe"
        assert vehicle["health"] == "good"
        report = ifta_mileage(quarter="2026-Q1", db=session, current_user=user)
        assert report["available_quarters"] == ["2026-Q2", "2026-Q1"]
        assert report["by_month"] == {"2026-01": 100, "2026-02": 0, "2026-03": 0}
        assert report["total_gallons"] == 10
        assert report["fleet_mpg"] == 10
        assert report["vehicles"][0]["truck_label"] == "PERSONAL"
        assert report["jurisdictions"][0]["net_tax"] == 0
        monkeypatch.setattr(eld, "_utcnow", lambda: datetime(2026, 2, 1))
        assert eld.eld_summary(db=session, current_user=user)["ifta_miles_qtd"] == 100
    finally:
        session.close()
        engine.dispose()
