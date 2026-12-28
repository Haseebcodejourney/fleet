"""Seed the fictional Atonda Test Logistics workspace using the existing schema."""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy.orm import Session

from app.core.crypto import encrypt_secret, validate_credentials_encryption_key
from app.core.config import settings
from app.core.security import hash_password
from app.database import SessionLocal
from app.models.alert import Alert, AlertSeverity, AlertStatus
from app.models.compliance_access import (
    ComplianceRoleAssignment,
    Depot,
    DriverDepot,
    UserDepot,
    VehicleDepot,
)
from app.models.compliance_document import (
    ComplianceAuditDepot,
    ComplianceAuditEvent,
    ComplianceRequirement,
    DocumentReviewHistory,
    DriverDocumentReview,
    VehicleDocument,
)
from app.models.company import Company
from app.models.driver import Driver, LicenseClass
from app.models.driver_access import DriverAccess
from app.models.driver_document import DriverDocument
from app.models.eld_connection import EldConnection, EldConnectionStatus, EldProvider
from app.models.eld_data import (
    EldDvir,
    EldFaultCode,
    EldGeofenceEvent,
    EldHosClock,
    EldHosLog,
    EldIftaMileage,
    EldSafetyEvent,
    EldVehicleStat,
)
from app.models.geofence import Geofence
from app.models.ifta import IFTARecord
from app.models.maintenance import MaintenanceService
from app.models.maintenance_schedule import MaintenanceSchedule
from app.models.receipt import Receipt, ReceiptReview
from app.models.route import FleetRoute, RouteStatus
from app.models.telemetry_event import TelemetryEvent
from app.models.trip import Trip, TripStatus
from app.models.truck import Truck, TruckStatus
from app.models.user import AccountType, User, UserRole
from app.services.compliance_audit import record_audit
from app.services.eld_bundle import EldBundle
from app.services.eld_ingest import ingest_bundle
from app.services.eld_providers import ProviderVehicle

WORKSPACE_NAME = "Atonda Test Workspace"
COMPANY_DISPLAY_NAME = "Atonda Test Logistics"
DEPOT_SPECS = (
    ("Harare Main Depot", -17.8292, 31.0522),
    ("Bulawayo Depot", -20.1326, 28.6265),
    ("Mutare Depot", -18.9707, 32.6709),
)
PROVIDERS = (
    EldProvider.samsara,
    EldProvider.motive,
    EldProvider.rockeld,
    EldProvider.geotab,
)
VEHICLE_DOC_TYPES = ("vehicle_registration", "insurance", "roadworthiness", "operator_permit")
DRIVER_DOC_TYPES = ("driving_licence", "medical_certificate", "professional_permit")
HOS_PROFILES = {
    "ZW_TEST_8_12_48": {
        "drive_hours": 8,
        "shift_hours": 12,
        "cycle_hours": 48,
        "break_hours": 4,
        "label": "Zimbabwe test profile (simulation only; not a legal rule set)",
    },
    "GENERIC_TEST_10_14_60": {
        "drive_hours": 10,
        "shift_hours": 14,
        "cycle_hours": 60,
        "break_hours": 5,
        "label": "Generic test profile (simulation only; not a legal rule set)",
    },
}

CITY_COORDS = {
    "Harare": (-17.8292, 31.0522),
    "Bulawayo": (-20.1326, 28.6265),
    "Mutare": (-18.9707, 32.6709),
    "Gweru": (-19.4551, 29.8170),
    "Masvingo": (-20.0637, 30.8277),
    "Kwekwe": (-18.9281, 29.8149),
}

VEHICLE_TYPES = (
    ("Volvo", "FH 500", 24.0, 0),
    ("Scania", "R450", 24.0, 0),
    ("MAN", "TGX", 24.0, 0),
    ("Mercedes-Benz", "Actros", 34.0, 0),
    ("Isuzu", "FTR", 8.0, 0),
    ("Toyota", "Hilux", 1.0, 0),
    ("Volvo", "FM", 24.0, 0),
    ("Scania", "R500", 34.0, 0),
    ("Schmitz", "Cargobull", 0.0, 1),
    ("MAN", "TGS", 22.0, 1),
    ("Mercedes-Benz", "Actros", 24.0, 1),
    ("Isuzu", "NQR", 5.0, 1),
    ("Toyota", "Hilux", 1.0, 1),
    ("Volvo", "FH", 24.0, 1),
    ("Scania", "R450", 34.0, 1),
    ("Hino", "500 Series", 8.0, 1),
    ("MAN", "TGX", 24.0, 2),
    ("Volvo", "FM", 24.0, 2),
    ("Isuzu", "FTR", 8.0, 2),
    ("Ford", "Ranger", 1.0, 2),
    ("Mercedes-Benz", "Actros", 34.0, 2),
    ("Scania", "R450", 24.0, 2),
    ("Hino", "300 Series", 5.0, 2),
    ("Toyota", "Hilux", 1.0, 2),
    ("MAN", "TGS", 22.0, 2),
)

DRIVER_NAMES = (
    "Tawanda Moyo", "Rudo Ncube", "Kudzai Dube", "Tariro Chikonde", "Farai Sibanda",
    "Nyasha Muchengeti", "Simba Zhou", "Chipo Mlambo", "Blessing Moyo", "Rutendo Ndlovu",
    "Tanaka Chirwa", "Memory Dube", "Tinashe Nyoni", "Munashe Mpofu", "Lindiwe Ncube",
    "Takudzwa Moyo", "Patience Sibanda", "Brian Mlambo", "Kundai Chikore", "Tendai Zhou",
    "Fungai Ndlovu", "Rumbidzai Dube", "Walter Moyo", "Maureen Sibanda", "Prosper Ncube",
    "Tsitsi Chirwa", "David Mlambo", "Moreblessing Nyoni", "Peter Dube", "Sandra Moyo",
)

PDF_PREFIX = b"%PDF-1.4\n% Atonda synthetic test evidence; not an original document.\n"
PDF_SUFFIX = b"\n%%EOF\n"
RECEIPT_PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000b49444154789c636000020000050001a5f645400000000049454e44ae426082"
)


def _naive_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def _haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = map(math.radians, a)
    lat2, lon2 = map(math.radians, b)
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    value = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0 * 2 * math.atan2(math.sqrt(value), math.sqrt(1 - value))


def _route_points(start: tuple[float, float], end: tuple[float, float]) -> list[tuple[float, float]]:
    return [
        (start[0] + (end[0] - start[0]) * fraction, start[1] + (end[1] - start[1]) * fraction)
        for fraction in (0.0, 0.25, 0.5, 0.75, 1.0)
    ]


def _point_along_path(points: list[tuple[float, float]], fraction: float) -> tuple[float, float]:
    if not points:
        raise ValueError("A simulated route must contain at least one coordinate.")
    fraction = min(1.0, max(0.0, fraction))
    position = fraction * (len(points) - 1)
    index = min(int(position), len(points) - 2)
    part = position - index
    start, end = points[index], points[index + 1]
    return (
        start[0] + (end[0] - start[0]) * part,
        start[1] + (end[1] - start[1]) * part,
    )


def _write_evidence(upload_dir: Path, stored_name: str, label: str) -> str:
    upload_dir.mkdir(parents=True, exist_ok=True)
    path = upload_dir / stored_name
    text = f"Fictional Atonda test evidence: {label}\nNo legal or real-world validity.\n".encode()
    with path.open("xb") as evidence:
        evidence.write(PDF_PREFIX + text + PDF_SUFFIX)
    return str(path)


def _user(
    db: Session,
    *,
    email: str,
    name: str,
    password_hash: str,
    role: UserRole,
    company: Company,
) -> User:
    user = User(
        email=email,
        full_name=name,
        hashed_password=password_hash,
        account_type=AccountType.company,
        company_name=COMPANY_DISPLAY_NAME,
        company_id=company.id,
        role=role,
        is_active=True,
        is_admin=False,
        email_verified=True,
    )
    db.add(user)
    db.flush()
    return user


def _requirements(db: Session, kind: str, record_id: int, doc_types: tuple[str, ...]) -> None:
    target = {"truck_id": record_id} if kind == "vehicle" else {"driver_id": record_id}
    db.add_all(
        ComplianceRequirement(
            **target,
            doc_type=doc_type,
            warning_days=30,
            expiry_required=True,
        )
        for doc_type in doc_types
    )


def _create_document(
    db: Session,
    upload_dir: Path,
    *,
    kind: str,
    record: Truck | Driver,
    doc_type: str,
    expiry_date: date | None,
    review_status: str,
    uploader: User,
    reviewer: User,
    as_of: datetime,
) -> None:
    label = f"{kind} {record.id} {doc_type}"
    stored_name = f"atonda_test_{kind}_{record.id}_{doc_type}.pdf"
    _write_evidence(upload_dir, stored_name, label)
    original_name = f"{doc_type}_{record.id}_synthetic.pdf"
    revision = uuid4().hex

    if kind == "vehicle":
        document = VehicleDocument(
            truck_id=record.id,
            doc_type=doc_type,
            original_filename=original_name,
            stored_filename=stored_name,
            expiry_date=expiry_date,
            uploaded_at=as_of,
            verification_status=review_status,
            review_note="Synthetic historical fixture state; not a real compliance decision.",
            reviewed_by_user_id=reviewer.id if review_status in ("verified", "rejected") else None,
            reviewed_at=as_of if review_status in ("verified", "rejected") else None,
            revision=revision,
        )
        db.add(document)
        db.flush()
        record_audit(
            db, kind, record, "uploaded", user=uploader, document=document,
            reason="Synthetic seed evidence fixture.",
            details={"seeded_fixture": True},
        )
        if review_status in ("verified", "rejected"):
            record_audit(
                db, kind, record, review_status, user=reviewer, document=document,
                reason="Synthetic historical review fixture; no real document was reviewed.",
                details={"seeded_fixture": True},
            )
    else:
        document = DriverDocument(
            driver_id=record.id,
            company_id=record.company_id,
            doc_type=doc_type,
            original_filename=original_name,
            stored_filename=stored_name,
            file_url=f"/uploads/{stored_name}",
            content_type="application/pdf",
            uploaded_at=as_of,
            expiry_date=expiry_date,
            revision=revision,
        )
        db.add(document)
        db.flush()
        db.add(DriverDocumentReview(
            document_id=document.id,
            verification_status=review_status,
            review_note="Synthetic historical fixture state; not a real compliance decision.",
            reviewed_by_user_id=reviewer.id if review_status in ("verified", "rejected") else None,
            reviewed_at=as_of if review_status in ("verified", "rejected") else None,
        ))
        record_audit(
            db, kind, record, "uploaded", user=uploader, document=document,
            reason="Synthetic seed evidence fixture.",
            details={"seeded_fixture": True},
        )
        if review_status in ("verified", "rejected"):
            record_audit(
                db, kind, record, review_status, user=reviewer, document=document,
                reason="Synthetic historical review fixture; no real document was reviewed.",
                details={"seeded_fixture": True},
            )

        if review_status in ("verified", "rejected"):
            db.add(DocumentReviewHistory(
                kind=kind,
                record_id=record.id,
                doc_type=doc_type,
                document_id=document.id,
                document_revision=revision,
                verification_status=review_status,
                review_note="Synthetic historical fixture state; not a real compliance decision.",
                reviewed_by_user_id=reviewer.id,
                reviewed_at=as_of,
            ))


def _create_eld_connections(
    db: Session,
    *,
    company: Company,
    owner: User,
    trucks: list[Truck],
    drivers_by_truck: dict[int, Driver],
    as_of: datetime,
    hos_profile: dict[str, Any],
) -> list[EldConnection]:
    connections: list[EldConnection] = []
    provider_trucks: dict[EldProvider, list[Truck]] = {provider: [] for provider in PROVIDERS}
    for index, truck in enumerate(trucks):
        provider = PROVIDERS[index % len(PROVIDERS)]
        external_id = f"{provider.value}-test-AFT-{index + 1:03d}"
        truck.eld_provider = provider.value
        truck.external_vehicle_id = external_id
        provider_trucks[provider].append(truck)

    for provider in PROVIDERS:
        subset = provider_trucks[provider]
        connection = EldConnection(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=None,
            external_vehicle_id=None,
            provider=provider,
            label=f"SIMULATED TEST FEED — {provider.value}; no live provider connection",
            status=EldConnectionStatus.connected,
            credentials_encrypted=encrypt_secret("SIMULATION ONLY; NOT A PROVIDER CREDENTIAL"),
            token_hint="SIMULATED — no live credentials",
            account_id=f"atonda-test-{provider.value}",
            vehicle_count=len(subset),
            driver_count=sum(1 for truck in subset if truck.id in drivers_by_truck),
            auth_method="simulator",
            carrier_name=COMPANY_DISPLAY_NAME,
            last_sync_at=as_of,
            connected_at=as_of,
        )
        db.add(connection)
        db.flush()
        connections.append(connection)
        bundle = EldBundle(carrier_name=COMPANY_DISPLAY_NAME)

        for truck in subset:
            external_id = truck.external_vehicle_id
            driver = drivers_by_truck.get(truck.id)
            latitude = truck.latitude or 0
            longitude = truck.longitude or 0
            odometer_miles = truck.mileage_miles or 0
            bundle.vehicles.append(ProviderVehicle(
                external_id=external_id,
                license_plate=truck.license_plate,
                make=truck.make,
                model=truck.model,
                year=truck.year,
                vin=truck.vin,
                latitude=latitude,
                longitude=longitude,
                odometer_km=odometer_miles * 1.609344,
            ))
            bundle.vehicle_stats.append({
                "external_id": f"{external_id}:stats",
                "vehicle_external_id": external_id,
                "recorded_at": as_of,
                "odometer_mi": odometer_miles,
                "engine_hours": 2500 + truck.id * 17,
                "engine_state": "on" if truck.status == TruckStatus.on_trip else "off",
                "fuel_level_pct": float(85 - truck.id % 50),
                "fuel_used_gal": float(200 + truck.id * 3),
                "idle_hours": float(truck.id % 8),
                "mpg": 8.5 if truck.capacity_tons > 10 else 13.2,
                "battery_voltage": 13.8,
                "coolant_temp_f": 190.0,
                "oil_pressure_psi": 42.0,
                "engine_rpm": 1200 if truck.status == TruckStatus.on_trip else 0,
                "speed_mph": 38.0 if truck.status == TruckStatus.on_trip else 0.0,
                "heading": 90.0,
                "latitude": latitude,
                "longitude": longitude,
                "location_name": f"Zimbabwe test route {truck.id:02d}",
            })
            if driver:
                driver_external = f"{provider.value}-driver-{driver.id:03d}"
                current_status = "driving" if truck.status == TruckStatus.on_trip else "off_duty"
                bundle.hos_clocks.append({
                    "external_id": driver_external,
                    "driver_name": driver.full_name,
                    "current_status": current_status,
                    "status_started_at": as_of - timedelta(hours=2),
                    "drive_remaining_ms": int(hos_profile["drive_hours"] * 3600000 * 0.4),
                    "shift_remaining_ms": int(hos_profile["shift_hours"] * 3600000 * 0.4),
                    "cycle_remaining_ms": int(hos_profile["cycle_hours"] * 3600000 * 0.5),
                    "break_remaining_ms": int(hos_profile["break_hours"] * 3600000 * 0.5),
                    "cycle_rule": hos_profile["label"],
                })
                for log_index, (status, start_offset, end_offset) in enumerate((
                    ("off_duty", -12, -8),
                    ("on_duty", -8, -7),
                    ("driving", -7, -3),
                    ("off_duty", -3, -2.5),
                    ("driving", -2.5, -0.5),
                )):
                    started_at = as_of + timedelta(hours=start_offset)
                    ended_at = as_of + timedelta(hours=end_offset)
                    bundle.hos_logs.append({
                        "external_id": f"{driver_external}:log:{as_of.date().isoformat()}:{log_index}",
                        "driver_external_id": driver_external,
                        "driver_name": driver.full_name,
                        "vehicle_external_id": external_id,
                        "status": status,
                        "started_at": started_at,
                        "ended_at": ended_at,
                        "latitude": latitude,
                        "longitude": longitude,
                        "location_name": f"Zimbabwe test route {truck.id:02d}",
                        "odometer_mi": odometer_miles,
                        "origin": "auto",
                        "remarks": f"Simulated HOS profile: {hos_profile['label']}",
                    })
                if truck.id % 5 == 0:
                    bundle.safety_events.append({
                        "external_id": f"{external_id}:speeding:{as_of.date().isoformat()}",
                        "vehicle_external_id": external_id,
                        "driver_external_id": driver_external,
                        "driver_name": driver.full_name,
                        "event_type": "speeding",
                        "severity": "low",
                        "max_speed_mph": 48.0,
                        "speed_limit_mph": 45.0,
                        "latitude": latitude,
                        "longitude": longitude,
                        "location_name": "Atonda synthetic test route",
                        "occurred_at": as_of - timedelta(minutes=45),
                        "duration_s": 12,
                    })
            if truck.id % 7 == 0:
                bundle.faults.append({
                    "external_id": f"{external_id}:fault:P168:{as_of.date().isoformat()}",
                    "vehicle_external_id": external_id,
                    "code": "P168",
                    "protocol": "obdii",
                    "spn": 168,
                    "fmi": 2,
                    "description": "Synthetic battery voltage test fault",
                    "severity": "warning",
                    "status": "open",
                    "mil_on": False,
                    "observed_at": as_of - timedelta(hours=4),
                })
            bundle.dvirs.append({
                "external_id": f"{external_id}:dvir:{as_of.date().isoformat()}",
                "vehicle_external_id": external_id,
                "driver_name": driver.full_name if driver else None,
                "inspection_type": "pre_trip",
                "status": "defects" if truck.id % 9 == 0 else "safe",
                "defects": json.dumps([{"component": "lights", "note": "Synthetic test defect"}])
                if truck.id % 9 == 0 else None,
                "odometer_mi": odometer_miles,
                "location_name": "Atonda synthetic depot",
                "inspected_at": as_of - timedelta(hours=1),
            })
            if truck.id % 3 == 0:
                bundle.ifta.append({
                    "external_id": f"{external_id}:ZW-TEST:{as_of:%Y-%m}",
                    "vehicle_external_id": external_id,
                    "jurisdiction": "ZW-TEST",
                    "month": as_of.strftime("%Y-%m"),
                    "miles": 100 + truck.id * 10,
                })
        ingest_bundle(db, connection, bundle, owner)
        record_audit(
            db, "vehicle", subset[0], "provider_connection_seeded", user=owner,
            reason="Simulation-only provider mapping; no external credentials or API calls.",
            details={"provider": provider.value, "simulated": True},
        )
    return connections


def _seed_workspace(
    db: Session,
    password: str,
    upload_dir: Path,
    *,
    as_of: datetime | None = None,
    hos_profile_name: str = "ZW_TEST_8_12_48",
) -> dict[str, Any]:
    """Create the deterministic dataset once; reruns leave existing data untouched."""
    existing = db.query(Company).filter(Company.name == WORKSPACE_NAME).first()
    if existing:
        return {"created": False, "company_id": existing.id, "message": "Workspace already exists; no rows changed."}
    if len(password) < 14:
        raise ValueError("FLEET_TEST_PASSWORD must be at least 14 characters.")
    if hos_profile_name not in HOS_PROFILES:
        raise ValueError(f"Unknown HOS test profile: {hos_profile_name}")
    as_of = _naive_utc(as_of or datetime.now(timezone.utc))
    today = as_of.date()
    hos_profile = HOS_PROFILES[hos_profile_name]
    password_hash = hash_password(password)

    company = Company(name=WORKSPACE_NAME)
    db.add(company)
    db.flush()
    owner = _user(
        db, email="owner@atonda-test.example.com", name="Atonda Test Owner",
        password_hash=password_hash, role=UserRole.owner, company=company,
    )
    company.owner_user_id = owner.id

    depots = [
        Depot(company_id=company.id, owner_user_id=owner.id, name=name, is_active=True)
        for name, _, _ in DEPOT_SPECS
    ]
    db.add_all(depots)
    db.flush()

    users: dict[str, User] = {"owner": owner}
    user_specs = (
        ("admin-01", "Administrator One", UserRole.admin, None, None),
        ("admin-02", "Administrator Two", UserRole.admin, None, None),
        ("manager-01", "Manager One", UserRole.manager, None, 0),
        ("manager-02", "Manager Two", UserRole.manager, None, 1),
        ("manager-03", "Manager Three", UserRole.manager, None, 2),
        ("officer-01", "Compliance Officer One", UserRole.user, "officer", 0),
        ("officer-02", "Compliance Officer Two", UserRole.user, "officer", 1),
        ("officer-03", "Compliance Officer Three", UserRole.user, "officer", 2),
        ("supervisor-01", "Depot Supervisor One", UserRole.user, "supervisor", 0),
        ("supervisor-02", "Depot Supervisor Two", UserRole.user, "supervisor", 1),
        ("supervisor-03", "Depot Supervisor Three", UserRole.user, "supervisor", 2),
        ("executive-01", "Executive Reader", UserRole.user, "executive", None),
        ("executive-02", "Executive Reader Two", UserRole.user, "executive", None),
        ("executive-03", "Executive Reader Three", UserRole.user, "executive", None),
        ("auditor-01", "External Auditor One", UserRole.user, "auditor", 0),
        ("auditor-02", "External Auditor Two", UserRole.user, "auditor", 1),
        ("auditor-manager", "Auditor Also Manager", UserRole.manager, "auditor", 2),
    )
    for key, name, role, compliance_role, depot_index in user_specs:
        user = _user(
            db, email=f"{key}@atonda-test.example.com", name=name,
            password_hash=password_hash, role=role, company=company,
        )
        users[key] = user
        if compliance_role:
            expires_at = as_of + timedelta(days=30 if key == "auditor-01" else 60 if "auditor" in key else 90) \
                if compliance_role == "auditor" else None
            db.add(ComplianceRoleAssignment(
                user_id=user.id,
                company_id=company.id,
                role=compliance_role,
                expires_at=expires_at,
            ))
        if depot_index is not None:
            db.add(UserDepot(user_id=user.id, depot_id=depots[depot_index].id))
    db.flush()

    trucks: list[Truck] = []
    truck_depot: dict[int, Depot] = {}
    for index in range(25):
        make, model, capacity, depot_index = VEHICLE_TYPES[index]
        depot = depots[depot_index]
        depot_name, base_lat, base_lon = DEPOT_SPECS[depot_index]
        status = (
            TruckStatus.on_trip if index < 3 else
            TruckStatus.maintenance if index in (7, 18) else
            TruckStatus.retired if index == 24 else
            TruckStatus.available
        )
        truck = Truck(
            owner_user_id=owner.id,
            company_id=company.id,
            license_plate=f"TST {index + 1:04d}",
            make=make,
            model=model,
            year=2017 + index % 9,
            capacity_tons=capacity,
            status=status,
            mileage_miles=18000 + index * 725,
            latitude=base_lat,
            longitude=base_lon,
            last_telemetry_at=as_of - timedelta(hours=1),
            last_movement_at=as_of - timedelta(hours=1) if status == TruckStatus.on_trip else as_of - timedelta(days=2),
            vin=f"TESTAFT{index + 1:010d}",
            is_active=status != TruckStatus.retired,
        )
        db.add(truck)
        db.flush()
        trucks.append(truck)
        truck_depot[truck.id] = depot
        db.add(VehicleDepot(truck_id=truck.id, depot_id=depot.id))
        record_audit(
            db, "vehicle", truck, "created", user=owner,
            reason="Fictional synthetic test vehicle.",
            details={"seeded_fixture": True, "fleet_reference": f"AFT-{index + 1:03d}"},
        )

    assigned_vehicles = [truck for truck in trucks if truck.model != "Cargobull"]
    drivers: list[Driver] = []
    drivers_by_truck: dict[int, Driver] = {}
    driver_depot: dict[int, Depot] = {}
    for index, name in enumerate(DRIVER_NAMES):
        truck = assigned_vehicles[index] if index < len(assigned_vehicles) else None
        depot = truck_depot[truck.id] if truck else depots[index % len(depots)]
        category = (
            "compliant" if index < 12 else
            "missing" if index < 17 else
            "expired" if index < 21 else
            "expiring" if index < 25 else
            "pending" if index < 28 else
            "not_configured"
        )
        employment_note = (
            "Active test driver" if index < 24 else
            "Inactive test driver" if index < 27 else
            "Temporarily unavailable test driver"
        )
        expiry = today + timedelta(days=180)
        if category == "expired":
            expiry = today - timedelta(days=45)
        elif category == "expiring":
            expiry = today + timedelta(days=12)
        driver = Driver(
            owner_user_id=owner.id,
            company_id=company.id,
            full_name=name,
            email=f"driver-{index + 1:03d}@atonda-test.example.com",
            phone=f"+263-TEST-{index + 1:04d}",
            license_number=f"ZW-TEST-{index + 1:06d}",
            license_class=tuple(LicenseClass)[index % len(LicenseClass)],
            license_state="ZW-TEST",
            license_issue_date=today - timedelta(days=365 * 5),
            license_expiry=expiry,
            date_of_birth=date(1980 + index % 18, 1 + index % 12, 1 + index % 27),
            address=f"Fictional {depot.name}",
            emergency_contact_name=f"Test Contact {index + 1:03d}",
            emergency_contact_phone=f"+263-TEST-{index + 101:04d}",
            notes=f"FICTIONAL TEST RECORD. {employment_note}. Compliance fixture: {category}.",
            assigned_truck_id=truck.id if truck else None,
            is_active=index < 24,
        )
        db.add(driver)
        db.flush()
        drivers.append(driver)
        driver_depot[driver.id] = depot
        db.add(DriverDepot(driver_id=driver.id, depot_id=depot.id))
        db.add(DriverAccess(
            driver_id=driver.id,
            username=f"atonda-driver-{index + 1:03d}",
            hashed_password=password_hash,
            token_nonce=uuid4().hex,
            password_encrypted=None,
        ))
        record_audit(
            db, "driver", driver, "created", user=owner,
            reason="Fictional synthetic test driver.",
            details={"seeded_fixture": True, "employment_status": employment_note},
        )
        if truck:
            drivers_by_truck[truck.id] = driver

    officer_for_depot = [users[f"officer-0{i}"] for i in range(1, 4)]
    vehicle_statuses: list[str] = []
    for index, truck in enumerate(trucks):
        category = (
            "compliant" if index < 10 else
            "missing" if index < 14 else
            "expired" if index < 17 else
            "expiring" if index < 20 else
            "pending" if index < 23 else
            "not_configured"
        )
        vehicle_statuses.append(category)
        if category == "not_configured":
            continue
        _requirements(db, "vehicle", truck.id, VEHICLE_DOC_TYPES)
        record_audit(
            db, "vehicle", truck, "requirements_changed", user=officer_for_depot[depots.index(truck_depot[truck.id])],
            reason="Synthetic test requirement configuration.",
            details={"seeded_fixture": True, "doc_types": VEHICLE_DOC_TYPES},
        )
        for doc_index, doc_type in enumerate(VEHICLE_DOC_TYPES):
            if category == "missing" and doc_index == 0:
                continue
            doc_category = "verified"
            expiry_date = today + timedelta(days=180 + doc_index)
            if category == "expired" and doc_index == 0:
                expiry_date = today - timedelta(days=20)
            elif category == "expiring" and doc_index == 0:
                expiry_date = today + timedelta(days=10)
            elif category == "pending" and doc_index == 0:
                doc_category = "pending"
            _create_document(
                db, upload_dir, kind="vehicle", record=truck, doc_type=doc_type,
                expiry_date=expiry_date, review_status=doc_category, uploader=owner,
                reviewer=officer_for_depot[depots.index(truck_depot[truck.id])], as_of=as_of,
            )

    driver_statuses: list[str] = []
    for index, driver in enumerate(drivers):
        category = (
            "compliant" if index < 12 else
            "missing" if index < 17 else
            "expired" if index < 21 else
            "expiring" if index < 25 else
            "pending" if index < 28 else
            "not_configured"
        )
        driver_statuses.append(category)
        if category == "not_configured":
            continue
        _requirements(db, "driver", driver.id, DRIVER_DOC_TYPES)
        officer = officer_for_depot[depots.index(driver_depot[driver.id])]
        record_audit(
            db, "driver", driver, "requirements_changed", user=officer,
            reason="Synthetic test requirement configuration.",
            details={"seeded_fixture": True, "doc_types": DRIVER_DOC_TYPES},
        )
        for doc_index, doc_type in enumerate(DRIVER_DOC_TYPES):
            if category == "missing" and doc_index == 0:
                continue
            review_status = "verified"
            expiry_date = today + timedelta(days=180 + doc_index)
            if category == "expired" and doc_index == 0:
                expiry_date = today - timedelta(days=45)
            elif category == "expiring" and doc_index == 0:
                expiry_date = today + timedelta(days=12)
            elif category == "pending" and doc_index == 0:
                review_status = "pending"
            _create_document(
                db, upload_dir, kind="driver", record=driver, doc_type=doc_type,
                expiry_date=expiry_date, review_status=review_status, uploader=owner,
                reviewer=officer, as_of=as_of,
            )

    geofences: list[Geofence] = []
    for depot, (_, latitude, longitude) in zip(depots, DEPOT_SPECS):
        geofence = Geofence(
            owner_user_id=owner.id,
            company_id=company.id,
            name=f"{depot.name} simulated yard",
            center_latitude=latitude,
            center_longitude=longitude,
            radius_meters=1500,
            is_active=True,
        )
        db.add(geofence)
        geofences.append(geofence)
    db.flush()

    trip_route_pairs: list[tuple[Trip, FleetRoute, list[tuple[float, float]], float]] = []
    drivable_pairs = [(truck, drivers_by_truck[truck.id]) for truck in assigned_vehicles if truck.id in drivers_by_truck]
    city_names = tuple(CITY_COORDS)
    for trip_index in range(40):
        active = trip_index < 3
        scheduled = 3 <= trip_index < 5
        pair_index = trip_index if trip_index < 24 else (trip_index - 5) % len(drivable_pairs)
        truck, driver = drivable_pairs[pair_index]
        depot_name = ("Harare", "Bulawayo", "Mutare")[depots.index(truck_depot[truck.id])]
        origin = depot_name if trip_index % 2 == 0 else city_names[(trip_index + 1) % len(city_names)]
        destination = city_names[(trip_index + 2) % len(city_names)]
        if origin == destination:
            destination = city_names[(trip_index + 3) % len(city_names)]
        path = _route_points(CITY_COORDS[origin], CITY_COORDS[destination])
        distance_km = sum(_haversine_km(path[i], path[i + 1]) for i in range(len(path) - 1))
        distance_miles = distance_km / 1.609344
        duration_hours = max(2.0, distance_km / 55.0)
        if active:
            departure = as_of - timedelta(hours=duration_hours * 0.45)
            trip_status = TripStatus.in_progress
            route_status = RouteStatus.in_transit
            arrival = departure + timedelta(hours=duration_hours)
            actual_arrival = None
            actual_departure = departure
        elif scheduled:
            departure = as_of + timedelta(days=1, hours=trip_index)
            trip_status = TripStatus.scheduled
            route_status = RouteStatus.scheduled
            arrival = departure + timedelta(hours=duration_hours)
            actual_arrival = None
            actual_departure = None
        else:
            days_ago = 40 - trip_index
            departure = as_of - timedelta(days=days_ago, hours=trip_index % 7)
            duration = timedelta(hours=duration_hours)
            trip_status = TripStatus.completed
            route_status = RouteStatus.completed
            arrival = departure + duration
            actual_departure = departure
            actual_arrival = arrival

        route = FleetRoute(
            owner_user_id=owner.id,
            company_id=company.id,
            reference=f"ATONDA-TEST-{trip_index + 1:03d}",
            status=route_status,
            origin=origin,
            destination=destination,
            truck_id=truck.id,
            driver_id=driver.id,
            cargo_description=f"Synthetic cargo batch {trip_index + 1:03d}",
            scheduled_departure=departure,
            estimated_arrival=arrival or departure + timedelta(hours=max(2, distance_km / 55)),
            distance_miles=round(distance_miles),
            hazard_level=("low", "medium", "high")[trip_index % 3],
            hazard_summary="Synthetic route risk fixture",
            hazard_details=json.dumps({"seeded_fixture": True, "risk_factor": 1 + trip_index % 4}),
            geometry_json=json.dumps({"type": "LineString", "coordinates": [[lon, lat] for lat, lon in path]}),
            notes="Fictional test route; route distance is derived from its stored geometry.",
        )
        db.add(route)
        db.flush()
        trip = Trip(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            driver_id=driver.id,
            origin=origin,
            destination=destination,
            cargo_description=f"Synthetic cargo batch {trip_index + 1:03d}",
            cargo_weight_tons=max(0.5, truck.capacity_tons * 0.7),
            status=trip_status,
            scheduled_departure=departure,
            actual_departure=actual_departure,
            actual_arrival=actual_arrival,
            notes=f"Linked route {route.reference}; distance is available on FleetRoute only.",
        )
        db.add(trip)
        trip_route_pairs.append((trip, route, path, distance_miles))
    db.flush()

    base_miles = {truck.id: 18000 + index * 725 for index, truck in enumerate(trucks)}
    accumulated_miles = dict(base_miles)
    trip_events: dict[int, list[tuple[datetime, tuple[float, float], float, float]]] = {
        truck.id: [] for truck in trucks
    }
    for trip, route, path, distance_miles in sorted(
        trip_route_pairs, key=lambda item: item[0].actual_departure or item[0].scheduled_departure
    ):
        if trip.status == TripStatus.scheduled:
            continue
        departure = trip.actual_departure or trip.scheduled_departure
        duration_hours = max(2.0, _haversine_km(path[0], path[-1]) / 55.0)
        if trip.status == TripStatus.in_progress:
            progress = min(0.95, max(0.05, (as_of - departure).total_seconds() / (duration_hours * 3600)))
            fractions = (0.0, progress / 2, progress)
            times = (departure, departure + (as_of - departure) / 2, as_of)
            for fraction, when in zip(fractions, times):
                miles = accumulated_miles[trip.truck_id] + distance_miles * fraction
                trip_events[trip.truck_id].append(
                    (when, _point_along_path(path, fraction), miles, 50.0 if fraction else 0.0)
                )
            accumulated_miles[trip.truck_id] += distance_miles * progress
        else:
            for fraction in (0.0, 0.5, 1.0):
                when = departure + timedelta(hours=duration_hours * fraction)
                miles = accumulated_miles[trip.truck_id] + distance_miles * fraction
                trip_events[trip.truck_id].append(
                    (when, _point_along_path(path, fraction), miles, 50.0 if fraction == 0.5 else 0.0)
                )
            accumulated_miles[trip.truck_id] += distance_miles

    for truck in trucks:
        if truck.model == "Cargobull":
            # Trailers have no assigned driver/trip but still receive a parked GPS history.
            point = (truck.latitude, truck.longitude)
            trip_events[truck.id].extend(
                (as_of - timedelta(days=offset), point, base_miles[truck.id], 0.0)
                for offset in (3, 1, 0)
            )
        for when, (latitude, longitude), miles, speed_mph in sorted(
            trip_events[truck.id], key=lambda item: item[0]
        ):
            device_id = f"ATONDA-TEST-AFT-{trucks.index(truck) + 1:03d}"
            db.add(TelemetryEvent(
                owner_user_id=owner.id,
                company_id=company.id,
                truck_id=truck.id,
                device_id=device_id,
                packet_key=f"{device_id}:{when.isoformat()}",
                latitude=latitude,
                longitude=longitude,
                speed_kph=speed_mph * 1.609344,
                heading_degrees=90.0 if speed_mph else None,
                odometer_km=miles * 1.609344,
                ignition_on=speed_mph > 0,
                recorded_at=when,
            ))
        latest = max((event[0] for event in trip_events[truck.id]), default=as_of)
        last_event = max(trip_events[truck.id], key=lambda event: event[0]) if trip_events[truck.id] else None
        if last_event:
            truck.latitude, truck.longitude = last_event[1]
            truck.last_telemetry_at = latest
            truck.mileage_miles = max(accumulated_miles[truck.id], last_event[2])
            truck.last_movement_at = latest if last_event[3] else truck.last_movement_at

    db.flush()

    # A prior yard-entry fixture lets the normal ELD ingester record real transitions.
    for truck in trucks:
        depot = truck_depot[truck.id]
        geofence = next(
            item for item, spec in zip(geofences, DEPOT_SPECS) if spec[0] == depot.name
        )
        db.add(EldGeofenceEvent(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            geofence_id=geofence.id,
            geofence_name=geofence.name,
            event="enter",
            occurred_at=as_of - timedelta(hours=2),
            latitude=DEPOT_SPECS[depots.index(depot)][1],
            longitude=DEPOT_SPECS[depots.index(depot)][2],
        ))
    db.flush()

    _create_eld_connections(
        db, company=company, owner=owner, trucks=trucks,
        drivers_by_truck=drivers_by_truck, as_of=as_of, hos_profile=hos_profile,
    )

    for truck in trucks:
        depot = truck_depot[truck.id]
        geofence = next(item for item in geofences if item.name == f"{depot.name} simulated yard")
        # An exit event from ELD ingestion is expected only if the truck's latest route point is outside.
        if truck.status == TruckStatus.on_trip:
            db.add(Alert(
                owner_user_id=owner.id,
                company_id=company.id,
                truck_id=truck.id,
                driver_id=drivers_by_truck[truck.id].id,
                source="geofence",
                severity=AlertSeverity.info,
                status=AlertStatus.open,
                title="Simulated depot departure",
                message=f"Fictional test vehicle departed {depot.name}.",
                metadata_json=json.dumps({"seeded_fixture": True, "geofence_id": geofence.id}),
                created_at=as_of - timedelta(hours=2),
            ))

    for index, truck in enumerate(trucks):
        schedule = MaintenanceSchedule(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            service_type=("preventive maintenance", "oil service", "brakes and tires")[index % 3],
            interval_days=90,
            interval_km=15000,
            last_service_date=as_of - timedelta(days=60 + index % 120),
            last_service_km=truck.mileage_km - 5000,
            next_due_date=as_of + timedelta(days=(-10 if index in (4, 12) else 25 + index % 60)),
            next_due_km=truck.mileage_km + (500 if index % 6 == 0 else 3500),
            is_active=True,
        )
        db.add(schedule)
        service = MaintenanceService(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            service_date=as_of - timedelta(days=60 + index % 120),
            service_type=schedule.service_type,
            vendor=f"Fictional Workshop {index % 4 + 1}",
            mileage_km=truck.mileage_km - 5000,
            cost=round(120 + index * 17.5, 2),
            notes="Synthetic service history; no real maintenance work performed.",
        )
        db.add(service)
        record_audit(
            db, "vehicle", truck, "maintenance_service_seeded", user=owner,
            reason="Synthetic maintenance history fixture.",
            details={"seeded_fixture": True, "service_type": schedule.service_type},
        )

    for truck_index, truck in enumerate(trucks):
        db.add(IFTARecord(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            period_start=date(today.year, today.month, 1),
            period_end=today,
            jurisdiction=f"ZW-TEST-{truck_index % 3 + 1}",
            miles_driven=100 + truck_index * 10,
            gallons_purchased=10 + truck_index,
            tax_rate_per_gallon=0,
            fleet_mpg=8.5 if truck.capacity_tons > 10 else 13.2,
        ))

    for index, driver in enumerate(drivers[:12]):
        truck = driver.assigned_truck
        receipt = Receipt(
            driver_id=driver.id,
            truck_id=truck.id if truck else None,
            created_at=as_of - timedelta(days=index % 10),
            extracted_data=json.dumps({"synthetic": True}),
            vendor=f"Test Fuel Stop {index % 4 + 1}",
            amount=round(35 + index * 7.5, 2),
            receipt_date=(today - timedelta(days=index % 10)),
            expense_type="fuel",
            truck_number=truck.license_plate if truck else None,
            photo=RECEIPT_PNG,
            photo_type="image/png",
            status="pending" if index % 3 else "approved",
        )
        db.add(receipt)
        db.flush()
        if receipt.status == "approved":
            db.add(ReceiptReview(
                receipt_id=receipt.id,
                reviewer_id=users["officer-01"].id,
                reason="Synthetic historical receipt review fixture; no real expense was reviewed.",
            ))

    alert_specs = (
        (0, "hos", AlertSeverity.warning, "HOS test-profile warning", "Simulated HOS warning; test limits only."),
        (1, "hos", AlertSeverity.critical, "HOS test-profile violation", "Simulated test-profile threshold exceeded."),
        (4, "maintenance", AlertSeverity.warning, "Maintenance overdue", "Synthetic overdue maintenance schedule."),
        (6, "diagnostic", AlertSeverity.warning, "Diagnostic fault", "Synthetic test fault code is open."),
        (8, "inspection", AlertSeverity.warning, "Inspection defect", "Synthetic DVIR light defect."),
        (10, "telemetry", AlertSeverity.info, "Vehicle offline", "Synthetic stale telemetry alert."),
        (12, "compliance", AlertSeverity.warning, "Document missing", "Synthetic required document is missing."),
        (14, "compliance", AlertSeverity.critical, "Document expired", "Synthetic document has expired."),
        (16, "safety", AlertSeverity.warning, "Harsh braking", "Synthetic driver safety event."),
        (18, "geofence", AlertSeverity.info, "Depot exit", "Synthetic geofence departure event."),
        (20, "trip", AlertSeverity.warning, "Route delay", "Synthetic route delay alert."),
    )
    for index, source, severity, title, message in alert_specs:
        truck = trucks[index]
        db.add(Alert(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            driver_id=drivers_by_truck.get(truck.id).id if truck.id in drivers_by_truck else None,
            route_id=trip_route_pairs[index % len(trip_route_pairs)][1].id,
            source=source,
            severity=severity,
            status=AlertStatus.acknowledged if index % 2 else AlertStatus.open,
            title=title,
            message=message,
            metadata_json=json.dumps({"seeded_fixture": True, "test_only": True}),
            created_at=as_of - timedelta(hours=index + 1),
            acknowledged_at=as_of - timedelta(hours=index) if index % 2 else None,
        ))

    # Represent seed/setup/export actions in the existing record-scoped audit log.
    for action, detail in (
        ("user_assignments_seeded", "Role and depot assignment fixture."),
        ("provider_mappings_seeded", "Four provider accounts contain simulation-only mappings."),
        ("report_export_seeded", "Synthetic audit history fixture; no actual export occurred."),
    ):
        record_audit(
            db, "vehicle", trucks[0], action, user=owner,
            reason="Synthetic audit-history fixture; no external or legal action occurred.",
            details={"seeded_fixture": True, "detail": detail},
        )

    db.flush()
    counts = validate_workspace(db, company)
    expected = {
        "depots": 3,
        "users": 18,
        "trucks": 25,
        "drivers": 30,
        "trips": 40,
        "routes": 40,
        "connections": 4,
        "driver_accounts": 30,
    }
    mismatches = {name: (counts[name], value) for name, value in expected.items() if counts[name] != value}
    if mismatches:
        raise RuntimeError(f"Seed validation failed: {mismatches}")
    db.commit()
    return {
        "created": True,
        "company_id": company.id,
        "counts": counts,
        "vehicle_scenarios": {
            "compliant": vehicle_statuses.count("compliant"),
            "missing": vehicle_statuses.count("missing"),
            "expired": vehicle_statuses.count("expired"),
            "expiring_soon": vehicle_statuses.count("expiring"),
            "pending_review": vehicle_statuses.count("pending"),
            "not_configured": vehicle_statuses.count("not_configured"),
        },
        "driver_scenarios": {
            "compliant": driver_statuses.count("compliant"),
            "missing": driver_statuses.count("missing"),
            "expired": driver_statuses.count("expired"),
            "expiring_soon": driver_statuses.count("expiring"),
            "pending_review": driver_statuses.count("pending"),
            "not_configured": driver_statuses.count("not_configured"),
        },
        "hos_profile": hos_profile_name,
        "simulation_only": True,
        "message": "Created synthetic records; provider APIs were not called.",
    }


def seed_workspace(
    db: Session,
    password: str,
    upload_dir: Path,
    *,
    as_of: datetime | None = None,
    hos_profile_name: str = "ZW_TEST_8_12_48",
) -> dict[str, Any]:
    try:
        return _seed_workspace(
            db, password, upload_dir, as_of=as_of, hos_profile_name=hos_profile_name
        )
    except Exception:
        db.rollback()
        raise


def validate_workspace(db: Session, company: Company) -> dict[str, int]:
    counts = {
        "depots": db.query(Depot).filter(Depot.company_id == company.id).count(),
        "users": db.query(User).filter(User.company_id == company.id).count(),
        "trucks": db.query(Truck).filter(Truck.company_id == company.id).count(),
        "drivers": db.query(Driver).filter(Driver.company_id == company.id).count(),
        "driver_accounts": db.query(DriverAccess.id).join(Driver).filter(Driver.company_id == company.id).count(),
        "trips": db.query(Trip).filter(Trip.company_id == company.id).count(),
        "routes": db.query(FleetRoute).filter(FleetRoute.company_id == company.id).count(),
        "connections": db.query(EldConnection).filter(EldConnection.company_id == company.id).count(),
        "telemetry_events": db.query(TelemetryEvent).filter(TelemetryEvent.company_id == company.id).count(),
        "hos_logs": db.query(EldHosLog).filter(EldHosLog.company_id == company.id).count(),
        "hos_clocks": db.query(EldHosClock).filter(EldHosClock.company_id == company.id).count(),
        "vehicle_stats": db.query(EldVehicleStat).filter(EldVehicleStat.company_id == company.id).count(),
        "fault_codes": db.query(EldFaultCode).filter(EldFaultCode.company_id == company.id).count(),
        "dvirs": db.query(EldDvir).filter(EldDvir.company_id == company.id).count(),
        "safety_events": db.query(EldSafetyEvent).filter(EldSafetyEvent.company_id == company.id).count(),
        "eld_ifta_rows": db.query(EldIftaMileage).filter(EldIftaMileage.company_id == company.id).count(),
        "vehicle_documents": db.query(VehicleDocument.id).join(Truck).filter(Truck.company_id == company.id).count(),
        "driver_documents": db.query(DriverDocument).filter(DriverDocument.company_id == company.id).count(),
        "maintenance_services": db.query(MaintenanceService).filter(MaintenanceService.company_id == company.id).count(),
        "maintenance_schedules": db.query(MaintenanceSchedule).filter(MaintenanceSchedule.company_id == company.id).count(),
        "alerts": db.query(Alert).filter(Alert.company_id == company.id).count(),
        "ifta_records": db.query(IFTARecord).filter(IFTARecord.company_id == company.id).count(),
        "receipts": db.query(Receipt).join(Driver).filter(Driver.company_id == company.id).count(),
        "geofences": db.query(Geofence).filter(Geofence.company_id == company.id).count(),
        "audit_events": db.query(ComplianceAuditEvent).filter(ComplianceAuditEvent.company_id == company.id).count(),
        "requirements": db.query(ComplianceRequirement).filter(
            (ComplianceRequirement.truck_id.in_(
                db.query(Truck.id).filter(Truck.company_id == company.id)
            )) | (ComplianceRequirement.driver_id.in_(
                db.query(Driver.id).filter(Driver.company_id == company.id)
            ))).count(),
    }
    trucks = db.query(Truck).filter(Truck.company_id == company.id).all()
    for truck in trucks:
        if not db.query(VehicleDepot).filter(VehicleDepot.truck_id == truck.id).first():
            raise RuntimeError(f"Vehicle {truck.id} has no depot assignment.")
    trailer = next((truck for truck in trucks if truck.model == "Cargobull"), None)
    if trailer and db.query(Driver).filter(Driver.assigned_truck_id == trailer.id).first():
        raise RuntimeError("The test trailer must not have a driver assignment.")
    if any(not truck.eld_provider or not truck.external_vehicle_id for truck in trucks):
        raise RuntimeError("Every test vehicle must have one provider mapping.")
    external_ids = [(truck.eld_provider, truck.external_vehicle_id) for truck in trucks]
    if len(external_ids) != len(set(external_ids)):
        raise RuntimeError("Provider vehicle mappings are not unique.")
    connections = db.query(EldConnection).filter(EldConnection.company_id == company.id).all()
    if any(connection.auth_method != "simulator" or "SIMULATED" not in connection.label.upper() for connection in connections):
        raise RuntimeError("A provider connection is not marked simulation-only.")
    if db.query(TelemetryEvent.id).filter(TelemetryEvent.company_id == company.id).count() < counts["trucks"]:
        raise RuntimeError("At least one vehicle has no telemetry history.")
    return counts


def reset_workspace(db: Session, upload_dir: Path) -> bool:
    company = db.query(Company).filter(Company.name == WORKSPACE_NAME).first()
    if company is None:
        return False
    truck_ids = [row[0] for row in db.query(Truck.id).filter(Truck.company_id == company.id).all()]
    driver_ids = [row[0] for row in db.query(Driver.id).filter(Driver.company_id == company.id).all()]
    connection_ids = [
        row[0] for row in db.query(EldConnection.id).filter(EldConnection.company_id == company.id).all()
    ]
    vehicle_doc_names = [
        row[0] for row in db.query(VehicleDocument.stored_filename).join(Truck)
        .filter(Truck.company_id == company.id).all()
    ]
    driver_doc_names = [
        row[0] for row in db.query(DriverDocument.stored_filename)
        .filter(DriverDocument.company_id == company.id).all()
    ]
    for name in vehicle_doc_names + driver_doc_names:
        path = upload_dir / Path(name).name
        if path.name.startswith("atonda_test_") and path.is_file():
            path.unlink()

    audit_ids = [
        row[0] for row in db.query(ComplianceAuditEvent.id)
        .filter(ComplianceAuditEvent.company_id == company.id).all()
    ]
    if audit_ids:
        db.query(ComplianceAuditDepot).filter(ComplianceAuditDepot.event_id.in_(audit_ids)).delete(
            synchronize_session=False
        )
        db.query(ComplianceAuditEvent).filter(ComplianceAuditEvent.id.in_(audit_ids)).delete(
            synchronize_session=False
        )
    if truck_ids or driver_ids:
        db.query(DocumentReviewHistory).filter(
            ((DocumentReviewHistory.kind == "vehicle") & DocumentReviewHistory.record_id.in_(truck_ids))
            | ((DocumentReviewHistory.kind == "driver") & DocumentReviewHistory.record_id.in_(driver_ids))
        ).delete(synchronize_session=False)
        db.query(ComplianceRequirement).filter(
            ComplianceRequirement.truck_id.in_(truck_ids) | ComplianceRequirement.driver_id.in_(driver_ids)
        ).delete(synchronize_session=False)
        db.query(DriverDocumentReview).filter(
            DriverDocumentReview.document_id.in_(
                db.query(DriverDocument.id).filter(DriverDocument.driver_id.in_(driver_ids))
            )
        ).delete(synchronize_session=False)
        db.query(VehicleDocument).filter(VehicleDocument.truck_id.in_(truck_ids)).delete(synchronize_session=False)
        db.query(DriverDocument).filter(DriverDocument.driver_id.in_(driver_ids)).delete(synchronize_session=False)
        receipt_ids = db.query(Receipt.id).filter(Receipt.driver_id.in_(driver_ids))
        db.query(ReceiptReview).filter(ReceiptReview.receipt_id.in_(receipt_ids)).delete(synchronize_session=False)
        db.query(Receipt).filter(Receipt.driver_id.in_(driver_ids)).delete(synchronize_session=False)
        db.query(EldGeofenceEvent).filter(EldGeofenceEvent.company_id == company.id).delete(
            synchronize_session=False
        )
        for model in (EldHosLog, EldHosClock, EldVehicleStat, EldFaultCode, EldDvir, EldSafetyEvent, EldIftaMileage):
            db.query(model).filter(model.connection_id.in_(connection_ids)).delete(synchronize_session=False)
        for model in (
            Alert, TelemetryEvent, IFTARecord, MaintenanceService, MaintenanceSchedule, Trip,
            FleetRoute, EldConnection, EldGeofenceEvent, Geofence, VehicleDepot, DriverDepot, Depot,
        ):
            query = db.query(model)
            if hasattr(model, "company_id"):
                query = query.filter(model.company_id == company.id)
            elif model is VehicleDepot:
                query = query.filter(VehicleDepot.truck_id.in_(truck_ids))
            elif model is DriverDepot:
                query = query.filter(DriverDepot.driver_id.in_(driver_ids))
            query.delete(synchronize_session=False)
        db.query(DriverAccess).filter(DriverAccess.driver_id.in_(driver_ids)).delete(synchronize_session=False)
        db.query(Driver).filter(Driver.id.in_(driver_ids)).delete(synchronize_session=False)
        db.query(Truck).filter(Truck.id.in_(truck_ids)).delete(synchronize_session=False)
    user_ids = [row[0] for row in db.query(User.id).filter(User.company_id == company.id).all()]
    if user_ids:
        db.query(UserDepot).filter(UserDepot.user_id.in_(user_ids)).delete(synchronize_session=False)
        db.query(ComplianceRoleAssignment).filter(
            ComplianceRoleAssignment.user_id.in_(user_ids)
        ).delete(synchronize_session=False)
        company.owner_user_id = None
        db.flush()
        db.query(User).filter(User.id.in_(user_ids)).update(
            {User.company_id: None}, synchronize_session=False
        )
        db.flush()
        db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
    db.delete(company)
    db.commit()
    return True


def _advance_trip_states(db: Session, company: Company, as_of: datetime) -> set[int]:
    routes = db.query(FleetRoute).filter(FleetRoute.company_id == company.id).all()
    routes_by_trip = {
        (route.truck_id, route.driver_id, _naive_utc(route.scheduled_departure)): route
        for route in routes
    }
    active_trucks: set[int] = set()
    trips = db.query(Trip).filter(
        Trip.company_id == company.id,
        Trip.status.in_((TripStatus.scheduled, TripStatus.in_progress)),
    ).all()
    for trip in trips:
        route = routes_by_trip.get((trip.truck_id, trip.driver_id, _naive_utc(trip.scheduled_departure)))
        if route is None:
            raise RuntimeError(f"Trip {trip.id} has no matching seeded route.")
        if trip.status == TripStatus.scheduled and trip.scheduled_departure <= as_of:
            trip.status = TripStatus.in_progress
            trip.actual_departure = trip.scheduled_departure
            route.status = RouteStatus.in_transit
        if trip.status != TripStatus.in_progress:
            continue
        truck = db.get(Truck, trip.truck_id)
        if truck is None:
            raise RuntimeError(f"Active trip {trip.id} references a missing vehicle.")
        if route.estimated_arrival and route.estimated_arrival <= as_of:
            trip.status = TripStatus.completed
            trip.actual_arrival = as_of
            route.status = RouteStatus.completed
            truck.status = TruckStatus.available
            continue
        if route.estimated_arrival and trip.actual_departure:
            duration = max(1.0, (route.estimated_arrival - trip.actual_departure).total_seconds())
            elapsed = max(0.0, (as_of - trip.actual_departure).total_seconds())
            geometry = route.geometry
            if isinstance(geometry, dict) and geometry.get("coordinates"):
                points = [(float(lat), float(lon)) for lon, lat in geometry["coordinates"]]
                truck.latitude, truck.longitude = _point_along_path(points, elapsed / duration)
        truck.status = TruckStatus.on_trip
        active_trucks.add(truck.id)
    return active_trucks


def simulate_once(db: Session, company: Company, *, as_of: datetime | None = None) -> dict[str, int]:
    """Advance the synthetic fleet by one minute without contacting any provider."""
    as_of = _naive_utc(as_of or datetime.now(timezone.utc))
    owner = db.query(User).filter(User.company_id == company.id, User.role == UserRole.owner).first()
    if owner is None:
        raise RuntimeError("Atonda test workspace has no owner; run seed before simulating.")
    trucks = db.query(Truck).filter(Truck.company_id == company.id).order_by(Truck.id).all()
    if not trucks:
        raise RuntimeError("Atonda test workspace has no vehicles; run seed before simulating.")
    connections = db.query(EldConnection).filter(EldConnection.company_id == company.id).all()
    connection_by_provider = {connection.provider.value: connection for connection in connections}
    active_trucks = _advance_trip_states(db, company, as_of)
    driver_by_truck = {
        driver.assigned_truck_id: driver
        for driver in db.query(Driver).filter(Driver.company_id == company.id).all()
        if driver.assigned_truck_id is not None
    }
    moved = 0
    for index, truck in enumerate(trucks):
        moving = truck.id in active_trucks or (
            truck.status == TruckStatus.available and index % 4 != 0
        )
        speed_kph = float(38 + index % 25) if moving else 0.0
        if moving and truck.id not in active_trucks:
            truck.latitude = max(-90.0, min(90.0, (truck.latitude or 0) + 0.0007))
            truck.longitude = max(-180.0, min(180.0, (truck.longitude or 0) + 0.0009))
        if moving:
            truck.mileage_km = (truck.mileage_km or 0) + speed_kph / 60
            truck.last_movement_at = as_of
            moved += 1
        truck.last_telemetry_at = as_of
        device_id = f"ATONDA-TEST-AFT-{index + 1:03d}"
        db.add(TelemetryEvent(
            owner_user_id=owner.id,
            company_id=company.id,
            truck_id=truck.id,
            device_id=device_id,
            packet_key=f"{device_id}:{as_of.isoformat()}",
            latitude=truck.latitude or 0,
            longitude=truck.longitude or 0,
            speed_kph=speed_kph,
            heading_degrees=90.0 if moving else None,
            odometer_km=truck.mileage_km,
            ignition_on=moving,
            recorded_at=as_of,
        ))

    for provider_name, connection in connection_by_provider.items():
        bundle = EldBundle(carrier_name=COMPANY_DISPLAY_NAME)
        provider_trucks = [
            truck for truck in trucks if (truck.eld_provider or "") == provider_name
        ]
        for truck in provider_trucks:
            external_id = truck.external_vehicle_id
            driver = driver_by_truck.get(truck.id)
            bundle.vehicles.append(ProviderVehicle(
                external_id=external_id,
                license_plate=truck.license_plate,
                make=truck.make,
                model=truck.model,
                year=truck.year,
                vin=truck.vin,
                latitude=truck.latitude,
                longitude=truck.longitude,
                odometer_km=truck.mileage_km,
            ))
            bundle.vehicle_stats.append({
                "external_id": f"{external_id}:stats",
                "vehicle_external_id": external_id,
                "recorded_at": as_of,
                "odometer_mi": truck.mileage_miles,
                "engine_state": "on" if truck.status == TruckStatus.on_trip else "idle" if truck.status == TruckStatus.available else "off",
                "speed_mph": 35.0 if truck.status == TruckStatus.on_trip else 0.0,
                "latitude": truck.latitude,
                "longitude": truck.longitude,
                "location_name": "Atonda synthetic simulation",
            })
            if driver:
                status = "driving" if truck.status == TruckStatus.on_trip else "off_duty"
                driver_external_id = f"{provider_name}-driver-{driver.id:03d}"
                bundle.hos_clocks.append({
                    "external_id": driver_external_id,
                    "driver_name": driver.full_name,
                    "current_status": status,
                    "status_started_at": as_of,
                    "drive_remaining_ms": 4 * 3600000,
                    "shift_remaining_ms": 6 * 3600000,
                    "cycle_remaining_ms": 24 * 3600000,
                    "break_remaining_ms": 2 * 3600000,
                    "cycle_rule": "Configured test profile only; not a legal rule set.",
                })
                bundle.hos_logs.append({
                    "external_id": f"{driver_external_id}:sim:{as_of.isoformat()}",
                    "driver_external_id": driver_external_id,
                    "driver_name": driver.full_name,
                    "vehicle_external_id": external_id,
                    "status": status,
                    "started_at": as_of,
                    "ended_at": None,
                    "latitude": truck.latitude,
                    "longitude": truck.longitude,
                    "location_name": "Atonda synthetic simulation",
                    "odometer_mi": truck.mileage_miles,
                    "origin": "auto",
                    "remarks": "Simulation tick; test-only HOS rule profile.",
                })
        ingest_bundle(db, connection, bundle, owner)
    db.commit()
    return {"vehicles": len(trucks), "moving": moved, "connections": len(connections)}


def _default_upload_dir() -> Path:
    if settings.DOCUMENT_UPLOADS_DIR:
        return Path(settings.DOCUMENT_UPLOADS_DIR)
    from app.routers.drivers import UPLOADS_DIR
    return Path(UPLOADS_DIR)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--reset", action="store_true", help="Delete only the named Atonda test workspace.")
    action.add_argument("--validate", action="store_true", help="Validate the existing test workspace.")
    action.add_argument("--simulate-once", action="store_true", help="Advance the test fleet by one synthetic tick.")
    action.add_argument("--simulate", action="store_true", help="Run bounded one-minute test simulation ticks.")
    parser.add_argument("--hos-profile", choices=tuple(HOS_PROFILES), default="ZW_TEST_8_12_48")
    parser.add_argument("--ticks", type=int, default=10, help="Tick limit for --simulate (1-1440).")
    parser.add_argument("--interval-seconds", type=float, default=60, help="Pause between --simulate ticks.")
    args = parser.parse_args()
    db = SessionLocal()
    try:
        upload_dir = _default_upload_dir()
        if args.reset:
            print(json.dumps({"reset": reset_workspace(db, upload_dir)}))
            return
        company = db.query(Company).filter(Company.name == WORKSPACE_NAME).first()
        if args.validate:
            if company is None:
                raise RuntimeError("Atonda test workspace does not exist; seed it first.")
            print(json.dumps({"valid": True, "counts": validate_workspace(db, company)}, indent=2))
            return
        if args.simulate_once or args.simulate:
            if company is None:
                raise RuntimeError("Atonda test workspace does not exist; seed it first.")
            if args.simulate and not 1 <= args.ticks <= 1440:
                raise ValueError("--ticks must be between 1 and 1440.")
            if args.interval_seconds < 0:
                raise ValueError("--interval-seconds cannot be negative.")
            total = {"vehicles": 0, "moving": 0, "connections": 0, "ticks": 0}
            tick_count = 1 if args.simulate_once else args.ticks
            for tick in range(tick_count):
                counts = simulate_once(db, company)
                total["vehicles"] = counts["vehicles"]
                total["moving"] = counts["moving"]
                total["connections"] = counts["connections"]
                total["ticks"] += 1
                if args.simulate and tick + 1 < tick_count:
                    time.sleep(args.interval_seconds)
            print(json.dumps({"simulation_only": True, **total}, indent=2))
            return
        validate_credentials_encryption_key()
        password = os.environ.get("FLEET_TEST_PASSWORD", "")
        if not password:
            raise RuntimeError("Set FLEET_TEST_PASSWORD in the local environment; it is never printed.")
        result = seed_workspace(
            db, password, upload_dir, hos_profile_name=args.hos_profile
        )
        print(json.dumps(result, indent=2))
    finally:
        db.close()


if __name__ == "__main__":
    main()
