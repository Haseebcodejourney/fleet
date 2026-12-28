import uuid
import importlib.util
from pathlib import Path
from types import SimpleNamespace

from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text

from app.core.security import create_access_token, hash_password
from app.database import SessionLocal
from app.main import app
from app.models.eld_connection import EldConnection
from app.models.eld_data import EldVehicleStat
from app.models.truck import Truck
from app.models.user import User
from app.services.eld_bundle import EldBundle
from app.services.eld_providers import ProviderVehicle


client = TestClient(app)


def setup_fleet():
    suffix = uuid.uuid4().hex[:8]
    db = SessionLocal()
    user = User(email=f"vehicle-eld-{suffix}@example.com", full_name="ELD test",
                hashed_password=hash_password("test"), is_active=True)
    db.add(user)
    db.flush()
    trucks = [
        Truck(owner_user_id=user.id, license_plate=f"ELD-{suffix}-{n}", make="Test",
              model="Truck", year=2022, capacity_tons=20)
        for n in range(3)
    ]
    db.add_all(trucks)
    db.commit()
    headers = {"Authorization": f"Bearer {create_access_token(user.id, session_version=user.session_version)}"}
    return db, user, trucks, headers


def bundle():
    suffix = uuid.uuid4().hex[:8]
    return EldBundle(
        vehicles=[
            ProviderVehicle(external_id="device-a", license_plate=f"PROVIDER-A-{suffix}", latitude=10, longitude=20),
            ProviderVehicle(external_id="device-b", license_plate=f"PROVIDER-B-{suffix}", latitude=30, longitude=40),
        ],
        vehicle_stats=[
            {"external_id": "device-a", "vehicle_external_id": "device-a", "latitude": 10, "longitude": 20},
            {"external_id": "device-b", "vehicle_external_id": "device-b", "latitude": 30, "longitude": 40},
            {"external_id": "unknown", "latitude": 50, "longitude": 60},
        ],
    )


def test_vehicle_connections_are_scoped_and_only_import_the_selected_vehicle(monkeypatch):
    async def accepted(*args, **kwargs):
        return True, "accepted"

    async def fetch(*args, **kwargs):
        return bundle()

    monkeypatch.setattr("app.routers.integrations.test_provider_credentials", accepted)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    db, user, trucks, headers = setup_fleet()
    try:
        payload = {"provider": "samsara", "api_token": "test-token", "truck_id": trucks[0].id,
                   "external_vehicle_id": "device-a"}
        response = client.post("/integrations/", json=payload, headers=headers)
        assert response.status_code == 201, response.text
        connection = response.json()
        assert connection["status"] == "connected"
        assert connection["truck_id"] == trucks[0].id
        assert "excluded" in connection["last_error"]
        db.expire_all()
        assert db.get(Truck, trucks[0].id).latitude == 10
        assert db.get(Truck, trucks[1].id).latitude is None
        stats = db.query(EldVehicleStat).filter(EldVehicleStat.connection_id == connection["id"]).all()
        assert [(stat.truck_id, stat.external_id) for stat in stats] == [(trucks[0].id, "device-a")]
        assert db.query(Truck).filter(Truck.owner_user_id == user.id).count() == 3

        assert client.post("/integrations/", json=payload, headers=headers).status_code == 409
        duplicate = {**payload, "truck_id": trucks[1].id}
        assert client.post("/integrations/", json=duplicate, headers=headers).status_code == 409
        second = client.post("/integrations/", json={**duplicate, "external_vehicle_id": "device-b"}, headers=headers)
        assert second.status_code == 201, second.text
        assert second.json()["status"] == "connected"
        assert client.delete(f"/trucks/{trucks[0].id}", headers=headers).status_code == 409

        assert client.delete(f"/integrations/{connection['id']}", headers=headers).status_code == 204
        db.expire_all()
        assert db.get(Truck, trucks[0].id).external_vehicle_id is None
        assert db.query(EldVehicleStat).filter(EldVehicleStat.connection_id == connection["id"]).count() == 0
    finally:
        db.close()


def test_invalid_vehicle_and_missing_provider_id_do_not_import(monkeypatch):
    async def accepted(*args, **kwargs):
        return True, "accepted"

    async def fetch(*args, **kwargs):
        return bundle()

    monkeypatch.setattr("app.routers.integrations.test_provider_credentials", accepted)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    db, user, trucks, headers = setup_fleet()
    other_db, _, other_trucks, _ = setup_fleet()
    try:
        payload = {"provider": "samsara", "api_token": "test-token", "truck_id": other_trucks[0].id,
                   "external_vehicle_id": "device-a"}
        assert client.post("/integrations/", json=payload, headers=headers).status_code == 404
        assert client.post("/integrations/", json={**payload, "truck_id": trucks[0].id, "external_vehicle_id": "   "}, headers=headers).status_code == 422
        response = client.post("/integrations/", json={**payload, "truck_id": trucks[0].id, "external_vehicle_id": "missing"}, headers=headers)
        assert response.status_code == 201, response.text
        assert response.json()["status"] == "error"
        assert "not found" in response.json()["last_error"]
        db.expire_all()
        assert db.get(Truck, trucks[0].id).external_vehicle_id is None
        assert db.query(EldVehicleStat).filter(EldVehicleStat.connection_id == response.json()["id"]).count() == 0
    finally:
        other_db.close()
        db.close()


def test_fleet_sync_skips_vehicle_specific_connections(monkeypatch):
    async def accepted(*args, **kwargs):
        return True, "accepted"

    async def fetch(*args, **kwargs):
        return bundle()

    monkeypatch.setattr("app.routers.integrations.test_provider_credentials", accepted)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    db, _, trucks, headers = setup_fleet()
    try:
        vehicle = client.post("/integrations/", headers=headers, json={
            "provider": "samsara", "api_token": "test-token", "truck_id": trucks[0].id,
            "external_vehicle_id": "device-a",
        })
        assert vehicle.status_code == 201
        fleet = client.post("/integrations/", headers=headers, json={"provider": "samsara", "api_token": "test-token"})
        assert fleet.status_code == 201, fleet.text
        fleet_id = fleet.json()["id"]
        db.expire_all()
        assert db.query(EldVehicleStat).filter(EldVehicleStat.connection_id == fleet_id, EldVehicleStat.external_id == "device-a").count() == 0
        assert db.query(EldVehicleStat).filter(EldVehicleStat.connection_id == fleet_id, EldVehicleStat.external_id == "device-b").count() == 1
        assert db.get(EldConnection, fleet_id).vehicle_count == 1
    finally:
        db.close()


def test_terminal_connection_is_also_vehicle_scoped(monkeypatch):
    async def exchange(*args, **kwargs):
        return {"token": "terminal-secret", "id": "terminal-id"}

    async def fetch(*args, **kwargs):
        return bundle()

    monkeypatch.setattr("app.routers.integrations.terminal_config", lambda: SimpleNamespace(configured=True, api_base_url="https://example.test"))
    monkeypatch.setattr("app.routers.integrations.exchange_public_token", exchange)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    db, _, trucks, headers = setup_fleet()
    try:
        response = client.post("/integrations/terminal/exchange", headers=headers, json={
            "provider": "rockeld", "public_token": "public-token", "truck_id": trucks[0].id,
            "external_vehicle_id": "device-a",
        })
        assert response.status_code == 201, response.text
        assert response.json()["status"] == "connected"
        db.expire_all()
        stats = db.query(EldVehicleStat).filter(EldVehicleStat.connection_id == response.json()["id"]).all()
        assert [(stat.truck_id, stat.external_id) for stat in stats] == [(trucks[0].id, "device-a")]
    finally:
        db.close()


def test_vehicle_connection_migration_on_existing_sqlite_table():
    migration_path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0015_vehicle_eld_connections.py"
    spec = importlib.util.spec_from_file_location("vehicle_eld_migration", migration_path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE trucks (id INTEGER PRIMARY KEY)"))
        connection.execute(text("CREATE TABLE eld_connections (id INTEGER PRIMARY KEY, company_id INTEGER, owner_user_id INTEGER, provider VARCHAR)"))
        context = MigrationContext.configure(connection)
        with Operations.context(context):
            migration.upgrade()
            migration.upgrade()
            columns = {column["name"] for column in inspect(connection).get_columns("eld_connections")}
            assert {"truck_id", "external_vehicle_id"} <= columns
            migration.downgrade()
            assert "truck_id" not in {column["name"] for column in inspect(connection).get_columns("eld_connections")}


def test_provider_mapping_reuses_fleet_vehicle_and_isolates_workspace(monkeypatch):
    async def accepted(*args, **kwargs):
        return True, "accepted"

    async def fetch(*args, **kwargs):
        return bundle()

    async def provider_vehicles(*args, **kwargs):
        return bundle().vehicles

    monkeypatch.setattr("app.routers.integrations.test_provider_credentials", accepted)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    monkeypatch.setattr("app.routers.integrations.fetch_provider_vehicles", provider_vehicles)
    db, user, trucks, headers = setup_fleet()
    other_db, _, _, other_headers = setup_fleet()
    try:
        created = client.post("/integrations/", headers=headers, json={
            "provider": "samsara", "api_token": "test-token",
        })
        assert created.status_code == 201, created.text
        connection_id = created.json()["id"]

        inventory = client.get(f"/integrations/{connection_id}/vehicles", headers=headers)
        assert inventory.status_code == 200, inventory.text
        assert inventory.json()[0]["mapped_truck_id"] is not None

        mapped = client.put(f"/integrations/{connection_id}/map", headers=headers, json={
            "external_vehicle_id": "device-a", "truck_id": trucks[0].id,
        })
        assert mapped.status_code == 200, mapped.text
        assert mapped.json()["truck_id"] == trucks[0].id
        assert mapped.json()["reassigned_from_truck_id"] is not None
        db.expire_all()
        retired_import = db.get(Truck, mapped.json()["reassigned_from_truck_id"])
        assert retired_import.is_active is False
        assert retired_import.status.value == "retired"

        assert client.get(f"/integrations/{connection_id}/vehicles", headers=other_headers).status_code == 404
        assert client.put(f"/integrations/{connection_id}/map", headers=other_headers, json={
            "external_vehicle_id": "device-a", "truck_id": trucks[0].id,
        }).status_code == 404

        synced = client.post(f"/integrations/{connection_id}/sync", headers=headers)
        assert synced.status_code == 200, synced.text
        db.expire_all()
        assert db.get(Truck, trucks[0].id).external_vehicle_id == "device-a"
        assert db.query(Truck).filter(Truck.owner_user_id == user.id, Truck.is_active.is_(True)).count() == 4
        assert db.query(Truck).filter(Truck.owner_user_id == user.id).count() == 5
    finally:
        other_db.close()
        db.close()


def test_manual_sync_failure_is_reported_and_persisted(monkeypatch):
    async def accepted(*args, **kwargs):
        return True, "accepted"

    async def fetch(*args, **kwargs):
        return bundle()

    async def failed_sync(*args, **kwargs):
        raise ValueError("provider temporarily unavailable")

    monkeypatch.setattr("app.routers.integrations.test_provider_credentials", accepted)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    db, _, _, headers = setup_fleet()
    try:
        created = client.post("/integrations/", headers=headers, json={
            "provider": "samsara", "api_token": "test-token",
        })
        assert created.status_code == 201, created.text
        connection_id = created.json()["id"]
        monkeypatch.setattr("app.routers.integrations.sync_connection_data", failed_sync)

        response = client.post(f"/integrations/{connection_id}/sync", headers=headers)
        assert response.status_code == 400
        assert response.json()["detail"] == "provider temporarily unavailable"
        db.expire_all()
        connection = db.get(EldConnection, connection_id)
        assert connection.status.value == "error"
        assert connection.last_error == "provider temporarily unavailable"
        assert connection.last_sync_at is not None
    finally:
        db.close()


def test_vehicle_import_matches_existing_fleet_record_by_vin(monkeypatch):
    async def accepted(*args, **kwargs):
        return True, "accepted"

    async def fetch(*args, **kwargs):
        result = bundle()
        result.vehicles[0].vin = "VIN-MATCH-001"
        return result

    monkeypatch.setattr("app.routers.integrations.test_provider_credentials", accepted)
    monkeypatch.setattr("app.services.eld_ingest.fetch_bundle", fetch)
    db, user, trucks, headers = setup_fleet()
    try:
        trucks[0].vin = "vin-match-001"
        db.commit()
        response = client.post("/integrations/", headers=headers, json={
            "provider": "samsara", "api_token": "test-token",
        })
        assert response.status_code == 201, response.text
        assert response.json()["vehicle_count"] == 2
        assert response.json()["status"] == "connected"
        db.expire_all()
        matched_truck = db.get(Truck, trucks[0].id)
        assert (matched_truck.eld_provider, matched_truck.external_vehicle_id) == ("samsara", "device-a")
        assert db.query(Truck).filter(Truck.owner_user_id == user.id).count() == 4
    finally:
        db.close()
