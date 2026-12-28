from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.compliance_access import ComplianceRoleAssignment, Depot, DriverDepot, UserDepot, VehicleDepot
from app.models.user import User
from app.services.compliance_access import (
    accessible_depot_ids,
    can_administer,
    has_workspace_access,
    is_depot_scoped_compliance_reader,
    is_expired_auditor,
    require_admin,
    scoped_depot,
    scoped_record,
    workspace_query,
)

router = APIRouter(prefix="/compliance-access", tags=["compliance access"])


class DepotCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class DepotUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    is_active: bool | None = None


class UserAccessUpdate(BaseModel):
    compliance_role: Literal["officer", "supervisor", "executive", "auditor"] | None
    depot_ids: list[int]
    expires_at: datetime | None = None

    @model_validator(mode="after")
    def validate_expiration(self):
        if self.compliance_role == "auditor":
            if self.expires_at is None or self.expires_at.tzinfo is None:
                raise ValueError("External auditor access requires a timezone-aware expiration")
            if self.expires_at <= datetime.now(timezone.utc):
                raise ValueError("External auditor expiration must be in the future")
            if not self.depot_ids:
                raise ValueError("External auditor access requires at least one depot")
        elif self.expires_at is not None:
            raise ValueError("Expiration is only supported for external auditor access")
        return self


class DepotAssignments(BaseModel):
    depot_ids: list[int]


def depot_data(depot: Depot) -> dict:
    return {"id": depot.id, "name": depot.name, "is_active": depot.is_active}


def unique_depots(db: Session, user: User, depot_ids: list[int]) -> list[Depot]:
    if len(set(depot_ids)) != len(depot_ids):
        raise HTTPException(status_code=422, detail="Duplicate depot IDs")
    return [scoped_depot(db, user, depot_id) for depot_id in depot_ids]


def commit_depot(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A depot with that name already exists") from exc


@router.get("/depots")
def list_depots(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if is_expired_auditor(db, user):
        return []
    query = workspace_query(db.query(Depot), Depot, user)
    if is_depot_scoped_compliance_reader(db, user):
        query = query.filter(Depot.id.in_(accessible_depot_ids(db, user)))
    elif not has_workspace_access(db, user):
        query = query.join(UserDepot, UserDepot.depot_id == Depot.id).filter(
            UserDepot.user_id == user.id, Depot.is_active.is_(True)
        )
    return [depot_data(depot) for depot in query.order_by(Depot.name).all()]


@router.post("/depots", status_code=status.HTTP_201_CREATED)
def create_depot(payload: DepotCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_admin(user)
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Depot name cannot be blank")
    depot = Depot(name=name, company_id=user.company_id, owner_user_id=user.id if user.company_id is None else None)
    db.add(depot)
    commit_depot(db)
    db.refresh(depot)
    return depot_data(depot)


@router.patch("/depots/{depot_id}")
def update_depot(depot_id: int, payload: DepotUpdate, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    require_admin(user)
    depot = scoped_depot(db, user, depot_id, active=False)
    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=422, detail="Depot name cannot be blank")
        depot.name = name
    if payload.is_active is not None:
        depot.is_active = payload.is_active
    commit_depot(db)
    db.refresh(depot)
    return depot_data(depot)


@router.get("/users")
def list_users(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_admin(user)
    query = db.query(User)
    query = query.filter(User.company_id == user.company_id) if user.company_id else query.filter(User.id == user.id)
    users = query.order_by(User.full_name, User.id).all()
    result = []
    for member in users:
        role = db.get(ComplianceRoleAssignment, member.id)
        depots = workspace_query(
            db.query(Depot).join(UserDepot, UserDepot.depot_id == Depot.id).filter(UserDepot.user_id == member.id),
            Depot, user,
        ).order_by(Depot.name).all()
        result.append({
            "id": member.id, "full_name": member.full_name, "email": member.email,
            "role": member.role.value,
            "compliance_role": role.role if role and role.company_id == member.company_id else None,
            "compliance_role_expires_at": role.expires_at if role and role.company_id == member.company_id else None,
            "depots": [depot_data(depot) for depot in depots],
        })
    return result


@router.put("/users/{user_id}")
def update_user_access(user_id: int, payload: UserAccessUpdate, db: Session = Depends(get_db),
                       user: User = Depends(get_current_user)):
    require_admin(user)
    query = db.query(User).filter(User.id == user_id)
    query = query.filter(User.company_id == user.company_id) if user.company_id else query.filter(User.id == user.id)
    member = query.first()
    if member is None:
        raise HTTPException(status_code=404, detail="User not found")
    if payload.compliance_role in ("executive", "auditor") and can_administer(member):
        raise HTTPException(status_code=422, detail="Workspace owners and admins cannot be assigned read-only access")
    depots = unique_depots(db, user, payload.depot_ids)
    role = db.get(ComplianceRoleAssignment, member.id)
    if payload.compliance_role is None:
        if role:
            db.delete(role)
    elif role:
        role.role = payload.compliance_role
        role.company_id = member.company_id
        role.expires_at = payload.expires_at
    else:
        db.add(ComplianceRoleAssignment(
            user_id=member.id, company_id=member.company_id, role=payload.compliance_role,
            expires_at=payload.expires_at,
        ))
    db.query(UserDepot).filter(UserDepot.user_id == member.id).delete(synchronize_session=False)
    db.add_all([UserDepot(user_id=member.id, depot_id=depot.id) for depot in depots])
    db.commit()
    return {
        "id": member.id, "compliance_role": payload.compliance_role, "depot_ids": payload.depot_ids,
        "expires_at": payload.expires_at,
    }


@router.put("/{kind}/{record_id}/depots")
def assign_record_depots(kind: Literal["vehicle", "driver"], record_id: int, payload: DepotAssignments,
                         db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_admin(user)
    scoped_record(db, user, kind, record_id)
    depots = unique_depots(db, user, payload.depot_ids)
    if kind == "vehicle":
        if len(depots) > 1:
            raise HTTPException(status_code=422, detail="A vehicle can have at most one primary depot")
        existing = db.get(VehicleDepot, record_id)
        if existing and depots:
            existing.depot_id = depots[0].id
        elif existing:
            db.delete(existing)
        elif depots:
            db.add(VehicleDepot(truck_id=record_id, depot_id=depots[0].id))
    else:
        db.query(DriverDepot).filter(DriverDepot.driver_id == record_id).delete(synchronize_session=False)
        db.add_all([DriverDepot(driver_id=record_id, depot_id=depot.id) for depot in depots])
    db.commit()
    return {"kind": kind, "record_id": record_id, "depot_ids": payload.depot_ids}
