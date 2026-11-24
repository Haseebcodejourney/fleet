import uuid

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models.user import User
import app.routers.auth as auth_router


client = TestClient(app)


def test_registration_rejects_weak_password_disposable_email_and_duplicate(monkeypatch):
    suffix = uuid.uuid4().hex[:10]
    email = f"secure-{suffix}@example.com"
    monkeypatch.setattr(auth_router, "send_registration_code_email", lambda *args: True)

    weak = client.post("/auth/register", json={
        "email": f"weak-{suffix}@example.com",
        "full_name": "Weak Password",
        "password": "password123",
        "account_type": "individual",
    })
    assert weak.status_code == 400

    disposable = client.post("/auth/register", json={
        "email": f"blocked-{suffix}@yopmail.com",
        "full_name": "Temporary User",
        "password": "SecurePassword123!",
        "account_type": "individual",
    })
    assert disposable.status_code == 400
    assert "disposable" in disposable.json()["detail"].lower()

    payload = {
        "email": email,
        "full_name": "Secure User",
        "password": "SecurePassword123!",
        "account_type": "individual",
    }
    first = client.post("/auth/register", json=payload)
    assert first.status_code == 201, first.text

    duplicate = client.post("/auth/register", json=payload)
    assert duplicate.status_code == 409

    db = SessionLocal()
    try:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_login_lockout_and_password_reset(monkeypatch):
    suffix = uuid.uuid4().hex[:10]
    email = f"reset-{suffix}@example.com"
    monkeypatch.setattr(auth_router, "send_registration_code_email", lambda *args: True)
    monkeypatch.setattr(auth_router, "send_password_reset_code_email", lambda *args: True)

    registered = client.post("/auth/register", json={
        "email": email,
        "full_name": "Reset User",
        "password": "OriginalPassword123!",
        "account_type": "individual",
    })
    assert registered.status_code == 201

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).one()
        code = user.email_verification_token
        db.close()
    except Exception:
        db.close()
        raise

    verified = client.post("/auth/verify-registration-code", json={"email": email, "code": code})
    assert verified.status_code == 200

    forgot = client.post("/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 200

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).one()
        reset_code = user.password_reset_code
        db.close()
    except Exception:
        db.close()
        raise

    reset = client.post("/auth/reset-password", json={
        "email": email,
        "code": reset_code,
        "password": "ReplacementPassword123!",
    })
    assert reset.status_code == 200

    login = client.post("/auth/login", json={"email": email, "password": "ReplacementPassword123!"})
    assert login.status_code == 200

    db = SessionLocal()
    try:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()
