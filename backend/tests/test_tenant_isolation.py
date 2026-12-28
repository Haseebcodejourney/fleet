import uuid
from datetime import date, datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import or_

from app.core.crypto import encrypt_secret
from app.core.security import create_access_token, hash_password
from app.database import SessionLocal
from app.main import app
from app.models.company import Company
from app.models.driver import Driver
from app.models.eld_connection import EldConnection, EldConnectionStatus, EldProvider
from app.models.eld_data import EldHosClock
from app.models.trip import Trip
from app.models.truck import Truck
from app.models.user import AccountType, User, UserRole
from app.services.eld_ingest import delete_connection_data
import app.routers.integrations as integrations_router


client = TestClient(app)


def _create_user(db, suffix: str, *, company_id: int | None = None) -> User:
    user = User(
        email=f"tenant-{suffix}@example.com",
        full_name=f"Tenant {suffix}",
        hashed_password=hash_password("TestPassword123!"),
        account_type=AccountType.company if company_id else AccountType.individual,
        company_id=company_id,
        role=UserRole.owner if company_id else UserRole.user,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _create_company(db, suffix: str) -> tuple[Company, User]:
    owner = _create_user(db, f"{suffix}-owner")
    company = Company(name=f"Tenant {suffix} {uuid.uuid4().hex}", owner_user_id=owner.id)
    db.add(company)
    db.commit()
    owner.company_id = company.id
    owner.company_name = company.name
    owner.account_type = AccountType.company
    owner.role = UserRole.owner
    db.add(owner)
    db.commit()
    db.refresh(owner)
    db.refresh(company)
    return company, owner


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id, session_version=user.session_version)}"}


def test_fleet_records_are_scoped_to_company_or_personal_owner():
    db = SessionLocal()
    suffix = uuid.uuid4().hex[:10]
    try:
        company_a, owner_a = _create_company(db, f"{suffix}-a")
        _, owner_b = _create_company(db, f"{suffix}-b")
        member_a = _create_user(db, f"{suffix}-member", company_id=company_a.id)
        former_member = _create_user(db, f"{suffix}-former", company_id=company_a.id)
        individual = _create_user(db, f"{suffix}-individual")

        def create_records(owner, company_id, label):
            truck = Truck(
                owner_user_id=owner.id, company_id=company_id,
                license_plate=f"{suffix}-{label}", make="Test", model="Truck",
                year=2020, capacity_tons=10,
            )
            driver = Driver(
                owner_user_id=owner.id, company_id=company_id,
                full_name="Test Driver", email=f"{suffix}-{label}@example.com",
                phone="123", license_number=f"{suffix}-{label}",
                license_class="A", license_expiry=date(2030, 1, 1),
            )
            db.add_all([truck, driver])
            db.flush()
            trip = Trip(
                owner_user_id=owner.id, company_id=company_id,
                truck_id=truck.id, driver_id=driver.id, origin="A", destination="B",
                scheduled_departure=datetime(2026, 1, 1),
            )
            db.add(trip)
            db.commit()
            return truck, driver, trip

        company_records = create_records(former_member, company_a.id, "company")
        personal_records = create_records(individual, None, "personal")
        former_personal_records = create_records(former_member, None, "former-personal")
        former_member.company_id = None
        former_member.account_type = AccountType.individual
        db.commit()

        for resource, company_record, personal_record in zip(
            ("trucks", "drivers", "trips"), company_records, personal_records
        ):
            company_url = f"/{resource}/{company_record.id}"
            personal_url = f"/{resource}/{personal_record.id}"
            assert client.get(company_url).status_code in (401, 403)
            for user in (owner_a, member_a):
                response = client.get(company_url, headers=_auth(user))
                assert response.status_code == 200, response.text
                assert response.json()["id"] == company_record.id
            for user in (owner_b, former_member, individual):
                headers = _auth(user)
                assert client.get(company_url, headers=headers).status_code == 404
                assert client.patch(company_url, headers=headers, json={}).status_code == 404
                assert client.delete(company_url, headers=headers).status_code == 404
                response = client.get(f"/{resource}/", headers=headers)
                assert response.status_code == 200, response.text
                assert company_record.id not in [row["id"] for row in response.json()]
            assert client.get(personal_url, headers=_auth(individual)).status_code == 200
            assert client.patch(personal_url, headers=_auth(individual), json={}).status_code == 200
            assert client.get(personal_url, headers=_auth(owner_a)).status_code == 404

        driver_id = company_records[1].id
        for path in (f"/drivers/{driver_id}/trips", f"/drivers/{driver_id}/documents"):
            assert client.get(path, headers=_auth(former_member)).status_code == 404

        summary = client.get("/trucks/spending/summary", headers=_auth(former_member))
        assert summary.status_code == 200, summary.text
        assert company_records[0].id not in [row["truck_id"] for row in summary.json()]

        trip_payload = {
            "truck_id": company_records[0].id,
            "driver_id": former_personal_records[1].id,
            "origin": "A", "destination": "B",
            "scheduled_departure": "2026-01-01T00:00:00",
        }
        assert client.post("/trips/", headers=_auth(former_member), json=trip_payload).status_code == 404
        trip_payload["truck_id"] = former_personal_records[0].id
        trip_payload["driver_id"] = company_records[1].id
        assert client.post("/trips/", headers=_auth(former_member), json=trip_payload).status_code == 404
    finally:
        users = db.query(User).filter(User.email.like(f"tenant-{suffix}-%@example.com")).all()
        user_ids = [user.id for user in users]
        companies = db.query(Company).filter(Company.name.like(f"Tenant {suffix}-%")).all()
        company_ids = [company.id for company in companies]
        if user_ids:
            db.query(Trip).filter(Trip.owner_user_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(Driver).filter(Driver.owner_user_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(Truck).filter(Truck.owner_user_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(User).filter(User.id.in_(user_ids)).update(
                {User.company_id: None}, synchronize_session=False
            )
        if company_ids:
            db.query(Company).filter(Company.id.in_(company_ids)).update(
                {Company.owner_user_id: None}, synchronize_session=False
            )
            db.query(Company).filter(Company.id.in_(company_ids)).delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_eld_connections_and_data_are_scoped_to_the_company_and_owner(monkeypatch):
    db = SessionLocal()
    suffix = uuid.uuid4().hex[:10]
    try:
        company_a, owner_a = _create_company(db, f"{suffix}-a")
        company_b, owner_b = _create_company(db, f"{suffix}-b")
        member_a = _create_user(db, f"{suffix}-member", company_id=company_a.id)
        individual_a = _create_user(db, f"{suffix}-individual-a")
        individual_b = _create_user(db, f"{suffix}-individual-b")

        async def reject_test_credentials(*args, **kwargs):
            return False, "Test connection only"

        monkeypatch.setattr(integrations_router, "test_provider_credentials", reject_test_credentials)
        create_response = client.post(
            "/integrations/",
            headers=_auth(owner_a),
            json={
                "provider": "samsara",
                "api_token": "company-a-provider-token",
                "label": "Company A ELD",
            },
        )
        assert create_response.status_code == 201, create_response.text
        connection_id = create_response.json()["id"]
        connection = db.query(EldConnection).filter(EldConnection.id == connection_id).one()
        assert connection.company_id == company_a.id
        assert connection.owner_user_id is None
        assert connection.credentials_encrypted != "company-a-provider-token"

        connection.status = EldConnectionStatus.connected
        db.add(connection)
        db.commit()
        db.refresh(connection)

        clock = EldHosClock(
            company_id=company_a.id,
            owner_user_id=None,
            connection_id=connection.id,
            eld_provider=EldProvider.samsara.value,
            external_id=f"driver-{suffix}",
            driver_name="Company A Driver",
            current_status="off_duty",
            synced_at=datetime.now(timezone.utc),
        )
        db.add(clock)
        db.commit()

        personal_connection = EldConnection(
            company_id=None,
            owner_user_id=individual_a.id,
            provider=EldProvider.samsara,
            label="Individual A ELD",
            status=EldConnectionStatus.connected,
            credentials_encrypted=encrypt_secret("individual-a-provider-token"),
            token_hint="••••oken",
            auth_method="api_token",
        )
        db.add(personal_connection)
        db.commit()
        db.refresh(personal_connection)
        personal_clock = EldHosClock(
            company_id=None,
            owner_user_id=individual_a.id,
            connection_id=personal_connection.id,
            eld_provider=EldProvider.samsara.value,
            external_id=f"personal-driver-{suffix}",
            driver_name="Individual A Driver",
            current_status="off_duty",
            synced_at=datetime.now(timezone.utc),
        )
        db.add(personal_clock)
        db.commit()

        response = client.get("/integrations/", headers=_auth(owner_a))
        assert response.status_code == 200, response.text
        assert [row["id"] for row in response.json()] == [connection_id]

        member_response = client.get("/integrations/", headers=_auth(member_a))
        assert member_response.status_code == 200, member_response.text
        assert [row["id"] for row in member_response.json()] == [connection_id]

        for user in (owner_b, individual_b):
            response = client.get("/integrations/", headers=_auth(user))
            assert response.status_code == 200, response.text
            assert response.json() == []

        personal_response = client.get("/integrations/", headers=_auth(individual_a))
        assert personal_response.status_code == 200, personal_response.text
        assert [row["id"] for row in personal_response.json()] == [personal_connection.id]

        for user in (owner_a, member_a):
            response = client.get("/eld/hos/clocks", headers=_auth(user))
            assert response.status_code == 200, response.text
            assert [row["driver_name"] for row in response.json()] == ["Company A Driver"]

        for user in (owner_b, individual_b):
            response = client.get("/eld/hos/clocks", headers=_auth(user))
            assert response.status_code == 200, response.text
            assert response.json() == []

        personal_data_response = client.get("/eld/hos/clocks", headers=_auth(individual_a))
        assert personal_data_response.status_code == 200, personal_data_response.text
        assert [row["driver_name"] for row in personal_data_response.json()] == ["Individual A Driver"]

        for user in (owner_b, individual_a, individual_b):
            headers = _auth(user)
            assert client.patch(
                f"/integrations/{connection_id}",
                headers=headers,
                json={"label": "stolen"},
            ).status_code == 404
            assert client.post(f"/integrations/{connection_id}/test", headers=headers).status_code == 404
            assert client.post(f"/integrations/{connection_id}/sync", headers=headers).status_code == 404
            assert client.delete(f"/integrations/{connection_id}", headers=headers).status_code == 404

        db.refresh(connection)
        assert connection.label == "Company A ELD"
        assert db.query(EldConnection).filter(EldConnection.id == connection_id).one_or_none() is not None
    finally:
        test_users = db.query(User).filter(User.email.like(f"tenant-{suffix}-%@example.com")).all()
        test_user_ids = [user.id for user in test_users]
        test_companies = db.query(Company).filter(Company.name.like(f"Tenant {suffix}-%")).all()
        test_company_ids = [company.id for company in test_companies]
        connection_filters = []
        if test_company_ids:
            connection_filters.append(EldConnection.company_id.in_(test_company_ids))
        if test_user_ids:
            connection_filters.append(EldConnection.owner_user_id.in_(test_user_ids))
        test_connections = db.query(EldConnection).filter(or_(*connection_filters)).all() if connection_filters else []
        for test_connection in test_connections:
            delete_connection_data(db, test_connection.id)
            db.delete(test_connection)
        if test_user_ids:
            db.query(User).filter(User.id.in_(test_user_ids)).update(
                {User.company_id: None}, synchronize_session=False
            )
        if test_company_ids:
            db.query(Company).filter(Company.id.in_(test_company_ids)).update(
                {Company.owner_user_id: None}, synchronize_session=False
            )
        db.flush()
        if test_company_ids:
            db.query(Company).filter(Company.id.in_(test_company_ids)).delete(synchronize_session=False)
        if test_user_ids:
            db.query(User).filter(User.id.in_(test_user_ids)).delete(synchronize_session=False)
        db.commit()
        db.close()
