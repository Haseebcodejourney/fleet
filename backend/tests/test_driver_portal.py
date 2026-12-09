import io

from datetime import date, datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import create_engine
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
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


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
    assert client.put(path, headers=headers(owner), json=credentials).json() == {"username": "driver.one"}
    assert db.query(DriverAccess).one().hashed_password != credentials["password"]
    assert client.get(path, headers=headers(owner)).json() == {"username": "driver.one"}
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
    assert [a["title"] for a in data["alerts"]] == ["My vehicle"]
    assert [f["code"] for f in data["faults"]] == ["P001"]
    assert [s["service_type"] for s in data["services"]] == ["Oil"]
    assert [s["service_type"] for s in data["schedules"]] == ["Tires"]

    driver.assigned_truck_id = None
    db.commit()
    data = client.get("/driver-portal/dashboard", headers=access).json()
    assert data["vehicle"] is None
    assert data["alerts"] == []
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
    if decision == "verified":
        def vision_response(*args, **kwargs):
            import json
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(fields)}}]})

        monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "test-key")
        monkeypatch.setattr(receipt_vision.httpx, "post", vision_response)
        scan = client.post(f"{driver_path}/extract", headers=driver_auth, files=files)
        assert scan.status_code == 200, scan.text
        fields = {name: scan.json()[name] for name in fields}

    submit = client.post(driver_path, headers=driver_auth, data=fields, files=files)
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
