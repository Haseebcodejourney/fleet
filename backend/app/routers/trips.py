from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.driver import Driver
from app.models.trip import Trip, TripStatus
from app.models.truck import Truck, TruckStatus
from app.models.user import User
from app.schemas.trip import TripCreate, TripRead, TripUpdate
from app.dependencies import get_current_user
from app.services.compliance_access import require_compliance_write

router = APIRouter(prefix="/trips", tags=["trips"])

ACTIVE_STATUSES = (TripStatus.scheduled, TripStatus.in_progress)


def commit_trip(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
        message = str(exc.orig)
        db.rollback()
        if constraint in ("uq_trips_active_truck", "uq_trips_active_driver") or message in (
            "UNIQUE constraint failed: trips.truck_id",
            "UNIQUE constraint failed: trips.driver_id",
        ):
            raise HTTPException(status_code=409, detail="Truck or driver already has an active trip") from exc
        raise


@router.get("/", response_model=list[TripRead])
def list_trips(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.company_id:
        base_q = db.query(Trip).filter(Trip.company_id == current_user.company_id)
    else:
        base_q = db.query(Trip).filter(Trip.owner_user_id == current_user.id, Trip.company_id.is_(None))
    return base_q.offset(skip).limit(limit).all()


@router.post("/", response_model=TripRead, status_code=status.HTTP_201_CREATED)
def create_trip(
    payload: TripCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    if current_user.company_id:
        truck = db.query(Truck).filter(Truck.id == payload.truck_id, Truck.company_id == current_user.company_id).first()
    else:
        truck = db.query(Truck).filter(Truck.id == payload.truck_id, Truck.owner_user_id == current_user.id, Truck.company_id.is_(None)).first()
    if not truck:
        raise HTTPException(status_code=404, detail="Truck not found")
    if current_user.company_id:
        driver = db.query(Driver).filter(Driver.id == payload.driver_id, Driver.company_id == current_user.company_id).first()
    else:
        driver = db.query(Driver).filter(Driver.id == payload.driver_id, Driver.owner_user_id == current_user.id, Driver.company_id.is_(None)).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    active_trip = db.query(Trip.id).filter(
        Trip.truck_id == truck.id, Trip.status.in_(ACTIVE_STATUSES)
    ).first()
    assigned_without_trip = truck.status == TruckStatus.on_trip and driver.assigned_truck_id == truck.id and not active_trip
    if truck.status != TruckStatus.available and not assigned_without_trip:
        raise HTTPException(status_code=409, detail="Truck is not available")
    if active_trip:
        raise HTTPException(status_code=409, detail="Truck already has an active trip")
    if db.query(Trip.id).filter(Trip.driver_id == driver.id, Trip.status.in_(ACTIVE_STATUSES)).first():
        raise HTTPException(status_code=409, detail="Driver already has an active trip")

    trip = Trip(**payload.model_dump(), owner_user_id=current_user.id, company_id=current_user.company_id)
    truck.status = TruckStatus.on_trip
    db.add(trip)
    commit_trip(db)
    db.refresh(trip)
    return trip


@router.get("/{trip_id}", response_model=TripRead)
def get_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.company_id:
        trip = db.query(Trip).filter(Trip.id == trip_id, Trip.company_id == current_user.company_id).first()
    else:
        trip = db.query(Trip).filter(Trip.id == trip_id, Trip.owner_user_id == current_user.id, Trip.company_id.is_(None)).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    return trip


@router.patch("/{trip_id}", response_model=TripRead)
def update_trip(
    trip_id: int,
    payload: TripUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    if current_user.company_id:
        trip = db.query(Trip).filter(Trip.id == trip_id, Trip.company_id == current_user.company_id).first()
    else:
        trip = db.query(Trip).filter(Trip.id == trip_id, Trip.owner_user_id == current_user.id, Trip.company_id.is_(None)).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    update_data = payload.model_dump(exclude_unset=True)

    new_status = update_data.get("status")
    if new_status is not None and new_status != trip.status:
        truck = db.get(Truck, trip.truck_id)
        if truck:
            other_active_trip = db.query(Trip.id).filter(
                Trip.truck_id == truck.id, Trip.id != trip.id,
                Trip.status.in_(ACTIVE_STATUSES),
            ).first()
            if new_status in ACTIVE_STATUSES:
                if other_active_trip or truck.status in (TruckStatus.maintenance, TruckStatus.retired):
                    raise HTTPException(status_code=409, detail="Truck is not available")
                if db.query(Trip.id).filter(
                    Trip.driver_id == trip.driver_id, Trip.id != trip.id, Trip.status.in_(ACTIVE_STATUSES)
                ).first():
                    raise HTTPException(status_code=409, detail="Driver already has an active trip")
                truck.status = TruckStatus.on_trip
            elif not other_active_trip:
                truck.status = TruckStatus.available

    for field, value in update_data.items():
        setattr(trip, field, value)
    commit_trip(db)
    db.refresh(trip)
    return trip


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_compliance_write(db, current_user)
    if current_user.company_id:
        trip = (
            db.query(Trip)
            .filter(Trip.id == trip_id, Trip.company_id == current_user.company_id)
            .first()
        )
    else:
        trip = (
            db.query(Trip)
            .filter(Trip.id == trip_id, Trip.owner_user_id == current_user.id, Trip.company_id.is_(None))
            .first()
        )
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    db.delete(trip)
    db.commit()
