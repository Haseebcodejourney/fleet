from datetime import date, datetime
from enum import Enum
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_admin
from app.models.company import Company
from app.models.driver import Driver
from app.models.geofence import Geofence
from app.models.ifta import IFTARecord
from app.models.maintenance import MaintenanceService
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


@router.get("/companies")
def list_companies(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    companies = db.query(Company).order_by(Company.name).all()
    return [
        {
            "id": company.id,
            "name": company.name,
            "truck_count": db.query(Truck.id).filter(Truck.company_id == company.id).count(),
            "driver_count": db.query(Driver.id).filter(Driver.company_id == company.id).count(),
            "trip_count": db.query(Trip.id).filter(Trip.company_id == company.id).count(),
            "maintenance_count": db.query(MaintenanceService.id).filter(MaintenanceService.company_id == company.id).count(),
            "ifta_count": db.query(IFTARecord.id).filter(IFTARecord.company_id == company.id).count(),
            "geofence_count": db.query(Geofence.id).filter(Geofence.company_id == company.id).count(),
        }
        for company in companies
    ]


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
