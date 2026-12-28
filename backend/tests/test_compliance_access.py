from datetime import date, datetime, timedelta, timezone
import importlib.util
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from alembic.migration import MigrationContext
from alembic.operations import Operations

from app.core.security import create_access_token
from app.database import Base, get_db
from app.main import app
from app.models.company import Company
from app.models.driver import Driver, LicenseClass
from app.models.driver_document import DriverDocument
from app.models.compliance_document import VehicleDocument
from app.models.compliance_access import ComplianceRoleAssignment, Depot, DriverDepot, UserDepot, VehicleDepot
from app.models.driver_access import DriverAccess
from app.models.alert import Alert
from app.models.geofence import Geofence
from app.models.ifta import IFTARecord
from app.models.maintenance import MaintenanceService
from app.models.maintenance_schedule import MaintenanceSchedule
from app.models.route import FleetRoute
from app.models.trip import Trip
from app.models.truck import Truck
from app.models.user import AccountType, User, UserRole
from app.services.compliance_access import can_access_record, can_verify, has_workspace_access, require_record_access
from app.routers.compliance import document_state


@pytest.fixture
def workspace():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, expire_on_commit=False)()
    company = Company(name="First")
    other_company = Company(name="Second")
    db.add_all([company, other_company])
    db.flush()
    users = {}
    for role in ("owner", "admin", "manager", "user", "officer", "supervisor", "executive", "auditor", "other"):
        user = User(
            email=f"{role}@example.com", full_name=role, hashed_password="unused",
            account_type=AccountType.company, company_id=other_company.id if role == "other" else company.id,
            role=UserRole.owner if role == "other" else (
                UserRole(role) if role in ("owner", "admin", "manager") else UserRole.user
            ),
            is_active=True,
        )
        db.add(user)
        users[role] = user
    truck = Truck(company_id=company.id, license_plate="ONE", make="Test", model="Test", year=2020, capacity_tons=1)
    driver = Driver(company_id=company.id, full_name="Driver", email="driver@example.com", phone="1",
                    license_number="L1", license_class=LicenseClass.A, license_expiry=date(2030, 1, 1))
    db.add_all([truck, driver])
    db.commit()

    def database():
        yield db

    class ComplianceClient(TestClient):
        def post(self, url, **kwargs):
            payload = kwargs.get("json")
            parts = str(url).strip("/").split("/")
            if len(parts) == 5 and parts[:2] == ["compliance", "documents"] and parts[-1] == "review" and isinstance(payload, dict) and "revision" not in payload:
                model = VehicleDocument if parts[2] == "vehicle" else DriverDocument
                revision = db.query(model.revision).filter(model.id == int(parts[3])).scalar()
                kwargs["json"] = {**payload, "revision": revision or "unavailable"}
            return super().post(url, **kwargs)

    app.dependency_overrides[get_db] = database
    yield ComplianceClient(app), db, company, other_company, users, truck, driver
    app.dependency_overrides.clear()
    db.close()
    engine.dispose()


def headers(user):
    return {"Authorization": f"Bearer {create_access_token(user.id, session_version=user.session_version)}"}


def test_depot_management_and_scope(workspace):
    client, db, _, _, users, truck, driver = workspace
    owner = headers(users["owner"])
    depot_a = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    depot_b = client.post("/compliance-access/depots", headers=owner, json={"name": "South"}).json()["id"]
    foreign = client.post("/compliance-access/depots", headers=headers(users["other"]), json={"name": "Other"}).json()["id"]

    assert client.post("/compliance-access/depots", headers=headers(users["manager"]), json={"name": "No"}).status_code == 403
    assert client.put(f"/compliance-access/users/{users['other'].id}", headers=owner,
                      json={"compliance_role": "officer", "depot_ids": []}).status_code == 404
    assert client.put(f"/compliance-access/users/{users['user'].id}", headers=owner,
                      json={"compliance_role": None, "depot_ids": [foreign]}).status_code == 404
    assert client.put(f"/compliance-access/vehicle/{truck.id}/depots", headers=owner,
                      json={"depot_ids": [depot_a, depot_b]}).status_code == 422
    assert client.put(f"/compliance-access/vehicle/{truck.id}/depots", headers=owner,
                      json={"depot_ids": [depot_a]}).status_code == 200
    assert client.put(f"/compliance-access/driver/{driver.id}/depots", headers=owner,
                      json={"depot_ids": [depot_a, depot_b]}).status_code == 200
    assert client.put(f"/compliance-access/users/{users['supervisor'].id}", headers=owner,
                      json={"compliance_role": "supervisor", "depot_ids": [depot_b]}).status_code == 200
    assert client.put(f"/compliance-access/users/{users['officer'].id}", headers=owner,
                      json={"compliance_role": "officer", "depot_ids": []}).status_code == 200
    assert client.put(f"/compliance-access/users/{users['user'].id}", headers=owner,
                      json={"compliance_role": None, "depot_ids": [depot_a]}).status_code == 200

    for name in ("owner", "admin", "manager", "officer"):
        assert has_workspace_access(db, users[name])
        assert can_verify(db, users[name])
    assert can_verify(db, users["supervisor"])
    assert not can_verify(db, users["user"])
    assert can_access_record(db, users["user"], "vehicle", truck.id)
    assert not can_access_record(db, users["supervisor"], "vehicle", truck.id)
    assert can_access_record(db, users["supervisor"], "driver", driver.id)
    assert client.patch(f"/compliance-access/depots/{depot_b}", headers=owner, json={"is_active": False}).status_code == 200
    assert not can_access_record(db, users["supervisor"], "driver", driver.id)

    users["officer"].company_id = users["other"].company_id
    db.commit()
    assert not has_workspace_access(db, users["officer"])
    assert client.get("/compliance-access/users", headers=headers(users["user"])).status_code == 403
    with pytest.raises(Exception) as exc:
        require_record_access(db, users["other"], "vehicle", truck.id)
    assert exc.value.status_code == 404


def test_executive_and_time_limited_auditor_overview_scope_and_write_permissions(workspace, tmp_path, monkeypatch):
    client, db, _, _, users, truck, driver = workspace
    import app.routers.drivers as drivers_router
    import app.routers.compliance_documents as documents_router

    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    north = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    south = client.post("/compliance-access/depots", headers=owner, json={"name": "South"}).json()["id"]
    south_truck = Truck(company_id=users["owner"].company_id, license_plate="SOUTH", make="Test", model="Truck",
                        year=2024, capacity_tons=1)
    db.add(south_truck)
    db.flush()
    db.add_all([VehicleDepot(truck_id=truck.id, depot_id=north),
                VehicleDepot(truck_id=south_truck.id, depot_id=south),
                DriverDepot(driver_id=driver.id, depot_id=south)])
    db.commit()
    expiry = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

    executive_access = client.put(
        f"/compliance-access/users/{users['executive'].id}", headers=owner,
        json={"compliance_role": "executive", "depot_ids": [], "expires_at": None},
    )
    auditor_access = client.put(
        f"/compliance-access/users/{users['auditor'].id}", headers=owner,
        json={"compliance_role": "auditor", "depot_ids": [north], "expires_at": expiry},
    )
    assert executive_access.status_code == 200, executive_access.text
    assert auditor_access.status_code == 200, auditor_access.text
    assert client.put(f"/compliance-access/users/{users['auditor'].id}", headers=owner, json={
        "compliance_role": "auditor", "depot_ids": [north],
    }).status_code == 422

    executive = headers(users["executive"])
    auditor = headers(users["auditor"])
    all_depots = client.get("/reports/overview", headers=executive)
    auditor_view = client.get("/reports/overview", headers=auditor)
    assert all_depots.status_code == 200
    assert {depot["id"] for depot in all_depots.json()["depots"]} == {north, south}
    assert all_depots.json()["summary"] == {
        "depots": 2, "vehicles": 2, "active_vehicles": 2, "drivers": 1,
        "compliance_records": 3, "records_needing_attention": 0,
    }
    compliance_report = client.get("/reports/compliance", headers=executive).json()
    assert compliance_report["summary"]["records"] == len(compliance_report["records"]) == 3
    assert {(item["kind"], item["record_id"]) for item in compliance_report["records"]} == {
        ("vehicle", truck.id), ("vehicle", south_truck.id), ("driver", driver.id),
    }
    assert [depot["id"] for depot in auditor_view.json()["depots"]] == [north]
    assert auditor_view.json()["summary"] == {
        "depots": 1, "vehicles": 1, "active_vehicles": 1, "drivers": 0,
        "compliance_records": 1, "records_needing_attention": 0,
    }
    assert client.get(f"/trucks/{truck.id}", headers=executive).status_code == 200
    assert client.get(f"/trucks/{truck.id}", headers=auditor).status_code == 200
    assert client.get("/compliance-access/depots", headers=auditor).json() == [
        {"id": north, "name": "North", "is_active": True},
    ]
    assert client.get("/reports/compliance", headers=auditor, params={"depot_id": south}).status_code == 404
    assert client.get("/reports/compliance", headers=auditor, params={"depot_id": south, "export": "true"}).status_code == 404
    assert client.get("/reports/compliance", headers=auditor, params={"depot_id": north, "export": "true"}).status_code == 200
    assert [item["id"] for item in client.get("/trucks/", headers=auditor).json()] == [truck.id]
    assert client.get(f"/trucks/{south_truck.id}", headers=auditor).status_code == 404
    assert client.get(f"/drivers/{driver.id}", headers=auditor).status_code == 404
    assert client.get("/compliance/dashboard", headers=executive).json()["permissions"]["read_only"] is True
    assert client.get("/compliance/dashboard", headers=auditor).json()["permissions"]["read_only"] is True

    requirement = client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=owner, json={
        "requirements": [{"doc_type": "registration"}],
    })
    assert requirement.status_code == 200
    uploaded = client.post(
        f"/compliance/documents/vehicle/{truck.id}", headers=owner,
        data={"doc_type": "registration", "expiry_date": "2035-01-01"},
        files={"file": ("registration.pdf", b"%PDF-1.4 example", "application/pdf")},
    )
    assert uploaded.status_code == 201
    document_id = uploaded.json()["id"]
    uploaded_event = next(event for event in client.get("/compliance/audit/events", headers=owner).json()
                          if event["action"] == "uploaded")
    evidence_path = f"/compliance/audit/events/{uploaded_event['id']}/file"
    assert client.get(evidence_path, headers=auditor).content == b"%PDF-1.4 example"
    for readonly_headers in (executive, auditor):
        assert client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=readonly_headers,
                          json={"requirements": []}).status_code == 403
        assert client.post(
            f"/compliance/documents/vehicle/{truck.id}", headers=readonly_headers,
            data={"doc_type": "registration"},
            files={"file": ("registration.pdf", b"%PDF-1.4 example", "application/pdf")},
        ).status_code == 403
        assert client.patch(f"/compliance/documents/vehicle/{document_id}", headers=readonly_headers,
                            json={"expiry_date": "2036-01-01"}).status_code == 403
        review = client.post(f"/compliance/documents/vehicle/{document_id}/review", headers=readonly_headers,
                             json={"status": "verified"})
        assert review.status_code == 403
        correction = client.post(
            f"/compliance/audit/events/{uploaded_event['id']}/corrections",
            headers=readonly_headers, json={"reason": "Correction", "correction": "Updated"},
        )
        assert correction.status_code == 403
    assert client.get(f"/compliance/documents/vehicle/{document_id}/file", headers=executive).status_code == 200
    assert client.get(f"/compliance/documents/vehicle/{document_id}/file", headers=auditor).status_code == 200

    manager_assignment = client.put(
        f"/compliance-access/users/{users['manager'].id}", headers=owner,
        json={"compliance_role": "executive", "depot_ids": []},
    )
    assert manager_assignment.status_code == 200
    assert client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=headers(users["manager"]),
                      json={"requirements": []}).status_code == 403

    users["auditor"].role = UserRole.manager
    db.commit()
    auditor_manager = headers(users["auditor"])
    assert [depot["id"] for depot in client.get("/reports/overview", headers=auditor_manager).json()["depots"]] == [north]
    assert client.get(f"/trucks/{south_truck.id}", headers=auditor_manager).status_code == 404
    assert client.patch(f"/compliance/documents/vehicle/{document_id}", headers=auditor_manager,
                        json={"expiry_date": "2036-01-01"}).status_code == 403
    assert client.post(f"/compliance/documents/vehicle/{document_id}/review", headers=auditor_manager,
                       json={"status": "verified", "revision": "initial"}).status_code == 403
    assert client.post(f"/compliance/audit/events/{uploaded_event['id']}/corrections", headers=auditor_manager,
                       json={"reason": "Correction", "correction": "Updated"}).status_code == 403

    auditor_assignment = db.get(ComplianceRoleAssignment, users["auditor"].id)
    auditor_assignment.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    db.expire_all()
    assert client.get("/reports/overview", headers=auditor).json()["depots"] == []
    assert client.get("/reports/compliance", headers=auditor, params={"depot_id": north}).status_code == 404
    assert client.get("/reports/compliance", headers=auditor,
                      params={"depot_id": north, "export": "true"}).status_code == 404
    assert client.get("/compliance/dashboard", headers=auditor).json()["records"] == []
    assert client.get("/trucks/", headers=auditor).json() == []
    assert client.get(f"/compliance/documents/vehicle/{document_id}/file", headers=auditor).status_code == 404
    assert client.get(evidence_path, headers=auditor).status_code == 404
    assert client.get("/compliance/audit/events", headers=auditor).json() == []
    assert client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=auditor,
                      json={"requirements": []}).status_code == 403


def test_read_only_compliance_role_cannot_write_other_fleet_modules(workspace):
    client, db, _, _, users, truck, _ = workspace
    owner = headers(users["owner"])
    assert client.put(f"/compliance-access/users/{users['executive'].id}", headers=owner, json={
        "compliance_role": "executive", "depot_ids": [],
    }).status_code == 200
    response = client.patch(f"/trucks/{truck.id}", headers=headers(users["executive"]), json={"make": "Changed"})
    assert response.status_code == 403
    db.refresh(truck)
    assert truck.make == "Test"


def test_read_only_roles_cannot_mutate_fleet_modules_or_trigger_side_effects(workspace):
    client, db, company, _, users, truck, driver = workspace
    owner_headers = headers(users["owner"])
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    truck.latitude = 1.0
    truck.longitude = 1.0
    truck.last_telemetry_at = now
    driver.assigned_truck_id = truck.id
    trip = Trip(
        company_id=company.id,
        truck_id=truck.id,
        driver_id=driver.id,
        origin="Harare",
        destination="Bulawayo",
        scheduled_departure=now + timedelta(days=1),
    )
    ifta = IFTARecord(
        company_id=company.id,
        truck_id=truck.id,
        period_start=date.today(),
        period_end=date.today(),
        jurisdiction="ZW-TEST",
        miles_driven=10,
        gallons_purchased=1,
        tax_rate_per_gallon=0,
    )
    service = MaintenanceService(
        company_id=company.id,
        truck_id=truck.id,
        service_date=now,
        service_type="Oil service",
        cost=100,
    )
    schedule = MaintenanceSchedule(
        company_id=company.id,
        truck_id=truck.id,
        service_type="Inspection",
        interval_days=30,
        last_service_date=now - timedelta(days=60),
        next_due_date=now - timedelta(days=30),
    )
    route = FleetRoute(
        company_id=company.id,
        reference="ROUTE-READONLY",
        origin="Harare",
        destination="Bulawayo",
        truck_id=truck.id,
        driver_id=driver.id,
        scheduled_departure=now + timedelta(days=1),
    )
    geofence = Geofence(
        company_id=company.id,
        name="Test yard",
        center_latitude=0,
        center_longitude=0,
        radius_meters=1,
    )
    db.add_all([trip, ifta, service, schedule, route, geofence])
    db.commit()
    initial_counts = {
        model.__name__: db.query(model).count()
        for model in (Truck, Driver, Trip, IFTARecord, MaintenanceService, MaintenanceSchedule, FleetRoute, Geofence, Alert)
    }

    users["auditor"].role = UserRole.manager
    auditor_assignment = ComplianceRoleAssignment(
        user_id=users["auditor"].id,
        company_id=company.id,
        role="auditor",
        expires_at=datetime.now(timezone.utc) + timedelta(days=2),
    )
    expired_auditor = User(
        email="expired-auditor-manager@example.com",
        full_name="Expired Auditor Manager",
        hashed_password="unused",
        account_type=AccountType.company,
        company_id=company.id,
        role=UserRole.manager,
        is_active=True,
    )
    db.add_all([auditor_assignment, expired_auditor])
    db.flush()
    db.add(ComplianceRoleAssignment(
        user_id=expired_auditor.id,
        company_id=company.id,
        role="auditor",
        expires_at=datetime.now(timezone.utc) - timedelta(seconds=1),
    ))
    db.commit()
    assert client.put(f"/compliance-access/users/{users['executive'].id}", headers=owner_headers, json={
        "compliance_role": "executive", "depot_ids": [],
    }).status_code == 200

    future = (now + timedelta(days=2)).isoformat()
    writes = [
        ("POST", "/trucks/", {"license_plate": "NEW-TRUCK", "make": "Test", "model": "Truck",
                              "year": 2024, "capacity_tons": 1}),
        ("PATCH", f"/trucks/{truck.id}", {"make": "Changed"}),
        ("DELETE", f"/trucks/{truck.id}", None),
        ("POST", "/drivers/", {"full_name": "New Driver", "email": "new-driver@example.com", "phone": "1",
                               "license_number": "NEW-LICENSE", "license_class": "A",
                               "license_expiry": "2035-01-01"}),
        ("PATCH", f"/drivers/{driver.id}", {"full_name": "Changed Driver"}),
        ("DELETE", f"/drivers/{driver.id}", None),
        ("POST", "/trips/", {"truck_id": truck.id, "driver_id": driver.id, "origin": "Harare",
                             "destination": "Mutare", "scheduled_departure": future}),
        ("PATCH", f"/trips/{trip.id}", {"origin": "Changed"}),
        ("DELETE", f"/trips/{trip.id}", None),
        ("POST", "/ifta/", {"truck_id": truck.id, "period_start": date.today().isoformat(),
                            "period_end": date.today().isoformat(), "jurisdiction": "ZW-TEST",
                            "miles_driven": 10, "gallons_purchased": 1, "tax_rate_per_gallon": 0}),
        ("PATCH", f"/ifta/{ifta.id}", {"jurisdiction": "Changed"}),
        ("DELETE", f"/ifta/{ifta.id}", None),
        ("POST", "/maintenance-services/", {"truck_id": truck.id, "service_date": future,
                                             "service_type": "Oil service", "cost": 25}),
        ("PATCH", f"/maintenance-services/{service.id}", {"service_type": "Changed"}),
        ("DELETE", f"/maintenance-services/{service.id}", None),
        ("POST", "/maintenance-schedules/", {"truck_id": truck.id, "service_type": "Inspection",
                                              "interval_days": 30}),
        ("PATCH", f"/maintenance-schedules/{schedule.id}", {"service_type": "Changed"}),
        ("POST", "/maintenance-schedules/check-due", None),
        ("POST", "/routes/", {"reference": "NEW-ROUTE", "origin": "Harare", "destination": "Mutare",
                              "truck_id": truck.id, "driver_id": driver.id,
                              "scheduled_departure": future}),
        ("PATCH", f"/routes/{route.id}", {"origin": "Changed"}),
        ("DELETE", f"/routes/{route.id}", None),
        ("POST", "/geofences/", {"name": "New yard", "center_latitude": 0,
                                 "center_longitude": 0, "radius_meters": 10}),
        ("PATCH", f"/geofences/{geofence.id}", {"name": "Changed"}),
        ("POST", f"/geofences/evaluate?truck_id={truck.id}", None),
    ]

    read_only_users = (users["executive"], users["auditor"], expired_auditor)
    for read_only_user in read_only_users:
        auth_headers = headers(read_only_user)
        for method, path, payload in writes:
            response = client.request(method, path, headers=auth_headers, json=payload)
            assert response.status_code == 403, f"{method} {path}: {response.status_code} {response.text}"

    db.expire_all()
    assert truck.make == "Test"
    assert driver.full_name == "Driver"
    assert trip.origin == "Harare"
    assert ifta.jurisdiction == "ZW-TEST"
    assert service.service_type == "Oil service"
    assert schedule.service_type == "Inspection"
    assert route.origin == "Harare"
    assert geofence.name == "Test yard"
    assert {
        model.__name__: db.query(model).count()
        for model in (Truck, Driver, Trip, IFTARecord, MaintenanceService, MaintenanceSchedule, FleetRoute, Geofence, Alert)
    } == initial_counts


def test_requirements_templates_and_document_review(workspace, tmp_path, monkeypatch):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, db, company, _, users, truck, driver = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    depot_a = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    depot_b = client.post("/compliance-access/depots", headers=owner, json={"name": "South"}).json()["id"]
    for role, depot in (("user", depot_a), ("supervisor", depot_b), ("manager", depot_a)):
        access = {"compliance_role": "supervisor" if role == "supervisor" else None, "depot_ids": [depot]}
        assert client.put(f"/compliance-access/users/{users[role].id}", headers=owner, json=access).status_code == 200
    assert client.put(f"/compliance-access/vehicle/{truck.id}/depots", headers=owner,
                      json={"depot_ids": [depot_a]}).status_code == 200
    assert client.put(f"/compliance-access/driver/{driver.id}/depots", headers=owner,
                      json={"depot_ids": [depot_a, depot_b]}).status_code == 200

    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    assert dashboard["summary"]["total_vehicles"] == 1
    assert dashboard["summary"]["compliant_vehicles"] == 0
    assert {record["status"] for record in dashboard["records"]} == {"not_configured"}

    template = {"name": "Fleet docs", "kind": "vehicle", "requirements": [
        {"doc_type": "Registration", "warning_days": 15, "expiry_required": True},
    ]}
    created = client.post("/compliance/templates", headers=owner, json=template)
    assert created.status_code == 201, created.text
    template_id = created.json()["id"]
    assert client.post(f"/compliance/templates/{template_id}/apply", headers=owner,
                       json={"record_ids": [truck.id]}).status_code == 200
    assert client.post(f"/compliance/templates/{template_id}/apply", headers=headers(users["user"]),
                       json={"record_ids": [truck.id]}).status_code == 403
    assert client.post(f"/compliance/templates/{template_id}/apply", headers=headers(users["other"]),
                       json={"record_ids": [truck.id]}).status_code == 404
    assert client.put(f"/compliance/requirements/driver/{driver.id}", headers=owner, json={
        "requirements": [{"doc_type": "license", "warning_days": 30, "expiry_required": True}]
    }).status_code == 200
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    assert dashboard["summary"]["missing"] == 2
    assert client.get("/compliance/dashboard", headers=headers(users["supervisor"])).json()["summary"]["total_vehicles"] == 0

    upload = client.post(f"/compliance/documents/vehicle/{truck.id}", headers=headers(users["user"]),
                         data={"doc_type": "registration", "expiry_date": (date.today() + timedelta(days=10)).isoformat()},
                         files={"file": ("registration.pdf", b"%PDF-1.4 example", "application/pdf")})
    assert upload.status_code == 201, upload.text
    document_id = upload.json()["id"]
    assert upload.json()["verification_status"] == "pending"
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    assert dashboard["summary"]["awaiting_verification"] == 1
    assert dashboard["summary"]["expiring_soon"] == 1
    assert next(row for row in dashboard["documents"] if row["document_id"] == document_id and row["kind"] == "vehicle")["expiry_status"] == "expiring_soon"
    assert dashboard["summary"]["compliant_vehicles"] == 0
    review_url = f"/compliance/documents/vehicle/{document_id}/review"
    assert client.post(review_url, headers=headers(users["user"]), json={"status": "verified"}).status_code == 403
    assert client.post(review_url, headers=headers(users["supervisor"]), json={"status": "verified"}).status_code == 404
    assert client.post(review_url, headers=headers(users["other"]), json={"status": "verified"}).status_code == 404
    assert client.post(review_url, headers=headers(users["manager"]), json={"status": "verified"}).status_code == 200
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    assert dashboard["summary"]["compliant_vehicles"] == 1
    assert dashboard["summary"]["expiring_soon"] == 1

    update = client.patch(f"/compliance/documents/vehicle/{document_id}", headers=owner,
                          json={"expiry_date": (date.today() - timedelta(days=1)).isoformat()})
    assert update.status_code == 200
    assert update.json()["verification_status"] == "pending"
    assert client.get("/compliance/dashboard", headers=owner).json()["summary"]["expired"] == 1
    replacement = client.post(f"/compliance/documents/vehicle/{truck.id}", headers=owner,
                              data={"doc_type": "registration"},
                              files={"file": ("new.pdf", b"%PDF-1.4 new", "application/pdf")})
    assert replacement.status_code == 201
    assert replacement.json()["verification_status"] == "pending"

    driver_upload = client.post(f"/drivers/{driver.id}/documents", headers=headers(users["user"]),
                                data={"doc_type": "license", "expiry_date": "2030-01-01"},
                                files={"file": ("license.pdf", b"%PDF-1.4 driver", "application/pdf")})
    assert driver_upload.status_code == 201, driver_upload.text
    assert driver_upload.json()["verification_status"] == "pending"
    driver_document_id = driver_upload.json()["id"]
    driver_review = f"/compliance/documents/driver/{driver_document_id}/review"
    assert client.post(driver_review, headers=headers(users["supervisor"]),
                       json={"status": "rejected", "note": "Unreadable"}).status_code == 200
    listed = client.get(f"/drivers/{driver.id}/documents", headers=owner)
    assert listed.json()[0]["verification_status"] == "rejected"
    assert client.get(f"/drivers/{driver.id}/documents/{driver_document_id}/file", headers=headers(users["other"])).status_code == 404
    assert client.get(f"/drivers/{driver.id}/documents/{driver_document_id}/file", headers=headers(users["supervisor"])).status_code == 200
    assert client.get(f"/uploads/{driver_upload.json()['stored_filename']}", headers=headers(users["other"])).status_code == 404

    access = DriverAccess(driver_id=driver.id, username="driver.one", hashed_password="unused", token_nonce="nonce")
    db.add(access)
    db.commit()
    driver_token = {"Authorization": f"Bearer {create_access_token(f'driver:{driver.id}:nonce')}"}
    driver_dashboard = client.get("/driver-portal/dashboard", headers=driver_token)
    assert driver_dashboard.status_code == 200
    assert driver_dashboard.json()["documents"][0]["verification_status"] == "rejected"
    assert driver_dashboard.json()["documents"][0]["review_note"] == "Unreadable"
    requirements = client.get("/driver-portal/document-requirements", headers=driver_token)
    assert requirements.status_code == 200
    assert [item["doc_type"] for item in requirements.json()] == ["license"]
    driver_replacement = client.post("/driver-portal/documents", headers=driver_token, data={"doc_type": "license"},
                                     files={"file": ("new.pdf", b"%PDF-1.4 new", "application/pdf")})
    assert driver_replacement.status_code == 201, driver_replacement.text
    assert driver_replacement.json()["verification_status"] == "pending"
    assert client.post(driver_review, headers=driver_token, json={"status": "verified"}).status_code == 401


def test_expiry_boundaries_and_verification():
    today = date(2026, 12, 23)
    requirement = SimpleNamespace(expiry_required=True, warning_days=10)
    assert document_state(None, requirement, None, today) == "missing"
    assert document_state(SimpleNamespace(expiry_date=None), requirement, "verified", today) == "missing_expiry"
    assert document_state(SimpleNamespace(expiry_date=today - timedelta(days=1)), requirement, "verified", today) == "expired"
    assert document_state(SimpleNamespace(expiry_date=today), requirement, "verified", today) == "expiring_soon"
    assert document_state(SimpleNamespace(expiry_date=today + timedelta(days=10)), requirement, "verified", today) == "expiring_soon"
    assert document_state(SimpleNamespace(expiry_date=today + timedelta(days=11)), requirement, "verified", today) == "compliant"
    assert document_state(SimpleNamespace(expiry_date=today + timedelta(days=11)), requirement, "pending", today) == "pending"
    assert document_state(SimpleNamespace(expiry_date=today + timedelta(days=11)), requirement, "rejected", today) == "rejected"


@pytest.mark.parametrize("kind", ["vehicle", "driver"])
def test_review_requires_reason_and_exposes_review_details(workspace, tmp_path, monkeypatch, kind):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, _, _, _, users, truck, driver = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    record_id = truck.id if kind == "vehicle" else driver.id
    assert client.put(f"/compliance/requirements/{kind}/{record_id}", headers=owner, json={
        "requirements": [{"doc_type": "license", "expiry_required": True}]
    }).status_code == 200
    path = f"/compliance/documents/vehicle/{record_id}" if kind == "vehicle" else f"/drivers/{record_id}/documents"
    upload = client.post(path, headers=owner, data={"doc_type": "license", "expiry_date": "2035-01-01"},
                         files={"file": ("file.pdf", b"%PDF-1.4 example", "application/pdf")})
    assert upload.status_code == 201
    document_id = upload.json()["id"]
    review_url = f"/compliance/documents/{kind}/{document_id}/review"
    for note in (None, "", "   "):
        assert client.post(review_url, headers=owner, json={"status": "rejected", "note": note}).status_code == 422
    response = client.post(review_url, headers=owner, json={"status": "rejected", "note": "  Unreadable  "})
    assert response.status_code == 200
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    row = next(item for item in dashboard["documents"] if item["kind"] == kind and item["document_id"] == document_id)
    assert row["verification_status"] == "rejected"
    assert row["review_note"] == "Unreadable"
    assert row["reviewed_by_user_id"] == users["owner"].id
    assert row["reviewed_at"] is not None
    assert client.post(review_url, headers=owner, json={"status": "verified"}).status_code == 200
    row = next(item for item in client.get("/compliance/dashboard", headers=owner).json()["documents"]
               if item["kind"] == kind and item["document_id"] == document_id)
    assert row["reviewed_by_user_id"] == users["owner"].id
    assert row["reviewed_at"] is not None
    assert row["review_note"] is None
    replacement = client.post(path, headers=owner, data={"doc_type": "license", "expiry_date": "2035-01-01"},
                              files={"file": ("new.pdf", b"%PDF-1.4 replacement", "application/pdf")})
    assert replacement.status_code == 201
    row = next(item for item in client.get("/compliance/dashboard", headers=owner).json()["documents"]
               if item["kind"] == kind and item["record_id"] == record_id)
    assert row["verification_status"] == "pending"
    assert row["reviewed_by_user_id"] is None
    assert row["reviewed_at"] is None
    assert row["review_note"] is None


def test_existing_driver_document_awaits_review_and_expired_verification_is_not_compliant(workspace):
    from app.models.driver_document import DriverDocument

    client, db, company, _, users, _, driver = workspace
    owner = headers(users["owner"])
    document = DriverDocument(driver_id=driver.id, company_id=company.id, doc_type="license",
                              original_filename="old.pdf", stored_filename="old.pdf",
                              file_url="/uploads/old.pdf", content_type="application/pdf",
                              expiry_date=date.today() - timedelta(days=1))
    db.add(document)
    db.commit()
    assert client.put(f"/compliance/requirements/driver/{driver.id}", headers=owner, json={
        "requirements": [{"doc_type": "license", "expiry_required": True}]
    }).status_code == 200
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    row = next(item for item in dashboard["documents"] if item["kind"] == "driver")
    assert row["verification_status"] == "pending"
    assert row["status"] == "expired"
    assert client.post(f"/compliance/documents/driver/{document.id}/review", headers=owner,
                       json={"status": "verified"}).status_code == 200
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    assert next(item for item in dashboard["records"] if item["kind"] == "driver")["status"] == "attention"
    assert next(item for item in dashboard["records"] if item["kind"] == "vehicle")["status"] == "not_configured"
    row = next(item for item in dashboard["documents"] if item["kind"] == "driver")
    assert row["verification_status"] == "verified"
    assert row["status"] == "expired"


def test_review_api_permissions_for_every_role(workspace, tmp_path, monkeypatch):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, _, _, _, users, truck, _ = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    north = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    south = client.post("/compliance-access/depots", headers=owner, json={"name": "South"}).json()["id"]
    for role, extra, depot in (("user", None, north), ("supervisor", "supervisor", north),
                               ("officer", "officer", south), ("manager", "supervisor", south)):
        assert client.put(f"/compliance-access/users/{users[role].id}", headers=owner,
                          json={"compliance_role": extra, "depot_ids": [depot]}).status_code == 200
    assert client.put(f"/compliance-access/vehicle/{truck.id}/depots", headers=owner,
                      json={"depot_ids": [north]}).status_code == 200
    requirement = {"requirements": [{"doc_type": "registration", "warning_days": 30}]}
    assert client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=owner, json=requirement).status_code == 200
    assert client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=headers(users["manager"]),
                      json=requirement).status_code == 403
    upload = client.post(f"/compliance/documents/vehicle/{truck.id}", headers=owner,
                         data={"doc_type": "registration", "expiry_date": "2031-01-01"},
                         files={"file": ("file.pdf", b"%PDF-1.4 example", "application/pdf")})
    assert upload.status_code == 201
    document_id = upload.json()["id"]
    url = f"/compliance/documents/vehicle/{document_id}/review"
    for role in ("owner", "admin", "supervisor"):
        response = client.post(url, headers=headers(users[role]), json={"status": "verified"})
        assert response.status_code == 200, (role, response.text)
    for role in ("manager", "officer"):
        assert client.post(url, headers=headers(users[role]), json={"status": "verified"}).status_code == 403
        row = next(item for item in client.get("/compliance/dashboard", headers=headers(users[role])).json()["documents"]
                   if item["kind"] == "vehicle" and item["document_id"] == document_id)
        assert row["can_review"] is False
        assert client.put(f"/compliance-access/users/{users[role].id}", headers=owner,
                          json={"compliance_role": "officer" if role == "officer" else None,
                                "depot_ids": [north]}).status_code == 200
        assert client.post(url, headers=headers(users[role]), json={"status": "verified"}).status_code == 200
        row = next(item for item in client.get("/compliance/dashboard", headers=headers(users[role])).json()["documents"]
                   if item["kind"] == "vehicle" and item["document_id"] == document_id)
        assert row["can_review"] is True
    assert client.patch(f"/compliance-access/depots/{north}", headers=owner, json={"is_active": False}).status_code == 200
    assert client.post(url, headers=headers(users["manager"]), json={"status": "verified"}).status_code == 403
    assert client.patch(f"/compliance-access/depots/{north}", headers=owner, json={"is_active": True}).status_code == 200
    assert client.post(url, headers=headers(users["user"]), json={"status": "verified"}).status_code == 403
    assert client.patch(f"/compliance/documents/vehicle/{document_id}", headers=headers(users["user"]),
                        json={"expiry_date": "2032-01-01"}).status_code == 403
    assert client.post(url, headers=headers(users["other"]), json={"status": "verified"}).status_code == 404
    assert client.put(f"/compliance-access/users/{users['supervisor'].id}", headers=owner,
                      json={"compliance_role": "supervisor", "depot_ids": [south]}).status_code == 200
    assert client.post(url, headers=headers(users["supervisor"]), json={"status": "verified"}).status_code == 404
    assert client.get("/compliance/dashboard", headers=headers(users["supervisor"])).json()["summary"]["total_vehicles"] == 0


def test_legacy_duplicate_driver_documents_use_latest_upload(workspace):
    from datetime import datetime
    from app.models.compliance_document import DriverDocumentReview
    from app.models.driver_document import DriverDocument

    client, db, company, _, users, _, driver = workspace
    older = DriverDocument(driver_id=driver.id, company_id=company.id, doc_type="license",
                           original_filename="old.pdf", stored_filename="old.pdf",
                           file_url="/uploads/old.pdf", content_type="application/pdf",
                           uploaded_at=datetime(2020, 1, 1), expiry_date=date(2099, 1, 1))
    newer = DriverDocument(driver_id=driver.id, company_id=company.id, doc_type="license",
                           original_filename="new.pdf", stored_filename="new.pdf",
                           file_url="/uploads/new.pdf", content_type="application/pdf",
                           uploaded_at=datetime(2021, 1, 1), expiry_date=date(2099, 1, 1))
    db.add_all([newer, older])
    db.flush()
    db.add(DriverDocumentReview(document_id=older.id, verification_status="verified"))
    db.commit()
    owner = headers(users["owner"])
    assert client.put(f"/compliance/requirements/driver/{driver.id}", headers=owner,
                      json={"requirements": [{"doc_type": "license"}]}).status_code == 200
    dashboard = client.get("/compliance/dashboard", headers=owner).json()
    row = next(item for item in dashboard["documents"] if item["kind"] == "driver")
    assert row["document_id"] == newer.id
    assert row["verification_status"] == "pending"
    assert next(item for item in dashboard["records"] if item["kind"] == "driver")["status"] == "attention"
    assert next(item for item in dashboard["records"] if item["kind"] == "vehicle")["status"] == "not_configured"


@pytest.mark.parametrize("kind", ["vehicle", "driver"])
def test_stale_review_and_review_history_after_replacement(workspace, tmp_path, monkeypatch, kind):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, _, _, _, users, truck, driver = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    record_id = truck.id if kind == "vehicle" else driver.id
    assert client.put(f"/compliance/requirements/{kind}/{record_id}", headers=owner,
                      json={"requirements": [{"doc_type": "license"}]}).status_code == 200
    path = f"/compliance/documents/vehicle/{record_id}" if kind == "vehicle" else f"/drivers/{record_id}/documents"

    def upload(contents):
        response = client.post(path, headers=owner, data={"doc_type": "license", "expiry_date": "2099-01-01"},
                               files={"file": ("file.pdf", contents, "application/pdf")})
        assert response.status_code == 201
        return response.json()["id"]

    first_id = upload(b"%PDF-1.4 first")
    row = next(item for item in client.get("/compliance/dashboard", headers=owner).json()["documents"]
               if item["kind"] == kind and item["record_id"] == record_id)
    url = f"/compliance/documents/{kind}/{first_id}/review"
    original_revision = row["revision"]
    assert client.post(url, headers=owner, json={"status": "rejected", "note": "Unreadable",
                                               "revision": original_revision}).status_code == 200
    assert client.post(url, headers=owner, json={"status": "verified",
                                               "revision": original_revision}).status_code == 409
    second_id = upload(b"%PDF-1.4 replacement")
    stale = client.post(f"/compliance/documents/{kind}/{second_id}/review", headers=owner,
                        json={"status": "verified", "revision": original_revision})
    assert stale.status_code == 409
    row = next(item for item in client.get("/compliance/dashboard", headers=owner).json()["documents"]
               if item["kind"] == kind and item["record_id"] == record_id)
    assert row["verification_status"] == "pending"
    assert client.post(f"/compliance/documents/{kind}/{second_id}/review", headers=owner,
                       json={"status": "verified", "revision": row["revision"]}).status_code == 200
    history_url = f"/compliance/documents/{kind}/{record_id}/history"
    history = client.get(history_url, headers=owner).json()
    assert [entry["verification_status"] for entry in history] == ["verified", "rejected"]
    assert history[1]["review_note"] == "Unreadable"
    assert all(entry["reviewed_by_user_id"] == users["owner"].id for entry in history)
    assert client.get(history_url, headers=headers(users["other"])).status_code == 404


@pytest.mark.parametrize("kind", ["vehicle", "driver"])
def test_scoped_reviewer_cannot_review_other_depot(workspace, tmp_path, monkeypatch, kind):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, _, _, _, users, truck, driver = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    north = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    south = client.post("/compliance-access/depots", headers=owner, json={"name": "South"}).json()["id"]
    record_id = truck.id if kind == "vehicle" else driver.id
    assert client.put(f"/compliance-access/{kind}/{record_id}/depots", headers=owner,
                      json={"depot_ids": [north]}).status_code == 200
    assert client.put(f"/compliance-access/users/{users['officer'].id}", headers=owner,
                      json={"compliance_role": "officer", "depot_ids": [south]}).status_code == 200
    assert client.put(f"/compliance/requirements/{kind}/{record_id}", headers=owner,
                      json={"requirements": [{"doc_type": "license"}]}).status_code == 200
    path = f"/compliance/documents/vehicle/{record_id}" if kind == "vehicle" else f"/drivers/{record_id}/documents"
    upload = client.post(path, headers=owner, data={"doc_type": "license", "expiry_date": "2099-01-01"},
                         files={"file": ("file.pdf", b"%PDF-1.4 example", "application/pdf")})
    assert upload.status_code == 201
    url = f"/compliance/documents/{kind}/{upload.json()['id']}/review"
    assert client.post(url, headers=headers(users["officer"]), json={"status": "verified"}).status_code == 403
    assert client.put(f"/compliance-access/users/{users['officer'].id}", headers=owner,
                      json={"compliance_role": "officer", "depot_ids": [north]}).status_code == 200
    assert client.post(url, headers=headers(users["officer"]), json={"status": "verified"}).status_code == 200


def test_deletion_cannot_bypass_compliance_permissions(workspace, tmp_path, monkeypatch):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, db, _, _, users, truck, driver = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    depot = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    assert client.put(f"/compliance-access/users/{users['user'].id}", headers=owner,
                      json={"compliance_role": None, "depot_ids": [depot]}).status_code == 200
    assert client.put(f"/compliance-access/vehicle/{truck.id}/depots", headers=owner,
                      json={"depot_ids": [depot]}).status_code == 200
    assert client.put(f"/compliance-access/driver/{driver.id}/depots", headers=owner,
                      json={"depot_ids": [depot]}).status_code == 200
    assert client.put(f"/compliance/requirements/vehicle/{truck.id}", headers=owner, json={
        "requirements": [{"doc_type": "registration", "warning_days": 30, "expiry_required": True}]
    }).status_code == 200
    uploaded = client.post(f"/compliance/documents/vehicle/{truck.id}", headers=owner, data={"doc_type": "registration"},
                           files={"file": ("file.pdf", b"%PDF-1.4 example", "application/pdf")})
    assert uploaded.status_code == 201
    assert client.delete(f"/trucks/{truck.id}", headers=headers(users["user"])).status_code == 403
    assert client.delete(f"/drivers/{driver.id}", headers=headers(users["user"])).status_code == 403
    assert client.delete(f"/trucks/{truck.id}", headers=owner).status_code == 204
    assert len(list(tmp_path.iterdir())) == 1
    from app.models.compliance_access import VehicleDepot
    from app.models.compliance_document import ComplianceRequirement, VehicleDocument
    assert db.get(VehicleDepot, truck.id) is None
    assert db.query(VehicleDocument).filter_by(truck_id=truck.id).count() == 0
    assert db.query(ComplianceRequirement).filter_by(truck_id=truck.id).count() == 0


@pytest.mark.parametrize("kind", ["vehicle", "driver"])
def test_audit_evidence_uses_event_depot_and_retains_versions(workspace, tmp_path, monkeypatch, kind):
    import app.routers.compliance_documents as documents_router
    import app.routers.drivers as drivers_router

    client, _, _, _, users, truck, driver = workspace
    monkeypatch.setattr(documents_router, "UPLOADS_DIR", tmp_path)
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    north = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    south = client.post("/compliance-access/depots", headers=owner, json={"name": "South"}).json()["id"]
    for role, depot in (("user", north), ("supervisor", south)):
        assert client.put(f"/compliance-access/users/{users[role].id}", headers=owner, json={
            "compliance_role": "supervisor" if role == "supervisor" else None, "depot_ids": [depot],
        }).status_code == 200
    record_id = truck.id if kind == "vehicle" else driver.id
    depot_path = f"/compliance-access/{kind}/{record_id}/depots"
    assert client.put(depot_path, headers=owner, json={"depot_ids": [north]}).status_code == 200
    req_path = f"/compliance/requirements/{kind}/{record_id}"
    assert client.put(req_path, headers=owner, json={"requirements": [{"doc_type": "license"}]}).status_code == 200
    path = f"/compliance/documents/vehicle/{record_id}" if kind == "vehicle" else f"/drivers/{record_id}/documents"

    def upload(content, token):
        response = client.post(path, headers=token, data={"doc_type": "license", "expiry_date": "2099-01-01"},
                               files={"file": ("file.pdf", content, "application/pdf")})
        assert response.status_code == 201
        return response.json()["id"]

    document_id = upload(b"%PDF-1.4 north", headers(users["user"]))
    review_url = f"/compliance/documents/{kind}/{document_id}/review"
    assert client.post(review_url, headers=owner, json={"status": "rejected", "note": "Unreadable"}).status_code == 200
    assert client.put(depot_path, headers=owner, json={"depot_ids": [south]}).status_code == 200
    upload(b"%PDF-1.4 south", headers(users["supervisor"]))

    north_events = client.get("/compliance/audit/events", headers=headers(users["user"])).json()
    south_events = client.get("/compliance/audit/events", headers=headers(users["supervisor"])).json()
    first = next(event for event in north_events if event["action"] == "uploaded")
    rejection = next(event for event in north_events if event["action"] == "rejected")
    second = next(event for event in south_events if event["action"] == "replaced")
    assert first["actor_id"] == users["user"].id
    assert rejection["reason"] == "Unreadable"
    assert first["depots"] == [{"id": north, "name": "North"}]
    assert second["depots"] == [{"id": south, "name": "South"}]
    assert first["id"] not in [event["id"] for event in south_events]
    assert second["id"] not in [event["id"] for event in north_events]
    old_url = f"/compliance/audit/events/{first['id']}/file"
    new_url = f"/compliance/audit/events/{second['id']}/file"
    assert client.get(old_url, headers=headers(users["user"])).content == b"%PDF-1.4 north"
    assert client.get(old_url, headers=headers(users["supervisor"])).status_code == 404
    assert client.get(new_url, headers=headers(users["user"])).status_code == 404
    assert client.get(old_url, headers=headers(users["other"])).status_code == 404
    assert client.get(new_url, headers=headers(users["supervisor"])).content == b"%PDF-1.4 south"
    assert client.get("/compliance/audit/events", headers=headers(users["user"]),
                      params={"depot_id": south}).json() == []
    assert client.get("/compliance/audit/events", headers=owner, params={
        f"{kind}_id": record_id, "q": "Unreadable", "from_date": date.today().isoformat(),
        "to_date": date.today().isoformat(),
    }).json()[0]["id"] == rejection["id"]
    assert client.get("/compliance/audit/events", headers=owner, params={
        "from_date": (date.today() + timedelta(days=1)).isoformat(),
    }).json() == []
    correction_url = f"/compliance/audit/events/{first['id']}/corrections"
    assert client.post(correction_url, headers=headers(users["supervisor"]),
                       json={"reason": "Correction", "correction": "Updated"}).status_code == 404
    assert client.post(correction_url, headers=headers(users["user"]),
                       json={"reason": "Correction", "correction": "Updated"}).status_code == 403
    assert client.post(correction_url, headers=owner,
                       json={"reason": "Correction", "correction": "Updated"}).status_code == 201
    event_url = f"/compliance/audit/events/{first['id']}"
    assert client.patch(event_url, headers=owner, json={"reason": "Tamper"}).status_code in (404, 405)
    assert client.delete(event_url, headers=owner).status_code in (404, 405)
    updated = client.get("/compliance/audit/events", headers=owner).json()
    correction = next(event for event in updated if event["action"] == "correction")
    assert correction["details"]["corrects_event_id"] == first["id"]
    assert client.get("/compliance/audit/events", headers=owner,
                      params={"q": "Updated"}).json()[0]["id"] == correction["id"]
    assert next(event for event in updated if event["id"] == first["id"]) == first
    record_path = f"/trucks/{record_id}" if kind == "vehicle" else f"/drivers/{record_id}"
    assert client.delete(record_path, headers=owner).status_code == 204
    assert client.get(old_url, headers=owner).content == b"%PDF-1.4 north"
    assert client.patch(f"/compliance-access/depots/{south}", headers=owner,
                        json={"is_active": False}).status_code == 200
    assert client.get(new_url, headers=headers(users["supervisor"])).status_code == 404


def test_driver_portal_upload_audits_driver_actor(workspace, tmp_path, monkeypatch):
    import app.routers.drivers as drivers_router

    client, db, _, _, users, _, driver = workspace
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    owner = headers(users["owner"])
    depot = client.post("/compliance-access/depots", headers=owner, json={"name": "North"}).json()["id"]
    assert client.put(f"/compliance-access/driver/{driver.id}/depots", headers=owner,
                      json={"depot_ids": [depot]}).status_code == 200
    db.add(DriverAccess(driver_id=driver.id, username="portal-audit", hashed_password="unused", token_nonce="nonce"))
    db.commit()
    token = {"Authorization": f"Bearer {create_access_token(f'driver:{driver.id}:nonce')}"}
    response = client.post("/driver-portal/documents", headers=token, data={"doc_type": "license"},
                           files={"file": ("file.pdf", b"%PDF-1.4 portal", "application/pdf")})
    assert response.status_code == 201
    event = next(item for item in client.get("/compliance/audit/events", headers=owner).json()
                 if item["action"] == "uploaded")
    assert event["actor_type"] == "driver" and event["actor_id"] == driver.id
    assert event["depots"] == [{"id": depot, "name": "North"}]


def test_requirement_changes_and_template_are_audited(workspace):
    client, _, _, _, users, truck, _ = workspace
    owner = headers(users["owner"])
    requirement_url = f"/compliance/requirements/vehicle/{truck.id}"
    first = {"requirements": [{"doc_type": "registration", "warning_days": 10}]}
    assert client.put(requirement_url, headers=owner, json=first).status_code == 200
    assert client.put(requirement_url, headers=owner, json=first).status_code == 200
    template = client.post("/compliance/templates", headers=owner, json={
        "name": "Other", "kind": "vehicle", "requirements": [{"doc_type": "insurance", "warning_days": 20}],
    })
    template_id = template.json()["id"]
    assert client.post(f"/compliance/templates/{template_id}/apply", headers=owner,
                       json={"record_ids": [truck.id]}).status_code == 200
    events = client.get("/compliance/audit/events", headers=owner,
                        params={"vehicle_id": truck.id}).json()
    changes = [event for event in events if event["action"] == "requirements_changed"]
    assert len(changes) == 2
    assert changes[0]["details"]["before"][0]["doc_type"] == "registration"
    assert changes[0]["details"]["after"][0]["doc_type"] == "insurance"
    assert changes[0]["details"]["template_id"] == template_id
    assert changes[1]["details"]["before"] == []


def test_audit_migration_is_idempotent():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0019_compliance_audit.py"
    spec = importlib.util.spec_from_file_location("migration_0019", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        with Operations.context(MigrationContext.configure(conn)):
            module.upgrade()
            module.upgrade()
        names = set(inspect(conn).get_table_names())
        assert {"compliance_audit_events", "compliance_audit_depots"} <= names
    engine.dispose()


def test_read_only_role_expiration_migration_is_idempotent():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0020_readonly_compliance_roles.py"
    spec = importlib.util.spec_from_file_location("migration_0020", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE compliance_role_assignments (user_id INTEGER PRIMARY KEY, company_id INTEGER, role VARCHAR(30))"
        )
        with Operations.context(MigrationContext.configure(conn)):
            module.upgrade()
            module.upgrade()
        assert "expires_at" in {column["name"] for column in inspect(conn).get_columns("compliance_role_assignments")}
        with Operations.context(MigrationContext.configure(conn)):
            module.downgrade()
        assert "expires_at" not in {column["name"] for column in inspect(conn).get_columns("compliance_role_assignments")}
    engine.dispose()


def test_compliance_migrations_support_existing_sqlite():
    engine = create_engine("sqlite://")
    root = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    modules = []
    for name in ("0016_compliance_access", "0017_compliance_documents"):
        spec = importlib.util.spec_from_file_location(name, root / f"{name}.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        modules.append(module)
    with engine.begin() as connection:
        for table in ("companies", "users", "drivers", "trucks", "driver_documents"):
            connection.exec_driver_sql(f"CREATE TABLE {table} (id INTEGER PRIMARY KEY)")
        with Operations.context(MigrationContext.configure(connection)):
            for module in modules:
                module.upgrade()
                module.upgrade()
            assert connection.exec_driver_sql(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE 'compliance_%'"
            ).scalar_one() == 10
            for module in reversed(modules):
                module.downgrade()


def test_review_history_migration_backfills_once(workspace):
    from datetime import datetime
    from app.models.compliance_document import DocumentReviewHistory, DriverDocumentReview

    _, db, company, _, users, truck, driver = workspace
    document = DriverDocument(driver_id=driver.id, company_id=company.id, doc_type="license",
                              original_filename="old.pdf", stored_filename="migration.pdf",
                              file_url="/uploads/migration.pdf", content_type="application/pdf")
    vehicle_document = VehicleDocument(truck_id=truck.id, doc_type="license", original_filename="car.pdf",
                                       stored_filename="car.pdf", verification_status="verified",
                                       reviewed_by_user_id=users["owner"].id, reviewed_at=datetime(2024, 1, 1))
    db.add_all([document, vehicle_document])
    db.flush()
    db.add(DriverDocumentReview(document_id=document.id, verification_status="rejected", review_note="Invalid",
                                reviewed_by_user_id=users["owner"].id, reviewed_at=datetime(2024, 1, 2)))
    db.commit()
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0018_document_review_history.py"
    spec = importlib.util.spec_from_file_location("migration_0018", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    with Operations.context(MigrationContext.configure(db.connection())):
        module.upgrade()
        module.upgrade()
    entries = db.query(DocumentReviewHistory).all()
    assert sorted((item.kind, item.verification_status) for item in entries) == [
        ("driver", "rejected"), ("vehicle", "verified")
    ]


def test_review_history_migration_upgrades_legacy_tables():
    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0018_document_review_history.py"
    spec = importlib.util.spec_from_file_location("migration_0018_legacy", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.exec_driver_sql("""CREATE TABLE driver_documents
            (id INTEGER PRIMARY KEY, driver_id INTEGER, doc_type VARCHAR)""")
        conn.exec_driver_sql("""CREATE TABLE compliance_vehicle_documents
            (id INTEGER PRIMARY KEY, truck_id INTEGER, doc_type VARCHAR, verification_status VARCHAR,
             review_note VARCHAR, reviewed_by_user_id INTEGER, reviewed_at DATETIME)""")
        conn.exec_driver_sql("""CREATE TABLE compliance_driver_document_reviews
            (document_id INTEGER PRIMARY KEY, verification_status VARCHAR, review_note VARCHAR,
             reviewed_by_user_id INTEGER, reviewed_at DATETIME)""")
        conn.exec_driver_sql("INSERT INTO driver_documents VALUES (1, 5, 'license')")
        conn.exec_driver_sql("INSERT INTO compliance_driver_document_reviews VALUES (1, 'rejected', 'Bad', 2, '2024-01-01')")
        with Operations.context(MigrationContext.configure(conn)):
            module.upgrade()
            module.upgrade()
        assert conn.exec_driver_sql("SELECT revision FROM driver_documents").scalar_one() == "initial"
        assert conn.exec_driver_sql("SELECT kind, record_id, review_note FROM compliance_document_review_history").one() == (
            "driver", 5, "Bad"
        )
    engine.dispose()


def test_reports_totals_dates_and_export_scope(workspace):
    import csv
    import io
    from datetime import datetime, time

    from app.models.alert import Alert, AlertSeverity, AlertStatus
    from app.models.compliance_access import Depot, DriverDepot, UserDepot, VehicleDepot
    from app.models.compliance_document import (
        ComplianceAuditDepot, ComplianceAuditEvent, ComplianceRequirement, DriverDocumentReview,
    )
    from app.models.maintenance import MaintenanceService
    from app.models.maintenance_schedule import MaintenanceSchedule

    client, db, company, other_company, users, truck, driver = workspace
    north = Depot(company_id=company.id, name="North")
    south = Depot(company_id=company.id, name="South")
    foreign = Depot(company_id=other_company.id, name="Foreign")
    truck.license_plate = "=ONE"
    driver.assigned_truck_id = truck.id
    south_truck = Truck(company_id=company.id, license_plate="SOUTH", make="T", model="T", year=2020, capacity_tons=1)
    south_driver = Driver(company_id=company.id, full_name="South driver", email="south@example.com", phone="1",
                          license_number="LS", license_class=LicenseClass.A, license_expiry=date(2030, 1, 1))
    db.add_all([north, south, foreign, south_truck, south_driver])
    db.flush()
    db.add_all([
        VehicleDepot(truck_id=truck.id, depot_id=north.id), VehicleDepot(truck_id=south_truck.id, depot_id=south.id),
        DriverDepot(driver_id=driver.id, depot_id=north.id), DriverDepot(driver_id=driver.id, depot_id=south.id),
        DriverDepot(driver_id=south_driver.id, depot_id=south.id),
        UserDepot(user_id=users["manager"].id, depot_id=north.id),
        ComplianceRequirement(truck_id=truck.id, doc_type="registration"),
        ComplianceRequirement(driver_id=driver.id, doc_type="license"),
        ComplianceRequirement(driver_id=driver.id, doc_type="medical"),
    ])
    expiry = date.today() + timedelta(days=100)
    document = DriverDocument(driver_id=driver.id, company_id=company.id, doc_type="license",
                              original_filename="license.pdf", stored_filename="driver.pdf", file_url="driver.pdf",
                              content_type="application/pdf", expiry_date=expiry)
    db.add_all([
        document,
        VehicleDocument(truck_id=truck.id, doc_type="registration", original_filename="vehicle.pdf",
                        stored_filename="vehicle.pdf", expiry_date=expiry, verification_status="verified"),
    ])
    db.flush()
    db.add(DriverDocumentReview(document_id=document.id, verification_status="rejected", review_note="Unreadable"))
    today = datetime.combine(date.today(), time(12))
    db.add_all([
        MaintenanceService(company_id=company.id, truck_id=truck.id, service_date=today,
                           service_type="Oil", vendor=None, cost=25.5),
        MaintenanceService(company_id=company.id, truck_id=south_truck.id, service_date=today,
                           service_type="Private", cost=200),
        MaintenanceSchedule(company_id=company.id, truck_id=truck.id, service_type="Inspection",
                            next_due_date=today - timedelta(days=1), is_active=True),
        Alert(company_id=company.id, truck_id=truck.id, source="manual", title="North alert",
              message="Test", severity=AlertSeverity.warning, status=AlertStatus.open, created_at=today),
        Alert(company_id=company.id, truck_id=south_truck.id, source="manual", title="South alert",
              message="Private", severity=AlertSeverity.critical, status=AlertStatus.open, created_at=today),
        Alert(company_id=company.id, truck_id=truck.id, driver_id=south_driver.id, source="manual",
              title="Private driver", message="Private", severity=AlertSeverity.warning,
              status=AlertStatus.open, created_at=today),
        DriverDocument(driver_id=driver.id, company_id=other_company.id, doc_type="license",
                       original_filename="foreign.pdf", stored_filename="foreign.pdf", file_url="foreign.pdf",
                       content_type="application/pdf", expiry_date=expiry, uploaded_at=today + timedelta(days=1)),
    ])
    for depot in (north, south):
        event = ComplianceAuditEvent(company_id=company.id, kind="driver", record_id=driver.id,
                                     record_name=driver.full_name, action="uploaded", occurred_at=today)
        db.add(event)
        db.flush()
        db.add(ComplianceAuditDepot(event_id=event.id, depot_id=depot.id, depot_name=depot.name))
    db.commit()
    manager = headers(users["manager"])
    owner = headers(users["owner"])

    response = client.get("/reports/compliance", headers=manager)
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["summary"]["records"] == 3
    assert report["summary"]["by_status"] == {"compliant": 1, "missing": 1, "rejected": 1}
    assert report["summary"]["by_kind"] == {"driver": 2, "vehicle": 1}
    assert {row["depot"] for row in report["records"]} == {"North"}
    assert report["summary"]["audit_events_in_period"] == 1
    assert client.get("/reports/compliance", headers=owner).json()["summary"]["records"] == 5
    assert client.get("/reports/driver-compliance?status=rejected", headers=manager).json()["summary"]["records"] == 1
    assert client.get("/reports/driver-compliance?status=compliant", headers=manager).json()["summary"]["records"] == 0
    assert client.get(f"/reports/compliance?from_date={expiry}&to_date={expiry}", headers=owner).json()["summary"]["records"] == 2
    assert client.get(f"/reports/compliance?from_date={expiry + timedelta(days=1)}", headers=owner).json()["summary"]["records"] == 0
    assert client.get("/reports/compliance?from_date=2026-02-01&to_date=2026-01-01", headers=owner).status_code == 422

    maintenance = client.get("/reports/maintenance", headers=manager).json()
    assert maintenance["summary"]["records"] == 2
    assert maintenance["summary"]["by_status"] == {"completed": 1, "overdue": 1}
    assert maintenance["summary"]["maintenance_cost_raw"] == 25.5
    assert client.get(f"/reports/maintenance?driver_id={driver.id}&status=completed", headers=manager).json()["summary"]["records"] == 1
    assert client.get(f"/reports/maintenance?from_date={date.today()}", headers=manager).json()["summary"]["records"] == 1
    exceptions = client.get("/reports/vehicle-exceptions", headers=manager).json()
    assert [row["detail"] for row in exceptions["records"]] == ["North alert; severity: warning"]
    assert client.get(f"/reports/vehicle-exceptions?driver_id={driver.id}", headers=manager).json()["summary"]["records"] == 1
    vehicle_document = db.query(VehicleDocument).filter_by(truck_id=truck.id).one()
    vehicle_document.expiry_date = date.today() + timedelta(days=5)
    db.commit()
    assert client.get("/reports/vehicle-exceptions", headers=manager).json()["summary"]["records"] == 1
    document.expiry_date = date.today() - timedelta(days=1)
    db.commit()
    assert client.get("/reports/driver-compliance?status=expired", headers=manager).json()["summary"]["records"] == 1

    for url in (
        f"/reports/maintenance?export=true&depot_id={south.id}",
        f"/reports/maintenance?export=true&vehicle_id={south_truck.id}",
        f"/reports/driver-compliance?export=true&depot_id={south.id}&driver_id={driver.id}",
        f"/reports/compliance?export=true&depot_id={foreign.id}",
        f"/reports/compliance?depot_id={south.id}&driver_id={driver.id}",
    ):
        assert client.get(url, headers=manager).status_code == 404
    assert client.get(f"/reports/compliance?export=true&vehicle_id={truck.id}", headers=headers(users["other"])).status_code == 404
    exported = client.get("/reports/maintenance?export=true", headers=manager)
    assert exported.status_code == 200
    table = list(csv.reader(io.StringIO(exported.content.decode("utf-8-sig"))))
    assert any("Summary records" == row[0] and row[1] == "2" for row in table if row)
    assert sum("'=ONE" in row for row in table) == 2
    assert "SOUTH" not in exported.text and "Private" not in exported.text
    north.is_active = False
    db.commit()
    assert client.get("/reports/compliance", headers=manager).json()["summary"]["records"] == 0
    assert client.get(f"/reports/compliance?export=true&depot_id={north.id}", headers=manager).status_code == 404
