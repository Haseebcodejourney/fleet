import json

from sqlalchemy.orm import Session

from app.models.compliance_access import Depot, DriverDepot, VehicleDepot
from app.models.compliance_document import ComplianceAuditDepot, ComplianceAuditEvent


def record_audit(db: Session, kind: str, record, action: str, *, user=None, driver_actor=None,
                 document=None, reason=None, details=None):
    actor = user or driver_actor
    event = ComplianceAuditEvent(
        company_id=record.company_id,
        owner_user_id=record.owner_user_id if record.company_id is None else None,
        kind=kind, record_id=record.id,
        record_name=record.license_plate if kind == "vehicle" else record.full_name,
        action=action, actor_type=("user" if user else "driver") if actor else None,
        actor_id=actor.id if actor else None, actor_name=actor.full_name if actor else None,
        reason=reason, doc_type=document.doc_type if document else None,
        document_id=document.id if document else None,
        stored_filename=document.stored_filename if document else None,
        original_filename=document.original_filename if document else None,
        details=json.dumps(details, sort_keys=True) if details is not None else None,
    )
    db.add(event)
    db.flush()
    if kind == "vehicle":
        depots = db.query(Depot).join(VehicleDepot, VehicleDepot.depot_id == Depot.id).filter(
            VehicleDepot.truck_id == record.id
        ).all()
    else:
        depots = db.query(Depot).join(DriverDepot, DriverDepot.depot_id == Depot.id).filter(
            DriverDepot.driver_id == record.id
        ).all()
    db.add_all([ComplianceAuditDepot(event_id=event.id, depot_id=depot.id, depot_name=depot.name)
                for depot in depots])
    return event


def preserve_legacy_document(db: Session, kind: str, record, document, *, user=None, driver_actor=None):
    if not db.query(ComplianceAuditEvent.id).filter(
        ComplianceAuditEvent.stored_filename == document.stored_filename,
        ComplianceAuditEvent.kind == kind, ComplianceAuditEvent.record_id == record.id,
        ComplianceAuditEvent.company_id == record.company_id,
        ComplianceAuditEvent.owner_user_id == (record.owner_user_id if record.company_id is None else None),
    ).first():
        record_audit(db, kind, record, "evidence_preserved", user=user, driver_actor=driver_actor,
                     document=document, details={"note": "Existing document preserved; original upload details unknown."})
