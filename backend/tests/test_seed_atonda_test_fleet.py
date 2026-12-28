import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core import crypto
from app.core.crypto import decrypt_secret
from app.database import Base
from app.routers.compliance import dashboard as compliance_dashboard
from app.models.compliance_access import ComplianceRoleAssignment, Depot, DriverDepot, UserDepot, VehicleDepot
from app.models.compliance_document import VehicleDocument
from app.models.company import Company
from app.models.driver import Driver
from app.models.driver_document import DriverDocument
from app.models.eld_connection import EldConnection
from app.models.eld_data import EldHosClock
from app.models.telemetry_event import TelemetryEvent
from app.models.trip import Trip, TripStatus
from app.models.truck import Truck
from app.models.user import User, UserRole
from app.services.reports import build_organisation_overview, build_report
from app.services.eld_ingest import sync_connection_data
from scripts.seed_atonda_test_fleet import (
    HOS_PROFILES,
    WORKSPACE_NAME,
    reset_workspace,
    seed_workspace,
    simulate_once,
)


@pytest.fixture
def db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    with Session(engine) as session:
        yield session
    engine.dispose()


@pytest.fixture(autouse=True)
def encryption_key(monkeypatch):
    monkeypatch.setattr(crypto.settings, "CREDENTIALS_ENCRYPTION_KEY", "a" * 48)


def _seed(db, tmp_path, as_of):
    return seed_workspace(
        db,
        "atonda-local-test-password",
        tmp_path,
        as_of=as_of,
    )


def test_seed_is_idempotent_scoped_and_matches_reporting(db, tmp_path):
    as_of = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    first = _seed(db, tmp_path, as_of)
    second = _seed(db, tmp_path, as_of)

    assert first["created"] is True
    assert first["counts"]["depots"] == 3
    assert first["counts"]["users"] == 18
    assert first["counts"]["trucks"] == 25
    assert first["counts"]["drivers"] == 30
    assert first["counts"]["trips"] == 40
    assert first["counts"]["connections"] == 4
    assert first["vehicle_scenarios"] == {
        "compliant": 10,
        "missing": 4,
        "expired": 3,
        "expiring_soon": 3,
        "pending_review": 3,
        "not_configured": 2,
    }
    assert first["driver_scenarios"] == {
        "compliant": 12,
        "missing": 5,
        "expired": 4,
        "expiring_soon": 4,
        "pending_review": 3,
        "not_configured": 2,
    }
    assert second["created"] is False
    assert db.query(Company).filter(Company.name == WORKSPACE_NAME).count() == 1
    assert db.query(Truck).filter(Truck.company_id == first["company_id"]).count() == 25
    assert db.query(Trip).filter(Trip.company_id == first["company_id"]).count() == 40
    assert db.query(TelemetryEvent).filter(TelemetryEvent.company_id == first["company_id"]).count() >= 25

    vehicles = db.query(Truck, Depot.name).join(
        VehicleDepot, VehicleDepot.truck_id == Truck.id
    ).join(Depot, Depot.id == VehicleDepot.depot_id).filter(
        Truck.company_id == first["company_id"]
    ).order_by(Truck.license_plate).all()
    assert [(truck.make, truck.model, depot) for truck, depot in vehicles] == [
        ("Volvo", "FH 500", "Harare Main Depot"),
        ("Scania", "R450", "Harare Main Depot"),
        ("MAN", "TGX", "Harare Main Depot"),
        ("Mercedes-Benz", "Actros", "Harare Main Depot"),
        ("Isuzu", "FTR", "Harare Main Depot"),
        ("Toyota", "Hilux", "Harare Main Depot"),
        ("Volvo", "FM", "Harare Main Depot"),
        ("Scania", "R500", "Harare Main Depot"),
        ("Schmitz", "Cargobull", "Bulawayo Depot"),
        ("MAN", "TGS", "Bulawayo Depot"),
        ("Mercedes-Benz", "Actros", "Bulawayo Depot"),
        ("Isuzu", "NQR", "Bulawayo Depot"),
        ("Toyota", "Hilux", "Bulawayo Depot"),
        ("Volvo", "FH", "Bulawayo Depot"),
        ("Scania", "R450", "Bulawayo Depot"),
        ("Hino", "500 Series", "Bulawayo Depot"),
        ("MAN", "TGX", "Mutare Depot"),
        ("Volvo", "FM", "Mutare Depot"),
        ("Isuzu", "FTR", "Mutare Depot"),
        ("Ford", "Ranger", "Mutare Depot"),
        ("Mercedes-Benz", "Actros", "Mutare Depot"),
        ("Scania", "R450", "Mutare Depot"),
        ("Hino", "300 Series", "Mutare Depot"),
        ("Toyota", "Hilux", "Mutare Depot"),
        ("MAN", "TGS", "Mutare Depot"),
    ]
    assert db.query(ComplianceRoleAssignment).filter(
        ComplianceRoleAssignment.company_id == first["company_id"],
        ComplianceRoleAssignment.role == "executive",
    ).count() == 3

    trailer = db.query(Truck).filter(Truck.company_id == first["company_id"], Truck.model == "Cargobull").one()
    assert trailer.license_plate == "TST 0009"
    assert db.query(Driver).filter(Driver.assigned_truck_id == trailer.id).count() == 0

    connections = db.query(EldConnection).filter(EldConnection.company_id == first["company_id"]).all()
    assert all(item.auth_method == "simulator" for item in connections)
    assert all("SIMULATED" in item.label for item in connections)
    assert all(item.last_error is None for item in connections)
    assert all(
        decrypt_secret(item.credentials_encrypted) == "SIMULATION ONLY; NOT A PROVIDER CREDENTIAL"
        for item in connections
    )
    owner = db.query(User).filter(User.company_id == first["company_id"], User.role == UserRole.owner).one()
    auditor_manager = db.query(User).filter(User.email == "auditor-manager@atonda-test.example.com").one()
    assignment = db.query(ComplianceRoleAssignment).filter(
        ComplianceRoleAssignment.user_id == auditor_manager.id
    ).one()
    assert auditor_manager.role == UserRole.manager
    assert assignment.role == "auditor"
    assert assignment.expires_at is not None
    sync_result = asyncio.run(sync_connection_data(db, connections[0], owner))
    assert "no provider API was called" in sync_result.message
    assert "seed_atonda_test_fleet.py --simulate" in sync_result.message
    overview = build_organisation_overview(db, owner)
    assert overview["summary"]["vehicles"] == db.query(Truck).filter(Truck.company_id == first["company_id"]).count()
    assert overview["summary"]["drivers"] == db.query(Driver).filter(Driver.company_id == first["company_id"]).count()
    assert sum(depot["fleet"]["vehicles"] for depot in overview["depots"]) == overview["summary"]["vehicles"]
    assert sum(depot["fleet"]["drivers"] for depot in overview["depots"]) == overview["summary"]["drivers"]
    for depot_summary in overview["depots"]:
        depot_id = depot_summary["id"]
        assert depot_summary["fleet"]["vehicles"] == db.query(VehicleDepot).filter(
            VehicleDepot.depot_id == depot_id
        ).count()
        assert depot_summary["fleet"]["drivers"] == db.query(DriverDepot).filter(
            DriverDepot.depot_id == depot_id
        ).count()
    assert db.query(UserDepot).filter(UserDepot.user_id == auditor_manager.id).count() == 1
    compliance = compliance_dashboard(db, owner)
    compliance_documents = compliance["documents"]
    source_document_count = (
        db.query(VehicleDocument.id).join(Truck).filter(Truck.company_id == first["company_id"]).count()
        + db.query(DriverDocument.id).filter(DriverDocument.company_id == first["company_id"]).count()
    )
    assert compliance["summary"]["total_vehicles"] == 25
    assert sum(row["document_id"] is not None for row in compliance_documents) == source_document_count
    assert compliance["summary"]["missing"] == sum(row["status"] == "missing" for row in compliance_documents)
    assert compliance["summary"]["expired"] == sum(
        row["expiry_status"] == "expired" for row in compliance_documents
    )
    assert compliance["summary"]["expiring_soon"] == sum(
        row["expiry_status"] == "expiring_soon" for row in compliance_documents
    )
    assert compliance["summary"]["awaiting_verification"] == sum(
        row["document_id"] is not None and row["verification_status"] == "pending"
        for row in compliance_documents
    )
    compliance_report = build_report(db, owner, "compliance", None, None, None, None, None, None)
    assert compliance_report["summary"]["records"] == len(compliance_report["records"])
    assert {
        row.cycle_rule for row in db.query(EldHosClock).filter(EldHosClock.company_id == first["company_id"])
    } == {HOS_PROFILES["ZW_TEST_8_12_48"]["label"]}


def test_simulation_adds_fresh_history_and_updates_provider_sync(db, tmp_path):
    as_of = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    seeded = _seed(db, tmp_path, as_of)
    company = db.query(Company).filter(Company.id == seeded["company_id"]).one()
    before_events = db.query(TelemetryEvent).filter(TelemetryEvent.company_id == company.id).count()
    tick_at = as_of + timedelta(minutes=1)

    result = simulate_once(db, company, as_of=tick_at)

    assert result["vehicles"] == 25
    assert result["connections"] == 4
    assert result["moving"] > 0
    assert db.query(TelemetryEvent).filter(TelemetryEvent.company_id == company.id).count() == before_events + 25
    assert all(
        connection.last_sync_at is not None
        for connection in db.query(EldConnection).filter(EldConnection.company_id == company.id).all()
    )
    progressed = simulate_once(db, company, as_of=as_of + timedelta(days=2))
    assert progressed["vehicles"] == 25
    assert db.query(Trip).filter(
        Trip.company_id == company.id,
        Trip.status == TripStatus.completed,
    ).count() == 40


def test_reset_removes_only_atonda_workspace_and_its_evidence(db, tmp_path):
    seeded = _seed(db, tmp_path, datetime.now(timezone.utc).replace(second=0, microsecond=0))
    unrelated = Company(name="Unrelated Workspace")
    db.add(unrelated)
    db.commit()
    evidence = list(tmp_path.glob("atonda_test_*.pdf"))
    assert evidence

    assert reset_workspace(db, tmp_path) is True

    assert db.query(Company).filter(Company.id == seeded["company_id"]).count() == 0
    assert db.query(Company).filter(Company.id == unrelated.id).count() == 1
    assert not list(tmp_path.glob("atonda_test_*.pdf"))
    assert db.query(VehicleDocument).count() == 0


def test_reset_without_workspace_preserves_existing_evidence(db, tmp_path):
    evidence = tmp_path / "atonda_test_vehicle_1_vehicle_registration.pdf"
    evidence.write_bytes(b"existing file")

    assert reset_workspace(db, tmp_path) is False
    assert evidence.read_bytes() == b"existing file"


def test_seed_does_not_overwrite_existing_evidence(db, tmp_path):
    evidence = tmp_path / "atonda_test_vehicle_1_vehicle_registration.pdf"
    evidence.write_bytes(b"existing file")

    with pytest.raises(FileExistsError):
        _seed(db, tmp_path, datetime.now(timezone.utc))

    assert evidence.read_bytes() == b"existing file"
