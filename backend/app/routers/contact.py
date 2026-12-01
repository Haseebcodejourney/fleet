import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_admin
from app.models.contact_inquiry import ContactInquiry
from app.schemas.contact_inquiry import ContactInquiryCreate, ContactInquiryCreated, ContactInquiryRead

logger = logging.getLogger(__name__)
router = APIRouter(tags=["contact"])


@router.post(
    "/contact-inquiries",
    response_model=ContactInquiryCreated,
    status_code=status.HTTP_201_CREATED,
)
def create_contact_inquiry(payload: ContactInquiryCreate, db: Session = Depends(get_db)):
    inquiry = ContactInquiry(**payload.model_dump())
    db.add(inquiry)
    try:
        db.commit()
        db.refresh(inquiry)
    except SQLAlchemyError as exc:
        db.rollback()
        logger.exception("Unable to save contact inquiry")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to save your inquiry. Please try again.",
        ) from exc
    return inquiry


@router.get(
    "/admin/contact-inquiries",
    response_model=list[ContactInquiryRead],
    dependencies=[Depends(get_current_admin)],
)
def list_contact_inquiries(
    db: Session = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    return (
        db.query(ContactInquiry)
        .order_by(ContactInquiry.created_at.desc(), ContactInquiry.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
