from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def create_sqlite_user_session_trigger(conn, *, include_account_expiry: bool = False) -> None:
    extra_columns = ", is_suspended, account_expires_at" if include_account_expiry else ""
    extra_conditions = """
          OR OLD.is_suspended IS NOT NEW.is_suspended
          OR OLD.account_expires_at IS NOT NEW.account_expires_at
    """ if include_account_expiry else ""
    conn.execute(text("DROP TRIGGER IF EXISTS users_revoke_sessions"))
    conn.execute(text(f"""
        CREATE TRIGGER IF NOT EXISTS users_revoke_sessions
        AFTER UPDATE OF role, is_admin, is_active, company_id, account_type, hashed_password{extra_columns} ON users
        WHEN OLD.role IS NOT NEW.role
          OR OLD.is_admin IS NOT NEW.is_admin
          OR OLD.is_active IS NOT NEW.is_active
          OR OLD.company_id IS NOT NEW.company_id
          OR OLD.account_type IS NOT NEW.account_type
          OR OLD.hashed_password IS NOT NEW.hashed_password
          {extra_conditions}
        BEGIN
            UPDATE users SET
                session_version = OLD.session_version + 1,
                is_suspended = CASE
                    WHEN OLD.is_active IS NOT NEW.is_active THEN NEW.is_active IS NOT 1
                    ELSE NEW.is_suspended
                END,
                login_code = NULL,
                login_code_expires = NULL
            WHERE id = NEW.id;
        END
    """))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_telemetry_packet_indexes(conn) -> None:
    conn.execute(text("""
        CREATE UNIQUE INDEX IF NOT EXISTS uq_telemetry_company_packet
        ON telemetry_events (company_id, packet_key, recorded_at)
        WHERE company_id IS NOT NULL AND packet_key IS NOT NULL
    """))
    conn.execute(text("""
        CREATE UNIQUE INDEX IF NOT EXISTS uq_telemetry_owner_packet
        ON telemetry_events (owner_user_id, packet_key, recorded_at)
        WHERE company_id IS NULL AND packet_key IS NOT NULL
    """))


def create_active_trip_indexes(conn) -> None:
    from app.models.trip import Trip

    if conn.dialect.name not in ("sqlite", "postgresql"):
        raise RuntimeError("Active trip constraints require SQLite or PostgreSQL")
    for index in Trip.__table__.indexes:
        if index.name in ("uq_trips_active_truck", "uq_trips_active_driver"):
            index.create(conn, checkfirst=True)


def create_fleet_reporting_indexes(conn) -> None:
    from app.models.alert import Alert
    from app.models.eld_data import EldDvir, EldIftaMileage
    from app.models.ifta import IFTARecord

    names = {
        "ix_alerts_company_created_at",
        "ix_eld_dvirs_company_truck_inspected", "ix_eld_dvirs_owner_truck_inspected",
        "ix_eld_ifta_company_month", "ix_eld_ifta_owner_month",
        "ix_ifta_records_company_period_start", "ix_ifta_records_owner_period_start",
    }
    for model in (Alert, EldDvir, EldIftaMileage, IFTARecord):
        for index in model.__table__.indexes:
            if index.name in names:
                index.create(conn, checkfirst=True)


def ensure_sqlite_columns() -> None:
    if not settings.DATABASE_URL.startswith("sqlite"):
        return

    required_columns: dict[str, list[str]] = {
        "users": [
            "account_type VARCHAR(20) DEFAULT 'individual'",
            "company_name VARCHAR",
            "company_id INTEGER",
            "role VARCHAR(20) DEFAULT 'user'",
            "google_id VARCHAR",
            "login_code VARCHAR",
            "login_code_expires INTEGER",
            "login_failed_attempts INTEGER DEFAULT 0",
            "login_locked_until INTEGER",
            "password_reset_code VARCHAR",
            "password_reset_expires INTEGER",
            "session_version INTEGER NOT NULL DEFAULT 0",
            "is_suspended BOOLEAN NOT NULL DEFAULT 0",
            "account_expires_at DATETIME",
        ],
        "drivers": [
            "owner_user_id INTEGER",
            "company_id INTEGER",
            "license_state VARCHAR",
            "license_issue_date DATE",
            "date_of_birth DATE",
            "address VARCHAR",
            "emergency_contact_name VARCHAR",
            "emergency_contact_phone VARCHAR",
            "notes TEXT",
            "assigned_truck_id INTEGER",
            "license_document_url VARCHAR",
            "medical_card_document_url VARCHAR",
            "additional_document_notes TEXT",
        ],
        "trucks": [
            "owner_user_id INTEGER",
            "company_id INTEGER",
            "height_inches REAL",
            "length_inches REAL",
            "status VARCHAR DEFAULT 'available'",
            "mileage_miles REAL DEFAULT 0",
            "latitude REAL",
            "longitude REAL",
            "last_telemetry_at DATETIME",
            "last_movement_at DATETIME",
            "height_m REAL",
            "length_m REAL",
            "vin VARCHAR",
            "eld_provider VARCHAR",
            "external_vehicle_id VARCHAR",
        ],
        "trips": [
            "owner_user_id INTEGER",
            "company_id INTEGER",
        ],
        "maintenance_services": [
            "owner_user_id INTEGER",
            "company_id INTEGER",
        ],
        "ifta_records": [
            "owner_user_id INTEGER",
            "company_id INTEGER",
        ],
        "routes": [
            "company_id INTEGER",
            "hazard_level VARCHAR",
            "hazard_summary VARCHAR",
            "hazard_details TEXT",
        ],
        "driver_documents": [
            "company_id INTEGER",
            "expiry_date DATE",
            "revision VARCHAR(32) NOT NULL DEFAULT 'initial'",
        ],
        "compliance_vehicle_documents": ["revision VARCHAR(32) NOT NULL DEFAULT 'initial'"],
        "receipts": [
            "truck_id INTEGER",
            "created_at DATETIME",
            "extracted_data TEXT",
        ],
        "telemetry_events": [
            "device_id VARCHAR(200)",
            "packet_key VARCHAR(210)",
        ],
        "driver_access": [
            "password_encrypted VARCHAR",
        ],
        "eld_connections": [
            "truck_id INTEGER REFERENCES trucks(id)",
            "external_vehicle_id VARCHAR",
            "auth_method VARCHAR DEFAULT 'api_token'",
            "carrier_name VARCHAR",
            "usdot_number VARCHAR",
            "driver_count INTEGER DEFAULT 0",
        ],
        "compliance_role_assignments": [
            "expires_at DATETIME",
        ],
    }

    with engine.begin() as conn:
        conn.exec_driver_sql("BEGIN IMMEDIATE")
        for table_name, column_defs in required_columns.items():
            table_info = conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            existing_columns = {row[1] for row in table_info}

            for column_def in column_defs:
                column_name = column_def.split()[0]
                if column_name not in existing_columns:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {column_def}"))
                    if table_name == "users" and column_name == "is_suspended":
                        conn.execute(text("UPDATE users SET is_suspended = 1 WHERE is_active IS NOT 1"))

        for kind, source, join, record, review in (
            ("vehicle", "compliance_vehicle_documents d", "", "d.truck_id", "d"),
            ("driver", "driver_documents d", "JOIN compliance_driver_document_reviews r ON r.document_id = d.id", "d.driver_id", "r"),
        ):
            conn.execute(text(f"""
                INSERT INTO compliance_document_review_history
                    (kind, record_id, doc_type, document_id, document_revision, verification_status,
                     review_note, reviewed_by_user_id, reviewed_at)
                SELECT :kind, {record}, d.doc_type, d.id, d.revision, {review}.verification_status,
                       {review}.review_note, {review}.reviewed_by_user_id, {review}.reviewed_at
                FROM {source} {join}
                WHERE {review}.reviewed_at IS NOT NULL AND {review}.verification_status IN ('verified', 'rejected')
                  AND NOT EXISTS (
                    SELECT 1 FROM compliance_document_review_history h
                    WHERE h.kind = :kind AND h.record_id = {record} AND h.document_id = d.id
                      AND h.reviewed_at = {review}.reviewed_at
                  )
            """), {"kind": kind})

        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_eld_connections_truck_id ON eld_connections (truck_id)"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_eld_company_vehicle ON eld_connections (company_id, provider, external_vehicle_id) WHERE truck_id IS NOT NULL AND company_id IS NOT NULL"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_eld_owner_vehicle ON eld_connections (owner_user_id, provider, external_vehicle_id) WHERE truck_id IS NOT NULL AND company_id IS NULL"))
        create_sqlite_user_session_trigger(conn, include_account_expiry=True)
        create_telemetry_packet_indexes(conn)
        create_active_trip_indexes(conn)
        create_fleet_reporting_indexes(conn)
