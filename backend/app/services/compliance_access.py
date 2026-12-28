from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.compliance_access import ComplianceRoleAssignment, Depot, DriverDepot, UserDepot, VehicleDepot
from app.models.driver import Driver
from app.models.truck import Truck
from app.models.user import User, UserRole


def workspace_query(query, model, user: User):
    if user.company_id is not None:
        return query.filter(model.company_id == user.company_id)
    return query.filter(model.company_id.is_(None), model.owner_user_id == user.id)


def can_administer(user: User) -> bool:
    return user.company_id is None or user.role in (UserRole.owner, UserRole.admin)


def compliance_role(db: Session, user: User) -> str | None:
    assignment = db.get(ComplianceRoleAssignment, user.id)
    if not assignment or assignment.company_id != user.company_id:
        return None
    if assignment.expires_at:
        expires_at = assignment.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            return None
    return assignment.role


def has_workspace_read_access(db: Session, user: User) -> bool:
    return has_workspace_access(db, user) or compliance_role(db, user) == "executive"


def has_workspace_overview_access(db: Session, user: User) -> bool:
    return can_administer(user) or compliance_role(db, user) == "executive"


def is_read_only_compliance_user(db: Session, user: User) -> bool:
    return compliance_role(db, user) in ("executive", "auditor")


def is_depot_scoped_compliance_reader(db: Session, user: User) -> bool:
    return compliance_role(db, user) == "auditor" or is_expired_auditor(db, user)


def is_expired_auditor(db: Session, user: User) -> bool:
    assignment = db.get(ComplianceRoleAssignment, user.id)
    if not assignment or assignment.company_id != user.company_id or assignment.role != "auditor":
        return False
    if not assignment.expires_at:
        return True
    expires_at = assignment.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return expires_at <= datetime.now(timezone.utc)


def accessible_depot_ids(db: Session, user: User):
    query = db.query(UserDepot.depot_id).join(Depot, Depot.id == UserDepot.depot_id).filter(
        UserDepot.user_id == user.id, Depot.is_active.is_(True)
    )
    query = workspace_query(query, Depot, user)
    if is_expired_auditor(db, user):
        query = query.filter(False)
    return query


def require_compliance_write(db: Session, user: User) -> None:
    if is_read_only_compliance_user(db, user) or is_expired_auditor(db, user):
        raise HTTPException(status_code=403, detail="Read-only compliance and reporting access")


def has_workspace_access(db: Session, user: User) -> bool:
    if is_expired_auditor(db, user):
        return can_administer(user)
    role = compliance_role(db, user)
    if role in ("executive", "auditor"):
        return can_administer(user)
    return can_administer(user) or user.role == UserRole.manager or role == "officer"


def can_verify(db: Session, user: User) -> bool:
    if is_read_only_compliance_user(db, user) or is_expired_auditor(db, user):
        return False
    return has_workspace_access(db, user) or compliance_role(db, user) == "supervisor"


def require_admin(user: User) -> None:
    if not can_administer(user):
        raise HTTPException(status_code=403, detail="Workspace owner or admin privileges required")


def scoped_depot(db: Session, user: User, depot_id: int, *, active: bool = True) -> Depot:
    query = workspace_query(db.query(Depot), Depot, user).filter(Depot.id == depot_id)
    if active:
        query = query.filter(Depot.is_active.is_(True))
    depot = query.first()
    if depot is None:
        raise HTTPException(status_code=404, detail="Depot not found")
    return depot


def scoped_record(db: Session, user: User, kind: str, record_id: int):
    if kind == "vehicle":
        model = Truck
    elif kind == "driver":
        model = Driver
    else:
        raise HTTPException(status_code=404, detail="Record type not found")
    record = workspace_query(db.query(model), model, user).filter(model.id == record_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Record not found")
    return record


def can_access_record(db: Session, user: User, kind: str, record_id: int) -> bool:
    if is_expired_auditor(db, user):
        return False
    if has_workspace_access(db, user):
        return True
    return has_depot_access(db, user, kind, record_id)


def can_access_compliance_record(db: Session, user: User, kind: str, record_id: int) -> bool:
    if has_workspace_read_access(db, user):
        return True
    return can_access_record(db, user, kind, record_id)


def require_compliance_record_access(db: Session, user: User, kind: str, record_id: int):
    record = scoped_record(db, user, kind, record_id)
    if not can_access_compliance_record(db, user, kind, record_id):
        raise HTTPException(status_code=404, detail="Record not found")
    return record


def require_fleet_record_read_access(db: Session, user: User, kind: str, record_id: int):
    if is_read_only_compliance_user(db, user) or is_expired_auditor(db, user):
        return require_compliance_record_access(db, user, kind, record_id)
    return require_record_access(db, user, kind, record_id)


def has_depot_access(db: Session, user: User, kind: str, record_id: int) -> bool:
    if is_expired_auditor(db, user):
        return False
    query = db.query(UserDepot).join(Depot, Depot.id == UserDepot.depot_id).filter(
        UserDepot.user_id == user.id, Depot.is_active.is_(True)
    )
    query = workspace_query(query, Depot, user)
    if kind == "vehicle":
        query = query.join(VehicleDepot, VehicleDepot.depot_id == Depot.id).filter(VehicleDepot.truck_id == record_id)
    elif kind == "driver":
        query = query.join(DriverDepot, DriverDepot.depot_id == Depot.id).filter(DriverDepot.driver_id == record_id)
    else:
        return False
    return query.first() is not None


def can_review_record(db: Session, user: User, kind: str, record_id: int) -> bool:
    return can_verify(db, user) and (
        can_administer(user) or has_depot_access(db, user, kind, record_id)
    )


def require_record_access(db: Session, user: User, kind: str, record_id: int):
    record = scoped_record(db, user, kind, record_id)
    if not can_access_record(db, user, kind, record_id):
        raise HTTPException(status_code=404, detail="Record not found")
    return record
