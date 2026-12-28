from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from datetime import date
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database import get_db
from app.core.config import settings
from app.models.driver import Driver
from app.models.driver_document import DriverDocument
from app.models.compliance_document import ComplianceRequirement, DriverDocumentReview
from app.models.compliance_access import DriverDepot
from app.models.truck import Truck
from app.models.trip import Trip
from app.models.user import User
from app.schemas.driver import DriverCreate, DriverDocumentRead, DriverRead, DriverUpdate
from app.schemas.trip import TripRead
from app.dependencies import get_current_user
from app.services.compliance_access import (
    accessible_depot_ids, has_workspace_access, is_depot_scoped_compliance_reader,
    require_compliance_write, require_fleet_record_read_access, require_record_access,
)
from app.services.compliance_audit import preserve_legacy_document, record_audit

router = APIRouter(prefix="/drivers", tags=["drivers"])
UPLOADS_DIR = Path(settings.DOCUMENT_UPLOADS_DIR) if settings.DOCUMENT_UPLOADS_DIR else Path(__file__).resolve().parents[2] / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_DOCUMENT_TYPES = {
    "license",
    "passport",
    "medical_report",
    "health_report",
    "drug_test",
    "other",
}


def document_file_response(document: DriverDocument):
    filename = document.stored_filename
    if Path(filename).name != filename:
        raise HTTPException(status_code=404, detail="Document file not found")
    path = UPLOADS_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Document file not found")
    return FileResponse(path, media_type="application/pdf", filename=document.original_filename,
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.get("/{driver_id}/documents/{document_id}/file")
def download_document(driver_id: int, document_id: int, db: Session = Depends(get_db),
                      current_user: User = Depends(get_current_user)):
    driver = require_fleet_record_read_access(db, current_user, "driver", driver_id)
    document = db.query(DriverDocument).filter(
        DriverDocument.id == document_id, DriverDocument.driver_id == driver.id,
        DriverDocument.company_id == driver.company_id,
    ).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return document_file_response(document)


@router.get("/", response_model=list[DriverRead])
def list_drivers(
    skip: int = 0,
    limit: int = 500,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.company_id:
        base_q = db.query(Driver).filter(Driver.company_id == current_user.company_id)
    else:
        base_q = db.query(Driver).filter(Driver.owner_user_id == current_user.id, Driver.company_id.is_(None))
    if is_depot_scoped_compliance_reader(db, current_user):
        base_q = base_q.filter(Driver.id.in_(
            db.query(DriverDepot.driver_id).filter(DriverDepot.depot_id.in_(accessible_depot_ids(db, current_user)))
        ))
    return base_q.offset(skip).limit(limit).all()


@router.post("/", response_model=DriverRead, status_code=status.HTTP_201_CREATED)
def create_driver(
    payload: DriverCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    if db.query(Driver).filter(Driver.email == payload.email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    if db.query(Driver).filter(Driver.license_number == payload.license_number).first():
        raise HTTPException(status_code=409, detail="License number already registered")

    if payload.assigned_truck_id is not None:
        if current_user.company_id:
            truck = (
                db.query(Truck)
                .filter(Truck.id == payload.assigned_truck_id, Truck.company_id == current_user.company_id)
                .first()
            )
        else:
            truck = (
                db.query(Truck)
                .filter(Truck.id == payload.assigned_truck_id, Truck.owner_user_id == current_user.id, Truck.company_id.is_(None))
                .first()
            )
        if not truck:
            raise HTTPException(status_code=404, detail="Assigned truck not found")

    driver = Driver(**payload.model_dump(), owner_user_id=current_user.id, company_id=current_user.company_id)
    db.add(driver)
    db.commit()
    db.refresh(driver)
    return driver


@router.get("/{driver_id}", response_model=DriverRead)
def get_driver(
    driver_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if is_depot_scoped_compliance_reader(db, current_user):
        return require_fleet_record_read_access(db, current_user, "driver", driver_id)
    if current_user.company_id:
        driver = db.query(Driver).filter(Driver.id == driver_id, Driver.company_id == current_user.company_id).first()
    else:
        driver = db.query(Driver).filter(Driver.id == driver_id, Driver.owner_user_id == current_user.id, Driver.company_id.is_(None)).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    return driver


@router.get("/{driver_id}/trips", response_model=list[TripRead])
def list_driver_trips(driver_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    driver = get_driver(driver_id, db, current_user)
    query = db.query(Trip).filter(Trip.driver_id == driver.id)
    if driver.company_id:
        query = query.filter(Trip.company_id == driver.company_id)
    else:
        query = query.filter(Trip.company_id.is_(None), Trip.owner_user_id == driver.owner_user_id)
    return query.order_by(Trip.scheduled_departure.desc()).all()


@router.patch("/{driver_id}", response_model=DriverRead)
def update_driver(
    driver_id: int,
    payload: DriverUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    if current_user.company_id:
        driver = db.query(Driver).filter(Driver.id == driver_id, Driver.company_id == current_user.company_id).first()
    else:
        driver = db.query(Driver).filter(Driver.id == driver_id, Driver.owner_user_id == current_user.id, Driver.company_id.is_(None)).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    update_data = payload.model_dump(exclude_unset=True)

    if "email" in update_data and update_data["email"] != driver.email:
        existing_email = db.query(Driver).filter(Driver.email == update_data["email"]).first()
        if existing_email and existing_email.id != driver.id:
            raise HTTPException(status_code=409, detail="Email already registered")

    if "license_number" in update_data and update_data["license_number"] != driver.license_number:
        existing_license = (
            db.query(Driver)
            .filter(Driver.license_number == update_data["license_number"])
            .first()
        )
        if existing_license and existing_license.id != driver.id:
            raise HTTPException(status_code=409, detail="License number already registered")

    if "assigned_truck_id" in update_data and update_data["assigned_truck_id"] is not None:
        if current_user.company_id:
            truck = db.query(Truck).filter(Truck.id == update_data["assigned_truck_id"], Truck.company_id == current_user.company_id).first()
        else:
            truck = db.query(Truck).filter(Truck.id == update_data["assigned_truck_id"], Truck.owner_user_id == current_user.id, Truck.company_id.is_(None)).first()
        if not truck:
            raise HTTPException(status_code=404, detail="Assigned truck not found")

    for field, value in update_data.items():
        setattr(driver, field, value)
    db.commit()
    db.refresh(driver)
    return driver


@router.delete("/{driver_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_driver(
    driver_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    if current_user.company_id:
        driver = db.query(Driver).filter(Driver.id == driver_id, Driver.company_id == current_user.company_id).first()
    else:
        driver = db.query(Driver).filter(Driver.id == driver_id, Driver.owner_user_id == current_user.id, Driver.company_id.is_(None)).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")

    docs_query = db.query(DriverDocument).filter(DriverDocument.driver_id == driver.id)
    if (docs_query.first()
            or db.query(ComplianceRequirement).filter(ComplianceRequirement.driver_id == driver.id).first()
            or db.query(DriverDepot).filter(DriverDepot.driver_id == driver.id).first()):
        require_record_access(db, current_user, "driver", driver_id)
        if not has_workspace_access(db, current_user):
            raise HTTPException(status_code=403, detail="Compliance management privileges required")
    if current_user.company_id:
        docs_query = docs_query.filter(DriverDocument.company_id == current_user.company_id)
    docs = docs_query.all()
    for doc in docs:
        preserve_legacy_document(db, "driver", driver, doc, user=current_user)
        record_audit(db, "driver", driver, "document_removed", user=current_user, document=doc,
                     details={"record_deleted": True})
    requirements = db.query(ComplianceRequirement).filter(ComplianceRequirement.driver_id == driver.id).all()
    if requirements:
        record_audit(db, "driver", driver, "requirements_changed", user=current_user, details={
            "before": [{"doc_type": item.doc_type, "warning_days": item.warning_days,
                        "expiry_required": item.expiry_required} for item in requirements],
            "after": [], "record_deleted": True,
        })
    document_ids = [doc.id for doc in db.query(DriverDocument).filter(DriverDocument.driver_id == driver.id).all()]
    if document_ids:
        db.query(DriverDocumentReview).filter(DriverDocumentReview.document_id.in_(document_ids)).delete(
            synchronize_session=False
        )
    db.query(ComplianceRequirement).filter(ComplianceRequirement.driver_id == driver.id).delete(
        synchronize_session=False
    )
    db.query(DriverDepot).filter(DriverDepot.driver_id == driver.id).delete(synchronize_session=False)
    db.delete(driver)
    db.commit()


@router.get("/{driver_id}/documents", response_model=list[DriverDocumentRead])
def list_driver_documents(
    driver_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    driver = require_fleet_record_read_access(db, current_user, "driver", driver_id)

    q = db.query(DriverDocument).filter(DriverDocument.driver_id == driver_id)
    if current_user.company_id:
        q = q.filter(DriverDocument.company_id == current_user.company_id)
    documents = q.order_by(DriverDocument.uploaded_at.desc()).all()
    reviews = {
        review.document_id: review.verification_status
        for review in db.query(DriverDocumentReview).filter(
            DriverDocumentReview.document_id.in_([document.id for document in documents])
        ).all()
    }
    return [
        DriverDocumentRead.model_validate(document).model_copy(
            update={"verification_status": reviews.get(document.id, "pending")}
        )
        for document in documents
    ]


@router.post("/{driver_id}/documents", response_model=DriverDocumentRead, status_code=status.HTTP_201_CREATED)
async def upload_driver_document(
    driver_id: int,
    doc_type: str = Form(...),
    expiry_date: str | None = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    driver = require_fleet_record_read_access(db, current_user, "driver", driver_id)
    return await save_driver_document(driver, doc_type, expiry_date, file, db, user=current_user)


async def save_driver_document(driver: Driver, doc_type: str, expiry_date: str | None,
                               file: UploadFile, db: Session, *, user: User | None = None):
    parsed_expiry: date | None = None
    if expiry_date:
        try:
            parsed_expiry = date.fromisoformat(expiry_date)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="expiry_date must be YYYY-MM-DD") from exc

    normalized_doc_type = (doc_type or "").strip().lower()
    configured = db.query(ComplianceRequirement).filter(
        ComplianceRequirement.driver_id == driver.id, ComplianceRequirement.doc_type == normalized_doc_type
    ).first()
    if normalized_doc_type not in ALLOWED_DOCUMENT_TYPES and not configured:
        raise HTTPException(status_code=400, detail="Unsupported document type")

    original_filename = Path((file.filename or "document.pdf").replace("\\", "/")).name.strip() or "document.pdf"
    file_ext = Path(original_filename).suffix.lower()
    content_type = (file.content_type or "").lower()
    if content_type != "application/pdf" and file_ext != ".pdf":
        raise HTTPException(status_code=400, detail="Only PDF documents are allowed")

    stored_filename = f"{uuid4().hex}.pdf"
    file_path = UPLOADS_DIR / stored_filename
    payload = await file.read(10 * 1024 * 1024 + 1)
    if not payload or not payload.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="A valid PDF file is required")
    if len(payload) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Document exceeds 10 MB")

    existing_docs = (
        db.query(DriverDocument)
        .filter(DriverDocument.driver_id == driver.id, DriverDocument.doc_type == normalized_doc_type)
        .all()
    )
    document = DriverDocument(
        driver_id=driver.id,
        doc_type=normalized_doc_type,
        original_filename=original_filename,
        stored_filename=stored_filename,
        file_url=f"/uploads/{stored_filename}",
        content_type="application/pdf",
        company_id=driver.company_id,
        expiry_date=parsed_expiry,
    )
    try:
        file_path.write_bytes(payload)
        for existing in existing_docs:
            preserve_legacy_document(db, "driver", driver, existing, user=user, driver_actor=driver if not user else None)
            db.query(DriverDocumentReview).filter(DriverDocumentReview.document_id == existing.id).delete(
                synchronize_session=False
            )
            db.delete(existing)
        db.add(document)
        db.flush()
        record_audit(db, "driver", driver, "replaced" if existing_docs else "uploaded",
                     user=user, driver_actor=driver if not user else None, document=document,
                     details={"expiry_date": parsed_expiry.isoformat() if parsed_expiry else None})
        db.commit()
    except Exception:
        db.rollback()
        file_path.unlink(missing_ok=True)
        raise
    db.refresh(document)
    return document


@router.delete("/{driver_id}/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_driver_document(
    driver_id: int,
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    driver = require_record_access(db, current_user, "driver", driver_id)
    if not has_workspace_access(db, current_user):
        raise HTTPException(status_code=403, detail="Compliance management privileges required")

    if current_user.company_id:
        document = (
            db.query(DriverDocument)
            .filter(DriverDocument.id == document_id, DriverDocument.driver_id == driver_id, DriverDocument.company_id == current_user.company_id)
            .first()
        )
    else:
        document = (
            db.query(DriverDocument)
            .filter(DriverDocument.id == document_id, DriverDocument.driver_id == driver_id,)
            .first()
        )
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    preserve_legacy_document(db, "driver", driver, document, user=current_user)
    record_audit(db, "driver", driver, "document_removed", user=current_user, document=document)

    db.query(DriverDocumentReview).filter(DriverDocumentReview.document_id == document.id).delete(
        synchronize_session=False
    )
    db.delete(document)
    db.commit()
