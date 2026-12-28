from datetime import date
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.database import SessionLocal
from app.main import app
from app.models.company import Company
from app.models.driver import Driver, LicenseClass
from app.models.receipt import Receipt
from app.models.truck import Truck
from app.models.user import AccountType, User, UserRole

client = TestClient(app)


def test_admin_can_view_and_edit_company_records_without_exposing_them_to_users():
    suffix = uuid.uuid4().hex[:10]
    db = SessionLocal()
    admin = User(
        email=f"admin-{suffix}@example.com",
        full_name="Admin",
        hashed_password="not-used",
        account_type=AccountType.individual,
        is_active=True,
        is_admin=True,
        email_verified=True,
    )
    owner = User(
        email=f"owner-{suffix}@example.com",
        full_name="Company Owner",
        hashed_password="not-used",
        account_type=AccountType.company,
        company_name=f"Company {suffix}",
        role=UserRole.owner,
        is_active=True,
    )
    other_owner = User(
        email=f"other-{suffix}@example.com",
        full_name="Other Owner",
        hashed_password="not-used",
        account_type=AccountType.company,
        company_name=f"Other Company {suffix}",
        is_active=True,
    )
    db.add_all([admin, owner, other_owner])
    db.flush()
    company = Company(name=owner.company_name, owner_user_id=owner.id)
    other_company = Company(name=other_owner.company_name, owner_user_id=other_owner.id)
    db.add_all([company, other_company])
    db.flush()
    owner.company_id = company.id
    other_owner.company_id = other_company.id
    truck = Truck(
        owner_user_id=owner.id,
        company_id=company.id,
        license_plate=f"ADMIN-{suffix}",
        make="Volvo",
        model="VNL",
        year=2022,
        capacity_tons=20,
    )
    other_truck = Truck(
        owner_user_id=other_owner.id,
        company_id=other_company.id,
        license_plate=f"OTHER-{suffix}",
        make="Volvo",
        model="VNL",
        year=2021,
        capacity_tons=20,
    )
    db.add_all([truck, other_truck])
    driver = Driver(
        owner_user_id=owner.id,
        company_id=company.id,
        full_name="Company Driver",
        email=f"driver-{suffix}@example.com",
        phone="555-0100",
        license_number=f"LICENSE-{suffix}",
        license_class=LicenseClass.A,
        license_expiry=date(2030, 1, 1),
        assigned_truck_id=truck.id,
    )
    db.add(driver)
    db.flush()
    receipt_photo = b"\xff\xd8\xffadmin-test"
    receipt = Receipt(
        driver_id=driver.id,
        truck_id=truck.id,
        vendor="Test Fuel",
        amount=Decimal("123.45"),
        receipt_date=date(2025, 1, 15),
        expense_type="Fuel",
        truck_number=truck.license_plate,
        photo=receipt_photo,
        photo_type="image/jpeg",
        status="pending",
    )
    db.add(receipt)
    db.commit()

    company_id = company.id
    other_company_id = other_company.id
    truck_id = truck.id
    other_truck_id = other_truck.id
    driver_id = driver.id
    receipt_id = receipt.id
    admin_token = create_access_token(admin.id, session_version=admin.session_version)
    owner_token = create_access_token(owner.id, session_version=owner.session_version)
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    owner_headers = {"Authorization": f"Bearer {owner_token}"}

    try:
        companies = client.get("/admin/companies", headers=admin_headers)
        assert companies.status_code == 200, companies.text
        assert {entry["id"] for entry in companies.json()} >= {company_id, other_company_id}
        company_summary = next(entry for entry in companies.json() if entry["id"] == company_id)
        assert company_summary["owner_email"] == owner.email
        assert company_summary["owner_name"] == owner.full_name
        assert company_summary["user_count"] == 1
        assert company_summary["receipt_count"] == 1

        accounts = client.get(
            f"/admin/companies/{company_id}/accounts",
            headers=admin_headers,
        )
        assert accounts.status_code == 200, accounts.text
        assert [account["email"] for account in accounts.json()] == [owner.email]
        assert accounts.json()[0]["role"] == "owner"
        assert not {"hashed_password", "password", "login_code", "email_verification_token"} & accounts.json()[0].keys()

        receipts = client.get(
            f"/admin/companies/{company_id}/receipts",
            headers=admin_headers,
        )
        assert receipts.status_code == 200, receipts.text
        assert len(receipts.json()) == 1
        receipt_data = receipts.json()[0]
        assert receipt_data["id"] == receipt_id
        assert receipt_data["driver_name"] == driver.full_name
        assert receipt_data["truck_license_plate"] == truck.license_plate
        assert receipt_data["amount"] == "123.45"
        assert "photo" not in receipt_data

        photo = client.get(
            f"/admin/companies/{company_id}/receipts/{receipt_id}/photo",
            headers=admin_headers,
        )
        assert photo.status_code == 200
        assert photo.content == receipt_photo
        assert photo.headers["cache-control"] == "no-store"
        assert client.get(
            f"/admin/companies/{other_company_id}/receipts/{receipt_id}/photo",
            headers=admin_headers,
        ).status_code == 404
        assert client.get(
            f"/admin/companies/{other_company_id}/receipts",
            headers=admin_headers,
        ).json() == []

        records = client.get(
            f"/admin/companies/{company_id}/records/trucks",
            headers=admin_headers,
        )
        assert records.status_code == 200, records.text
        assert [entry["license_plate"] for entry in records.json()] == [truck.license_plate]
        assert "company_id" not in records.json()[0]
        assert "owner_user_id" not in records.json()[0]

        update = client.patch(
            f"/admin/companies/{company_id}/records/trucks/{truck_id}",
            headers=admin_headers,
            json={"year": 2025, "license_plate": f"EDIT-{suffix}"},
        )
        assert update.status_code == 200, update.text
        assert update.json()["year"] == 2025
        assert update.json()["license_plate"] == f"EDIT-{suffix}"

        cross_company_update = client.patch(
            f"/admin/companies/{company_id}/records/trucks/{other_truck_id}",
            headers=admin_headers,
            json={"year": 2026},
        )
        assert cross_company_update.status_code == 404

        denied = client.get("/admin/companies", headers=owner_headers)
        assert denied.status_code == 403
        assert client.get(
            f"/admin/companies/{company_id}/accounts",
            headers=owner_headers,
        ).status_code == 403
        assert client.get(
            f"/admin/companies/{company_id}/receipts",
            headers=owner_headers,
        ).status_code == 403

        tenant_records = client.get("/trucks/", headers=owner_headers)
        assert tenant_records.status_code == 200, tenant_records.text
        assert {entry["license_plate"] for entry in tenant_records.json()} == {f"EDIT-{suffix}"}
    finally:
        db.rollback()
        for user in (owner, other_owner):
            user.company_id = None
        company.owner_user_id = None
        other_company.owner_user_id = None
        db.commit()
        db.delete(receipt)
        db.delete(driver)
        db.delete(truck)
        db.delete(other_truck)
        db.delete(company)
        db.delete(other_company)
        db.delete(owner)
        db.delete(other_owner)
        db.delete(admin)
        db.commit()
        db.close()
