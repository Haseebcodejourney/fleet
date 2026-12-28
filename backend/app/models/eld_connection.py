import enum
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Index, Integer, String, Text, text

from app.database import Base


class EldProvider(str, enum.Enum):
    samsara = "samsara"
    motive = "motive"
    rockeld = "rockeld"
    geotab = "geotab"
    other = "other"
    sandbox = "sandbox"


class EldConnectionStatus(str, enum.Enum):
    pending = "pending"
    connected = "connected"
    error = "error"
    disconnected = "disconnected"


class EldConnection(Base):
    __tablename__ = "eld_connections"
    __table_args__ = (
        Index("uq_eld_company_vehicle", "company_id", "provider", "external_vehicle_id", unique=True,
              sqlite_where=text("truck_id IS NOT NULL AND company_id IS NOT NULL"),
              postgresql_where=text("truck_id IS NOT NULL AND company_id IS NOT NULL")),
        Index("uq_eld_owner_vehicle", "owner_user_id", "provider", "external_vehicle_id", unique=True,
              sqlite_where=text("truck_id IS NOT NULL AND company_id IS NULL"),
              postgresql_where=text("truck_id IS NOT NULL AND company_id IS NULL")),
    )

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=True, index=True)
    truck_id = Column(Integer, ForeignKey("trucks.id"), nullable=True, unique=True)
    external_vehicle_id = Column(String, nullable=True)
    provider = Column(Enum(EldProvider), nullable=False, index=True)
    label = Column(String, nullable=True)
    status = Column(Enum(EldConnectionStatus), default=EldConnectionStatus.pending, nullable=False)
    credentials_encrypted = Column(Text, nullable=False)
    token_hint = Column(String, nullable=True)
    account_id = Column(String, nullable=True)
    api_base_url = Column(String, nullable=True)
    vehicle_count = Column(Integer, default=0, nullable=False)
    auth_method = Column(String, default="api_token", nullable=False)  # api_token | terminal | sandbox
    carrier_name = Column(String, nullable=True)
    usdot_number = Column(String, nullable=True)
    driver_count = Column(Integer, default=0, nullable=True)
    last_sync_at = Column(DateTime, nullable=True)
    last_error = Column(Text, nullable=True)
    connected_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
