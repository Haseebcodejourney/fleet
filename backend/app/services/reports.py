from collections import Counter
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.alert import Alert
from app.models.compliance_access import Depot, DriverDepot, VehicleDepot
from app.models.compliance_document import (
    ComplianceAuditDepot, ComplianceAuditEvent, ComplianceRequirement, DriverDocumentReview, VehicleDocument,
)
from app.models.driver import Driver
from app.models.driver_document import DriverDocument
from app.models.maintenance import MaintenanceService
from app.models.maintenance_schedule import MaintenanceSchedule
from app.models.truck import Truck
from app.models.user import User
from app.routers.compliance import document_state
from app.routers.compliance_audit import allowed_depots, visible_events
from app.services.compliance_access import (
    has_workspace_overview_access, is_read_only_compliance_user, workspace_query,
)

ReportKind = Literal["compliance", "vehicle-exceptions", "driver-compliance", "maintenance"]


def _in_period(value: date | None, start: date | None, end: date | None) -> bool:
    if not start and not end:
        return True
    return value is not None and (start is None or value >= start) and (end is None or value <= end)


def _scope(db: Session, user: User, depot_id: int | None):
    depot_query = workspace_query(db.query(Depot), Depot, user)
    if not has_workspace_overview_access(db, user):
        depot_query = depot_query.filter(Depot.id.in_(allowed_depots(db, user)))
    if depot_id is not None and not depot_query.filter(Depot.id == depot_id).first():
        raise HTTPException(status_code=404, detail="Depot not found")
    trucks = workspace_query(db.query(Truck), Truck, user)
    drivers = workspace_query(db.query(Driver), Driver, user)
    if depot_id is not None:
        depot_ids = depot_query.filter(Depot.id == depot_id).with_entities(Depot.id)
    elif not has_workspace_overview_access(db, user):
        depot_ids = allowed_depots(db, user)
    else:
        return trucks.all(), drivers.all()
    trucks = trucks.filter(Truck.id.in_(db.query(VehicleDepot.truck_id).filter(VehicleDepot.depot_id.in_(depot_ids))))
    drivers = drivers.filter(Driver.id.in_(db.query(DriverDepot.driver_id).filter(DriverDepot.depot_id.in_(depot_ids))))
    return trucks.all(), drivers.all()


def _compliance_rows(db: Session, trucks: list[Truck], drivers: list[Driver], start, end):
    vehicle_ids = [item.id for item in trucks]
    driver_ids = [item.id for item in drivers]
    requirements = db.query(ComplianceRequirement).filter(or_(
        ComplianceRequirement.truck_id.in_(vehicle_ids), ComplianceRequirement.driver_id.in_(driver_ids)
    )).all()
    by_record = {}
    for requirement in requirements:
        key = ("vehicle", requirement.truck_id) if requirement.truck_id is not None else ("driver", requirement.driver_id)
        by_record.setdefault(key, []).append(requirement)
    vehicle_docs = db.query(VehicleDocument).filter(VehicleDocument.truck_id.in_(vehicle_ids)).all()
    driver_docs = db.query(DriverDocument).filter(DriverDocument.driver_id.in_(driver_ids)).order_by(
        DriverDocument.uploaded_at, DriverDocument.id
    ).all()
    vehicle_map = {(item.truck_id, item.doc_type): item for item in vehicle_docs}
    driver_companies = {item.id: item.company_id for item in drivers}
    driver_map = {(item.driver_id, item.doc_type): item for item in driver_docs
                  if item.company_id == driver_companies[item.driver_id]}
    reviews = {item.document_id: item for item in db.query(DriverDocumentReview).filter(
        DriverDocumentReview.document_id.in_([item.id for item in driver_docs])
    ).all()}
    today = date.today()
    rows = []
    for kind, entities in (("vehicle", trucks), ("driver", drivers)):
        for entity in entities:
            record_name = entity.license_plate if kind == "vehicle" else entity.full_name
            items = by_record.get((kind, entity.id), [])
            if not items and not start and not end:
                rows.append({"source": "Compliance requirements", "kind": kind, "record_id": entity.id,
                             "record_name": record_name, "date": None, "status": "not_configured",
                             "source_id": None, "detail": "No document requirements configured", "cost": None})
            for requirement in items:
                document = (vehicle_map if kind == "vehicle" else driver_map).get((entity.id, requirement.doc_type))
                expiry = document.expiry_date if document else None
                if not _in_period(expiry, start, end):
                    continue
                review = reviews.get(document.id) if kind == "driver" and document else None
                verification = ((review.verification_status if review else "pending") if kind == "driver"
                                else document.verification_status if document else None)
                state = document_state(document, requirement, verification, today)
                detail = f"{requirement.doc_type}; verification: {verification or 'not available'}"
                if document and not expiry:
                    detail += "; expiry not recorded"
                rows.append({"source": "Compliance requirements and documents", "kind": kind, "record_id": entity.id,
                             "record_name": record_name, "date": expiry.isoformat() if expiry else None,
                             "source_id": requirement.id, "status": state, "detail": detail, "cost": None})
    return rows


def _schedule_status(schedule: MaintenanceSchedule, truck: Truck, today: date) -> str:
    if not schedule.is_active:
        return "inactive"
    if schedule.next_due_date and schedule.next_due_date.date() < today:
        return "overdue"
    if schedule.next_due_date and schedule.next_due_date.date() == today:
        return "due"
    if schedule.next_due_km is not None and truck.mileage_km is not None and truck.mileage_km >= schedule.next_due_km:
        return "due"
    if schedule.next_due_date:
        return "upcoming"
    if schedule.next_due_km is not None:
        return "upcoming" if truck.mileage_km is not None else "unknown"
    return "not_configured"


def _depot_names(db: Session, user: User, trucks: dict, drivers: dict, depot_id: int | None):
    names = {}
    for kind, association, record_column, ids in (
        ("vehicle", VehicleDepot, VehicleDepot.truck_id, trucks),
        ("driver", DriverDepot, DriverDepot.driver_id, drivers),
    ):
        query = workspace_query(db.query(record_column, Depot), Depot, user).join(
            association, association.depot_id == Depot.id
        ).filter(record_column.in_(ids))
        if not has_workspace_overview_access(db, user):
            query = query.filter(Depot.id.in_(allowed_depots(db, user)))
        if depot_id is not None:
            query = query.filter(Depot.id == depot_id)
        for record_id, depot in query.all():
            names.setdefault((kind, record_id), []).append(depot.name)
    return {key: ", ".join(sorted(value)) for key, value in names.items()}


def build_report(db: Session, user: User, report_kind: ReportKind, start: date | None, end: date | None,
                 depot_id: int | None, vehicle_id: int | None, driver_id: int | None, status: str | None):
    if start and end and start > end:
        raise HTTPException(status_code=422, detail="Start date must not be after end date")
    trucks, drivers = _scope(db, user, depot_id)
    allowed_trucks = {item.id: item for item in trucks}
    allowed_drivers = {item.id: item for item in drivers}
    if vehicle_id is not None and vehicle_id not in allowed_trucks:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    if driver_id is not None and driver_id not in allowed_drivers:
        raise HTTPException(status_code=404, detail="Driver not found")
    selected_trucks = [item for item in trucks if (vehicle_id is None or item.id == vehicle_id)
                       and (driver_id is None or item.id == allowed_drivers[driver_id].assigned_truck_id)]
    selected_drivers = [item for item in drivers if (driver_id is None or item.id == driver_id)
                        and (vehicle_id is None or item.assigned_truck_id == vehicle_id)]
    truck_map = {item.id: item for item in selected_trucks}
    driver_map = {item.id: item for item in selected_drivers}
    rows = []
    notes = [
        "Current depot assignments are used for fleet and maintenance records; historical assignments are unavailable.",
        "Vehicle and driver filters use current driver-to-vehicle assignment where the source has no driver.",
        "Compliance is a current snapshot; dates filter document expiry, not historical compliance.",
        "When dates are specified, documents without expiry and unconfigured records are excluded.",
        "Audit counts use event timestamps and event-time depot access, intersect all current selected records, and are independent of the status filter.",
        "Compliance detail rows represent required document types, not vehicle or driver totals; source IDs identify requirements.",
    ]
    if report_kind in ("compliance", "vehicle-exceptions", "driver-compliance"):
        compliance = _compliance_rows(
            db, [] if report_kind == "driver-compliance" else selected_trucks,
            [] if report_kind == "vehicle-exceptions" else selected_drivers, start, end,
        )
        if report_kind == "vehicle-exceptions":
            notes.append("Alert dates are creation dates; alerts linked to a driver outside your accessible scope are excluded.")
            compliance = [row for row in compliance if row["status"] in
                          ("missing", "missing_expiry", "expired", "rejected", "pending")]
            notes.append("Vehicle exceptions include alerts and non-compliant required documents; unconfigured records and verified expiring-soon documents are not exceptions.")
        rows.extend(compliance)
    if report_kind == "vehicle-exceptions":
        alerts = workspace_query(db.query(Alert), Alert, user).filter(Alert.truck_id.in_(truck_map)).all()
        for alert in alerts:
            if alert.driver_id is not None and alert.driver_id not in allowed_drivers:
                continue
            if driver_id is not None and alert.driver_id is not None and alert.driver_id != driver_id:
                continue
            if not _in_period(alert.created_at.date() if alert.created_at else None, start, end):
                continue
            rows.append({"source": "Vehicle alerts", "kind": "vehicle", "record_id": alert.truck_id,
                         "record_name": truck_map[alert.truck_id].license_plate,
                         "date": alert.created_at.date().isoformat() if alert.created_at else None,
                         "source_id": alert.id,
                         "status": alert.status.value, "detail": f"{alert.title}; severity: {alert.severity.value}",
                         "cost": None})
    if report_kind == "maintenance":
        services = workspace_query(db.query(MaintenanceService), MaintenanceService, user).filter(
            MaintenanceService.truck_id.in_(truck_map)
        ).all()
        for service in services:
            service_day = service.service_date.date() if service.service_date else None
            if _in_period(service_day, start, end):
                rows.append({"source": "Maintenance services", "kind": "vehicle", "record_id": service.truck_id,
                             "record_name": truck_map[service.truck_id].license_plate,
                             "date": service_day.isoformat() if service_day else None,
                             "source_id": service.id, "status": "completed",
                             "detail": f"{service.service_type}; vendor: {service.vendor or 'not recorded'}",
                             "cost": service.cost})
        schedules = workspace_query(db.query(MaintenanceSchedule), MaintenanceSchedule, user).filter(
            MaintenanceSchedule.truck_id.in_(truck_map)
        ).all()
        for schedule in schedules:
            due_day = schedule.next_due_date.date() if schedule.next_due_date else None
            if _in_period(due_day, start, end):
                truck = truck_map[schedule.truck_id]
                description = f"{schedule.service_type}; due mileage: {schedule.next_due_km if schedule.next_due_km is not None else 'not recorded'} km"
                if truck.mileage_km is None:
                    description += "; vehicle mileage not recorded"
                rows.append({"source": "Maintenance schedules", "kind": "vehicle", "record_id": schedule.truck_id,
                             "record_name": truck.license_plate, "date": due_day.isoformat() if due_day else None,
                             "source_id": schedule.id, "status": _schedule_status(schedule, truck, date.today()),
                             "detail": description, "cost": None})
        notes.append("Service dates and next due dates are filtered separately; undated schedules are excluded when dates are set.")
        notes.append("Maintenance costs have no recorded currency; totals are raw amounts, not currency-converted.")
        notes.append("Mileage-based schedule status uses current recorded vehicle mileage, which may be stale or a default.")
    if status:
        rows = [row for row in rows if row["status"] == status]
    depot_names = _depot_names(db, user, truck_map, driver_map, depot_id)
    for row in rows:
        row["depot"] = depot_names.get((row["kind"], row["record_id"]), "Unassigned")
    rows.sort(key=lambda row: (row["kind"], row["record_name"].lower(), row["source"], row["date"] or ""))

    audits = visible_events(db, user).filter(or_(
        (ComplianceAuditEvent.kind == "vehicle") & ComplianceAuditEvent.record_id.in_(truck_map),
        (ComplianceAuditEvent.kind == "driver") & ComplianceAuditEvent.record_id.in_(driver_map if report_kind in ("compliance", "driver-compliance") else {}),
    ))
    if report_kind == "driver-compliance":
        audits = audits.filter(ComplianceAuditEvent.kind == "driver")
    if depot_id is not None:
        audits = audits.filter(ComplianceAuditEvent.id.in_(db.query(ComplianceAuditDepot.event_id).filter(
            ComplianceAuditDepot.depot_id == depot_id
        )))
    if start:
        audits = audits.filter(ComplianceAuditEvent.occurred_at >= datetime.combine(start, time.min, timezone.utc))
    if end and end < date.max:
        audits = audits.filter(ComplianceAuditEvent.occurred_at < datetime.combine(end + timedelta(days=1), time.min, timezone.utc))
    counts = dict(sorted(Counter(row["status"] for row in rows).items()))
    return {
        "report": report_kind, "generated_at": datetime.now(timezone.utc).isoformat(),
        "period": {"from": start.isoformat() if start else None, "to": end.isoformat() if end else None},
        "filters": {"depot_id": depot_id, "vehicle_id": vehicle_id, "driver_id": driver_id, "status": status},
        "data_sources": {
            "compliance": ["Current fleet and depot assignments", "Compliance requirements and documents", "Compliance audit events"],
            "vehicle-exceptions": ["Current fleet and depot assignments", "Compliance requirements and documents", "Vehicle alerts", "Compliance audit events"],
            "driver-compliance": ["Current fleet and depot assignments", "Compliance requirements and documents", "Compliance audit events"],
            "maintenance": ["Current fleet and depot assignments", "Maintenance services", "Maintenance schedules", "Compliance audit events"],
        }[report_kind],
        "notes": notes,
        "summary": {"records": len(rows), "by_status": counts,
                    "by_kind": dict(sorted(Counter(row["kind"] for row in rows).items())),
                    "audit_events_in_period": audits.count(),
                    "maintenance_cost_raw": round(sum(row["cost"] for row in rows if row["cost"] is not None), 2)
                    if report_kind == "maintenance" else None},
        "records": rows,
    }


def build_organisation_overview(db: Session, user: User):
    depot_query = workspace_query(db.query(Depot), Depot, user).filter(Depot.is_active.is_(True))
    if not has_workspace_overview_access(db, user):
        depot_query = depot_query.filter(Depot.id.in_(allowed_depots(db, user)))
    depots = depot_query.order_by(Depot.name).all()
    overview = []
    totals = {
        "depots": len(depots), "vehicles": 0, "active_vehicles": 0, "drivers": 0,
        "compliance_records": 0, "records_needing_attention": 0,
    }

    for depot in depots:
        trucks, drivers = _scope(db, user, depot.id)
        compliance_rows = _compliance_rows(db, trucks, drivers, None, None)
        attention_keys = {
            (row["kind"], row["record_id"])
            for row in compliance_rows
            if row["status"] not in ("compliant", "expiring_soon", "not_configured")
        }
        documents_by_status = dict(sorted(Counter(row["status"] for row in compliance_rows).items()))
        totals["vehicles"] += len(trucks)
        totals["active_vehicles"] += sum(bool(truck.is_active) for truck in trucks)
        totals["drivers"] += len(drivers)
        totals["compliance_records"] += len(compliance_rows)
        totals["records_needing_attention"] += len(attention_keys)
        overview.append({
            "id": depot.id,
            "name": depot.name,
            "fleet": {
                "vehicles": len(trucks),
                "active_vehicles": sum(bool(truck.is_active) for truck in trucks),
                "vehicles_by_status": dict(sorted(Counter(truck.status.value for truck in trucks).items())),
                "drivers": len(drivers),
            },
            "compliance": {
                "records": len(compliance_rows),
                "records_needing_attention": len(attention_keys),
                "documents_by_status": documents_by_status,
            },
            "vehicles": [
                {"id": truck.id, "name": truck.license_plate, "status": truck.status.value}
                for truck in trucks
            ],
            "drivers": [
                {"id": driver.id, "name": driver.full_name}
                for driver in drivers
            ],
            "reports": [
                {"kind": kind, "url": f"/compliance/reports/{kind}?depot_id={depot.id}"}
                for kind in ("compliance", "vehicle-exceptions", "driver-compliance", "maintenance")
            ],
        })

    return {
        "summary": totals,
        "depots": overview,
        "read_only": is_read_only_compliance_user(db, user),
        "notes": [
            "Fleet and compliance totals use current active depot assignments.",
            "Compliance rows represent configured document requirements and unconfigured records; duplicate driver documents use the latest upload.",
        ],
    }
