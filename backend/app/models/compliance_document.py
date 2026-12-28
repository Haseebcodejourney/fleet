from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint

from app.database import Base


class ComplianceRequirement(Base):
    __tablename__ = "compliance_requirements"
    __table_args__ = (
        CheckConstraint("(truck_id IS NULL) != (driver_id IS NULL)", name="ck_compliance_requirement_target"),
        UniqueConstraint("truck_id", "doc_type", name="uq_compliance_vehicle_requirement"),
        UniqueConstraint("driver_id", "doc_type", name="uq_compliance_driver_requirement"),
    )

    id = Column(Integer, primary_key=True)
    truck_id = Column(Integer, ForeignKey("trucks.id", ondelete="CASCADE"), index=True)
    driver_id = Column(Integer, ForeignKey("drivers.id", ondelete="CASCADE"), index=True)
    doc_type = Column(String(80), nullable=False)
    warning_days = Column(Integer, nullable=False, default=30)
    expiry_required = Column(Boolean, nullable=False, default=True)


class ComplianceTemplate(Base):
    __tablename__ = "compliance_templates"
    __table_args__ = (
        UniqueConstraint("company_id", "name", "kind", name="uq_compliance_company_template"),
        UniqueConstraint("owner_user_id", "name", "kind", name="uq_compliance_owner_template"),
    )

    id = Column(Integer, primary_key=True)
    company_id = Column(Integer, ForeignKey("companies.id"), index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), index=True)
    name = Column(String(120), nullable=False)
    kind = Column(String(10), nullable=False)


class ComplianceTemplateItem(Base):
    __tablename__ = "compliance_template_items"
    __table_args__ = (UniqueConstraint("template_id", "doc_type", name="uq_compliance_template_item"),)

    id = Column(Integer, primary_key=True)
    template_id = Column(Integer, ForeignKey("compliance_templates.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type = Column(String(80), nullable=False)
    warning_days = Column(Integer, nullable=False, default=30)
    expiry_required = Column(Boolean, nullable=False, default=True)


class VehicleDocument(Base):
    __tablename__ = "compliance_vehicle_documents"
    __table_args__ = (UniqueConstraint("truck_id", "doc_type", name="uq_compliance_vehicle_document"),)

    id = Column(Integer, primary_key=True)
    truck_id = Column(Integer, ForeignKey("trucks.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type = Column(String(80), nullable=False)
    original_filename = Column(String, nullable=False)
    stored_filename = Column(String, nullable=False, unique=True)
    expiry_date = Column(Date, nullable=True)
    uploaded_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    verification_status = Column(String(20), nullable=False, default="pending")
    review_note = Column(String(1000), nullable=True)
    reviewed_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    revision = Column(String(32), nullable=False, default=lambda: uuid4().hex, server_default="initial")


class DriverDocumentReview(Base):
    __tablename__ = "compliance_driver_document_reviews"

    document_id = Column(Integer, ForeignKey("driver_documents.id", ondelete="CASCADE"), primary_key=True)
    verification_status = Column(String(20), nullable=False, default="pending")
    review_note = Column(String(1000), nullable=True)
    reviewed_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)


class DocumentReviewHistory(Base):
    __tablename__ = "compliance_document_review_history"

    id = Column(Integer, primary_key=True)
    kind = Column(String(10), nullable=False)
    record_id = Column(Integer, nullable=False)
    doc_type = Column(String(80), nullable=False)
    document_id = Column(Integer, nullable=False)
    document_revision = Column(String(32), nullable=False)
    verification_status = Column(String(20), nullable=False)
    review_note = Column(String(1000), nullable=True)
    reviewed_by_user_id = Column(Integer, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=False)


class ComplianceAuditEvent(Base):
    __tablename__ = "compliance_audit_events"

    id = Column(Integer, primary_key=True)
    company_id = Column(Integer, index=True)
    owner_user_id = Column(Integer, index=True)
    kind = Column(String(10), nullable=False)
    record_id = Column(Integer, nullable=False)
    record_name = Column(String, nullable=False)
    action = Column(String(40), nullable=False)
    actor_type = Column(String(10), nullable=True)
    actor_id = Column(Integer, nullable=True)
    actor_name = Column(String, nullable=True)
    occurred_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True)
    reason = Column(String(1000), nullable=True)
    doc_type = Column(String(80), nullable=True)
    document_id = Column(Integer, nullable=True)
    stored_filename = Column(String, nullable=True)
    original_filename = Column(String, nullable=True)
    details = Column(Text, nullable=True)


class ComplianceAuditDepot(Base):
    __tablename__ = "compliance_audit_depots"

    event_id = Column(Integer, ForeignKey("compliance_audit_events.id"), primary_key=True)
    depot_id = Column(Integer, primary_key=True, index=True)
    depot_name = Column(String(120), nullable=False)
