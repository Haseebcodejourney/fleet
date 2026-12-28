import json
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.compliance_document import ComplianceRequirement, DocumentReviewHistory, DriverDocumentReview, VehicleDocument
from app.models.driver import Driver
from app.models.driver_document import DriverDocument
from app.models.user import User
from app.routers.driver_portal import current_driver
from app.routers.drivers import UPLOADS_DIR, document_file_response, save_driver_document
from app.services.compliance_access import (
    can_review_record, has_workspace_access, require_compliance_record_access, require_compliance_write,
    require_record_access,
)
from app.services.compliance_audit import preserve_legacy_document, record_audit
from app.routers.compliance_audit import visible_events

router = APIRouter(tags=["compliance documents"])
Kind = Literal["vehicle", "driver"]
MAX_FILE_SIZE = 10 * 1024 * 1024


class DocumentUpdate(BaseModel):
    expiry_date: date | None


class DocumentReview(BaseModel):
    status: Literal["verified", "rejected"]
    note: str | None = Field(default=None, max_length=1000)
    revision: str = Field(min_length=1, max_length=32)


def accessible_document(db: Session, user: User, kind: Kind, document_id: int):
    model = VehicleDocument if kind == "vehicle" else DriverDocument
    document = db.get(model, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    record_id = document.truck_id if kind == "vehicle" else document.driver_id
    record = require_compliance_record_access(db, user, kind, record_id)
    if kind == "driver" and document.company_id != record.company_id:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


def reset_review(db: Session, kind: Kind, document) -> None:
    if kind == "driver":
        review = db.get(DriverDocumentReview, document.id)
        if review:
            db.delete(review)
    else:
        document.verification_status = "pending"
        document.review_note = None
        document.reviewed_by_user_id = None
        document.reviewed_at = None
    document.revision = uuid4().hex


@router.post("/compliance/documents/vehicle/{truck_id}", status_code=201)
async def upload_vehicle_document(
    truck_id: int,
    doc_type: str = Form(...),
    expiry_date: date | None = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_compliance_write(db, user)
    truck = require_record_access(db, user, "vehicle", truck_id)
    normalized_type = doc_type.strip().lower()
    requirement = db.query(ComplianceRequirement).filter(
        ComplianceRequirement.truck_id == truck_id, ComplianceRequirement.doc_type == normalized_type
    ).first()
    if not requirement:
        raise HTTPException(status_code=400, detail="Document type is not configured for this vehicle")
    filename = Path((file.filename or "document.pdf").replace("\\", "/")).name.strip() or "document.pdf"
    if file.content_type != "application/pdf" and Path(filename).suffix.lower() != ".pdf":
        raise HTTPException(status_code=400, detail="Only PDF documents are allowed")
    content = await file.read(MAX_FILE_SIZE + 1)
    if not content or not content.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="A valid PDF file is required")
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Document exceeds 10 MB")
    stored = f"{uuid4().hex}.pdf"
    path = UPLOADS_DIR / stored
    old = db.query(VehicleDocument).filter(
        VehicleDocument.truck_id == truck_id, VehicleDocument.doc_type == normalized_type
    ).first()
    try:
        path.write_bytes(content)
        if old:
            preserve_legacy_document(db, "vehicle", truck, old, user=user)
            db.execute(update(VehicleDocument).where(VehicleDocument.id == old.id).values(
                original_filename=filename, stored_filename=stored, expiry_date=expiry_date,
                uploaded_at=datetime.now(timezone.utc), verification_status="pending", review_note=None,
                reviewed_by_user_id=None, reviewed_at=None, revision=uuid4().hex,
            ))
            document = old
        else:
            document = VehicleDocument(
                truck_id=truck_id, doc_type=normalized_type, original_filename=filename,
                stored_filename=stored, expiry_date=expiry_date, verification_status="pending",
            )
            db.add(document)
        db.flush()
        record_audit(db, "vehicle", truck, "replaced" if old else "uploaded", user=user,
                     document=document, details={"expiry_date": expiry_date.isoformat() if expiry_date else None})
        db.commit()
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise
    db.refresh(document)
    return {"id": document.id, "verification_status": "pending"}


@router.post("/driver-portal/documents", status_code=201)
async def upload_own_document(
    doc_type: str = Form(...),
    expiry_date: str | None = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    driver: Driver = Depends(current_driver),
):
    document = await save_driver_document(driver, doc_type, expiry_date, file, db)
    return {"id": document.id, "verification_status": "pending"}


@router.get("/driver-portal/document-requirements")
def own_document_requirements(db: Session = Depends(get_db), driver: Driver = Depends(current_driver)):
    requirements = db.query(ComplianceRequirement).filter(
        ComplianceRequirement.driver_id == driver.id
    ).order_by(ComplianceRequirement.doc_type).all()
    return [{"doc_type": item.doc_type, "warning_days": item.warning_days,
             "expiry_required": item.expiry_required} for item in requirements]


@router.get("/compliance/documents/{kind}/{document_id}/file")
def download_compliance_document(kind: Kind, document_id: int, db: Session = Depends(get_db),
                                 user: User = Depends(get_current_user)):
    document = accessible_document(db, user, kind, document_id)
    if kind == "driver":
        return document_file_response(document)
    if Path(document.stored_filename).name != document.stored_filename:
        raise HTTPException(status_code=404, detail="Document file not found")
    path = UPLOADS_DIR / document.stored_filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Document file not found")
    return FileResponse(path, media_type="application/pdf", filename=document.original_filename,
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.patch("/compliance/documents/{kind}/{document_id}")
def update_document(kind: Kind, document_id: int, payload: DocumentUpdate, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    require_compliance_write(db, user)
    document = accessible_document(db, user, kind, document_id)
    if not has_workspace_access(db, user):
        raise HTTPException(status_code=403, detail="Compliance management privileges required")
    record = require_record_access(db, user, kind, document.truck_id if kind == "vehicle" else document.driver_id)
    previous_expiry = document.expiry_date
    if kind == "vehicle":
        db.execute(update(VehicleDocument).where(VehicleDocument.id == document.id).values(
            expiry_date=payload.expiry_date, verification_status="pending", review_note=None,
            reviewed_by_user_id=None, reviewed_at=None, revision=uuid4().hex,
        ))
    else:
        document.expiry_date = payload.expiry_date
        reset_review(db, kind, document)
    record_audit(db, kind, record, "expiry_corrected", user=user, document=document, details={
        "previous": previous_expiry.isoformat() if previous_expiry else None,
        "current": payload.expiry_date.isoformat() if payload.expiry_date else None,
    })
    db.commit()
    return {"id": document.id, "expiry_date": document.expiry_date, "verification_status": "pending"}


@router.get("/compliance/documents/{kind}/{record_id}/history")
def document_review_history(kind: Kind, record_id: int, db: Session = Depends(get_db),
                            user: User = Depends(get_current_user)):
    from app.models.compliance_document import ComplianceAuditEvent
    entries = visible_events(db, user).filter(
        ComplianceAuditEvent.kind == kind, ComplianceAuditEvent.record_id == record_id,
        ComplianceAuditEvent.action.in_(("verified", "rejected")),
    ).order_by(ComplianceAuditEvent.occurred_at.desc(), ComplianceAuditEvent.id.desc()).all()
    if not entries:
        raise HTTPException(status_code=404, detail="Review history not found")
    return [{
        "id": entry.id, "doc_type": entry.doc_type, "document_id": entry.document_id,
        "document_revision": json.loads(entry.details)["document_revision"],
        "verification_status": entry.action, "review_note": entry.reason, "reviewed_by_user_id": entry.actor_id,
        "reviewed_at": entry.occurred_at,
    } for entry in entries]


@router.post("/compliance/documents/{kind}/{document_id}/review")
def review_document(kind: Kind, document_id: int, payload: DocumentReview, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    require_compliance_write(db, user)
    document = accessible_document(db, user, kind, document_id)
    record_id = document.truck_id if kind == "vehicle" else document.driver_id
    if not can_review_record(db, user, kind, record_id):
        raise HTTPException(status_code=403, detail="Compliance verification privileges required")
    note = payload.note.strip() if payload.note else None
    if payload.status == "rejected" and not note:
        raise HTTPException(status_code=422, detail="A rejection reason is required")
    model = VehicleDocument if kind == "vehicle" else DriverDocument
    result = db.execute(
        update(model).where(model.id == document_id, model.revision == payload.revision)
        .values(revision=uuid4().hex).execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="Document changed; reload before reviewing")
    db.expire(document, ["revision"])
    if kind == "driver":
        review = db.get(DriverDocumentReview, document.id)
        if not review:
            review = DriverDocumentReview(document_id=document.id)
            db.add(review)
    else:
        review = document
    review.verification_status = payload.status
    review.review_note = note or None
    review.reviewed_by_user_id = user.id
    review.reviewed_at = datetime.now(timezone.utc)
    db.add(DocumentReviewHistory(
        kind=kind, record_id=record_id, doc_type=document.doc_type, document_id=document.id,
        document_revision=payload.revision, verification_status=payload.status, review_note=note or None,
        reviewed_by_user_id=user.id, reviewed_at=review.reviewed_at,
    ))
    record = require_record_access(db, user, kind, record_id)
    record_audit(db, kind, record, payload.status, user=user, document=document, reason=note,
                 details={"document_revision": payload.revision})
    db.commit()
    return {"id": document.id, "verification_status": payload.status}
