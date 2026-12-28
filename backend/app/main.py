from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pathlib import Path

from app.database import engine, Base, ensure_sqlite_columns, SessionLocal
from app.core.crypto import validate_credentials_encryption_key
from app.core.security import hash_password
from app.models.user import AccountType, User
from app.routers import receipts
from app.models.driver_document import DriverDocument
from app.dependencies import get_current_user
from app.services.compliance_access import require_record_access
from app.database import get_db
from app.routers import (
    auth,
    admin,
    trucks,
    drivers,
    driver_portal,
    trips,
    routes,
    maintenance,
    ifta,
    alerts,
    geofences,
    telemetry,
    maintenance_schedules,
    hazards,
    integrations,
    eld,
    legal,
    contact,
    compliance_access,
    compliance,
    compliance_documents,
    compliance_audit,
    reports,
)
import asyncio
from app.tasks.expiry_checker import start_expiry_checker

# Import models so SQLAlchemy registers them before create_all
import app.models  # noqa: F401

app = FastAPI(
    title="Truck Fleet Management API",
    version="1.0.0",
    description="API for managing trucks, drivers, and trips",
)

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://localhost:5176",
        "http://127.0.0.1:5176",
        "https://tkapesa.github.io",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def ensure_demo_user(db: Session) -> None:
    demo_email = "demo@truckappdemo.com"
    existing = db.query(User).filter(User.email == demo_email).first()
    if existing:
        # Do not reactivate a suspended demo account on startup.
        if existing.is_active:
            existing.email_verified = True
            db.add(existing)
            db.commit()
        return

    demo_user = User(
        email=demo_email,
        full_name="Demo Driver",
        hashed_password=hash_password("Demo123!"),
        account_type=AccountType.individual,
        company_name=None,
        is_active=True,
        is_admin=False,
        email_verified=True,
    )
    db.add(demo_user)
    db.commit()


@app.on_event("startup")
def create_tables():
    validate_credentials_encryption_key()
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()
    db = SessionLocal()
    try:
        ensure_demo_user(db)
    finally:
        db.close()

    # Ensure Alembic migrations are applied in test/dev when running programmatically
    # For tests we attempt to apply the simple schema changes via ensure_sqlite_columns


@app.on_event("startup")
async def start_background_tasks():
    asyncio.create_task(start_expiry_checker())


app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(trucks.router)
app.include_router(drivers.router)
app.include_router(driver_portal.router)
app.include_router(receipts.router)
app.include_router(receipts.review_router)
app.include_router(receipts.activity_router)
app.include_router(trips.router)
app.include_router(routes.router)
app.include_router(maintenance.router)
app.include_router(ifta.router)
app.include_router(alerts.router)
app.include_router(geofences.router)
app.include_router(telemetry.router)
app.include_router(maintenance_schedules.router)
app.include_router(hazards.router)
app.include_router(integrations.router)
app.include_router(eld.router)
app.include_router(legal.router)
app.include_router(contact.router)
app.include_router(compliance_access.router)
app.include_router(compliance.router)
app.include_router(compliance_documents.router)
app.include_router(compliance_audit.router)
app.include_router(reports.router)

@app.get("/uploads/{filename}")
def download_legacy_document(filename: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    document = db.query(DriverDocument).filter(DriverDocument.stored_filename == filename).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    driver = require_record_access(db, user, "driver", document.driver_id)
    if document.company_id != driver.company_id:
        raise HTTPException(status_code=404, detail="Document not found")
    return drivers.document_file_response(document)


@app.get("/", tags=["health"])
def health_check():
    return {"status": "ok", "message": "Truck Fleet API is running"}
