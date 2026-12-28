import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token, hash_password
from app.database import SessionLocal
from app.main import app
from app.models.alert import Alert
from app.models.company import Company
from app.models.geofence import Geofence
from app.models.telemetry_event import TelemetryEvent
from app.models.truck import Truck
from app.models.user import User


client = TestClient(app)


@pytest.fixture
def fleet():
    db = SessionLocal()
    suffix = uuid.uuid4().hex[:12]
    user = User(email=f"telemetry-{suffix}@example.com", full_name="Telemetry User",
                hashed_password=hash_password("password"), is_active=True)
    db.add(user)
    db.flush()
    trucks = [
        Truck(owner_user_id=user.id, license_plate=f"T-{suffix}-{i}", make="Volvo",
              model="FH", year=2022, capacity_tons=18, mileage_km=0)
        for i in range(2)
    ]
    db.add_all(trucks)
    db.commit()
    token = create_access_token(user.id, session_version=user.session_version)
    result = ({"Authorization": f"Bearer {token}"}, [truck.id for truck in trucks])
    db.close()
    return result


def test_late_and_duplicate_packets_do_not_overwrite_state_or_alert(fleet):
    headers, (truck_id, _) = fleet
    url = f"/telemetry/trucks/{truck_id}/heartbeat"
    latest = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        truck = db.get(Truck, truck_id)
        db.add(Geofence(owner_user_id=truck.owner_user_id, truck_id=truck_id, name="Depot",
                        center_latitude=10, center_longitude=20, radius_meters=500))
        db.commit()
    payload = {"device_id": "tracker-1", "recorded_at": latest.isoformat(), "latitude": 10,
               "longitude": 20, "speed_kph": 30, "odometer_km": 100}
    assert client.post(url, json=payload, headers=headers).status_code == 201

    duplicate = {**payload, "latitude": 70, "odometer_km": 9000}
    assert client.post(url, json=duplicate, headers=headers).status_code == 409
    older = {**duplicate, "recorded_at": (latest - timedelta(minutes=10)).isoformat()}
    assert client.post(url, json=older, headers=headers).status_code == 201
    equal_time = {**duplicate, "device_id": "tracker-2"}
    assert client.post(url, json=equal_time, headers=headers).status_code == 201

    history = client.get(f"/telemetry/trucks/{truck_id}/history", headers=headers).json()
    assert len(history) == 3
    with SessionLocal() as db:
        truck = db.get(Truck, truck_id)
        assert (truck.latitude, truck.longitude) == (10, 20)
        assert truck.mileage_km == pytest.approx(100)
        assert truck.last_telemetry_at == latest.replace(tzinfo=None)
        assert truck.last_movement_at == latest.replace(tzinfo=None)
        assert db.query(Alert).filter_by(truck_id=truck_id).count() == 0

    newer = {**payload, "recorded_at": (latest + timedelta(minutes=1)).isoformat(),
             "latitude": 11, "odometer_km": 95}
    assert client.post(url, json=newer, headers=headers).status_code == 201
    with SessionLocal() as db:
        truck = db.get(Truck, truck_id)
        assert truck.latitude == 11
        assert truck.mileage_km == pytest.approx(100)


def test_legacy_and_device_packet_identity(fleet):
    headers, (first, second) = fleet
    timestamp = "2026-01-01T12:00:00Z"
    payload = {"recorded_at": timestamp, "latitude": 1, "longitude": 2}
    url = f"/telemetry/trucks/{first}/heartbeat"
    assert client.post(url, json=payload, headers=headers).status_code == 201
    assert client.post(url, json={**payload, "recorded_at": "2026-01-01T14:00:00+02:00"}, headers=headers).status_code == 409
    assert client.post(f"/telemetry/trucks/{second}/heartbeat", json=payload, headers=headers).status_code == 201
    assert client.post(url, json={"device_id": "gps", "latitude": 1, "longitude": 2}, headers=headers).status_code == 422
    assert client.post(url, json={**payload, "device_id": "gps"}, headers=headers).status_code == 201
    assert client.post(f"/telemetry/trucks/{second}/heartbeat", json={**payload, "device_id": "gps"}, headers=headers).status_code == 409


def test_concurrent_duplicate_packets_are_rejected(fleet):
    headers, (truck_id, _) = fleet
    payload = {"device_id": "concurrent", "recorded_at": "2026-01-01T12:00:00Z",
               "latitude": 1, "longitude": 2, "odometer_km": 100}
    url = f"/telemetry/trucks/{truck_id}/heartbeat"
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: client.post(url, json=payload, headers=headers), range(2)))
    assert sorted(response.status_code for response in responses) == [201, 409]
    with SessionLocal() as db:
        assert db.query(TelemetryEvent).filter_by(truck_id=truck_id).count() == 1


def test_concurrent_different_timestamps_preserve_newest_state(fleet):
    headers, (truck_id, _) = fleet
    url = f"/telemetry/trucks/{truck_id}/heartbeat"
    payloads = [
        {"device_id": "gps", "recorded_at": "2026-01-01T12:00:00Z",
         "latitude": 1, "longitude": 2, "odometer_km": 1000},
        {"device_id": "gps", "recorded_at": "2026-01-01T12:01:00Z",
         "latitude": 3, "longitude": 4, "odometer_km": 1100},
    ]
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda payload: client.post(url, json=payload, headers=headers), payloads))
    assert [response.status_code for response in responses] == [201, 201]
    with SessionLocal() as db:
        truck = db.get(Truck, truck_id)
        assert (truck.latitude, truck.longitude) == (3, 4)
        assert truck.mileage_km == pytest.approx(1100)


def test_concurrent_device_duplicate_on_different_trucks(fleet):
    headers, trucks = fleet
    payload = {"device_id": "shared-device", "recorded_at": "2026-01-01T12:00:00Z",
               "latitude": 1, "longitude": 2}
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(
            lambda truck_id: client.post(f"/telemetry/trucks/{truck_id}/heartbeat", json=payload, headers=headers),
            trucks,
        ))
    assert sorted(response.status_code for response in responses) == [201, 409]


def test_same_device_packet_is_independent_between_accounts(fleet):
    first_headers, (first, _) = fleet
    db = SessionLocal()
    try:
        suffix = uuid.uuid4().hex[:12]
        user = User(email=f"other-{suffix}@example.com", full_name="Other User",
                    hashed_password="unused", is_active=True)
        db.add(user)
        db.flush()
        truck = Truck(owner_user_id=user.id, license_plate=f"O-{suffix}", make="Volvo",
                      model="FH", year=2022, capacity_tons=18)
        db.add(truck)
        db.commit()
        token = create_access_token(user.id, session_version=user.session_version)
        second_headers = {"Authorization": f"Bearer {token}"}
        payload = {"device_id": "shared-id", "recorded_at": "2026-01-01T12:00:00Z",
                   "latitude": 1, "longitude": 2}
        assert client.post(f"/telemetry/trucks/{first}/heartbeat", json=payload, headers=first_headers).status_code == 201
        assert client.post(f"/telemetry/trucks/{truck.id}/heartbeat", json=payload, headers=second_headers).status_code == 201
    finally:
        db.close()


def test_company_members_share_packet_identity(fleet):
    headers, (truck_id, _) = fleet
    with SessionLocal() as db:
        truck = db.get(Truck, truck_id)
        owner = db.get(User, truck.owner_user_id)
        company = Company(name=f"Company-{uuid.uuid4().hex}", owner_user_id=owner.id)
        db.add(company)
        db.flush()
        owner.company_id = company.id
        truck.company_id = company.id
        member = User(email=f"member-{uuid.uuid4().hex}@example.com", full_name="Member",
                      hashed_password="unused", is_active=True, company_id=company.id)
        db.add(member)
        db.commit()
        db.refresh(owner)
        db.refresh(member)
        headers = {"Authorization": f"Bearer {create_access_token(owner.id, session_version=owner.session_version)}"}
        member_headers = {"Authorization": f"Bearer {create_access_token(member.id, session_version=member.session_version)}"}
    payload = {"device_id": "company-device", "recorded_at": "2026-01-01T12:00:00Z",
               "latitude": 1, "longitude": 2}
    url = f"/telemetry/trucks/{truck_id}/heartbeat"
    assert client.post(url, json=payload, headers=headers).status_code == 201
    assert client.post(url, json=payload, headers=member_headers).status_code == 409
