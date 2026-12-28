import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core.security import create_access_token, hash_password
from app.database import SessionLocal
from app.main import app
from app.models.user import User, UserRole
import app.routers.auth as auth_router
import app.dependencies as dependencies


client = TestClient(app)


def test_sessions_are_revoked_on_security_changes(monkeypatch):
    suffix = uuid.uuid4().hex[:10]
    email = f"session-{suffix}@example.com"
    password = "OriginalPassword123!"
    monkeypatch.setattr(auth_router, "send_password_reset_code_email", lambda *args: True)
    db = SessionLocal()
    try:
        user = User(email=email, full_name="Session User", hashed_password=hash_password(password),
                    is_active=True, email_verified=True, role=UserRole.admin, is_admin=True)
        db.add(user)
        db.commit()
        db.refresh(user)
        user_id = user.id

        def login():
            response = client.post("/auth/login", json={"email": email, "password": password})
            assert response.status_code == 200, response.text
            return {"Authorization": f"Bearer {response.json()['access_token']}"}

        headers = login()
        assert client.get("/auth/me", headers=headers).status_code == 200
        db.execute(update(User).where(User.id == user_id).values(role=UserRole.user, is_admin=False))
        db.commit()
        assert client.get("/auth/me", headers=headers).status_code == 401
        db.execute(update(User).where(User.id == user_id).values(role=UserRole.admin, is_admin=True))
        db.commit()
        assert client.get("/auth/me", headers=headers).status_code == 401

        headers = login()
        db.execute(update(User).where(User.id == user_id).values(is_active=False))
        db.commit()
        assert client.get("/auth/me", headers=headers).status_code == 401
        db.execute(update(User).where(User.id == user_id).values(is_active=True))
        db.commit()
        assert client.get("/auth/me", headers=headers).status_code == 401

        headers = login()
        assert client.post("/auth/forgot-password", json={"email": email}).status_code == 200
        db.expire_all()
        code = db.get(User, user_id).password_reset_code
        response = client.post("/auth/reset-password", json={
            "email": email, "code": code, "password": "ReplacementPassword123!",
        })
        assert response.status_code == 200, response.text
        assert client.get("/auth/me", headers=headers).status_code == 401
        password = "ReplacementPassword123!"
        assert client.get("/auth/me", headers=login()).status_code == 200

        legacy = create_access_token(user_id)
        assert client.get("/auth/me", headers={"Authorization": f"Bearer {legacy}"}).status_code == 401
        db.expire_all()
        expired = create_access_token(
            user_id, expires_delta=timedelta(seconds=-1),
            session_version=db.get(User, user_id).session_version,
        )
        assert client.get("/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    finally:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_suspended_unverified_account_cannot_verify_or_resend(monkeypatch):
    email = f"suspended-{uuid.uuid4().hex[:10]}@example.com"
    monkeypatch.setattr(auth_router, "send_registration_code_email", lambda *args: True)
    db = SessionLocal()
    try:
        user = User(email=email, full_name="Suspended User", hashed_password="unused",
                    is_active=True, email_verified=False, email_verification_token="123456")
        db.add(user)
        db.commit()
        db.execute(update(User).where(User.email == email).values(is_active=False))
        db.commit()
        assert client.post("/auth/verify-registration-code", json={
            "email": email, "code": "123456",
        }).status_code == 403
        assert client.post("/auth/verify-email", json={"token": "123456"}).status_code == 403
        client.post("/auth/resend-verification", json={"email": email})
        db.expire_all()
        assert not db.query(User).filter(User.email == email).one().is_active
    finally:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_suspension_and_account_expiry_revoke_sessions(monkeypatch):
    email = f"expiry-{uuid.uuid4().hex[:10]}@example.com"
    password = "OriginalPassword123!"
    db = SessionLocal()
    try:
        user = User(email=email, full_name="Expiry User", hashed_password=hash_password(password),
                    is_active=True, email_verified=True)
        db.add(user)
        db.commit()
        db.refresh(user)
        user_id = user.id

        def login():
            return client.post("/auth/login", json={"email": email, "password": password})

        def headers(response):
            assert response.status_code == 200, response.text
            return {"Authorization": f"Bearer {response.json()['access_token']}"}

        token = headers(login())
        db.execute(update(User).where(User.id == user_id).values(is_suspended=True))
        db.commit()
        assert client.get("/auth/me", headers=token).status_code == 401
        assert client.get("/trucks/", headers=token).status_code == 401
        assert login().status_code == 403
        db.execute(update(User).where(User.id == user_id).values(is_suspended=False))
        db.commit()
        assert client.get("/auth/me", headers=token).status_code == 401

        future = datetime.now(timezone.utc) + timedelta(hours=1)
        db.execute(update(User).where(User.id == user_id).values(account_expires_at=future))
        db.commit()
        token = headers(login())
        assert client.get("/auth/me", headers=token).status_code == 200

        class AfterExpiry(datetime):
            @classmethod
            def now(cls, tz=None):
                return future + timedelta(seconds=1)

        with monkeypatch.context() as clock:
            clock.setattr(dependencies, "datetime", AfterExpiry)
            assert client.get("/auth/me", headers=token).status_code == 401
            assert login().status_code == 403

        past = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.execute(update(User).where(User.id == user_id).values(account_expires_at=past))
        db.commit()
        assert client.get("/auth/me", headers=token).status_code == 401
        assert login().status_code == 403
        db.expire_all()
        current_version = db.get(User, user_id).session_version
        expired_account_token = create_access_token(user_id, session_version=current_version)
        assert client.get("/auth/me", headers={"Authorization": f"Bearer {expired_account_token}"}).status_code == 401
        db.execute(update(User).where(User.id == user_id).values(account_expires_at=future))
        db.commit()
        assert client.get("/auth/me", headers=token).status_code == 401
        assert client.get("/auth/me", headers=headers(login())).status_code == 200
    finally:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
        db.close()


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
