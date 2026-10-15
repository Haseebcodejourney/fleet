"""Direct API adapters for Samsara and Motive full ELD data (HOS, diagnostics, DVIR, safety, IFTA).

Each section is collected independently; a missing API scope only produces a warning.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from app.models.eld_connection import EldProvider
from app.services.eld_bundle import (
    EldBundle,
    as_float,
    as_int,
    collect,
    fault_severity,
    normalize_hos_status,
    normalize_safety_type,
    parse_dt,
    person_name,
    ref_id,
    safety_severity,
)
from app.services.eld_providers import fetch_provider_vehicles

SAMSARA_BASE = "https://api.samsara.com"
MOTIVE_BASE = "https://api.gomotive.com"
METERS_TO_MI = 0.000621371


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


async def _get(client: httpx.AsyncClient, url: str, headers: dict[str, str], params: dict[str, Any] | None = None) -> Any:
    response = await client.get(url, headers=headers, params=params)
    if response.status_code >= 400:
        raise ValueError(f"HTTP {response.status_code} {response.text[:160]}")
    return response.json()


# ─── Samsara ──────────────────────────────────────────────────────────────────

async def _samsara_paginate(client, path, headers, params=None, max_pages=10) -> list[dict[str, Any]]:
    query = dict(params or {})
    rows: list[dict[str, Any]] = []
    for _ in range(max_pages):
        payload = await _get(client, f"{SAMSARA_BASE}{path}", headers, query)
        data = payload.get("data") if isinstance(payload, dict) else payload
        if isinstance(data, list):
            rows.extend(item for item in data if isinstance(item, dict))
        elif isinstance(data, dict):
            rows.append(data)
        pagination = (payload.get("pagination") or {}) if isinstance(payload, dict) else {}
        if not pagination.get("hasNextPage") or not pagination.get("endCursor"):
            break
        query["after"] = pagination["endCursor"]
    return rows


def _stat_value(row: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        item = row.get(key)
        if isinstance(item, dict) and "value" in item:
            return item.get("value")
        if isinstance(item, list) and item:
            last = item[-1]
            if isinstance(last, dict):
                return last.get("value")
    return None


async def fetch_samsara_bundle(api_token: str) -> EldBundle:
    bundle = EldBundle()
    bundle.vehicles = await fetch_provider_vehicles(EldProvider.samsara, api_token)
    headers = {"Authorization": f"Bearer {api_token}", "Accept": "application/json"}
    now = datetime.now(timezone.utc)

    async with httpx.AsyncClient(timeout=40.0) as client:
        drivers = await collect(bundle, "Drivers", _samsara_paginate(client, "/fleet/drivers", headers)) or []
        for driver in drivers:
            carrier = driver.get("carrierSettings") or {}
            if carrier.get("carrierName") and not bundle.carrier_name:
                bundle.carrier_name = carrier.get("carrierName")
            if carrier.get("dotNumber") and not bundle.usdot_number:
                bundle.usdot_number = str(carrier.get("dotNumber"))

        clocks = await collect(bundle, "HOS clocks", _samsara_paginate(client, "/fleet/hos/clocks", headers)) or []
        for row in clocks:
            driver = row.get("driver") or {}
            if not driver.get("id"):
                continue
            c = row.get("clocks") or {}
            status = (row.get("currentDutyStatus") or {}).get("hosStatusType")
            bundle.hos_clocks.append({
                "external_id": str(driver["id"]),
                "driver_name": driver.get("name"),
                "vehicle_external_id": ref_id(row.get("currentVehicle")),
                "current_status": normalize_hos_status(status),
                "status_started_at": None,
                "drive_remaining_ms": as_int((c.get("drive") or {}).get("driveRemainingDurationMs")),
                "shift_remaining_ms": as_int((c.get("shift") or {}).get("shiftRemainingDurationMs")),
                "cycle_remaining_ms": as_int((c.get("cycle") or {}).get("cycleRemainingDurationMs")),
                "break_remaining_ms": as_int((c.get("break") or {}).get("timeUntilBreakDurationMs")),
                "cycle_rule": "USA 70 hour / 8 day",
            })

        logs = await collect(
            bundle,
            "HOS logs",
            _samsara_paginate(
                client, "/fleet/hos/logs", headers, {"startTime": _iso(now - timedelta(days=8)), "endTime": _iso(now)}
            ),
        ) or []
        for row in logs:
            driver = row.get("driver") or {}
            for index, log in enumerate(row.get("hosLogs") or []):
                started = parse_dt(log.get("logStartTime"))
                if not started:
                    continue
                location = log.get("logRecordedLocation") or {}
                vehicle = log.get("vehicle") or {}
                bundle.hos_logs.append({
                    "external_id": f"{driver.get('id')}:{log.get('logStartTime')}:{index}",
                    "driver_external_id": str(driver.get("id")) if driver.get("id") else None,
                    "driver_name": driver.get("name"),
                    "vehicle_external_id": ref_id(vehicle),
                    "status": normalize_hos_status(log.get("hosStatusType")),
                    "started_at": started,
                    "ended_at": parse_dt(log.get("logEndTime")),
                    "latitude": as_float(location.get("latitude")),
                    "longitude": as_float(location.get("longitude")),
                    "origin": "driver",
                    "remarks": (log.get("remark") or {}).get("comment") if isinstance(log.get("remark"), dict) else log.get("remark"),
                })

        stat_rows: dict[str, dict[str, Any]] = {}
        for types in (
            "obdOdometerMeters,obdEngineSeconds,fuelPercents",
            "batteryMilliVolts,engineCoolantTemperatureMilliC,engineRpm",
            "engineStates,gps,faultCodes",
        ):
            rows = await collect(
                bundle, f"Vehicle stats ({types})", _samsara_paginate(client, "/fleet/vehicles/stats", headers, {"types": types})
            ) or []
            for row in rows:
                if row.get("id"):
                    stat_rows.setdefault(str(row["id"]), {}).update(row)

        for vehicle_id, row in stat_rows.items():
            gps = row.get("gps") or {}
            odometer_m = as_float(_stat_value(row, "obdOdometerMeters"))
            engine_s = as_float(_stat_value(row, "obdEngineSeconds"))
            battery_mv = as_float(_stat_value(row, "batteryMilliVolts"))
            coolant_mc = as_float(_stat_value(row, "engineCoolantTemperatureMilliC"))
            state = _stat_value(row, "engineState", "engineStates")
            bundle.vehicle_stats.append({
                "external_id": vehicle_id,
                "vehicle_external_id": vehicle_id,
                "recorded_at": parse_dt(gps.get("time")) or now.replace(tzinfo=None),
                "odometer_mi": round(odometer_m * METERS_TO_MI, 1) if odometer_m is not None else None,
                "engine_hours": round(engine_s / 3600, 1) if engine_s is not None else None,
                "engine_state": str(state).lower() if state else None,
                "fuel_level_pct": as_float(_stat_value(row, "fuelPercent", "fuelPercents")),
                "battery_voltage": round(battery_mv / 1000, 2) if battery_mv is not None else None,
                "coolant_temp_f": round(coolant_mc / 1000 * 9 / 5 + 32, 1) if coolant_mc is not None else None,
                "engine_rpm": as_float(_stat_value(row, "engineRpm")),
                "speed_mph": as_float(gps.get("speedMilesPerHour")),
                "heading": as_float(gps.get("headingDegrees")),
                "latitude": as_float(gps.get("latitude")),
                "longitude": as_float(gps.get("longitude")),
                "location_name": (gps.get("reverseGeo") or {}).get("formattedLocation"),
            })
            fault_block = row.get("faultCodes") or {}
            if isinstance(fault_block, list):
                fault_block = fault_block[-1] if fault_block else {}
            observed = parse_dt(fault_block.get("time"))
            for dtc in ((fault_block.get("j1939") or {}).get("diagnosticTroubleCodes") or []):
                spn, fmi = as_int(dtc.get("spnId")), as_int(dtc.get("fmiId"))
                description = dtc.get("spnDescription") or dtc.get("fmiText")
                mil_on = bool(dtc.get("milStatus")) if dtc.get("milStatus") is not None else None
                bundle.faults.append({
                    "external_id": f"{vehicle_id}:j1939:{spn}:{fmi}",
                    "vehicle_external_id": vehicle_id,
                    "code": f"SPN {spn} FMI {fmi}",
                    "protocol": "j1939",
                    "spn": spn,
                    "fmi": fmi,
                    "description": description,
                    "severity": fault_severity(spn, mil_on, description),
                    "status": "open",
                    "mil_on": mil_on,
                    "observed_at": observed,
                })
            for dtc in ((fault_block.get("obdii") or {}).get("diagnosticTroubleCodes") or []):
                code = dtc.get("dtcShortCode") or dtc.get("dtcId")
                bundle.faults.append({
                    "external_id": f"{vehicle_id}:obdii:{code}",
                    "vehicle_external_id": vehicle_id,
                    "code": str(code),
                    "protocol": "obdii",
                    "description": dtc.get("dtcDescription"),
                    "severity": fault_severity(None, None, dtc.get("dtcDescription")),
                    "status": "open",
                    "observed_at": observed,
                })

        dvirs = await collect(
            bundle,
            "DVIRs",
            _samsara_paginate(
                client, "/fleet/dvirs/history", headers, {"startTime": _iso(now - timedelta(days=14)), "endTime": _iso(now)}
            ),
        ) or []
        for dvir in dvirs:
            defects = [
                {"component": d.get("defectType") or "Defect", "note": d.get("comment") or "", "resolved": bool(d.get("isResolved"))}
                for d in (dvir.get("vehicleDefects") or []) + (dvir.get("trailerDefects") or [])
            ]
            safety = str(dvir.get("safetyStatus") or "").lower()
            status = "corrected" if safety == "resolved" else "defects" if safety == "unsafe" or any(not d["resolved"] for d in defects) else "safe"
            signer = (dvir.get("authorSignature") or {}).get("signatoryUser") or {}
            odometer_m = as_float(dvir.get("odometerMeters"))
            bundle.dvirs.append({
                "external_id": str(dvir.get("id")),
                "vehicle_external_id": ref_id(dvir.get("vehicle")),
                "driver_name": signer.get("name"),
                "inspection_type": "pre_trip" if "pre" in str(dvir.get("type") or "").lower() else "post_trip",
                "status": status,
                "defects": json.dumps(defects) if defects else None,
                "odometer_mi": round(odometer_m * METERS_TO_MI, 1) if odometer_m is not None else None,
                "location_name": dvir.get("location"),
                "inspected_at": parse_dt(dvir.get("endTime") or dvir.get("startTime")),
                "mechanic_signed_at": parse_dt((dvir.get("mechanicOrAgentSignature") or {}).get("signedAtTime")),
            })

        events = await collect(
            bundle,
            "Safety events",
            _samsara_paginate(
                client, "/fleet/safety-events", headers, {"startTime": _iso(now - timedelta(days=30)), "endTime": _iso(now)}
            ),
        ) or []
        for event in events:
            occurred = parse_dt(event.get("time"))
            if not occurred:
                continue
            labels = event.get("behaviorLabels") or []
            label = (labels[0] or {}).get("label") if labels else event.get("type")
            event_type = normalize_safety_type(label)
            g_force = as_float(event.get("maxAccelerationGForce"))
            location = event.get("location") or {}
            driver = event.get("driver") or {}
            bundle.safety_events.append({
                "external_id": str(event.get("id")),
                "vehicle_external_id": ref_id(event.get("vehicle")),
                "driver_external_id": ref_id(driver),
                "driver_name": driver.get("name"),
                "event_type": event_type,
                "severity": safety_severity(event_type, g_force, None, None),
                "g_force": g_force,
                "latitude": as_float(location.get("latitude")),
                "longitude": as_float(location.get("longitude")),
                "occurred_at": occurred,
            })

        for months_back in range(3):
            month_start = (now.replace(day=1) - timedelta(days=months_back * 28)).replace(day=1)
            payload = await collect(
                bundle,
                f"IFTA {month_start:%Y-%m}",
                _get(
                    client,
                    f"{SAMSARA_BASE}/fleet/reports/ifta/vehicle",
                    headers,
                    {"year": month_start.year, "month": month_start.strftime("%B")},
                ),
            )
            reports = ((payload or {}).get("data") or {}).get("vehicleReports") or []
            for report in reports:
                vehicle_id = ref_id(report.get("vehicle"))
                for item in report.get("jurisdictions") or []:
                    jurisdiction = item.get("jurisdiction")
                    meters = as_float(item.get("totalMeters")) or 0.0
                    if not vehicle_id or not jurisdiction:
                        continue
                    month = month_start.strftime("%Y-%m")
                    bundle.ifta.append({
                        "external_id": f"{vehicle_id}:{jurisdiction}:{month}",
                        "vehicle_external_id": vehicle_id,
                        "jurisdiction": jurisdiction,
                        "month": month,
                        "miles": round(meters * METERS_TO_MI, 1),
                    })

    return bundle


# ─── Motive ───────────────────────────────────────────────────────────────────

def _unwrap(items: Any, key: str) -> list[dict[str, Any]]:
    rows = []
    for item in items or []:
        if isinstance(item, dict):
            rows.append(item.get(key) if isinstance(item.get(key), dict) else item)
    return rows


async def _motive_paginate(client, path, headers, list_key, item_key, params=None, max_pages=10) -> list[dict[str, Any]]:
    query = {"per_page": 100, **(params or {})}
    rows: list[dict[str, Any]] = []
    for page in range(1, max_pages + 1):
        query["page_no"] = page
        payload = await _get(client, f"{MOTIVE_BASE}{path}", headers, query)
        batch = _unwrap(payload.get(list_key), item_key)
        rows.extend(batch)
        pagination = payload.get("pagination") or {}
        total = as_int(pagination.get("total")) or 0
        if not batch or len(rows) >= total:
            break
    return rows


async def fetch_motive_bundle(api_token: str) -> EldBundle:
    bundle = EldBundle()
    bundle.vehicles = await fetch_provider_vehicles(EldProvider.motive, api_token)
    headers = {"Authorization": f"Bearer {api_token}", "X-Api-Key": api_token, "Accept": "application/json"}
    now = datetime.now(timezone.utc)
    start_date = (now - timedelta(days=8)).strftime("%Y-%m-%d")
    end_date = now.strftime("%Y-%m-%d")

    async with httpx.AsyncClient(timeout=40.0) as client:
        companies = await collect(bundle, "Company", _get(client, f"{MOTIVE_BASE}/v1/companies", headers))
        company_rows = _unwrap((companies or {}).get("companies"), "company")
        if company_rows:
            company = company_rows[0]
            bundle.carrier_name = company.get("name")
            dot_ids = company.get("dot_ids") or []
            bundle.usdot_number = str(dot_ids[0]) if dot_ids else company.get("dot_number")

        users = await collect(
            bundle, "HOS available time", _motive_paginate(client, "/v1/available_time", headers, "users", "user")
        ) or []
        for user in users:
            if not user.get("id"):
                continue
            available = user.get("available_time") or {}
            last_status = user.get("last_hos_status") or {}
            bundle.hos_clocks.append({
                "external_id": str(user["id"]),
                "driver_name": person_name(user),
                "current_status": normalize_hos_status(user.get("duty_status") or last_status.get("status")),
                "status_started_at": parse_dt(last_status.get("time")),
                "drive_remaining_ms": _seconds_ms(available.get("drive")),
                "shift_remaining_ms": _seconds_ms(available.get("shift")),
                "cycle_remaining_ms": _seconds_ms(available.get("cycle")),
                "break_remaining_ms": _seconds_ms(available.get("break")),
                "cycle_rule": user.get("cycle") or "USA 70 hour / 8 day",
            })

        logs = await collect(
            bundle,
            "HOS logs",
            _motive_paginate(
                client, "/v1/hos_logs", headers, "hos_logs", "hos_log", {"start_date": start_date, "end_date": end_date}
            ),
        ) or []
        for log in logs:
            started = parse_dt(log.get("start_time"))
            driver = log.get("driver") or {}
            if not started:
                continue
            bundle.hos_logs.append({
                "external_id": str(log.get("id")),
                "driver_external_id": ref_id(driver),
                "driver_name": person_name(driver),
                "vehicle_external_id": ref_id(log.get("vehicle")),
                "status": normalize_hos_status(log.get("status") or log.get("type")),
                "started_at": started,
                "ended_at": parse_dt(log.get("end_time")),
                "latitude": as_float(log.get("lat")),
                "longitude": as_float(log.get("lon")),
                "location_name": log.get("location"),
                "odometer_mi": as_float(log.get("odometer")),
                "engine_hours": as_float(log.get("engine_hours") or log.get("eng_hours")),
                "origin": log.get("origin") or "driver",
                "remarks": log.get("annotation") or log.get("notes"),
            })

        locations = await collect(
            bundle,
            "Vehicle locations",
            _motive_paginate(client, "/v2/vehicle_locations", headers, "vehicles", "vehicle"),
        ) or []
        for vehicle in locations:
            loc = vehicle.get("current_location") or {}
            if not vehicle.get("id"):
                continue
            bundle.vehicle_stats.append({
                "external_id": str(vehicle["id"]),
                "vehicle_external_id": str(vehicle["id"]),
                "recorded_at": parse_dt(loc.get("located_at")),
                "odometer_mi": as_float(loc.get("odometer")),
                "engine_hours": as_float(loc.get("engine_hours")),
                "fuel_level_pct": as_float(loc.get("fuel_primary_remaining_percentage") or loc.get("fuel")),
                "speed_mph": as_float(loc.get("speed")),
                "heading": as_float(loc.get("bearing")),
                "latitude": as_float(loc.get("lat")),
                "longitude": as_float(loc.get("lon")),
                "location_name": loc.get("description"),
                "engine_state": "on" if (as_float(loc.get("speed")) or 0) > 0 else None,
            })

        faults = await collect(
            bundle, "Fault codes", _motive_paginate(client, "/v1/fault_codes", headers, "fault_codes", "fault_code")
        ) or []
        for fault in faults:
            spn, fmi = as_int(fault.get("spn")), as_int(fault.get("fmi"))
            description = fault.get("code_description") or fault.get("description")
            bundle.faults.append({
                "external_id": str(fault.get("id")),
                "vehicle_external_id": ref_id(fault.get("vehicle")),
                "code": fault.get("code_label") or fault.get("code") or (f"SPN {spn} FMI {fmi}" if spn else "UNKNOWN"),
                "protocol": fault.get("type"),
                "spn": spn,
                "fmi": fmi,
                "description": description,
                "severity": fault_severity(spn, None, description),
                "status": "closed" if str(fault.get("status")).lower() in {"closed", "inactive", "resolved"} else "open",
                "observed_at": parse_dt(fault.get("last_observed_at") or fault.get("first_observed_at")),
            })

        reports = await collect(
            bundle,
            "DVIRs",
            _motive_paginate(
                client,
                "/v1/inspection_reports",
                headers,
                "inspection_reports",
                "inspection_report",
                {"start_date": (now - timedelta(days=14)).strftime("%Y-%m-%d"), "end_date": end_date},
            ),
        ) or []
        for report in reports:
            defects = [
                {"component": d.get("category") or "Defect", "note": d.get("notes") or "", "resolved": False}
                for d in report.get("defects") or []
                if isinstance(d, dict)
            ]
            raw_status = str(report.get("status") or "").lower()
            status = "corrected" if "correct" in raw_status else "defects" if defects or "defect" in raw_status else "safe"
            bundle.dvirs.append({
                "external_id": str(report.get("id")),
                "vehicle_external_id": ref_id(report.get("vehicle")),
                "driver_name": person_name(report.get("driver")),
                "inspection_type": "pre_trip" if "pre" in str(report.get("inspection_type") or "").lower() else "post_trip",
                "status": status,
                "defects": json.dumps(defects) if defects else None,
                "odometer_mi": as_float(report.get("odometer")),
                "location_name": report.get("location"),
                "inspected_at": parse_dt(report.get("time") or report.get("date")),
                "mechanic_signed_at": parse_dt(report.get("mechanic_signed_at")),
            })

        events = await collect(
            bundle,
            "Safety events",
            _motive_paginate(
                client,
                "/v1/driver_performance_events",
                headers,
                "driver_performance_events",
                "driver_performance_event",
                {"start_time": _iso(now - timedelta(days=30)), "end_time": _iso(now)},
            ),
        ) or []
        for event in events:
            occurred = parse_dt(event.get("start_time"))
            if not occurred:
                continue
            event_type = normalize_safety_type(event.get("type"))
            max_speed = as_float(event.get("max_speed") or event.get("start_speed"))
            limit = as_float(event.get("speed_limit"))
            g_force = as_float(event.get("intensity"))
            driver = event.get("driver") or {}
            bundle.safety_events.append({
                "external_id": str(event.get("id")),
                "vehicle_external_id": ref_id(event.get("vehicle")),
                "driver_external_id": ref_id(driver),
                "driver_name": person_name(driver),
                "event_type": event_type,
                "severity": safety_severity(event_type, g_force, max_speed, limit),
                "max_speed_mph": max_speed,
                "speed_limit_mph": limit,
                "g_force": g_force,
                "latitude": as_float(event.get("lat")),
                "longitude": as_float(event.get("lon")),
                "location_name": event.get("location"),
                "occurred_at": occurred,
            })

        ifta = await collect(
            bundle,
            "IFTA summary",
            _get(
                client,
                f"{MOTIVE_BASE}/v1/ifta/summary",
                headers,
                {"start_date": (now - timedelta(days=95)).strftime("%Y-%m-%d"), "end_date": end_date},
            ),
        )
        for row in _unwrap((ifta or {}).get("ifta_summary") or (ifta or {}).get("summary"), "ifta_summary"):
            vehicle_id = ref_id(row.get("vehicle"))
            jurisdiction = row.get("jurisdiction")
            month = str(row.get("month") or row.get("date") or now.strftime("%Y-%m"))[:7]
            if not vehicle_id or not jurisdiction:
                continue
            bundle.ifta.append({
                "external_id": f"{vehicle_id}:{jurisdiction}:{month}",
                "vehicle_external_id": vehicle_id,
                "jurisdiction": jurisdiction,
                "month": month,
                "miles": as_float(row.get("distance") or row.get("miles")) or 0.0,
            })

    return bundle


def _seconds_ms(value: Any) -> int | None:
    seconds = as_float(value)
    return int(seconds * 1000) if seconds is not None else None
