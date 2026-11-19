import uuid

from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.database import SessionLocal
from app.main import app
from app.models.company import Company
from app.models.truck import Truck
from app.models.user import AccountType, User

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
    db.commit()

    company_id = company.id
    other_company_id = other_company.id
    truck_id = truck.id
    other_truck_id = other_truck.id
    admin_token = create_access_token(admin.id)
    owner_token = create_access_token(owner.id)
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    owner_headers = {"Authorization": f"Bearer {owner_token}"}

    try:
        companies = client.get("/admin/companies", headers=admin_headers)
        assert companies.status_code == 200, companies.text
        assert {entry["id"] for entry in companies.json()} >= {company_id, other_company_id}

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
        db.delete(truck)
        db.delete(other_truck)
        db.delete(company)
        db.delete(other_company)
        db.delete(owner)
        db.delete(other_owner)
        db.delete(admin)
        db.commit()
        db.close()
