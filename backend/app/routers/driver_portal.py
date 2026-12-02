import re
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, field_validator
from sqlalchemy import and_, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from app.database import get_db
from app.dependencies import bearer_scheme, get_current_user
from app.models.alert import Alert
from app.models.driver import Driver
from app.models.driver_access import DriverAccess
from app.models.eld_data import EldFaultCode, EldHosClock, EldVehicleStat
from app.models.maintenance import MaintenanceService
from app.models.maintenance_schedule import MaintenanceSchedule
from app.models.truck import Truck
from app.models.user import User, UserRole
from app.routers.eld import _live_clock, _utcnow

router = APIRouter(tags=["driver portal"])


class Credentials(BaseModel):
    username: str
    password: str

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,63}", value):
            raise ValueError("Username must be 3-64 letters, numbers, dots, underscores or hyphens")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < 8 or len(value.encode("utf-8")) > 72 or not re.search(r"[A-Za-z]", value) or not re.search(r"[0-9]", value):
            raise ValueError("Password must contain letters and numbers and be 8 characters to 72 bytes")
        return value


def managed_driver(driver_id: int, db: Session, user: User) -> Driver:
    if user.company_id and user.role not in (UserRole.owner, UserRole.admin):
        raise HTTPException(status_code=403, detail="Company owner or admin privileges required")
    query = db.query(Driver).filter(Driver.id == driver_id)
    query = query.filter(Driver.company_id == user.company_id) if user.company_id else query.filter(
        Driver.company_id.is_(None), Driver.owner_user_id == user.id
    )
    driver = query.first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    return driver


@router.get("/drivers/{driver_id}/access")
def read_access(driver_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    driver = managed_driver(driver_id, db, user)
    return {"username": driver.access.username if driver.access else None}


@router.put("/drivers/{driver_id}/access")
def set_access(driver_id: int, payload: Credentials, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    driver = managed_driver(driver_id, db, user)
    access = driver.access or DriverAccess(driver=driver)
    access.username = payload.username
    access.hashed_password = hash_password(payload.password)
    access.token_nonce = secrets.token_urlsafe(24)
    db.add(access)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username is already in use") from exc
    return {"username": access.username}


@router.delete("/drivers/{driver_id}/access", status_code=status.HTTP_204_NO_CONTENT)
def remove_access(driver_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    driver = managed_driver(driver_id, db, user)
    if driver.access:
        db.delete(driver.access)
        db.commit()


@router.post("/driver-portal/login")
def driver_login(payload: Credentials, db: Session = Depends(get_db)):
    access = db.query(DriverAccess).filter(DriverAccess.username == payload.username).first()
    if not access or not verify_password(payload.password, access.hashed_password) or not access.driver.is_active:
        raise HTTPException(status_code=401, detail="Incorrect username or password, or driver is inactive")
    return {"access_token": create_access_token(f"driver:{access.driver_id}:{access.token_nonce}"), "token_type": "bearer"}


def current_driver(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Driver:
    subject = decode_access_token(credentials.credentials)
    parts = subject.split(":") if isinstance(subject, str) else []
    if len(parts) != 3 or parts[0] != "driver" or not parts[1].isdecimal():
        raise HTTPException(status_code=401, detail="Invalid or expired driver session")
    access = db.query(DriverAccess).filter(DriverAccess.driver_id == int(parts[1])).first()
    if not access or not secrets.compare_digest(access.token_nonce, parts[2]) or not access.driver.is_active:
        raise HTTPException(status_code=401, detail="Invalid or expired driver session")
    return access.driver


def scope(query, model, driver: Driver):
    if driver.company_id:
        return query.filter(model.company_id == driver.company_id)
    return query.filter(model.company_id.is_(None), model.owner_user_id == driver.owner_user_id)


def utc_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc).isoformat() if value.tzinfo is None else value.astimezone(timezone.utc).isoformat()


@router.get("/driver-portal/dashboard")
def dashboard(driver: Driver = Depends(current_driver), db: Session = Depends(get_db)):
    truck = None
    if driver.assigned_truck_id:
        truck = scope(db.query(Truck), Truck, driver).filter(Truck.id == driver.assigned_truck_id).first()
    same_name_count = sum(
        1 for other in scope(db.query(Driver), Driver, driver).all()
        if other.full_name.strip().lower() == driver.full_name.strip().lower()
    )
    clock = None
    if same_name_count == 1:
        clock = scope(db.query(EldHosClock), EldHosClock, driver).filter(
            EldHosClock.driver_id == driver.id
        ).order_by(EldHosClock.synced_at.desc()).first()
        if clock and (clock.driver_name or "").strip().lower() != driver.full_name.strip().lower():
            clock = None
    alert_filter = Alert.driver_id == driver.id
    if truck:
        alert_filter = or_(alert_filter, and_(Alert.truck_id == truck.id, Alert.driver_id.is_(None)))
    alerts = scope(db.query(Alert), Alert, driver).filter(alert_filter).order_by(Alert.created_at.desc()).limit(30).all()
    stat = None
    services = []
    schedules = []
    faults = []
    if truck:
        stat = scope(db.query(EldVehicleStat), EldVehicleStat, driver).filter(
            EldVehicleStat.truck_id == truck.id
        ).order_by(EldVehicleStat.synced_at.desc()).first()
        services = scope(db.query(MaintenanceService), MaintenanceService, driver).filter(
            MaintenanceService.truck_id == truck.id
        ).order_by(MaintenanceService.service_date.desc()).limit(10).all()
        schedules = scope(db.query(MaintenanceSchedule), MaintenanceSchedule, driver).filter(
            MaintenanceSchedule.truck_id == truck.id, MaintenanceSchedule.is_active.is_(True)
        ).order_by(MaintenanceSchedule.next_due_date.asc()).limit(10).all()
        faults = scope(db.query(EldFaultCode), EldFaultCode, driver).filter(
            EldFaultCode.truck_id == truck.id, EldFaultCode.status != "closed"
        ).order_by(EldFaultCode.observed_at.desc()).limit(30).all()

    return {
        "driver": {"full_name": driver.full_name},
        "vehicle": None if not truck else {
            "license_plate": truck.license_plate, "make": truck.make, "model": truck.model,
            "latitude": stat.latitude if stat and stat.latitude is not None and stat.longitude is not None else truck.latitude,
            "longitude": stat.longitude if stat and stat.latitude is not None and stat.longitude is not None else truck.longitude,
            "location_name": stat.location_name if stat and stat.latitude is not None and stat.longitude is not None else None,
            "location_updated_at": utc_iso(stat.recorded_at if stat and stat.latitude is not None and stat.longitude is not None else truck.last_telemetry_at),
            "fuel_level_pct": stat.fuel_level_pct if stat else None,
            "fuel_used_gal": stat.fuel_used_gal if stat else None,
            "mpg": stat.mpg if stat else None,
            "fuel_updated_at": utc_iso(stat.recorded_at) if stat else None,
        },
        "hos": None if not clock else {
            "current_status": clock.current_status, **_live_clock(clock, _utcnow()), "updated_at": utc_iso(clock.synced_at),
        },
        "alerts": [{"id": a.id, "title": a.title, "message": a.message, "severity": a.severity.value, "status": a.status.value, "created_at": utc_iso(a.created_at)} for a in alerts],
        "faults": [{"id": f.id, "code": f.code, "description": f.description, "severity": f.severity, "status": f.status, "observed_at": utc_iso(f.observed_at)} for f in faults],
        "services": [{"id": s.id, "service_type": s.service_type, "service_date": utc_iso(s.service_date), "vendor": s.vendor, "notes": s.notes} for s in services],
        "schedules": [{"id": s.id, "service_type": s.service_type, "next_due_date": utc_iso(s.next_due_date), "next_due_km": s.next_due_km} for s in schedules],
    }
