"""Fetch an ELD bundle for a connection and upsert it into AtondaFleet tables."""

from __future__ import annotations

import math
from dataclasses import replace
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.crypto import decrypt_secret
from app.models.driver import Driver
from app.models.eld_connection import EldConnection, EldConnectionStatus, EldProvider
from app.models.eld_data import (
    EldDvir,
    EldFaultCode,
    EldGeofenceEvent,
    EldHosClock,
    EldHosLog,
    EldIftaMileage,
    EldSafetyEvent,
    EldVehicleStat,
)
from app.models.geofence import Geofence
from app.models.truck import Truck, TruckStatus
from app.models.user import User
from app.schemas.eld_connection import EldSyncResult
from app.services.eld_bundle import EldBundle
from app.services.eld_direct import fetch_motive_bundle, fetch_samsara_bundle
from app.services.eld_providers import fetch_provider_vehicles
from app.services.eld_sandbox import build_sandbox_bundle
from app.services.terminal import fetch_terminal_bundle

ELD_DATA_MODELS = (
    EldHosLog,
    EldHosClock,
    EldVehicleStat,
    EldFaultCode,
    EldDvir,
    EldSafetyEvent,
    EldIftaMileage,
)


def scope_filter(query, model, current_user: User):
    if current_user.company_id:
        return query.filter(model.company_id == current_user.company_id)
    return query.filter(model.owner_user_id == current_user.id)


async def fetch_bundle(db: Session, connection: EldConnection, current_user: User) -> EldBundle:
    auth_method = connection.auth_method or "api_token"
    if auth_method == "sandbox" or connection.provider == EldProvider.sandbox:
        trucks = scope_filter(db.query(Truck), Truck, current_user).all()
        trucks = [t for t in trucks if not t.eld_provider or t.eld_provider == "sandbox"]
        drivers = scope_filter(db.query(Driver), Driver, current_user).all()
        return build_sandbox_bundle(trucks, drivers, carrier_name=current_user.company_name)

    token = decrypt_secret(connection.credentials_encrypted)
    if auth_method == "terminal":
        return await fetch_terminal_bundle(token)
    if connection.provider == EldProvider.samsara:
        return await fetch_samsara_bundle(token)
    if connection.provider == EldProvider.motive:
        return await fetch_motive_bundle(token)
    vehicles = await fetch_provider_vehicles(
        connection.provider, token, account_id=connection.account_id, api_base_url=connection.api_base_url
    )
    bundle = EldBundle(vehicles=vehicles)
    bundle.warnings.append("This provider adapter imports vehicles and GPS only.")
    return bundle


async def sync_connection_data(db: Session, connection: EldConnection, current_user: User) -> EldSyncResult:
    if connection.auth_method == "simulator":
        if (connection.account_id or "").startswith("atonda-test-"):
            return EldSyncResult(
                connection_id=connection.id,
                status=connection.status,
                vehicle_count=connection.vehicle_count,
                message=(
                    "Simulation-only Atonda test feed; no provider API was called. "
                    "Run scripts/seed_atonda_test_fleet.py --simulate to advance it."
                ),
                last_sync_at=connection.last_sync_at,
            )
        return EldSyncResult(
            connection_id=connection.id,
            status=connection.status,
            vehicle_count=connection.vehicle_count,
            message="This feed is pushed live by backend/seed_world_eld.py; keep that script running to stream updates.",
            last_sync_at=connection.last_sync_at,
        )
    bundle = await fetch_bundle(db, connection, current_user)
    return ingest_bundle(db, connection, bundle, current_user)


def ingest_bundle(db: Session, connection: EldConnection, bundle: EldBundle, current_user: User) -> EldSyncResult:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    provider = connection.provider.value
    records = ("hos_logs", "hos_clocks", "vehicle_stats", "faults", "dvirs", "safety_events", "ifta")
    if connection.truck_id is not None:
        if not connection.external_vehicle_id:
            raise ValueError("This vehicle connection has no provider vehicle ID.")
        if not scope_filter(db.query(Truck).filter(Truck.id == connection.truck_id), Truck, current_user).first():
            raise ValueError("The vehicle for this ELD connection no longer exists.")
        vehicles = [v for v in bundle.vehicles if v.external_id == connection.external_vehicle_id]
        if len(vehicles) != 1:
            raise ValueError("The provider vehicle ID was not found uniquely in this ELD account.")
        filtered = {
            name: [row for row in getattr(bundle, name) if row.get("vehicle_external_id") == connection.external_vehicle_id]
            for name in records
        }
        omitted = sum(len(getattr(bundle, name)) - len(filtered[name]) for name in records)
        warnings = list(bundle.warnings)
        if omitted:
            warnings.append("Records without this vehicle's provider ID were excluded.")
        bundle = replace(bundle, vehicles=vehicles, warnings=warnings, **filtered)
    else:
        reserved = scope_filter(
            db.query(EldConnection).filter(EldConnection.truck_id.isnot(None)),
            EldConnection,
            current_user,
        ).all()
        reserved_trucks = {c.truck_id for c in reserved}
        reserved_ids = {c.external_vehicle_id for c in reserved if c.provider == connection.provider}
        claimed_trucks = [
            t for t in scope_filter(db.query(Truck), Truck, current_user).all()
            if t.id in reserved_trucks
        ]
        reserved_plates = {t.license_plate for t in claimed_trucks}
        reserved_ids.update(
            t.external_vehicle_id for t in claimed_trucks
            if t.eld_provider == provider and t.external_vehicle_id
        )
        excluded = {
            v.external_id for v in bundle.vehicles
            if v.external_id in reserved_ids or v.license_plate in reserved_plates
        }
        if excluded:
            bundle = replace(
                bundle,
                vehicles=[v for v in bundle.vehicles if v.external_id not in excluded],
                warnings=[*bundle.warnings, "Vehicles with their own ELD connection were excluded."],
                **{name: [r for r in getattr(bundle, name) if r.get("vehicle_external_id") not in excluded] for name in records},
            )
    owner = {
        "owner_user_id": None if current_user.company_id else current_user.id,
        "company_id": current_user.company_id,
    }

    imported, updated, truck_map = _upsert_trucks(db, connection, bundle, current_user, owner, now)
    driver_map = _driver_lookup(db, current_user)

    def common(record: dict[str, Any]) -> dict[str, Any]:
        vehicle_id = record.get("vehicle_external_id")
        return {
            **owner,
            "connection_id": connection.id,
            "eld_provider": provider,
            "truck_id": truck_map.get(vehicle_id) if vehicle_id else None,
        }

    def with_driver(record: dict[str, Any]) -> dict[str, Any]:
        name = (record.get("driver_name") or "").strip().lower()
        return {"driver_id": driver_map.get(name)} if name else {}

    if connection.provider == EldProvider.sandbox:
        # The sandbox regenerates its full 8-day window each sync; drop the old window so segments don't overlap.
        db.query(EldHosLog).filter(EldHosLog.connection_id == connection.id).delete(synchronize_session=False)

    counts = {
        "hos_logs": _upsert(db, EldHosLog, connection.id, bundle.hos_logs, lambda r: {**common(r), **with_driver(r)}),
        "hos_clocks": _upsert(db, EldHosClock, connection.id, bundle.hos_clocks, lambda r: {
            **common(r),
            **with_driver(r),
            "carrier_name": bundle.carrier_name,
            "usdot_number": bundle.usdot_number,
        }),
        "vehicle_stats": _upsert(db, EldVehicleStat, connection.id, bundle.vehicle_stats, common),
        "fault_codes": _upsert(db, EldFaultCode, connection.id, bundle.faults, common),
        "dvirs": _upsert(db, EldDvir, connection.id, bundle.dvirs, common),
        "safety_events": _upsert(db, EldSafetyEvent, connection.id, bundle.safety_events, common),
        "ifta_rows": _upsert(db, EldIftaMileage, connection.id, bundle.ifta, common),
    }

    for stat in bundle.vehicle_stats:
        truck_id = truck_map.get(stat.get("vehicle_external_id"))
        truck = db.get(Truck, truck_id) if truck_id else None
        if not truck:
            continue
        if stat.get("latitude") is not None and stat.get("longitude") is not None:
            truck.latitude = stat["latitude"]
            truck.longitude = stat["longitude"]
        if stat.get("odometer_mi"):
            truck.mileage_km = round(stat["odometer_mi"] / 0.621371, 1)
        if (stat.get("speed_mph") or 0) > 0:
            truck.last_movement_at = now
            if truck.status == TruckStatus.available:
                truck.status = TruckStatus.on_trip
        truck.last_telemetry_at = now
        db.add(truck)

    db.flush()
    counts["geofence_events"] = _update_geofence_events(db, current_user, owner, now)

    driver_ids = {r.get("driver_external_id") for r in bundle.hos_logs} | {r.get("external_id") for r in bundle.hos_clocks}
    connection.vehicle_count = len(bundle.vehicles)
    connection.driver_count = len({d for d in driver_ids if d})
    connection.carrier_name = bundle.carrier_name or connection.carrier_name
    connection.usdot_number = bundle.usdot_number or connection.usdot_number
    connection.status = EldConnectionStatus.connected
    connection.last_error = "; ".join(bundle.warnings)[:400] if bundle.warnings else None
    connection.last_sync_at = now
    connection.connected_at = connection.connected_at or now
    connection.updated_at = now
    db.add(connection)
    db.commit()

    return EldSyncResult(
        connection_id=connection.id,
        status=connection.status,
        vehicle_count=connection.vehicle_count,
        imported_trucks=imported,
        updated_trucks=updated,
        records=counts,
        warnings=bundle.warnings[:20],
        message=(
            f"Synced {len(bundle.vehicles)} vehicles, {counts['hos_clocks']} drivers, "
            f"{counts['hos_logs']} HOS logs, {counts['fault_codes']} fault codes, "
            f"{counts['safety_events']} safety events from {provider}."
        ),
        last_sync_at=connection.last_sync_at,
    )


def _upsert_trucks(db, connection, bundle, current_user, owner, now):
    provider = connection.provider.value
    imported = updated = 0
    truck_map: dict[str, int] = {}
    for vehicle in bundle.vehicles:
        if connection.truck_id is not None:
            truck = scope_filter(
                db.query(Truck).filter(Truck.id == connection.truck_id),
                Truck,
                current_user,
            ).first()
        else:
            truck = scope_filter(
                db.query(Truck).filter(Truck.external_vehicle_id == vehicle.external_id, Truck.eld_provider == provider),
                Truck,
                current_user,
            ).first()
            if not truck and vehicle.license_plate:
                truck = scope_filter(
                    db.query(Truck).filter(Truck.license_plate == vehicle.license_plate, Truck.external_vehicle_id.is_(None)),
                    Truck,
                    current_user,
                ).first()
            if not truck and vehicle.vin:
                vin_matches = scope_filter(
                    db.query(Truck).filter(
                        Truck.external_vehicle_id.is_(None),
                        func.upper(Truck.vin) == vehicle.vin.strip().upper(),
                    ),
                    Truck,
                    current_user,
                ).limit(2).all()
                if len(vin_matches) == 1:
                    truck = vin_matches[0]

        if truck:
            if vehicle.latitude is not None:
                truck.latitude = vehicle.latitude
            if vehicle.longitude is not None:
                truck.longitude = vehicle.longitude
            if vehicle.odometer_km is not None:
                truck.mileage_km = vehicle.odometer_km
            if vehicle.vin and not truck.vin:
                truck.vin = vehicle.vin
            truck.last_telemetry_at = now
            truck.eld_provider = provider
            truck.external_vehicle_id = vehicle.external_id
            db.add(truck)
            updated += 1
        else:
            plate = vehicle.license_plate or vehicle.external_id
            if db.query(Truck).filter(Truck.license_plate == plate).first():
                plate = f"{plate}-{provider[:3].upper()}-{vehicle.external_id[-4:]}"
            truck = Truck(
                **owner,
                license_plate=plate[:64],
                make=vehicle.make or provider.title(),
                model=vehicle.model or "ELD Unit",
                year=vehicle.year or now.year,
                capacity_tons=20.0,
                status=TruckStatus.available,
                mileage_km=vehicle.odometer_km or 0.0,
                latitude=vehicle.latitude,
                longitude=vehicle.longitude,
                last_telemetry_at=now if vehicle.latitude is not None else None,
                vin=vehicle.vin,
                eld_provider=provider,
                external_vehicle_id=vehicle.external_id,
                is_active=True,
            )
            db.add(truck)
            imported += 1
        db.flush()
        truck_map[vehicle.external_id] = truck.id
    return imported, updated, truck_map


def _driver_lookup(db: Session, current_user: User) -> dict[str, int]:
    drivers = scope_filter(db.query(Driver), Driver, current_user).all()
    return {d.full_name.strip().lower(): d.id for d in drivers if d.full_name}


def _upsert(db: Session, model, connection_id: int, records: list[dict[str, Any]], extra) -> int:
    if not records:
        return 0
    existing = {
        row.external_id: row
        for row in db.query(model).filter(model.connection_id == connection_id).all()
    }
    columns = {column.name for column in model.__table__.columns}
    count = 0
    seen: set[str] = set()
    for record in records:
        external_id = str(record.get("external_id") or "")
        if not external_id or external_id in seen:
            continue
        seen.add(external_id)
        values = {key: value for key, value in {**record, **extra(record)}.items() if key in columns and key != "id"}
        row = existing.get(external_id)
        if row is None:
            row = model(**values)
        else:
            for key, value in values.items():
                setattr(row, key, value)
        db.add(row)
        count += 1
    if model in (EldHosClock, EldVehicleStat):
        for external_id, row in existing.items():
            if external_id not in seen:
                db.delete(row)
    return count


def _distance_m(lat1, lon1, lat2, lon2) -> float:
    rlat1, rlon1, rlat2, rlon2 = map(math.radians, (lat1, lon1, lat2, lon2))
    h = math.sin((rlat2 - rlat1) / 2) ** 2 + math.cos(rlat1) * math.cos(rlat2) * math.sin((rlon2 - rlon1) / 2) ** 2
    return 6_371_000 * 2 * math.asin(math.sqrt(h))


def _update_geofence_events(db: Session, current_user: User, owner: dict[str, Any], now: datetime) -> int:
    geofences = scope_filter(db.query(Geofence).filter(Geofence.is_active.is_(True)), Geofence, current_user).all()
    if not geofences:
        return 0
    trucks = scope_filter(db.query(Truck).filter(Truck.latitude.isnot(None)), Truck, current_user).all()
    created = 0
    for truck in trucks:
        for fence in geofences:
            if fence.truck_id and fence.truck_id != truck.id:
                continue
            inside = _distance_m(truck.latitude, truck.longitude, fence.center_latitude, fence.center_longitude) <= fence.radius_meters
            last = (
                db.query(EldGeofenceEvent)
                .filter(EldGeofenceEvent.truck_id == truck.id, EldGeofenceEvent.geofence_id == fence.id)
                .order_by(EldGeofenceEvent.occurred_at.desc())
                .first()
            )
            was_inside = bool(last and last.event == "enter")
            if inside == was_inside:
                continue
            dwell = None
            if not inside and last:
                dwell = round((now - last.occurred_at).total_seconds() / 60, 1)
            db.add(EldGeofenceEvent(
                **owner,
                truck_id=truck.id,
                geofence_id=fence.id,
                geofence_name=fence.name,
                event="enter" if inside else "exit",
                occurred_at=now,
                dwell_minutes=dwell,
                latitude=truck.latitude,
                longitude=truck.longitude,
            ))
            created += 1
    return created


def delete_connection_data(db: Session, connection_id: int) -> None:
    for model in ELD_DATA_MODELS:
        db.query(model).filter(model.connection_id == connection_id).delete(synchronize_session=False)
