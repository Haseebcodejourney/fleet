import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

import app.dependencies as dependencies
from app.database import SessionLocal
from app.main import app
from app.models.user import User
import app.routers.auth as auth_router


client = TestClient(app)


class GoogleTokenInfoResponse:
    def __init__(self, claims):
        self.claims = claims

    def raise_for_status(self):
        return None

    def json(self):
        return self.claims


def test_google_login_checks_audience_and_requires_code_delivery(monkeypatch):
    suffix = uuid.uuid4().hex[:12]
    matching_email = f"google-{suffix}@example.com"
    undeliverable_email = f"google-undeliverable-{suffix}@example.com"
    claims = {
        "email": matching_email,
        "email_verified": "true",
        "sub": f"google-sub-{suffix}",
        "name": "Google Test User",
        "aud": "fleet-web-client.apps.googleusercontent.com",
    }
    sent_codes = []
    monkeypatch.setattr(auth_router.settings, "GOOGLE_CLIENT_ID", claims["aud"])
    monkeypatch.setattr(
        auth_router.httpx,
        "get",
        lambda *args, **kwargs: GoogleTokenInfoResponse(claims),
    )
    monkeypatch.setattr(
        auth_router,
        "send_login_code_email",
        lambda email, full_name, code: sent_codes.append((email, code)) or True,
    )

    try:
        claims["aud"] = "another-client.apps.googleusercontent.com"
        mismatch = client.post("/auth/google-login", json={"id_token": "google-id-token"})
        assert mismatch.status_code == 400
        assert mismatch.json()["detail"] == "Google ID token audience mismatch"

        claims["aud"] = "fleet-web-client.apps.googleusercontent.com"
        accepted = client.post("/auth/google-login", json={"id_token": "google-id-token"})
        assert accepted.status_code == 200
        assert accepted.json()["email"] == matching_email
        assert sent_codes[0][0] == matching_email

        verified = client.post(
            "/auth/verify-login-code",
            json={"email": matching_email, "code": sent_codes[0][1]},
        )
        assert verified.status_code == 200
        assert verified.json()["token_type"] == "bearer"

        claims["email"] = undeliverable_email
        monkeypatch.setattr(auth_router, "send_login_code_email", lambda *args: False)
        monkeypatch.setattr(auth_router, "notify_webhook", lambda payload: False)
        undeliverable = client.post(
            "/auth/google-login", json={"id_token": "google-id-token"}
        )
        assert undeliverable.status_code == 503
        assert undeliverable.json()["detail"].startswith("Sign-in code could not be delivered")

        db = SessionLocal()
        try:
            user = db.query(User).filter(User.email == undeliverable_email).one()
            assert user.login_code is None
            assert user.login_code_expires is None
        finally:
            db.query(User).filter(User.email.in_([matching_email, undeliverable_email])).delete(
                synchronize_session=False
            )
            db.commit()
            db.close()
    finally:
        db = SessionLocal()
        db.query(User).filter(User.email.in_([matching_email, undeliverable_email])).delete(
            synchronize_session=False
        )
        db.commit()
        db.close()


def test_google_login_does_not_reactivate_inactive_account(monkeypatch):
    suffix = uuid.uuid4().hex[:12]
    email = f"disabled-google-{suffix}@example.com"
    claims = {
        "email": email, "email_verified": "true", "sub": f"google-sub-{suffix}",
        "aud": "fleet-web-client.apps.googleusercontent.com",
    }
    monkeypatch.setattr(auth_router.settings, "GOOGLE_CLIENT_ID", claims["aud"])
    monkeypatch.setattr(auth_router.httpx, "get", lambda *args, **kwargs: GoogleTokenInfoResponse(claims))
    monkeypatch.setattr(auth_router, "send_login_code_email", lambda *args: True)
    db = SessionLocal()
    try:
        db.add(User(email=email, full_name="Disabled User", hashed_password="unused",
                    is_active=False, email_verified=True))
        db.commit()
        response = client.post("/auth/google-login", json={"id_token": "google-id-token"})
        assert response.status_code == 403
        db.expire_all()
        assert not db.query(User).filter(User.email == email).one().is_active
    finally:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_google_sign_in_rejects_account_that_expires_before_code_verification(monkeypatch):
    email = f"expired-google-{uuid.uuid4().hex[:12]}@example.com"
    claims = {
        "email": email, "email_verified": "true", "sub": "google-sub",
        "aud": "fleet-web-client.apps.googleusercontent.com",
    }
    future = datetime.now(timezone.utc) + timedelta(hours=1)
    codes = []
    monkeypatch.setattr(auth_router.settings, "GOOGLE_CLIENT_ID", claims["aud"])
    monkeypatch.setattr(auth_router.httpx, "get", lambda *args, **kwargs: GoogleTokenInfoResponse(claims))
    monkeypatch.setattr(auth_router, "send_login_code_email", lambda email, name, code: codes.append(code) or True)
    db = SessionLocal()
    try:
        db.add(User(email=email, full_name="Expiring User", hashed_password="unused",
                    is_active=True, email_verified=True, account_expires_at=future))
        db.commit()
        assert client.post("/auth/google-login", json={"id_token": "google-id-token"}).status_code == 200

        class AfterExpiry(datetime):
            @classmethod
            def now(cls, tz=None):
                return future + timedelta(seconds=1)

        monkeypatch.setattr(dependencies, "datetime", AfterExpiry)
        assert client.post("/auth/google-login", json={"id_token": "google-id-token"}).status_code == 403
        assert client.post("/auth/verify-login-code", json={"email": email, "code": codes[0]}).status_code == 403
    finally:
        db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()
        db.close()