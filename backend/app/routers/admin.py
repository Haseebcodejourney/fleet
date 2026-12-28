import secrets
import string
from datetime import date, datetime
from enum import Enum
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.crypto import encrypt_secret
from app.core.security import hash_password
from app.database import get_db
from app.dependencies import get_current_admin
from app.models.company import Company
from app.models.driver import Driver
from app.models.driver_access import DriverAccess
from app.routers.driver_portal import Credentials, stored_password
from app.models.geofence import Geofence
from app.models.ifta import IFTARecord
from app.models.maintenance import MaintenanceService
from app.models.receipt import Receipt, ReceiptReview
from app.models.trip import Trip
from app.models.truck import Truck
from app.models.user import User
from app.schemas.driver import DriverUpdate
from app.schemas.geofence import GeofenceUpdate
from app.schemas.ifta import IFTARecordUpdate
from app.schemas.maintenance import MaintenanceServiceUpdate
from app.schemas.trip import TripUpdate
from app.schemas.truck import TruckUpdate

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminTruckUpdate(TruckUpdate):
    license_plate: str | None = None

    model_config = ConfigDict(extra="forbid")


class AdminTripUpdate(TripUpdate):
    truck_id: int | None = None
    driver_id: int | None = None

    model_config = ConfigDict(extra="forbid")


class AdminMaintenanceUpdate(MaintenanceServiceUpdate):
    truck_id: int | None = None

    model_config = ConfigDict(extra="forbid")


class AdminIFTAUpdate(IFTARecordUpdate):
    truck_id: int | None = None

    model_config = ConfigDict(extra="forbid")


class AdminDriverUpdate(DriverUpdate):
    model_config = ConfigDict(extra="forbid")


class AdminGeofenceUpdate(GeofenceUpdate):
    model_config = ConfigDict(extra="forbid")


RESOURCE_CONFIG = {
    "trucks": (Truck, AdminTruckUpdate),
    "drivers": (Driver, AdminDriverUpdate),
    "trips": (Trip, AdminTripUpdate),
    "maintenance": (MaintenanceService, AdminMaintenanceUpdate),
    "ifta": (IFTARecord, AdminIFTAUpdate),
    "geofences": (Geofence, AdminGeofenceUpdate),
}
HIDDEN_FIELDS = {"owner_user_id", "company_id"}


def _serialize(record: Any) -> dict[str, Any]:
    result = {}
    for column in record.__table__.columns:
        key = column.name
        if key in HIDDEN_FIELDS:
            continue
        value = getattr(record, key)
        if isinstance(value, Enum):
            value = value.value
        elif isinstance(value, (date, datetime)):
            value = value.isoformat()
        result[key] = value
    return result


def _record_for_company(db: Session, model: Any, record_id: int, company_id: int):
    record = (
        db.query(model)
        .filter(model.id == record_id, model.company_id == company_id)
        .first()
    )
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    return record


def _validate_company_references(
    db: Session, values: dict[str, Any], company_id: int
) -> None:
    references = (
        ("truck_id", Truck),
        ("driver_id", Driver),
        ("assigned_truck_id", Truck),
    )
    for field, model in references:
        if field not in values or values[field] is None:
            continue
        exists = (
            db.query(model.id)
            .filter(model.id == values[field], model.company_id == company_id)
            .first()
        )
        if exists is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{field} must reference a record in this company",
            )


def _company_users(db: Session, company: Company) -> list[User]:
    users = db.query(User).filter(User.company_id == company.id).all()
    if company.owner_user_id and all(user.id != company.owner_user_id for user in users):
        owner = db.get(User, company.owner_user_id)
        if owner:
            users.append(owner)
    return sorted(users, key=lambda user: (user.role.value, user.email))


def _company_owner(db: Session, company: Company) -> User | None:
    if company.owner_user_id:
        owner = db.get(User, company.owner_user_id)
        if owner:
            return owner
    return (
        db.query(User)
        .filter(User.company_id == company.id, User.role == "owner")
        .order_by(User.id)
        .first()
    )


@router.get("/companies")
def list_companies(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    companies = db.query(Company).order_by(Company.name).all()
    result = []
    for company in companies:
        owner = _company_owner(db, company)
        result.append({
            "id": company.id,
            "name": company.name,
            "created_at": company.created_at.isoformat() if company.created_at else None,
            "owner_name": owner.full_name if owner else None,
            "owner_email": owner.email if owner else None,
            "owner_role": owner.role.value if owner else None,
            "owner_is_active": owner.is_active if owner else None,
            "owner_is_suspended": owner.is_suspended if owner else None,
            "owner_email_verified": owner.email_verified if owner else None,
            "user_count": len(_company_users(db, company)),
            "truck_count": db.query(Truck.id).filter(Truck.company_id == company.id).count(),
            "driver_count": db.query(Driver.id).filter(Driver.company_id == company.id).count(),
            "trip_count": db.query(Trip.id).filter(Trip.company_id == company.id).count(),
            "maintenance_count": db.query(MaintenanceService.id).filter(MaintenanceService.company_id == company.id).count(),
            "ifta_count": db.query(IFTARecord.id).filter(IFTARecord.company_id == company.id).count(),
            "geofence_count": db.query(Geofence.id).filter(Geofence.company_id == company.id).count(),
            "receipt_count": (
                db.query(Receipt.id)
                .join(Driver, Driver.id == Receipt.driver_id)
                .filter(Driver.company_id == company.id)
                .count()
            ),
        })
    return result


@router.get("/companies/{company_id}/accounts")
def list_company_accounts(
    company_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    return [
        {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role.value,
            "account_type": user.account_type.value,
            "is_active": user.is_active,
            "is_suspended": user.is_suspended,
            "email_verified": user.email_verified,
            "account_expires_at": user.account_expires_at.isoformat() if user.account_expires_at else None,
        }
        for user in _company_users(db, company)
    ]


@router.get("/companies/{company_id}/receipts")
def list_company_receipts(
    company_id: int,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    if db.get(Company, company_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    rows = (
        db.query(
            Receipt.id,
            Receipt.vendor,
            Receipt.amount,
            Receipt.receipt_date,
            Receipt.created_at,
            Receipt.expense_type,
            Receipt.truck_number,
            Receipt.truck_id,
            Receipt.status,
            Receipt.photo_type,
            Receipt.driver_id,
            Driver.full_name.label("driver_name"),
            Truck.license_plate.label("truck_license_plate"),
            ReceiptReview.reason.label("review_reason"),
        )
        .join(Driver, Driver.id == Receipt.driver_id)
        .outerjoin(Truck, Truck.id == Receipt.truck_id)
        .outerjoin(ReceiptReview, ReceiptReview.receipt_id == Receipt.id)
        .filter(Driver.company_id == company_id)
        .order_by(Receipt.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": row.id,
            "vendor": row.vendor,
            "amount": format(row.amount, ".2f"),
            "receipt_date": row.receipt_date.isoformat(),
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "expense_type": row.expense_type,
            "truck_number": row.truck_number,
            "truck_id": row.truck_id,
            "truck_license_plate": row.truck_license_plate,
            "driver_id": row.driver_id,
            "driver_name": row.driver_name,
            "status": row.status,
            "photo_type": row.photo_type,
            "review_reason": row.review_reason,
        }
        for row in rows
    ]


@router.get("/companies/{company_id}/receipts/{receipt_id}/photo")
def get_company_receipt_photo(
    company_id: int,
    receipt_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    if db.get(Company, company_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    receipt = (
        db.query(Receipt)
        .join(Driver, Driver.id == Receipt.driver_id)
        .filter(Receipt.id == receipt_id, Driver.company_id == company_id)
        .first()
    )
    if receipt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Receipt not found")
    return Response(
        content=receipt.photo,
        media_type=receipt.photo_type,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/companies/{company_id}/driver-access")
def list_driver_access(
    company_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    if db.get(Company, company_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    drivers = db.query(Driver).filter(Driver.company_id == company_id).order_by(Driver.full_name).all()
    return [
        {
            "driver_id": driver.id,
            "full_name": driver.full_name,
            "email": driver.email,
            "is_active": driver.is_active,
            "truck": driver.assigned_truck_label,
            "username": driver.access.username if driver.access else None,
            "password": stored_password(driver.access),
        }
        for driver in drivers
    ]


class AdminDriverAccessReset(BaseModel):
    username: str | None = None
    password: str | None = None


def _generate_password() -> str:
    # Letters + digits only, always containing both, to satisfy the driver password rules.
    return "".join(secrets.choice(string.ascii_letters) for _ in range(8)) + "".join(secrets.choice(string.digits) for _ in range(4))


@router.put("/companies/{company_id}/drivers/{driver_id}/access")
def reset_driver_access(
    company_id: int,
    driver_id: int,
    payload: AdminDriverAccessReset,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    driver = db.query(Driver).filter(Driver.id == driver_id, Driver.company_id == company_id).first()
    if driver is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")
    username = payload.username or (driver.access.username if driver.access else driver.email.split("@")[0])
    password = payload.password or _generate_password()
    try:
        credentials = Credentials(username=username, password=password)
    except ValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=exc.errors(include_url=False, include_context=False)) from exc
    access = driver.access or DriverAccess(driver=driver)
    access.username = credentials.username
    access.hashed_password = hash_password(credentials.password)
    access.password_encrypted = encrypt_secret(credentials.password)
    access.token_nonce = secrets.token_urlsafe(24)
    db.add(access)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already in use") from exc
    return {"driver_id": driver.id, "username": credentials.username, "password": credentials.password}


@router.delete("/companies/{company_id}/drivers/{driver_id}/access", status_code=status.HTTP_204_NO_CONTENT)
def revoke_driver_access(
    company_id: int,
    driver_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    driver = db.query(Driver).filter(Driver.id == driver_id, Driver.company_id == company_id).first()
    if driver is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")
    if driver.access:
        db.delete(driver.access)
        db.commit()


@router.get("/companies/{company_id}/records/{resource}")
def list_company_records(
    company_id: int,
    resource: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    if db.get(Company, company_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    config = RESOURCE_CONFIG.get(resource)
    if config is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown fleet record type")

    model, _ = config
    records = (
        db.query(model)
        .filter(model.company_id == company_id)
        .order_by(model.id.desc())
        .all()
    )
    return [_serialize(record) for record in records]


@router.patch("/companies/{company_id}/records/{resource}/{record_id}")
def update_company_record(
    company_id: int,
    resource: str,
    record_id: int,
    payload: dict[str, Any],
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    if db.get(Company, company_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    config = RESOURCE_CONFIG.get(resource)
    if config is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown fleet record type")
    if not payload:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide at least one field to update")

    model, patch_schema = config
    try:
        changes = patch_schema.model_validate(payload).model_dump(exclude_unset=True)
    except ValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=exc.errors()) from exc
    if not changes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No valid fields to update")

    record = _record_for_company(db, model, record_id, company_id)
    _validate_company_references(db, changes, company_id)
    for field, value in changes.items():
        column = model.__table__.columns[field]
        if value is None and not column.nullable:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"{field} cannot be null",
            )
    for field, value in changes.items():
        setattr(record, field, value)

    try:
        db.commit()
        db.refresh(record)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Update conflicts with an existing company record",
        ) from exc
    return _serialize(record)
