import uuid

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models.company import Company
from app.models.truck import Truck
from app.models.user import User
import app.routers.auth as auth_router


client = TestClient(app)


def test_company_accounts_verify_login_and_only_access_their_own_fleet(monkeypatch):
    suffix = uuid.uuid4().hex[:12]
    accounts = [
        {
            "email": f"company-a-{suffix}@example.com",
            "full_name": "Company A Owner",
            "password": "CompanyA123!",
            "account_type": "company",
            "company_name": f"Company A {suffix}",
        },
        {
            "email": f"company-b-{suffix}@example.com",
            "full_name": "Company B Owner",
            "password": "CompanyB123!",
            "account_type": "company",
            "company_name": f"Company B {suffix}",
        },
    ]
    monkeypatch.setattr(auth_router, "send_registration_code_email", lambda *args: True)
    db = SessionLocal()
    user_ids: list[int] = []
    company_ids: list[int] = []
    truck_ids: list[int] = []

    try:
        registered_users = []
        for account in accounts:
            response = client.post("/auth/register", json=account)
            assert response.status_code == 201, response.text
            registered_users.append(
                db.query(User).filter(User.email == account["email"]).one()
            )

        user_ids = [user.id for user in registered_users]
        company_ids = [user.company_id for user in registered_users]
        assert all(company_ids)
        assert company_ids[0] != company_ids[1]
        assert [user.role.value for user in registered_users] == ["owner", "owner"]

        for account, user in zip(accounts, registered_users):
            assert client.post(
                "/auth/login",
                json={"email": account["email"], "password": account["password"]},
            ).status_code == 403

            verification = client.post(
                "/auth/verify-registration-code",
                json={
                    "email": account["email"],
                    "code": user.email_verification_token,
                },
            )
            assert verification.status_code == 200, verification.text

        tokens = []
        for account in accounts:
            response = client.post(
                "/auth/login",
                json={"email": account["email"], "password": account["password"]},
            )
            assert response.status_code == 200, response.text
            tokens.append(response.json()["access_token"])

        for account, token in zip(accounts, tokens):
            profile = client.get(
                "/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert profile.status_code == 200
            assert profile.json()["company_name"] == account["company_name"]
            assert profile.json()["account_type"] == "company"

        truck_plates = [f"A-{suffix[:8]}", f"B-{suffix[:8]}"]
        for token, plate in zip(tokens, truck_plates):
            response = client.post(
                "/trucks/",
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "license_plate": plate,
                    "make": "Freightliner",
                    "model": "Cascadia",
                    "year": 2024,
                    "capacity_tons": 24,
                },
            )
            assert response.status_code == 201, response.text
            truck_ids.append(response.json()["id"])

        for token, own_plate, other_plate in (
            (tokens[0], truck_plates[0], truck_plates[1]),
            (tokens[1], truck_plates[1], truck_plates[0]),
        ):
            response = client.get(
                "/trucks/",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert response.status_code == 200, response.text
            visible_plates = {truck["license_plate"] for truck in response.json()}
            assert own_plate in visible_plates
            assert other_plate not in visible_plates
    finally:
        if truck_ids:
            db.query(Truck).filter(Truck.id.in_(truck_ids)).delete(synchronize_session=False)
        if company_ids:
            db.query(Company).filter(Company.id.in_(company_ids)).delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_company_registration_allows_login_when_verification_cannot_be_delivered(monkeypatch):
    suffix = uuid.uuid4().hex[:12]
    email = f"undeliverable-{suffix}@example.com"
    company_name = f"Undeliverable Company {suffix}"
    monkeypatch.setattr(auth_router, "send_registration_code_email", lambda *args: False)
    monkeypatch.setattr(auth_router, "notify_webhook", lambda payload: False)

    response = client.post(
        "/auth/register",
        json={
            "email": email,
            "full_name": "Undeliverable Owner",
            "password": "Undeliverable123!",
            "account_type": "company",
            "company_name": company_name,
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["is_active"] is True

    login = client.post(
        "/auth/login",
        json={"email": email, "password": "Undeliverable123!"},
    )
    assert login.status_code == 200, login.text

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).one()
        company = db.query(Company).filter(Company.name == company_name).one()
        assert user.company_id == company.id
        assert user.is_active is True
        assert user.email_verified is False
        assert user.email_verification_token is None
    finally:
        if "user" in locals():
            user.company_id = None
        if "company" in locals():
            company.owner_user_id = None
        db.commit()
        if "user" in locals():
            db.delete(user)
        if "company" in locals():
            db.delete(company)
        db.commit()
        db.close()
