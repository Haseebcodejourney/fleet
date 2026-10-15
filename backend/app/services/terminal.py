"""Terminal (withterminal.com) telematics aggregator client.

Used for Rock ELD and other providers that do not expose a clean public API.
Fleet managers authorize via Terminal Link (OAuth-style); we store the
connection token and pull normalized vehicle / location data.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlencode

import httpx

from app.core.config import settings
from app.services.eld_bundle import (
    EldBundle,
    as_float,
    as_int,
    c_to_f,
    collect,
    fault_severity,
    km_to_mi,
    kph_to_mph,
    liters_to_gal,
    normalize_hos_status,
    normalize_safety_type,
    parse_dt,
    person_name,
    ref_id,
    safety_severity,
)
from app.services.eld_providers import ProviderVehicle

VEHICLE_STAT_TYPES = (
    "odometer,engine_state,fuel_level,total_fuel_consumption,engine_runtime,"
    "battery_voltage,engine_coolant_temperature,engine_oil_pressure,engine_rpm"
)
MAX_PAGES = 10
MAX_STAT_VEHICLES = 50


TERMINAL_PROVIDER_CODES = {
    "rockeld": "rock-eld",
    "samsara": "samsara",
    "motive": "motive",
    "geotab": "geotab",
}


@dataclass
class TerminalConfig:
    configured: bool
    publishable_key: str | None
    environment: str
    link_base_url: str
    api_base_url: str


def terminal_config() -> TerminalConfig:
    env = (settings.TERMINAL_ENV or "sandbox").strip().lower()
    if env not in {"sandbox", "production", "prod"}:
        env = "sandbox"
    is_prod = env in {"production", "prod"}
    return TerminalConfig(
        configured=bool(settings.TERMINAL_SECRET_KEY and settings.TERMINAL_PUBLISHABLE_KEY),
        publishable_key=settings.TERMINAL_PUBLISHABLE_KEY,
        environment="production" if is_prod else "sandbox",
        link_base_url="https://link.withterminal.com" if is_prod else "https://link.sandbox.withterminal.com",
        api_base_url="https://api.withterminal.com/tsp/v1" if is_prod else "https://api.sandbox.withterminal.com/tsp/v1",
    )


def build_terminal_link_url(
    *,
    redirect_url: str,
    provider: str | None = None,
    state: str | None = None,
    external_id: str | None = None,
    company_name: str | None = None,
) -> str:
    config = terminal_config()
    if not config.configured or not config.publishable_key:
        raise ValueError(
            "Terminal is not configured. Add TERMINAL_PUBLISHABLE_KEY and TERMINAL_SECRET_KEY to the backend .env."
        )

    params: dict[str, str] = {
        "key": config.publishable_key,
        "redirect_url": redirect_url,
    }
    if state:
        params["state"] = state
    if external_id:
        params["external_id"] = external_id
    if company_name:
        params["company_name"] = company_name
    if provider:
        code = TERMINAL_PROVIDER_CODES.get(provider, provider)
        params["provider"] = code

    return f"{config.link_base_url}/?{urlencode(params)}"


async def exchange_public_token(public_token: str) -> dict[str, Any]:
    config = terminal_config()
    if not settings.TERMINAL_SECRET_KEY:
        raise ValueError("TERMINAL_SECRET_KEY is missing.")

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            f"{config.api_base_url}/public-token/exchange",
            headers={
                "Authorization": f"Bearer {settings.TERMINAL_SECRET_KEY}",
                "Content-Type": "application/json",
            },
            json={"publicToken": public_token},
        )
        if response.status_code >= 400:
            raise ValueError(_terminal_error("Token exchange", response))
        return response.json()


async def fetch_terminal_vehicles(connection_token: str) -> list[ProviderVehicle]:
    config = terminal_config()
    headers = {
        "Authorization": f"Bearer {settings.TERMINAL_SECRET_KEY}",
        "Connection-Token": connection_token,
        "Accept": "application/json",
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        vehicles_res = await client.get(f"{config.api_base_url}/vehicles", headers=headers)
        if vehicles_res.status_code >= 400:
            raise ValueError(_terminal_error("Vehicles", vehicles_res))
        vehicles_payload = vehicles_res.json()
        rows = _as_list(vehicles_payload)

        locations_by_vehicle: dict[str, dict[str, Any]] = {}
        locations_res = await client.get(f"{config.api_base_url}/vehicles/locations", headers=headers)
        if locations_res.status_code < 400:
            for item in _as_list(locations_res.json()):
                vehicle_ref = item.get("vehicle")
                vehicle_id = None
                if isinstance(vehicle_ref, dict):
                    vehicle_id = vehicle_ref.get("id")
                elif isinstance(vehicle_ref, str):
                    vehicle_id = vehicle_ref
                if vehicle_id:
                    locations_by_vehicle[str(vehicle_id)] = item

    vehicles: list[ProviderVehicle] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        vehicle_id = str(row.get("id") or "")
        if not vehicle_id:
            continue
        plate = (
            _nested_plate(row)
            or row.get("name")
            or row.get("sourceId")
            or vehicle_id
        )
        location = locations_by_vehicle.get(vehicle_id, {})
        coords = location.get("location") if isinstance(location.get("location"), dict) else {}
        vehicles.append(
            ProviderVehicle(
                external_id=vehicle_id,
                license_plate=str(plate)[:64],
                make=row.get("make"),
                model=row.get("model"),
                year=_as_int(row.get("year")),
                vin=row.get("vin"),
                latitude=_as_float(coords.get("latitude")),
                longitude=_as_float(coords.get("longitude")),
                odometer_km=None,
            )
        )
    return vehicles


def _headers(connection_token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {settings.TERMINAL_SECRET_KEY}",
        "Connection-Token": connection_token,
        "Accept": "application/json",
    }


async def _paginate(
    client: httpx.AsyncClient,
    path: str,
    headers: dict[str, str],
    params: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    config = terminal_config()
    query = dict(params or {})
    rows: list[dict[str, Any]] = []
    for _ in range(MAX_PAGES):
        response = await client.get(f"{config.api_base_url}{path}", headers=headers, params=query)
        if response.status_code >= 400:
            raise ValueError(_terminal_error(path, response))
        payload = response.json()
        rows.extend(item for item in _as_list(payload) if isinstance(item, dict))
        cursor = payload.get("next") if isinstance(payload, dict) else None
        if not cursor:
            break
        query["cursor"] = cursor
    return rows


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def _coords(value: Any) -> tuple[float | None, float | None]:
    if not isinstance(value, dict):
        return None, None
    return as_float(value.get("latitude")), as_float(value.get("longitude"))


async def fetch_terminal_bundle(connection_token: str) -> EldBundle:
    """Pull every ELD data family Terminal normalizes for the connected TSP (e.g. Rock ELD)."""
    bundle = EldBundle()
    bundle.vehicles = await fetch_terminal_vehicles(connection_token)
    headers = _headers(connection_token)
    now = datetime.now(timezone.utc)

    async with httpx.AsyncClient(timeout=45.0) as client:
        connection = await collect(bundle, "Connection", _get_json(client, "/connections/current", headers))
        if isinstance(connection, dict):
            company = connection.get("company") or connection.get("account") or {}
            bundle.carrier_name = company.get("name") or connection.get("companyName")
            bundle.usdot_number = (
                str(company.get("dotNumber") or company.get("usdot") or connection.get("dotNumber") or "") or None
            )

        drivers = await collect(bundle, "Drivers", _paginate(client, "/drivers", headers)) or []
        driver_names = {str(d.get("id")): person_name(d) for d in drivers if d.get("id")}

        logs = await collect(
            bundle,
            "HOS logs",
            _paginate(client, "/hos/logs", headers, {"startedAfter": _iso(now - timedelta(days=8)), "expand": "driver"}),
        ) or []
        for log in logs:
            started = parse_dt(log.get("startedAt"))
            driver_id = ref_id(log.get("driver"))
            if not started or not driver_id:
                continue
            lat, lng = _coords(log.get("location"))
            remarks = "; ".join(r.get("notes", "") for r in log.get("remarks") or [] if isinstance(r, dict)) or None
            bundle.hos_logs.append({
                "external_id": str(log.get("id")),
                "driver_external_id": driver_id,
                "driver_name": person_name(log.get("driver")) or driver_names.get(driver_id),
                "vehicle_external_id": ref_id(log.get("vehicle")),
                "status": normalize_hos_status(log.get("status")),
                "started_at": started,
                "ended_at": parse_dt(log.get("endedAt")),
                "latitude": lat,
                "longitude": lng,
                "origin": "auto" if normalize_hos_status(log.get("status")) == "driving" else "driver",
                "remarks": remarks,
            })

        clocks = await collect(
            bundle, "HOS available time", _paginate(client, "/hos/available-time", headers, {"expand": "driver"})
        ) or []
        for clock in clocks:
            driver_id = ref_id(clock.get("driver"))
            if not driver_id:
                continue
            available = clock.get("availableTime") or {}
            bundle.hos_clocks.append({
                "external_id": driver_id,
                "driver_name": person_name(clock.get("driver")) or driver_names.get(driver_id),
                "current_status": normalize_hos_status(clock.get("currentStatus")),
                "status_started_at": parse_dt(clock.get("currentStatusStartedAt")),
                "drive_remaining_ms": as_int(available.get("drive")),
                "shift_remaining_ms": as_int(available.get("shift")),
                "cycle_remaining_ms": as_int(available.get("cycle")),
                "break_remaining_ms": as_int(available.get("break")),
                "cycle_rule": "USA 70 hour / 8 day",
            })

        faults = await collect(
            bundle,
            "Fault codes",
            _paginate(client, "/fault-codes/events", headers, {"startAt": _iso(now - timedelta(days=30))}),
        ) or []
        for fault in faults:
            j1939 = fault.get("j1939") or {}
            obdii = fault.get("obdii") or {}
            spn = as_int(j1939.get("spn"))
            fmi = as_int(j1939.get("fmi"))
            description = fault.get("description") or j1939.get("spnDescription") or obdii.get("description")
            mil_on = fault.get("milStatus") == "on" if fault.get("milStatus") else None
            bundle.faults.append({
                "external_id": str(fault.get("id")),
                "vehicle_external_id": ref_id(fault.get("vehicle")),
                "code": fault.get("code") or obdii.get("code") or (f"SPN {spn} FMI {fmi}" if spn is not None else "UNKNOWN"),
                "protocol": fault.get("protocol"),
                "spn": spn,
                "fmi": fmi,
                "description": description,
                "severity": fault_severity(spn, mil_on, description),
                "status": fault.get("status") or "open",
                "mil_on": mil_on,
                "observed_at": parse_dt(fault.get("observedAt")),
            })

        events = await collect(
            bundle,
            "Safety events",
            _paginate(
                client, "/safety/events", headers, {"startedAfter": _iso(now - timedelta(days=30)), "expand": "driver"}
            ),
        ) or []
        for event in events:
            occurred = parse_dt(event.get("startedAt"))
            if not occurred:
                continue
            stats = event.get("stats") or {}
            event_type = normalize_safety_type(event.get("type"))
            max_speed = kph_to_mph(stats.get("maximumSpeed"))
            limit = kph_to_mph(stats.get("roadSpeedLimit"))
            g_values = [as_float(stats.get("gForceForwardBackward")), as_float(stats.get("gForceSideToSide"))]
            g_force = max((abs(g) for g in g_values if g is not None), default=None)
            lat, lng = _coords(event.get("startLocation"))
            ended = parse_dt(event.get("endedAt"))
            driver_id = ref_id(event.get("driver"))
            bundle.safety_events.append({
                "external_id": str(event.get("id")),
                "vehicle_external_id": ref_id(event.get("vehicle")),
                "driver_external_id": driver_id,
                "driver_name": person_name(event.get("driver")) or driver_names.get(driver_id or ""),
                "event_type": event_type,
                "severity": safety_severity(event_type, g_force, max_speed, limit),
                "max_speed_mph": max_speed,
                "speed_limit_mph": limit,
                "g_force": g_force,
                "latitude": lat,
                "longitude": lng,
                "occurred_at": occurred,
                "duration_s": (ended - occurred).total_seconds() if ended else None,
            })

        start_month = (now.replace(day=1) - timedelta(days=95)).strftime("%Y-%m")
        ifta_rows = await collect(
            bundle,
            "IFTA summary",
            _paginate(
                client,
                "/ifta/summary",
                headers,
                {"startMonth": start_month, "endMonth": now.strftime("%Y-%m"), "groupBy": "vehicle,jurisdiction,month"},
            ),
        ) or []
        for row in ifta_rows:
            vehicle_id = ref_id(row.get("vehicle"))
            jurisdiction = row.get("jurisdiction")
            month = row.get("month")
            if not vehicle_id or not jurisdiction or not month:
                continue
            bundle.ifta.append({
                "external_id": f"{vehicle_id}:{jurisdiction}:{month}",
                "vehicle_external_id": vehicle_id,
                "jurisdiction": jurisdiction,
                "month": month,
                "miles": km_to_mi(row.get("distance")) or 0.0,
            })

        locations = {v.external_id: v for v in bundle.vehicles}
        for vehicle in bundle.vehicles[:MAX_STAT_VEHICLES]:
            stats = await collect(
                bundle,
                f"Vehicle stats {vehicle.license_plate}",
                _paginate(
                    client,
                    f"/vehicles/{vehicle.external_id}/stats/historical",
                    headers,
                    {"startAt": _iso(now - timedelta(hours=24)), "types": VEHICLE_STAT_TYPES},
                ),
            ) or []
            snapshot = _latest_stats(stats)
            location = locations.get(vehicle.external_id)
            snapshot.update({
                "external_id": vehicle.external_id,
                "vehicle_external_id": vehicle.external_id,
                "latitude": location.latitude if location else None,
                "longitude": location.longitude if location else None,
            })
            bundle.vehicle_stats.append(snapshot)

    return bundle


async def _get_json(client: httpx.AsyncClient, path: str, headers: dict[str, str]) -> Any:
    response = await client.get(f"{terminal_config().api_base_url}{path}", headers=headers)
    if response.status_code >= 400:
        raise ValueError(_terminal_error(path, response))
    return response.json()


def _latest_stats(rows: list[dict[str, Any]]) -> dict[str, Any]:
    latest: dict[str, dict[str, Any]] = {}
    by_type: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        by_type[str(row.get("type"))].append(row)
    for stat_type, items in by_type.items():
        items.sort(key=lambda item: parse_dt(item.get("timestamp")) or datetime.min)
        latest[stat_type] = items[-1]

    def value(stat_type: str, key: str) -> Any:
        return (latest.get(stat_type) or {}).get(key)

    timestamps = [parse_dt(item.get("timestamp")) for item in latest.values()]
    engine_ms = as_float(value("engine_runtime", "duration"))
    return {
        "recorded_at": max((t for t in timestamps if t), default=None),
        "odometer_mi": km_to_mi(value("odometer", "odometer")),
        "engine_hours": round(engine_ms / 3_600_000, 1) if engine_ms is not None else None,
        "engine_state": value("engine_state", "state"),
        "fuel_level_pct": as_float(value("fuel_level", "fuelPercentage")),
        "fuel_used_gal": liters_to_gal(value("total_fuel_consumption", "fuelConsumed")),
        "battery_voltage": as_float(value("battery_voltage", "voltage")),
        "coolant_temp_f": c_to_f(value("engine_coolant_temperature", "temperature")),
        "oil_pressure_psi": as_float(value("engine_oil_pressure", "pressure")),
        "engine_rpm": as_float(value("engine_rpm", "rpm")),
    }


def _nested_plate(row: dict[str, Any]) -> str | None:
    plate = row.get("licensePlate")
    if isinstance(plate, dict):
        number = plate.get("number")
        return str(number) if number else None
    if isinstance(plate, str) and plate.strip():
        return plate
    return None


def _as_list(payload: Any) -> list[Any]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in ("results", "data", "vehicles", "items"):
            if isinstance(payload.get(key), list):
                return payload[key]
    return []


def _as_int(value: Any) -> int | None:
    try:
        return int(value) if value is not None else None
    except (TypeError, ValueError):
        return None


def _as_float(value: Any) -> float | None:
    try:
        return float(value) if value is not None else None
    except (TypeError, ValueError):
        return None


def _terminal_error(action: str, response: httpx.Response) -> str:
    detail = ""
    try:
        body = response.json()
        detail = str(body.get("message") or body.get("detail") or body)[:240]
    except Exception:  # noqa: BLE001
        detail = (response.text or "")[:240]
    return f"Terminal {action} failed (HTTP {response.status_code}). {detail}".strip()
