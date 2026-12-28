from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Index, Integer, String, text

from app.database import Base


class TelemetryEvent(Base):
    __tablename__ = "telemetry_events"
    __table_args__ = (
        Index("uq_telemetry_company_packet", "company_id", "packet_key", "recorded_at", unique=True,
              sqlite_where=text("company_id IS NOT NULL AND packet_key IS NOT NULL"),
              postgresql_where=text("company_id IS NOT NULL AND packet_key IS NOT NULL")),
        Index("uq_telemetry_owner_packet", "owner_user_id", "packet_key", "recorded_at", unique=True,
              sqlite_where=text("company_id IS NULL AND packet_key IS NOT NULL"),
              postgresql_where=text("company_id IS NULL AND packet_key IS NOT NULL")),
    )

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=True, index=True)
    truck_id = Column(Integer, ForeignKey("trucks.id"), nullable=False, index=True)
    device_id = Column(String(200), nullable=True)
    packet_key = Column(String(210), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    speed_kph = Column(Float, nullable=False, default=0.0)
    heading_degrees = Column(Float, nullable=True)
    odometer_km = Column(Float, nullable=True)
    ignition_on = Column(Boolean, nullable=True)
    recorded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
