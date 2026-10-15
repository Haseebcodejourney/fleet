import pytest

from app.core.config import settings
from app.core.crypto import decrypt_secret, encrypt_secret, validate_credentials_encryption_key


def test_encrypted_credentials_round_trip():
    encrypted = encrypt_secret("company-provider-token")

    assert encrypted != "company-provider-token"
    assert decrypt_secret(encrypted) == "company-provider-token"


def test_encryption_requires_a_dedicated_key(monkeypatch):
    monkeypatch.setattr(settings, "CREDENTIALS_ENCRYPTION_KEY", None)

    with pytest.raises(RuntimeError, match="must be set"):
        validate_credentials_encryption_key()


def test_encryption_key_must_be_distinct_and_long_enough(monkeypatch):
    monkeypatch.setattr(settings, "CREDENTIALS_ENCRYPTION_KEY", settings.SECRET_KEY)
    with pytest.raises(RuntimeError, match="different"):
        validate_credentials_encryption_key()

    monkeypatch.setattr(settings, "CREDENTIALS_ENCRYPTION_KEY", "too-short")
    with pytest.raises(RuntimeError, match="at least 32"):
        validate_credentials_encryption_key()
