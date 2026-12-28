from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, UniqueConstraint, true

from app.database import Base


class Depot(Base):
    __tablename__ = "compliance_depots"
    __table_args__ = (
        UniqueConstraint("company_id", "name", name="uq_compliance_company_depot_name"),
        UniqueConstraint("owner_user_id", "name", name="uq_compliance_owner_depot_name"),
    )

    id = Column(Integer, primary_key=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    name = Column(String(120), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default=true())


class ComplianceRoleAssignment(Base):
    __tablename__ = "compliance_role_assignments"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=True)
    role = Column(String(30), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)


class UserDepot(Base):
    __tablename__ = "compliance_user_depots"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    depot_id = Column(Integer, ForeignKey("compliance_depots.id", ondelete="CASCADE"), primary_key=True)


class DriverDepot(Base):
    __tablename__ = "compliance_driver_depots"

    driver_id = Column(Integer, ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True)
    depot_id = Column(Integer, ForeignKey("compliance_depots.id", ondelete="CASCADE"), primary_key=True)


class VehicleDepot(Base):
    __tablename__ = "compliance_vehicle_depots"

    truck_id = Column(Integer, ForeignKey("trucks.id", ondelete="CASCADE"), primary_key=True)
    depot_id = Column(Integer, ForeignKey("compliance_depots.id", ondelete="CASCADE"), nullable=False)
