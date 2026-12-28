import json
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.compliance_access import Depot, UserDepot
from app.models.compliance_document import ComplianceAuditDepot, ComplianceAuditEvent
from app.models.user import User
from app.routers import drivers
from app.services.compliance_access import (
    accessible_depot_ids, can_verify, has_workspace_overview_access, require_compliance_write, workspace_query,
)

router = APIRouter(prefix="/compliance/audit", tags=["compliance audit"])


class CorrectionInput(BaseModel):
    correction: str = Field(min_length=1, max_length=2000)
    reason: str = Field(min_length=1, max_length=1000)


def allowed_depots(db: Session, user: User):
    return accessible_depot_ids(db, user)


def visible_events(db: Session, user: User):
    query = workspace_query(db.query(ComplianceAuditEvent), ComplianceAuditEvent, user)
    if not has_workspace_overview_access(db, user):
        query = query.filter(ComplianceAuditEvent.id.in_(
            db.query(ComplianceAuditDepot.event_id).filter(ComplianceAuditDepot.depot_id.in_(allowed_depots(db, user)))
        ))
    return query


def visible_event(db: Session, user: User, event_id: int):
    event = visible_events(db, user).filter(ComplianceAuditEvent.id == event_id).first()
    if event is None:
        raise HTTPException(status_code=404, detail="Audit event not found")
    return event


@router.get("/depots")
def audit_depots(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = workspace_query(db.query(Depot), Depot, user)
    if not has_workspace_overview_access(db, user):
        query = query.filter(Depot.id.in_(allowed_depots(db, user)))
    return [{"id": depot.id, "name": depot.name, "is_active": depot.is_active}
            for depot in query.order_by(Depot.name).all()]


@router.get("/events")
def list_events(
    kind: Literal["vehicle", "driver"] | None = None,
    vehicle_id: int | None = Query(None, gt=0),
    driver_id: int | None = Query(None, gt=0),
    depot_id: int | None = Query(None, gt=0),
    from_date: date | None = None,
    to_date: date | None = None,
    q: str | None = Query(None, max_length=100),
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if vehicle_id and driver_id:
        raise HTTPException(status_code=422, detail="Choose a vehicle or a driver")
    if from_date and to_date and from_date > to_date:
        raise HTTPException(status_code=422, detail="Invalid date range")
    query = visible_events(db, user)
    if kind:
        query = query.filter(ComplianceAuditEvent.kind == kind)
    if vehicle_id:
        query = query.filter(ComplianceAuditEvent.kind == "vehicle", ComplianceAuditEvent.record_id == vehicle_id)
    if driver_id:
        query = query.filter(ComplianceAuditEvent.kind == "driver", ComplianceAuditEvent.record_id == driver_id)
    if depot_id:
        depots = db.query(ComplianceAuditDepot.event_id).filter(ComplianceAuditDepot.depot_id == depot_id)
        if not has_workspace_overview_access(db, user):
            depots = depots.filter(ComplianceAuditDepot.depot_id.in_(allowed_depots(db, user)))
        query = query.filter(ComplianceAuditEvent.id.in_(depots))
    if from_date:
        query = query.filter(ComplianceAuditEvent.occurred_at >= datetime.combine(from_date, time.min, timezone.utc))
    if to_date and to_date < date.max:
        query = query.filter(ComplianceAuditEvent.occurred_at < datetime.combine(to_date + timedelta(days=1), time.min, timezone.utc))
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(or_(ComplianceAuditEvent.record_name.ilike(term), ComplianceAuditEvent.doc_type.ilike(term),
                                 ComplianceAuditEvent.action.ilike(term), ComplianceAuditEvent.reason.ilike(term),
                                 ComplianceAuditEvent.actor_name.ilike(term), ComplianceAuditEvent.original_filename.ilike(term),
                                 ComplianceAuditEvent.details.ilike(term)))
    events = query.order_by(ComplianceAuditEvent.occurred_at.desc(), ComplianceAuditEvent.id.desc()).offset(offset).limit(limit).all()
    depot_query = db.query(ComplianceAuditDepot).filter(ComplianceAuditDepot.event_id.in_([event.id for event in events]))
    if not has_workspace_overview_access(db, user):
        depot_query = depot_query.filter(ComplianceAuditDepot.depot_id.in_(allowed_depots(db, user)))
    by_event = {}
    for depot in depot_query.all():
        by_event.setdefault(depot.event_id, []).append({"id": depot.depot_id, "name": depot.depot_name})
    return [{
        "id": event.id, "workspace": {"company_id": event.company_id, "owner_user_id": event.owner_user_id},
        "kind": event.kind, "record_id": event.record_id, "record_name": event.record_name,
        "action": event.action, "actor_type": event.actor_type, "actor_id": event.actor_id,
        "actor_name": event.actor_name, "occurred_at": event.occurred_at, "reason": event.reason,
        "doc_type": event.doc_type, "document_id": event.document_id, "filename": event.original_filename,
        "has_evidence": bool(event.stored_filename), "details": json.loads(event.details) if event.details else None,
        "depots": by_event.get(event.id, []),
    } for event in events]


@router.get("/events/{event_id}/file")
def evidence_file(event_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    event = visible_event(db, user, event_id)
    filename = event.stored_filename
    if not filename or Path(filename).name != filename:
        raise HTTPException(status_code=404, detail="Evidence file not found")
    path = drivers.UPLOADS_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Evidence file not found")
    return FileResponse(path, media_type="application/pdf", filename=event.original_filename,
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/events/{event_id}/corrections", status_code=201)
def correct_event(event_id: int, payload: CorrectionInput, db: Session = Depends(get_db),
                  user: User = Depends(get_current_user)):
    require_compliance_write(db, user)
    original = visible_event(db, user, event_id)
    if not can_verify(db, user):
        raise HTTPException(status_code=403, detail="Compliance verification privileges required")
    reason, correction = payload.reason.strip(), payload.correction.strip()
    if not reason or not correction:
        raise HTTPException(status_code=422, detail="Correction and reason are required")
    entry = ComplianceAuditEvent(
        company_id=original.company_id, owner_user_id=original.owner_user_id, kind=original.kind,
        record_id=original.record_id, record_name=original.record_name, action="correction",
        actor_type="user", actor_id=user.id, actor_name=user.full_name, reason=reason,
        doc_type=original.doc_type, document_id=original.document_id,
        stored_filename=original.stored_filename, original_filename=original.original_filename,
        details=json.dumps({"corrects_event_id": original.id, "correction": correction}),
    )
    db.add(entry)
    db.flush()
    depots = db.query(ComplianceAuditDepot).filter(ComplianceAuditDepot.event_id == original.id).all()
    db.add_all([ComplianceAuditDepot(event_id=entry.id, depot_id=d.depot_id, depot_name=d.depot_name) for d in depots])
    db.commit()
    return {"id": entry.id}
