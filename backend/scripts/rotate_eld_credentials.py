"""Re-encrypt stored ELD credentials from a legacy key to CREDENTIALS_ENCRYPTION_KEY."""

import os

from app.core.crypto import _fernet_for_key, validate_credentials_encryption_key
from app.database import SessionLocal
from app.models.eld_connection import EldConnection


def main() -> None:
    new_key = validate_credentials_encryption_key()
    legacy_key = os.environ.get("LEGACY_CREDENTIALS_ENCRYPTION_KEY")
    if not legacy_key:
        raise RuntimeError("Set LEGACY_CREDENTIALS_ENCRYPTION_KEY for the previous encryption key.")
    if legacy_key == new_key:
        raise RuntimeError("The legacy key and the new credentials encryption key must differ.")

    old_fernet = _fernet_for_key(legacy_key)
    new_fernet = _fernet_for_key(new_key)
    with SessionLocal.begin() as db:
        connections = db.query(EldConnection).all()
        for connection in connections:
            plaintext = old_fernet.decrypt(connection.credentials_encrypted.encode("utf-8"))
            connection.credentials_encrypted = new_fernet.encrypt(plaintext).decode("utf-8")

    print(f"Re-encrypted credentials for {len(connections)} ELD connection(s).")


if __name__ == "__main__":
    main()
