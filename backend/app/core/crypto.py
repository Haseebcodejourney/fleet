import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings


def _fernet_for_key(raw: str) -> Fernet:
    raw = raw.encode("utf-8")
    digest = hashlib.sha256(raw).digest()
    key = base64.urlsafe_b64encode(digest)
    return Fernet(key)


def validate_credentials_encryption_key() -> str:
    raw = settings.CREDENTIALS_ENCRYPTION_KEY
    if not raw:
        raise RuntimeError(
            "CREDENTIALS_ENCRYPTION_KEY must be set to a dedicated random value before starting the API."
        )
    if raw == settings.SECRET_KEY or raw == "change-this-to-a-long-random-secret-key":
        raise RuntimeError("CREDENTIALS_ENCRYPTION_KEY must be different from the application SECRET_KEY.")
    if len(raw) < 32:
        raise RuntimeError("CREDENTIALS_ENCRYPTION_KEY must contain at least 32 characters.")
    return raw


def _fernet() -> Fernet:
    return _fernet_for_key(validate_credentials_encryption_key())


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_secret(token: str) -> str:
    try:
        return _fernet().decrypt(token.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored credentials") from exc


def mask_secret(value: str) -> str:
    cleaned = (value or "").strip()
    if len(cleaned) <= 4:
        return "••••"
    return f"••••{cleaned[-4:]}"
