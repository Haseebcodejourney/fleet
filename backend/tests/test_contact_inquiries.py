import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token
from app.database import Base, get_db
from app.main import app
from app.models.contact_inquiry import ContactInquiry
from app.models.user import User


@pytest.fixture
def contact_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    previous_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app), TestingSessionLocal
    finally:
        if previous_override is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = previous_override
        engine.dispose()


def valid_payload():
    return {
        "fleet_size": "21–50",
        "name": "Fleet QA",
        "role": "Operations manager",
        "phone": None,
        "email": "fleet-qa@example.com",
        "company": "QA Transport",
        "help": "Schedule an AtondaFleet demo",
    }


def test_contact_inquiry_is_saved_and_available_to_admin(contact_client):
    client, session_factory = contact_client
    response = client.post("/contact-inquiries", json=valid_payload())

    assert response.status_code == 201, response.text
    created = response.json()
    assert created["id"] > 0
    assert created["created_at"]

    with session_factory() as db:
        record = db.get(ContactInquiry, created["id"])
        assert record.fleet_size == "21–50"
        assert record.phone is None
        assert record.status == "new"

        admin = User(
            email="contact-admin@example.invalid",
            full_name="Contact Admin",
            hashed_password="not-used",
            is_admin=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        token = create_access_token(admin.id, session_version=admin.session_version)

    listed = client.get(
        "/admin/contact-inquiries",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert listed.status_code == 200, listed.text
    assert listed.json()[0]["fleet_size"] == "21–50"
    assert listed.json()[0]["email"] == "fleet-qa@example.com"


@pytest.mark.parametrize(
    "overrides",
    [
        {"fleet_size": "500+"},
        {"email": "not-an-email"},
        {"help": "Please call me"},
    ],
)
def test_contact_inquiry_rejects_invalid_values(contact_client, overrides):
    client, _ = contact_client
    payload = {**valid_payload(), **overrides}

    response = client.post("/contact-inquiries", json=payload)

    assert response.status_code == 422


def test_admin_inquiry_list_requires_admin_auth(contact_client):
    client, _ = contact_client

    response = client.get("/admin/contact-inquiries")

    assert response.status_code == 403
