import io

from datetime import date, datetime, timedelta

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token, hash_password
from app.database import Base, get_db
from app.main import app
from app.models.alert import Alert, AlertSeverity, AlertStatus
from app.models.company import Company
from app.models.driver import Driver, LicenseClass
from app.models.driver_access import DriverAccess
from app.models.eld_data import EldFaultCode, EldHosClock, EldVehicleStat
from app.models.maintenance import MaintenanceService
from app.models.maintenance_schedule import MaintenanceSchedule
from app.models.truck import Truck
from app.models.trip import Trip, TripStatus
from app.models.user import AccountType, User, UserRole
from app.services import receipt_vision


@pytest.fixture
def portal():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, expire_on_commit=False)()

    def database():
        yield session

    app.dependency_overrides[get_db] = database
    company = Company(name="First")
    other_company = Company(name="Second")
    session.add_all([company, other_company])
    session.flush()
    owner = User(email="owner@example.com", full_name="Owner", hashed_password=hash_password("Owner1234"),
                 account_type=AccountType.company, company_id=company.id, role=UserRole.owner, is_active=True)
    member = User(email="member@example.com", full_name="Member", hashed_password=hash_password("Owner1234"),
                  account_type=AccountType.company, company_id=company.id, role=UserRole.user, is_active=True)
    other = User(email="other@example.com", full_name="Other", hashed_password=hash_password("Owner1234"),
                 account_type=AccountType.company, company_id=other_company.id, role=UserRole.owner, is_active=True)
    truck = Truck(company_id=company.id, license_plate="ONE", make="Volvo", model="VNL", year=2020, capacity_tons=10)
    other_truck = Truck(company_id=company.id, license_plate="TWO", make="Volvo", model="VNL", year=2020, capacity_tons=10)
    session.add_all([owner, member, other, truck, other_truck])
    session.flush()
    driver = Driver(company_id=company.id, owner_user_id=owner.id, full_name="Driver One",
                    email="driver@example.com", phone="123", license_number="L1", license_class=LicenseClass.A,
                    license_expiry=date(2030, 1, 1), assigned_truck_id=truck.id, is_active=True)
    other_driver = Driver(company_id=company.id, owner_user_id=owner.id, full_name="Driver Two",
                          email="driver2@example.com", phone="456", license_number="L2", license_class=LicenseClass.A,
                          license_expiry=date(2030, 1, 1), assigned_truck_id=other_truck.id, is_active=True)
    session.add_all([driver, other_driver])
    session.commit()
    yield TestClient(app), session, owner, member, other, driver, other_driver, truck, other_truck
    app.dependency_overrides.clear()
    session.close()
    engine.dispose()


def headers(user):
    return {"Authorization": f"Bearer {create_access_token(user.id, session_version=user.session_version)}"}


def driver_headers(client):
    response = client.post("/driver-portal/login", json={"username": "driver.one", "password": "Password123"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_driver_access_permissions_and_session_invalidation(portal):
    client, db, owner, member, other, driver, _, _, _ = portal
    path = f"/drivers/{driver.id}/access"
    credentials = {"username": "Driver.One", "password": "Password123"}
    assert client.put(path, headers=headers(other), json=credentials).status_code == 404
    assert client.put(path, headers=headers(member), json=credentials).status_code == 403
    expected = {"username": "driver.one", "password": credentials["password"]}
    assert client.put(path, headers=headers(owner), json=credentials).json() == expected
    assert db.query(DriverAccess).one().hashed_password != credentials["password"]
    assert db.query(DriverAccess).one().password_encrypted != credentials["password"]
    assert client.get(path, headers=headers(owner)).json() == expected
    access = driver_headers(client)
    assert client.get("/drivers/", headers=access).status_code == 401
    assert client.get("/admin/companies", headers=access).status_code == 401
    assert client.get("/driver-portal/dashboard", headers=headers(owner)).status_code == 401
    assert client.get("/driver-portal/dashboard", headers=access).status_code == 200

    assert client.put(path, headers=headers(owner), json=credentials).status_code == 200
    assert client.get("/driver-portal/dashboard", headers=access).status_code == 401
    access = driver_headers(client)
    driver.is_active = False
    db.commit()
    assert client.get("/driver-portal/dashboard", headers=access).status_code == 401
    assert client.post("/driver-portal/login", json=credentials).status_code == 401
    driver.is_active = True
    db.commit()
    assert client.delete(path, headers=headers(owner)).status_code == 204
    assert client.get("/driver-portal/dashboard", headers=access).status_code == 401
    assert client.post("/driver-portal/login", json=credentials).status_code == 401


def test_dashboard_only_shows_assigned_driver_and_vehicle_data(portal):
    client, db, owner, _, _, driver, other_driver, truck, other_truck = portal
    assert client.put(f"/drivers/{driver.id}/access", headers=headers(owner),
                      json={"username": "driver.one", "password": "Password123"}).status_code == 200
    now = datetime.utcnow()
    db.add_all([
        EldHosClock(company_id=driver.company_id, connection_id=1, eld_provider="test", external_id="d1",
                    driver_id=driver.id, driver_name=driver.full_name, current_status="off_duty",
                    drive_remaining_ms=3600000, synced_at=now),
        EldVehicleStat(company_id=driver.company_id, connection_id=1, eld_provider="test", external_id="v1",
                       truck_id=truck.id, latitude=40, longitude=-74, fuel_level_pct=55, fuel_used_gal=100, mpg=7, recorded_at=now),
        EldVehicleStat(company_id=driver.company_id, connection_id=1, eld_provider="test", external_id="v2",
                       truck_id=other_truck.id, fuel_level_pct=1, recorded_at=now + timedelta(seconds=1)),
        EldFaultCode(company_id=driver.company_id, connection_id=1, eld_provider="test", external_id="f1",
                     truck_id=truck.id, code="P001", severity="warning", status="open"),
        EldFaultCode(company_id=driver.company_id, connection_id=1, eld_provider="test", external_id="f2",
                     truck_id=other_truck.id, code="PRIVATE", severity="warning", status="open"),
        Alert(company_id=driver.company_id, truck_id=truck.id, source="test", title="My vehicle",
              message="visible", severity=AlertSeverity.warning, status=AlertStatus.open),
        Alert(company_id=driver.company_id, truck_id=truck.id, driver_id=other_driver.id, source="test",
              title="Another driver", message="private", severity=AlertSeverity.warning, status=AlertStatus.open),
        Alert(company_id=driver.company_id, truck_id=other_truck.id, source="test", title="Other vehicle",
              message="private", severity=AlertSeverity.warning, status=AlertStatus.open),
        Alert(company_id=driver.company_id, driver_id=driver.id, truck_id=other_truck.id, source="test",
              title="Previously assigned vehicle", message="private", severity=AlertSeverity.warning, status=AlertStatus.open),
        Alert(company_id=driver.company_id, driver_id=driver.id, source="test",
              title="Driver notice", message="visible", severity=AlertSeverity.warning, status=AlertStatus.open),
        MaintenanceService(company_id=driver.company_id, truck_id=truck.id, service_date=now, service_type="Oil", cost=10),
        MaintenanceService(company_id=driver.company_id, truck_id=other_truck.id, service_date=now, service_type="Private", cost=10),
        MaintenanceSchedule(company_id=driver.company_id, truck_id=truck.id, service_type="Tires", is_active=True),
    ])
    db.commit()
    access = driver_headers(client)
    response = client.get("/driver-portal/dashboard", headers=access)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["vehicle"]["license_plate"] == "ONE"
    assert data["vehicle"]["latitude"] == 40
    assert data["vehicle"]["fuel_level_pct"] == 55
    assert data["hos"]["drive_remaining_ms"] == 3600000
    assert {a["title"] for a in data["alerts"]} == {"My vehicle", "Driver notice"}
    assert [f["code"] for f in data["faults"]] == ["P001"]
    assert [s["service_type"] for s in data["services"]] == ["Oil"]
    assert [s["service_type"] for s in data["schedules"]] == ["Tires"]

    driver.assigned_truck_id = None
    db.commit()
    data = client.get("/driver-portal/dashboard", headers=access).json()
    assert data["vehicle"] is None
    assert [a["title"] for a in data["alerts"]] == ["Driver notice"]
    assert data["faults"] == []
    assert data["services"] == []
    assert data["schedules"] == []

    other_driver.full_name = driver.full_name
    db.commit()
    assert client.get("/driver-portal/dashboard", headers=access).json()["hos"] is None


@pytest.mark.parametrize("decision", ["verified", "rejected"])
def test_receipt_scan_submit_and_review(portal, monkeypatch, decision):
    client, db, owner, member, other, driver, _, _, _ = portal
    driver.assigned_truck_id = None
    db.commit()
    access = client.put(
        f"/drivers/{driver.id}/access",
        headers=headers(owner),
        json={"username": "driver.one", "password": "Password123"},
    )
    assert access.status_code == 200, access.text
    driver_auth = driver_headers(client)
    driver_path = "/driver-portal/receipts"
    review_path = f"/drivers/{driver.id}/receipts"
    photo = io.BytesIO()
    image = Image.new("RGB", (400, 300), "white")
    ImageDraw.Draw(image).text((20, 20), "Fuel Depot\nTOTAL 45.90", fill="black")
    image.save(photo, format="JPEG")
    files = {"photo": ("fuel.jpg", photo.getvalue(), "image/jpeg")}

    monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "")
    scan = client.post(f"{driver_path}/extract", headers=driver_auth, files=files)
    assert scan.status_code == 503, scan.text
    fields = {"vendor": "Fuel Depot", "amount": "45.90", "receipt_date": "2026-12-02", "expense_type": "Fuel"}
    token = ""
    if decision == "verified":
        def vision_response(*args, **kwargs):
            import json
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(fields)}}]})

        monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "test-key")
        monkeypatch.setattr(receipt_vision.httpx, "post", vision_response)
        scan = client.post(f"{driver_path}/extract", headers=driver_auth, files=files)
        assert scan.status_code == 200, scan.text
        fields = {name: scan.json()[name] for name in fields}
        token = scan.json()["extraction_token"]

    submit = client.post(driver_path, headers=driver_auth, data={**fields, "extraction_token": token}, files=files)
    assert submit.status_code == 201, submit.text
    assert submit.json()["status"] == "pending"
    receipt_path = f"{review_path}/{submit.json()['id']}"
    assert client.get(f"{receipt_path}/photo", headers=headers(owner)).content == photo.getvalue()
    assert client.get(review_path, headers=headers(member)).status_code == 403
    assert client.get(f"{receipt_path}/photo", headers=headers(other)).status_code == 404

    reason = "Amount is unreadable" if decision == "rejected" else None
    review = client.patch(receipt_path, headers=headers(owner), json={"status": decision, "reason": reason})
    assert review.status_code == 200, review.text
    assert client.patch(receipt_path, headers=headers(owner), json={"status": decision, "reason": reason}).status_code == 409
    history = client.get(driver_path, headers=driver_auth)
    assert history.status_code == 200, history.text
    assert history.json()[0]["status"] == decision
    assert history.json()[0]["reason"] == reason
    assert history.json()[0]["truck_number"] is None
    extracted = history.json()[0]["extracted"]
    assert (extracted["vendor"] if decision == "verified" else extracted) == ("Fuel Depot" if decision == "verified" else None)
def test_company_can_create_driver_issue_credentials_and_assign_vehicle(portal):
    client, _, owner, _, other, _, _, _, other_truck = portal
    response = client.post("/trucks/", headers=headers(owner), json={
        "license_plate": "NEW-TRUCK", "make": "Volvo", "model": "VNL",
        "year": 2024, "capacity_tons": 10, "height_m": 4.0, "length_m": 15.0,
    })
    assert response.status_code == 201, response.text
    truck = response.json()
    assert truck["height_m"] == pytest.approx(4.0)
    assert truck["length_m"] == pytest.approx(15.0)
    response = client.patch(f"/trucks/{truck['id']}", headers=headers(owner), json={"mileage_km": 160.9344})
    assert response.status_code == 200, response.text
    assert response.json()["mileage_km"] == pytest.approx(160.9344)
    assert client.get("/trucks/", headers=headers(owner)).status_code == 200

    driver = {
        "full_name": "New Driver", "email": "new-driver@example.com", "phone": "123",
        "license_number": "NEW-LICENSE", "license_class": "A", "license_expiry": "2030-01-01",
        "assigned_truck_id": truck["id"],
    }
    assert client.post("/drivers/", headers=headers(other), json=driver).status_code == 404
    response = client.post("/drivers/", headers=headers(owner), json=driver)
    assert response.status_code == 201, response.text
    driver_id = response.json()["id"]
    credentials = {"username": "new.driver", "password": "Password123"}
    assert client.put(f"/drivers/{driver_id}/access", headers=headers(owner), json=credentials).status_code == 200
    response = client.post("/driver-portal/login", json=credentials)
    assert response.status_code == 200, response.text
    access = {"Authorization": f"Bearer {response.json()['access_token']}"}
    dashboard = client.get("/driver-portal/dashboard", headers=access)
    assert dashboard.status_code == 200, dashboard.text
    assert dashboard.json()["driver"]["full_name"] == "New Driver"
    assert dashboard.json()["driver"]["email"] == "new-driver@example.com"
    assert dashboard.json()["driver"]["license_number"] == "NEW-LICENSE"
    assert dashboard.json()["vehicle"]["license_plate"] == "NEW-TRUCK"
    assert client.get(f"/trucks/{other_truck.id}", headers=access).status_code == 401

    response = client.patch(f"/drivers/{driver_id}", headers=headers(owner), json={"assigned_truck_id": other_truck.id})
    assert response.status_code == 200, response.text
    assert client.get("/driver-portal/dashboard", headers=access).json()["vehicle"]["license_plate"] == "TWO"


def test_invalid_cross_company_assignment_does_not_expose_truck(portal):
    client, db, owner, _, other, driver, _, _, _ = portal
    foreign_truck = Truck(company_id=other.company_id, license_plate="FOREIGN", make="Volvo", model="VNL",
                          year=2020, capacity_tons=10)
    db.add(foreign_truck)
    db.flush()
    driver.assigned_truck_id = foreign_truck.id
    db.commit()
    assert client.put(f"/drivers/{driver.id}/access", headers=headers(owner),
                      json={"username": "driver.one", "password": "Password123"}).status_code == 200
    data = client.get("/driver-portal/dashboard", headers=driver_headers(client)).json()
    assert data["vehicle"] is None


def test_individual_cannot_assign_company_truck_even_if_owner_matches(portal):
    client, db, owner, _, _, _, _, truck, _ = portal
    individual = User(email="individual@example.com", full_name="Individual", hashed_password=hash_password("Owner1234"),
                      account_type=AccountType.individual, is_active=True)
    db.add(individual)
    db.flush()
    truck.owner_user_id = individual.id
    db.commit()
    response = client.post("/drivers/", headers=headers(individual), json={
        "full_name": "Individual Driver", "email": "individual-driver@example.com", "phone": "123",
        "license_number": "INDIVIDUAL", "license_class": "A", "license_expiry": "2030-01-01",
        "assigned_truck_id": truck.id,
    })
    assert response.status_code == 404


def test_driver_trips_and_documents_are_private(portal, tmp_path, monkeypatch):
    import app.routers.drivers as drivers_router

    client, db, owner, _, other, driver, other_driver, truck, other_truck = portal
    monkeypatch.setattr(drivers_router, "UPLOADS_DIR", tmp_path)
    assert client.put(f"/drivers/{driver.id}/access", headers=headers(owner),
                      json={"username": "driver.one", "password": "Password123"}).status_code == 200
    db.add_all([
        Trip(company_id=driver.company_id, owner_user_id=owner.id, driver_id=driver.id, truck_id=truck.id,
             origin="Mine", destination="My destination", status=TripStatus.scheduled, scheduled_departure=datetime(2030, 1, 1)),
        Trip(company_id=driver.company_id, owner_user_id=owner.id, driver_id=driver.id, truck_id=truck.id,
             origin="My history", destination="Past destination", status=TripStatus.completed, scheduled_departure=datetime(2029, 1, 1)),
        Trip(company_id=driver.company_id, owner_user_id=owner.id, driver_id=other_driver.id, truck_id=other_truck.id,
             origin="Private", destination="Other destination", status=TripStatus.completed, scheduled_departure=datetime(2030, 1, 2)),
    ])
    db.commit()
    def upload(driver_id, content):
        return client.post(f"/drivers/{driver_id}/documents", headers=headers(owner),
                           data={"doc_type": "license", "expiry_date": "2030-01-01"},
                           files={"file": ("license.pdf", content, "application/pdf")})
    mine = upload(driver.id, b"%PDF-1.4 my document")
    theirs = upload(other_driver.id, b"%PDF-1.4 private document")
    assert mine.status_code == theirs.status_code == 201
    access = driver_headers(client)
    data = client.get("/driver-portal/dashboard", headers=access).json()
    assert [trip["origin"] for trip in data["trips"]] == ["Mine", "My history"]
    assert all("truck_id" not in trip for trip in data["trips"])
    assert [doc["id"] for doc in data["documents"]] == [mine.json()["id"]]
    assert "stored_filename" not in data["documents"][0]
    own_url = f"/driver-portal/documents/{mine.json()['id']}/file"
    other_url = f"/driver-portal/documents/{theirs.json()['id']}/file"
    assert client.get(own_url, headers=access).content == b"%PDF-1.4 my document"
    assert client.get(other_url, headers=access).status_code == 404
    assert client.get(own_url, headers=headers(owner)).status_code == 401
    assert client.get(mine.json()["file_url"]).status_code in (401, 403, 404)
    assert client.get(mine.json()["file_url"], headers=headers(other)).status_code == 404
    assert client.get(mine.json()["file_url"], headers=headers(owner)).content == b"%PDF-1.4 my document"
    assert client.get(f"/drivers/{driver.id}/trips", headers=headers(other)).status_code == 404
    assert client.get(f"/drivers/{driver.id}/trips", headers=access).status_code == 401


def test_trip_creation_for_assigned_truck(portal):
    client, db, owner, _, _, driver, other_driver, truck, _ = portal
    truck.status = "on_trip"
    db.commit()
    payload = {"driver_id": driver.id, "truck_id": truck.id, "origin": "A", "destination": "B",
               "scheduled_departure": "2030-01-01T10:00:00"}
    response = client.post("/trips/", headers=headers(owner), json=payload)
    assert response.status_code == 201, response.text
    assert client.post("/trips/", headers=headers(owner), json=payload).status_code == 409
    assert client.post("/trips/", headers=headers(owner), json={**payload, "driver_id": other_driver.id}).status_code == 409
    trip_id = response.json()["id"]
    assert client.patch(f"/trips/{trip_id}", headers=headers(owner), json={"status": "completed"}).status_code == 200
    assert client.post("/trips/", headers=headers(owner), json=payload).status_code == 201
    assert client.patch(f"/trips/{trip_id}", headers=headers(owner), json={"status": "in_progress"}).status_code == 409


def test_driver_cannot_be_assigned_to_multiple_active_trips(portal):
    client, _, owner, _, _, driver, _, truck, other_truck = portal
    payload = {"driver_id": driver.id, "truck_id": truck.id, "origin": "A", "destination": "B",
               "scheduled_departure": "2030-01-01T10:00:00"}
    first = client.post("/trips/", headers=headers(owner), json=payload)
    assert first.status_code == 201
    assert client.post("/trips/", headers=headers(owner),
                       json={**payload, "truck_id": other_truck.id}).status_code == 409
    assert client.patch(f"/trips/{first.json()['id']}", headers=headers(owner),
                        json={"status": "completed"}).status_code == 200
    second = client.post("/trips/", headers=headers(owner), json={**payload, "truck_id": other_truck.id})
    assert second.status_code == 201
    assert client.patch(f"/trips/{first.json()['id']}", headers=headers(owner),
                        json={"status": "in_progress"}).status_code == 409
    assert client.patch(f"/trips/{second.json()['id']}", headers=headers(owner),
                        json={"status": "cancelled"}).status_code == 200
    assert client.patch(f"/trips/{first.json()['id']}", headers=headers(owner),
                        json={"status": "in_progress"}).status_code == 200


def test_trip_commit_translates_only_assignment_constraint_errors(portal):
    from app.routers.trips import commit_trip

    _, db, owner, _, _, driver, other_driver, truck, other_truck = portal
    db.add(Trip(owner_user_id=owner.id, company_id=owner.company_id, driver_id=driver.id,
                truck_id=truck.id, origin="A", destination="B", scheduled_departure=datetime(2030, 1, 1)))
    db.commit()
    db.add(Trip(owner_user_id=owner.id, company_id=owner.company_id, driver_id=driver.id,
                truck_id=other_truck.id, origin="A", destination="B", scheduled_departure=datetime(2030, 1, 1)))
    with pytest.raises(HTTPException) as conflict:
        commit_trip(db)
    assert conflict.value.status_code == 409
    assert db.query(Trip).count() == 1

    db.add(Trip(owner_user_id=owner.id, company_id=owner.company_id, driver_id=other_driver.id,
                truck_id=other_truck.id, origin=None, destination="B", scheduled_departure=datetime(2030, 1, 1)))
    with pytest.raises(IntegrityError):
        commit_trip(db)
    assert db.query(Trip).count() == 1


def test_receipt_is_attributed_to_drivers_assigned_truck(portal):
    client, db, owner, _, _, driver, _, truck, _ = portal
    assert client.put(f"/drivers/{driver.id}/access", headers=headers(owner),
                      json={"username": "driver.one", "password": "Password123"}).status_code == 200
    photo = io.BytesIO()
    Image.new("RGB", (50, 50), "white").save(photo, format="JPEG")
    response = client.post(
        "/driver-portal/receipts", headers=driver_headers(client),
        data={"vendor": "Fuel Depot", "amount": "10.00", "receipt_date": "2026-12-02",
              "expense_type": "Fuel", "truck_number": "SOMETHING-ELSE"},
        files={"photo": ("fuel.jpg", photo.getvalue(), "image/jpeg")},
    )
    assert response.status_code == 201, response.text
    receipts = client.get(f"/drivers/{driver.id}/receipts", headers=headers(owner)).json()
    assert receipts[0]["truck_number"] == truck.license_plate == "ONE"
    assert receipts[0]["truck_id"] == truck.id
