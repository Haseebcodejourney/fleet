from sqlalchemy import Column, Integer, String, Float, Boolean, Enum, ForeignKey, DateTime
from sqlalchemy.orm import relationship
import enum
from datetime import datetime, timezone

from app.database import Base


class TruckStatus(str, enum.Enum):
    available = "available"
    on_trip = "on_trip"
    maintenance = "maintenance"
    retired = "retired"


class Truck(Base):
    __tablename__ = "trucks"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=True, index=True)
    license_plate = Column(String, unique=True, index=True, nullable=False)
    make = Column(String, nullable=False)
    model = Column(String, nullable=False)
    year = Column(Integer, nullable=False)
    capacity_tons = Column(Float, nullable=False)
    height_inches = Column(Float, nullable=True)
    length_inches = Column(Float, nullable=True)
    status = Column(Enum(TruckStatus), default=TruckStatus.available, nullable=False)
    mileage_miles = Column(Float, default=0.0)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    last_telemetry_at = Column(DateTime, nullable=True)
    last_movement_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=True)
    vin = Column(String, nullable=True)
    eld_provider = Column(String, nullable=True, index=True)
    external_vehicle_id = Column(String, nullable=True, index=True)
    is_active = Column(Boolean, default=True)

    trips = relationship("Trip", back_populates="truck")
    assigned_drivers = relationship("Driver", back_populates="assigned_truck")
    maintenance_services = relationship("MaintenanceService", back_populates="truck")
    ifta_records = relationship("IFTARecord", back_populates="truck")

    @property
    def height_m(self) -> float | None:
        return None if self.height_inches is None else self.height_inches * 0.0254

    @height_m.setter
    def height_m(self, value: float | None) -> None:
        self.height_inches = None if value is None else value / 0.0254

    @property
    def length_m(self) -> float | None:
        return None if self.length_inches is None else self.length_inches * 0.0254

    @length_m.setter
    def length_m(self, value: float | None) -> None:
        self.length_inches = None if value is None else value / 0.0254

    @property
    def mileage_km(self) -> float:
        return self.mileage_miles or 0.0

    @mileage_km.setter
    def mileage_km(self, value: float | None) -> None:
        self.mileage_miles = value
