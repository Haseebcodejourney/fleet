from collections import Counter
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.compliance_document import (
    ComplianceRequirement,
    ComplianceTemplate,
    ComplianceTemplateItem,
    DriverDocumentReview,
    VehicleDocument,
)
from app.models.compliance_access import DriverDepot, VehicleDepot
from app.models.driver import Driver
from app.models.driver_document import DriverDocument
from app.models.truck import Truck
from app.models.user import User
from app.services.compliance_access import (
    can_access_compliance_record, can_administer, can_review_record, can_verify, has_workspace_access,
    has_workspace_overview_access, is_read_only_compliance_user, require_admin,
    scoped_record, workspace_query,
)
from app.services.compliance_audit import record_audit

router = APIRouter(prefix="/compliance", tags=["compliance"])
Kind = Literal["vehicle", "driver"]


class RequirementInput(BaseModel):
    doc_type: str = Field(min_length=1, max_length=80)
    warning_days: int = Field(default=30, ge=0, le=3650)
    expiry_required: bool = True

    @field_validator("doc_type")
    @classmethod
    def normalize_type(cls, value: str) -> str:
        value = value.strip().lower()
        if not value:
            raise ValueError("Document type cannot be blank")
        return value


class RequirementsInput(BaseModel):
    requirements: list[RequirementInput]

    @field_validator("requirements")
    @classmethod
    def unique_types(cls, value: list[RequirementInput]) -> list[RequirementInput]:
        if len({item.doc_type for item in value}) != len(value):
            raise ValueError("Document types must be unique")
        return value


class TemplateInput(RequirementsInput):
    name: str = Field(min_length=1, max_length=120)
    kind: Kind

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Template name cannot be blank")
        return value


class ApplyTemplateInput(BaseModel):
    record_ids: list[int] = Field(min_length=1)

    @field_validator("record_ids")
    @classmethod
    def unique_ids(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value):
            raise ValueError("Record IDs must be unique")
        return value


def target_filter(kind: Kind, record_id: int):
    return ComplianceRequirement.truck_id == record_id if kind == "vehicle" else ComplianceRequirement.driver_id == record_id


def replace_requirements(db: Session, kind: Kind, record, items: list[RequirementInput], user: User,
                         template_id: int | None = None) -> None:
    record_id = record.id
    existing = db.query(ComplianceRequirement).filter(target_filter(kind, record_id)).all()
    before = sorted([{"doc_type": item.doc_type, "warning_days": item.warning_days,
                      "expiry_required": item.expiry_required} for item in existing], key=lambda item: item["doc_type"])
    after = sorted([item.model_dump() for item in items], key=lambda item: item["doc_type"])
    if before == after:
        return
    db.query(ComplianceRequirement).filter(target_filter(kind, record_id)).delete(synchronize_session="fetch")
    for item in items:
        target = {"truck_id": record_id} if kind == "vehicle" else {"driver_id": record_id}
        db.add(ComplianceRequirement(**target, **item.model_dump()))
    record_audit(db, kind, record, "requirements_changed", user=user,
                 details={"before": before, "after": after, "template_id": template_id})


def scoped_template(db: Session, user: User, template_id: int) -> ComplianceTemplate:
    template = workspace_query(db.query(ComplianceTemplate), ComplianceTemplate, user).filter(
        ComplianceTemplate.id == template_id
    ).first()
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found")
    return template


def template_data(db: Session, template: ComplianceTemplate) -> dict:
    items = db.query(ComplianceTemplateItem).filter(
        ComplianceTemplateItem.template_id == template.id
    ).order_by(ComplianceTemplateItem.doc_type).all()
    return {
        "id": template.id, "name": template.name, "kind": template.kind,
        "requirements": [
            {"doc_type": item.doc_type, "warning_days": item.warning_days, "expiry_required": item.expiry_required}
            for item in items
        ],
    }


@router.put("/requirements/{kind}/{record_id}")
def set_requirements(kind: Kind, record_id: int, payload: RequirementsInput, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)):
    require_admin(user)
    record = scoped_record(db, user, kind, record_id)
    replace_requirements(db, kind, record, payload.requirements, user)
    db.commit()
    return {"kind": kind, "record_id": record_id, "requirements": [item.model_dump() for item in payload.requirements]}


@router.get("/templates")
def list_templates(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_admin(user)
    templates = workspace_query(db.query(ComplianceTemplate), ComplianceTemplate, user).order_by(
        ComplianceTemplate.name
    ).all()
    return [template_data(db, template) for template in templates]


@router.post("/templates", status_code=201)
def create_template(payload: TemplateInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_admin(user)
    if workspace_query(db.query(ComplianceTemplate), ComplianceTemplate, user).filter(
        ComplianceTemplate.name == payload.name, ComplianceTemplate.kind == payload.kind
    ).first():
        raise HTTPException(status_code=409, detail="Template name already exists")
    template = ComplianceTemplate(
        name=payload.name, kind=payload.kind, company_id=user.company_id,
        owner_user_id=user.id if user.company_id is None else None,
    )
    db.add(template)
    db.flush()
    db.add_all([ComplianceTemplateItem(template_id=template.id, **item.model_dump()) for item in payload.requirements])
    db.commit()
    return template_data(db, template)


@router.put("/templates/{template_id}")
def update_template(template_id: int, payload: TemplateInput, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    require_admin(user)
    template = scoped_template(db, user, template_id)
    if payload.kind != template.kind:
        raise HTTPException(status_code=422, detail="A template's record type cannot be changed")
    existing = workspace_query(db.query(ComplianceTemplate), ComplianceTemplate, user).filter(
        ComplianceTemplate.name == payload.name, ComplianceTemplate.kind == payload.kind,
        ComplianceTemplate.id != template.id,
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Template name already exists")
    template.name = payload.name
    db.query(ComplianceTemplateItem).filter(ComplianceTemplateItem.template_id == template.id).delete(
        synchronize_session=False
    )
    db.add_all([ComplianceTemplateItem(template_id=template.id, **item.model_dump()) for item in payload.requirements])
    db.commit()
    return template_data(db, template)


@router.post("/templates/{template_id}/apply")
def apply_template(template_id: int, payload: ApplyTemplateInput, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    require_admin(user)
    template = scoped_template(db, user, template_id)
    records = [scoped_record(db, user, template.kind, record_id) for record_id in payload.record_ids]
    items = [
        RequirementInput(doc_type=item.doc_type, warning_days=item.warning_days, expiry_required=item.expiry_required)
        for item in db.query(ComplianceTemplateItem).filter(ComplianceTemplateItem.template_id == template.id).all()
    ]
    for record in records:
        replace_requirements(db, template.kind, record, items, user, template.id)
    db.commit()
    return {"applied": len(payload.record_ids)}


def document_state(document, requirement, review_status: str, today: date) -> str:
    if document is None:
        return "missing"
    if document.expiry_date is None and (requirement is None or requirement.expiry_required):
        return "missing_expiry"
    if document.expiry_date and document.expiry_date < today:
        return "expired"
    if review_status == "rejected":
        return "rejected"
    if review_status != "verified":
        return "pending"
    warning_days = requirement.warning_days if requirement else 30
    if document.expiry_date and (document.expiry_date - today).days <= warning_days:
        return "expiring_soon"
    return "compliant"


def expiry_state(document, warning_days: int, today: date) -> str | None:
    if document is None or document.expiry_date is None:
        return None
    days = (document.expiry_date - today).days
    if days < 0:
        return "expired"
    return "expiring_soon" if days <= warning_days else "valid"


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    today = date.today()
    trucks = workspace_query(db.query(Truck), Truck, user).order_by(Truck.license_plate).all()
    drivers = workspace_query(db.query(Driver), Driver, user).order_by(Driver.full_name).all()
    rows = []
    records = []
    for kind, entities in (("vehicle", trucks), ("driver", drivers)):
        for entity in entities:
            if not can_access_compliance_record(db, user, kind, entity.id):
                continue
            requirements = db.query(ComplianceRequirement).filter(target_filter(kind, entity.id)).all()
            if kind == "vehicle":
                documents = db.query(VehicleDocument).filter(VehicleDocument.truck_id == entity.id).all()
                name = entity.license_plate
            else:
                documents = db.query(DriverDocument).filter(
                    DriverDocument.driver_id == entity.id, DriverDocument.company_id == entity.company_id
                ).order_by(DriverDocument.uploaded_at, DriverDocument.id).all()
                name = entity.full_name
            by_type = {document.doc_type: document for document in documents}
            may_review = can_review_record(db, user, kind, entity.id)
            required_types = {requirement.doc_type for requirement in requirements}
            states = []
            for requirement in requirements:
                document = by_type.get(requirement.doc_type)
                review = db.get(DriverDocumentReview, document.id) if kind == "driver" and document else None
                verification = (review.verification_status if review else "pending") if kind == "driver" else (
                    document.verification_status if document else None
                )
                state = document_state(document, requirement, verification, today)
                states.append(state)
                rows.append({
                    "kind": kind, "record_id": entity.id, "name": name, "doc_type": requirement.doc_type,
                    "document_id": document.id if document else None,
                    "revision": document.revision if document else None,
                    "filename": document.original_filename if document else None,
                    "expiry_date": document.expiry_date if document else None,
                    "status": state, "verification_status": verification,
                    "expiry_status": expiry_state(document, requirement.warning_days, today),
                    "warning_days": requirement.warning_days, "expiry_required": requirement.expiry_required,
                    "required": True, "can_review": may_review,
                    "review_note": (review.review_note if review else None) if kind == "driver" else (
                        document.review_note if document else None
                    ),
                    "reviewed_by_user_id": (review.reviewed_by_user_id if review else None) if kind == "driver" else (
                        document.reviewed_by_user_id if document else None
                    ),
                    "reviewed_at": (review.reviewed_at if review else None) if kind == "driver" else (
                        document.reviewed_at if document else None
                    ),
                })
            for document in by_type.values():
                if document.doc_type in required_types:
                    continue
                review = db.get(DriverDocumentReview, document.id) if kind == "driver" else None
                verification = (review.verification_status if review else "pending") if kind == "driver" else document.verification_status
                rows.append({
                    "kind": kind, "record_id": entity.id, "name": name, "doc_type": document.doc_type,
                    "document_id": document.id, "filename": document.original_filename,
                    "revision": document.revision,
                    "expiry_date": document.expiry_date,
                    "status": document_state(document, None, verification, today),
                    "expiry_status": expiry_state(document, 30, today),
                    "verification_status": verification, "warning_days": None, "expiry_required": None,
                    "required": False, "can_review": may_review,
                    "review_note": (review.review_note if review else None) if kind == "driver" else document.review_note,
                    "reviewed_by_user_id": (review.reviewed_by_user_id if review else None) if kind == "driver" else document.reviewed_by_user_id,
                    "reviewed_at": (review.reviewed_at if review else None) if kind == "driver" else document.reviewed_at,
                })
            record_status = "not_configured" if not requirements else (
                "compliant" if all(state in ("compliant", "expiring_soon") for state in states) else "attention"
            )
            depot_ids = []
            if has_workspace_overview_access(db, user):
                if kind == "vehicle":
                    assignment = db.get(VehicleDepot, entity.id)
                    depot_ids = [assignment.depot_id] if assignment else []
                else:
                    depot_ids = [item.depot_id for item in db.query(DriverDepot).filter(
                        DriverDepot.driver_id == entity.id
                    ).all()]
            records.append({"kind": kind, "id": entity.id, "name": name, "status": record_status,
                            "depot_ids": depot_ids})
    counts = Counter(row["status"] for row in rows)
    vehicles = [record for record in records if record["kind"] == "vehicle"]
    return {
        "summary": {
            "total_vehicles": len(vehicles),
            "compliant_vehicles": sum(record["status"] == "compliant" for record in vehicles),
            "expiring_soon": sum(row["expiry_status"] == "expiring_soon" for row in rows),
            "expired": sum(row["expiry_status"] == "expired" for row in rows),
            "missing": counts["missing"],
            "awaiting_verification": sum(
                row["document_id"] is not None and row["verification_status"] == "pending" for row in rows
            ),
        },
        "records": records, "documents": rows,
        "permissions": {
            "admin": can_administer(user), "manage": has_workspace_access(db, user), "verify": can_verify(db, user),
            "read_only": is_read_only_compliance_user(db, user),
        },
    }
