from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

import base64
import hashlib
import hmac
import json

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.driver import Driver
from app.models.truck import Truck
from app.models.user import User, UserRole
from app.models.receipt import Receipt, ReceiptReview
from app.routers.driver_portal import current_driver, managed_driver, scope
from app.services.receipt_vision import (
    ReceiptImageError,
    ReceiptVisionError,
    extract_receipt_fields,
    render_receipt_pdf,
)


router = APIRouter(prefix="/driver-portal/receipts", tags=["receipts"])
MAX_PHOTO_BYTES = 5 * 1024 * 1024
ExpenseType = Literal["Fuel", "Maintenance", "Tolls", "Parking", "Other"]


def read_photo(photo: UploadFile) -> tuple[bytes, str]:
    image = photo.file.read(MAX_PHOTO_BYTES + 1)
    if len(image) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "Receipt photo must be 5 MB or smaller.")

    if image.startswith(bytes.fromhex("ffd8ff")):
        photo_type = "image/jpeg"
    elif image.startswith(bytes.fromhex("89504e470d0a1a0a")):
        photo_type = "image/png"
    elif image.startswith(b"%PDF-"):
        try:
            image = render_receipt_pdf(image)
        except ReceiptImageError as exc:
            raise HTTPException(422, str(exc)) from exc
        photo_type = "image/png"
    else:
        raise HTTPException(415, "Upload a JPEG, PNG or single-page PDF receipt.")
    return image, photo_type


def sign_extraction(fields: dict, image: bytes, driver_id: int) -> str:
    payload = base64.urlsafe_b64encode(json.dumps(fields, sort_keys=True).encode()).decode()
    message = f"{driver_id}.{hashlib.sha256(image).hexdigest()}.{payload}"
    signature = hmac.new(settings.SECRET_KEY.encode(), message.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"


def verify_extraction(token: str, image: bytes, driver_id: int) -> dict | None:
    payload, _, signature = token.partition(".")
    message = f"{driver_id}.{hashlib.sha256(image).hexdigest()}.{payload}"
    expected = hmac.new(settings.SECRET_KEY.encode(), message.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature, expected):
        return None
    try:
        fields = json.loads(base64.urlsafe_b64decode(payload))
    except ValueError:
        return None
    return fields if isinstance(fields, dict) else None


@router.post("", status_code=201)
def submit_receipt(
    photo: UploadFile,
    vendor: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160), Form()],
    amount: Annotated[Decimal, Form(gt=0, max_digits=12, decimal_places=2)],
    receipt_date: Annotated[date, Form()],
    expense_type: Annotated[ExpenseType, Form()],
    driver: Annotated[Driver, Depends(current_driver)],
    db: Annotated[Session, Depends(get_db)],
    truck_number: Annotated[str, Form(max_length=64)] = "",
    extraction_token: Annotated[str, Form(max_length=4000)] = "",
):
    image, photo_type = read_photo(photo)
    extracted = verify_extraction(extraction_token, image, driver.id) if extraction_token else None
    typed_truck = truck_number.strip()
    truck = None
    if driver.assigned_truck_id:
        truck = scope(db.query(Truck), Truck, driver).filter(Truck.id == driver.assigned_truck_id).first()
    elif typed_truck:
        truck = scope(db.query(Truck), Truck, driver).filter(func.lower(Truck.license_plate) == typed_truck.lower()).first()
    receipt = Receipt(
        driver_id=driver.id,
        truck_id=truck.id if truck else None,
        vendor=vendor,
        amount=amount,
        receipt_date=receipt_date,
        expense_type=expense_type,
        truck_number=truck.license_plate if truck else typed_truck or None,
        photo=image,
        photo_type=photo_type,
        extracted_data=json.dumps(extracted) if extracted else None,
    )
    db.add(receipt)
    db.flush()
    result = {"id": receipt.id, "status": receipt.status}
    db.commit()
    return result


review_router = APIRouter(prefix="/drivers/{driver_id}/receipts", tags=["receipts"])
DriverSession = Annotated[Driver, Depends(current_driver)]
FleetSession = Annotated[User, Depends(get_current_user)]
Database = Annotated[Session, Depends(get_db)]


class ReviewDecision(BaseModel):
    status: Literal["verified", "rejected"]
    reason: str | None = Field(default=None, max_length=500)


def receipt_history(driver_id: int, db: Session):
    rows = (
        db.query(
            Receipt.id, Receipt.vendor, Receipt.amount, Receipt.receipt_date,
            Receipt.expense_type, Receipt.truck_number, Receipt.truck_id, Receipt.created_at,
            Receipt.status, Receipt.extracted_data, ReceiptReview.reason,
        )
        .outerjoin(ReceiptReview, ReceiptReview.receipt_id == Receipt.id)
        .filter(Receipt.driver_id == driver_id)
        .order_by(Receipt.id.desc())
        .limit(100)
        .all()
    )
    return [
        {
            **{key: value for key, value in row._mapping.items() if key != "extracted_data"},
            "amount": format(row.amount, ".2f"),
            "extracted": json.loads(row.extracted_data) if row.extracted_data else None,
        }
        for row in rows
    ]


activity_router = APIRouter(tags=["receipts"])


@activity_router.get("/driver-activity")
def driver_activity(user: FleetSession, db: Database):
    if user.company_id and user.role not in (UserRole.owner, UserRole.admin):
        raise HTTPException(403, "Company owner or admin privileges required")
    query = db.query(
        Receipt.id, Receipt.driver_id, Receipt.vendor, Receipt.amount, Receipt.expense_type,
        Receipt.truck_number, Receipt.status, Receipt.created_at, Driver.full_name.label("driver_name"),
    ).join(Driver, Driver.id == Receipt.driver_id)
    query = query.filter(Driver.company_id == user.company_id) if user.company_id else query.filter(
        Driver.company_id.is_(None), Driver.owner_user_id == user.id
    )
    rows = query.order_by(Receipt.id.desc()).limit(30).all()
    pending = query.filter(Receipt.status == "pending").count()
    return {
        "pending": pending,
        "items": [
            {
                "id": r.id, "driver_id": r.driver_id, "driver_name": r.driver_name, "vendor": r.vendor,
                "amount": format(r.amount, ".2f"), "expense_type": r.expense_type,
                "truck_number": r.truck_number, "status": r.status,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/extract")
def extract_receipt(
    photo: UploadFile, driver: DriverSession,
    date_order: Annotated[Literal["DMY", "MDY"], Form()] = "DMY",
):
    image, _ = read_photo(photo)
    try:
        fields = extract_receipt_fields(image, date_order=date_order)
        return {**fields, "extraction_token": sign_extraction(fields, image, driver.id)}
    except ReceiptImageError as exc:
        raise HTTPException(422, str(exc)) from exc
    except ReceiptVisionError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc


@router.get("")
def list_my_receipts(driver: DriverSession, db: Database):
    return receipt_history(driver.id, db)


@review_router.get("")
def list_driver_receipts(driver_id: int, user: FleetSession, db: Database):
    managed_driver(driver_id, db, user)
    return receipt_history(driver_id, db)


@review_router.get("/{receipt_id}/photo")
def get_receipt_photo(driver_id: int, receipt_id: int, user: FleetSession, db: Database):
    managed_driver(driver_id, db, user)
    receipt = db.query(Receipt).filter_by(id=receipt_id, driver_id=driver_id).first()
    if receipt is None:
        raise HTTPException(404, "Receipt not found.")
    return Response(
        receipt.photo,
        media_type=receipt.photo_type,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@review_router.patch("/{receipt_id}")
def review_receipt(
    driver_id: int, receipt_id: int, decision: ReviewDecision, user: FleetSession, db: Database,
):
    managed_driver(driver_id, db, user)
    reason = (decision.reason or "").strip()
    if decision.status == "rejected" and not reason:
        raise HTTPException(422, "Enter a reason for rejecting the receipt.")

    result = db.execute(
        update(Receipt)
        .where(Receipt.id == receipt_id, Receipt.driver_id == driver_id, Receipt.status == "pending")
        .values(status=decision.status)
    )
    if result.rowcount != 1:
        receipt = db.query(Receipt.id).filter_by(id=receipt_id, driver_id=driver_id).first()
        if receipt is None:
            raise HTTPException(404, "Receipt not found.")
        raise HTTPException(409, "This receipt has already been reviewed.")

    db.add(ReceiptReview(
        receipt_id=receipt_id, reviewer_id=user.id,
        reason=reason if decision.status == "rejected" else None,
    ))
    db.commit()
    return {"id": receipt_id, "status": decision.status}
