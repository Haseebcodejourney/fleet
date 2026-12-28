"""Normalized ELD data pulled from connected providers (Terminal, Samsara, Motive, ...).

Every row is owned by an EldConnection and keyed by (connection_id, external_id)
so repeated syncs upsert instead of duplicating.
"""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, Index, Integer, String, Text

from app.database import Base


def _utcnow():
    return datetime.now(timezone.utc)


class EldScopedMixin:
    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, nullable=True, index=True)
    company_id = Column(Integer, nullable=True, index=True)
    connection_id = Column(Integer, nullable=False, index=True)
    eld_provider = Column(String, nullable=False)
    external_id = Column(String, nullable=False, index=True)
    truck_id = Column(Integer, nullable=True, index=True)
    vehicle_external_id = Column(String, nullable=True)
    synced_at = Column(DateTime, default=_utcnow, onupdate=_utcnow, nullable=False)


class EldHosLog(EldScopedMixin, Base):
    """A single duty-status change (FMCSA record of duty status)."""

    __tablename__ = "eld_hos_logs"

    driver_id = Column(Integer, nullable=True, index=True)
    driver_external_id = Column(String, nullable=True, index=True)
    driver_name = Column(String, nullable=True)
    status = Column(String, nullable=False)  # off_duty | sleeper_bed | driving | on_duty | yard_move | personal_conveyance
    started_at = Column(DateTime, nullable=False, index=True)
    ended_at = Column(DateTime, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    odometer_mi = Column(Float, nullable=True)
    engine_hours = Column(Float, nullable=True)
    origin = Column(String, nullable=True)  # auto | driver | edited
    remarks = Column(Text, nullable=True)


class EldHosClock(EldScopedMixin, Base):
    """Live available time for a driver. external_id = provider driver id."""

    __tablename__ = "eld_hos_clocks"

    driver_id = Column(Integer, nullable=True, index=True)
    driver_name = Column(String, nullable=True)
    current_status = Column(String, nullable=True)
    status_started_at = Column(DateTime, nullable=True)
    drive_remaining_ms = Column(Integer, nullable=True)
    shift_remaining_ms = Column(Integer, nullable=True)
    cycle_remaining_ms = Column(Integer, nullable=True)
    break_remaining_ms = Column(Integer, nullable=True)
    cycle_rule = Column(String, nullable=True)
    carrier_name = Column(String, nullable=True)
    usdot_number = Column(String, nullable=True)


class EldVehicleStat(EldScopedMixin, Base):
    """Latest engine / diagnostics snapshot for a vehicle. external_id = provider vehicle id."""

    __tablename__ = "eld_vehicle_stats"

    recorded_at = Column(DateTime, nullable=True)
    odometer_mi = Column(Float, nullable=True)
    engine_hours = Column(Float, nullable=True)
    engine_state = Column(String, nullable=True)  # on | off | idle
    fuel_level_pct = Column(Float, nullable=True)
    fuel_used_gal = Column(Float, nullable=True)
    idle_hours = Column(Float, nullable=True)
    mpg = Column(Float, nullable=True)
    def_level_pct = Column(Float, nullable=True)
    battery_voltage = Column(Float, nullable=True)
    coolant_temp_f = Column(Float, nullable=True)
    oil_pressure_psi = Column(Float, nullable=True)
    engine_rpm = Column(Float, nullable=True)
    speed_mph = Column(Float, nullable=True)
    heading = Column(Float, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)


class EldFaultCode(EldScopedMixin, Base):
    __tablename__ = "eld_fault_codes"

    code = Column(String, nullable=False)
    protocol = Column(String, nullable=True)  # j1939 | obdii
    spn = Column(Integer, nullable=True)
    fmi = Column(Integer, nullable=True)
    description = Column(String, nullable=True)
    severity = Column(String, nullable=False, default="warning")  # critical | warning | info
    status = Column(String, nullable=False, default="open")  # open | pending | closed
    mil_on = Column(Boolean, nullable=True)
    observed_at = Column(DateTime, nullable=True, index=True)


class EldDvir(EldScopedMixin, Base):
    __tablename__ = "eld_dvirs"
    __table_args__ = (
        Index("ix_eld_dvirs_company_truck_inspected", "company_id", "truck_id", "inspected_at"),
        Index("ix_eld_dvirs_owner_truck_inspected", "owner_user_id", "truck_id", "inspected_at"),
    )

    driver_name = Column(String, nullable=True)
    inspection_type = Column(String, nullable=True)  # pre_trip | post_trip
    status = Column(String, nullable=False, default="safe")  # safe | defects | corrected
    defects = Column(Text, nullable=True)  # JSON list of {"component": str, "note": str}
    odometer_mi = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    inspected_at = Column(DateTime, nullable=True, index=True)
    mechanic_signed_at = Column(DateTime, nullable=True)


class EldSafetyEvent(EldScopedMixin, Base):
    __tablename__ = "eld_safety_events"

    driver_external_id = Column(String, nullable=True)
    driver_name = Column(String, nullable=True)
    event_type = Column(String, nullable=False)  # harsh_brake | harsh_acceleration | harsh_turn | speeding | crash | ...
    severity = Column(String, nullable=True)  # low | medium | high
    max_speed_mph = Column(Float, nullable=True)
    speed_limit_mph = Column(Float, nullable=True)
    g_force = Column(Float, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    occurred_at = Column(DateTime, nullable=False, index=True)
    duration_s = Column(Float, nullable=True)


class EldIftaMileage(EldScopedMixin, Base):
    """Miles per vehicle per jurisdiction per month. external_id = vehicle:jurisdiction:month."""

    __tablename__ = "eld_ifta_mileage"
    __table_args__ = (
        Index("ix_eld_ifta_company_month", "company_id", "month"),
        Index("ix_eld_ifta_owner_month", "owner_user_id", "month"),
    )

    jurisdiction = Column(String, nullable=False, index=True)
    month = Column(String, nullable=False, index=True)  # YYYY-MM
    miles = Column(Float, nullable=False, default=0.0)


class EldGeofenceEvent(Base):
    """Enter / exit events computed from ELD GPS positions against company geofences."""

    __tablename__ = "eld_geofence_events"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, nullable=True, index=True)
    company_id = Column(Integer, nullable=True, index=True)
    truck_id = Column(Integer, nullable=False, index=True)
    geofence_id = Column(Integer, nullable=False, index=True)
    geofence_name = Column(String, nullable=True)
    event = Column(String, nullable=False)  # enter | exit
    occurred_at = Column(DateTime, default=_utcnow, nullable=False, index=True)
    dwell_minutes = Column(Float, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
