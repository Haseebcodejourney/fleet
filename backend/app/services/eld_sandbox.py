"""Sandbox ELD feed.

Produces a provider-shaped EldBundle so fleets can see every ELD screen before
their Samsara / Motive / Rock ELD keys are live. Duty cycles follow FMCSA
property-carrying rules (11h drive, 14h shift, 30-min break, 70h/8-day cycle),
trucks move along real interstate corridors, and IFTA miles are split by state.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.services.eld_bundle import EldBundle, fault_severity, safety_severity
from app.services.eld_providers import ProviderVehicle

AVG_MPH = 57.0
DRIVE_LIMIT_MS = 11 * 3_600_000
SHIFT_LIMIT_MS = 14 * 3_600_000
CYCLE_LIMIT_MS = 70 * 3_600_000
BREAK_LIMIT_MS = 8 * 3_600_000

CORRIDORS = [
    ("I-95", [("Newark", "NJ", 40.7357, -74.1724), ("Philadelphia", "PA", 39.9526, -75.1652), ("Wilmington", "DE", 39.7391, -75.5398), ("Baltimore", "MD", 39.2904, -76.6122), ("Richmond", "VA", 37.5407, -77.4360)]),
    ("I-80", [("Chicago", "IL", 41.8781, -87.6298), ("Davenport", "IA", 41.5236, -90.5776), ("Des Moines", "IA", 41.5868, -93.6250), ("Omaha", "NE", 41.2565, -95.9345), ("Lincoln", "NE", 40.8136, -96.7026)]),
    ("I-10", [("Houston", "TX", 29.7604, -95.3698), ("San Antonio", "TX", 29.4241, -98.4936), ("El Paso", "TX", 31.7619, -106.4850), ("Las Cruces", "NM", 32.3199, -106.7637), ("Tucson", "AZ", 32.2226, -110.9747), ("Phoenix", "AZ", 33.4484, -112.0740)]),
    ("I-40", [("Nashville", "TN", 36.1627, -86.7816), ("Memphis", "TN", 35.1495, -90.0490), ("Little Rock", "AR", 34.7465, -92.2896), ("Fort Smith", "AR", 35.3859, -94.3985), ("Oklahoma City", "OK", 35.4676, -97.5164)]),
    ("I-5", [("Seattle", "WA", 47.6062, -122.3321), ("Portland", "OR", 45.5152, -122.6784), ("Eugene", "OR", 44.0521, -123.0868), ("Redding", "CA", 40.5865, -122.3917), ("Sacramento", "CA", 38.5816, -121.4944)]),
    ("I-75", [("Atlanta", "GA", 33.7490, -84.3880), ("Chattanooga", "TN", 35.0456, -85.3097), ("Lexington", "KY", 38.0406, -84.5037), ("Cincinnati", "OH", 39.1031, -84.5120), ("Toledo", "OH", 41.6528, -83.5379), ("Detroit", "MI", 42.3314, -83.0458)]),
    ("I-70", [("Denver", "CO", 39.7392, -104.9903), ("Limon", "CO", 39.2639, -103.6922), ("Salina", "KS", 38.8403, -97.6114), ("Topeka", "KS", 39.0473, -95.6752), ("Kansas City", "MO", 39.0997, -94.5786)]),
    ("I-35", [("Dallas", "TX", 32.7767, -96.7970), ("Oklahoma City", "OK", 35.4676, -97.5164), ("Wichita", "KS", 37.6872, -97.3301), ("Kansas City", "MO", 39.0997, -94.5786), ("Des Moines", "IA", 41.5868, -93.6250), ("Minneapolis", "MN", 44.9778, -93.2650)]),
]

DEFAULT_TRUCKS = [
    ("Freightliner", "Cascadia 126", 2023),
    ("Kenworth", "T680", 2022),
    ("Peterbilt", "579", 2023),
    ("Volvo", "VNL 860", 2024),
    ("International", "LT625", 2022),
    ("Mack", "Anthem 64T", 2021),
    ("Western Star", "57X", 2023),
    ("Kenworth", "W990", 2024),
]

DEFAULT_DRIVERS = [
    "Marcus Johnson", "Tanya Rodriguez", "Dale Whitaker", "Keisha Brown",
    "Luis Hernandez", "Brandon Miller", "Crystal Nguyen", "Ray Thompson",
    "Jasmine Carter", "Earl Patterson", "Monica Alvarez", "Travis Cole",
]

FAULT_LIBRARY = [
    (3251, 0, "Aftertreatment DPF differential pressure - data valid but above normal range", True),
    (4364, 18, "Aftertreatment SCR conversion efficiency - below normal operating range", True),
    (168, 1, "Battery potential / power input - voltage below normal", False),
    (100, 1, "Engine oil pressure - data valid but below normal operational range", True),
    (1569, 31, "Engine protection torque derate active", True),
    (3216, 2, "Aftertreatment intake NOx sensor - data erratic or intermittent", False),
    (94, 18, "Engine fuel delivery pressure - moderately below normal", False),
]

DEFECT_LIBRARY = [
    ("Tires", "Right rear outer tire tread at 4/32 in"),
    ("Lights", "Left side clearance marker lamp out"),
    ("Brakes", "Air leak audible at trailer glad hand"),
    ("Mirrors", "Passenger convex mirror cracked"),
    ("Wipers", "Driver side wiper blade streaking"),
    ("Coupling devices", "Fifth wheel lock jaw needs lubrication"),
]


@dataclass
class Segment:
    status: str
    start: datetime
    end: datetime


def _rng(*parts) -> random.Random:
    digest = hashlib.sha256(":".join(str(p) for p in parts).encode()).hexdigest()
    return random.Random(int(digest[:16], 16))


def _haversine_mi(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def _fake_vin(seed: str) -> str:
    alphabet = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789"
    rng = _rng("vin", seed)
    return "1XK" + "".join(rng.choice(alphabet) for _ in range(14))


class CorridorPath:
    def __init__(self, name: str, waypoints):
        self.name = name
        self.waypoints = waypoints
        self.legs = [
            _haversine_mi((a[2], a[3]), (b[2], b[3])) for a, b in zip(waypoints, waypoints[1:])
        ]
        self.length = sum(self.legs)

    def position(self, miles: float) -> tuple[float, float, str, str]:
        cycle = miles % (2 * self.length)
        distance = cycle if cycle <= self.length else 2 * self.length - cycle
        for (a, b), leg in zip(zip(self.waypoints, self.waypoints[1:]), self.legs):
            if distance <= leg or leg == 0:
                ratio = 0 if leg == 0 else distance / leg
                lat = a[2] + (b[2] - a[2]) * ratio
                lng = a[3] + (b[3] - a[3]) * ratio
                near = a if ratio < 0.5 else b
                return lat, lng, f"{self.name} near {near[0]}, {near[1]}", near[1]
            distance -= leg
        last = self.waypoints[-1]
        return last[2], last[3], f"{self.name} near {last[0]}, {last[1]}", last[1]

    def state_weights(self) -> dict[str, float]:
        weights: dict[str, float] = {}
        for (a, b), leg in zip(zip(self.waypoints, self.waypoints[1:]), self.legs):
            weights[a[1]] = weights.get(a[1], 0) + leg / 2
            weights[b[1]] = weights.get(b[1], 0) + leg / 2
        total = sum(weights.values()) or 1
        return {state: value / total for state, value in weights.items()}


def _build_segments(driver_index: int, now: datetime) -> list[Segment]:
    start_of_window = (now - timedelta(days=8)).replace(hour=0, minute=0, second=0, microsecond=0)
    offset_hours = (driver_index * 3) % 10 - 3
    segments: list[Segment] = []
    cursor = start_of_window

    def push(status: str, minutes: float):
        nonlocal cursor
        end = cursor + timedelta(minutes=minutes)
        if segments and segments[-1].status == status:
            segments[-1].end = end
        else:
            segments.append(Segment(status, cursor, end))
        cursor = end

    for day in range(10):
        day_start = start_of_window + timedelta(days=day)
        rng = _rng("shift", driver_index, day_start.date())
        restart_day = (day_start.toordinal() + driver_index) % 7 == 0
        shift_start = day_start + timedelta(hours=5 + offset_hours, minutes=rng.randint(-40, 40))
        if restart_day:
            shift_start += timedelta(hours=24)
        if shift_start > cursor:
            push("off_duty" if restart_day else "sleeper_bed", (shift_start - cursor).total_seconds() / 60)
        if restart_day:
            continue
        push("on_duty", 25 + rng.randint(0, 15))
        push("driving", 235 + rng.randint(-35, 30))
        push("on_duty", 20 + rng.randint(0, 20))
        push("off_duty", 30 + rng.randint(0, 15))
        push("driving", 200 + rng.randint(-40, 35))
        push("on_duty", 35 + rng.randint(0, 40))
        if rng.random() < 0.65:
            push("driving", 70 + rng.randint(0, 50))
        push("on_duty", 15)
        if cursor > now + timedelta(days=1):
            break

    trimmed: list[Segment] = []
    for segment in segments:
        if segment.start >= now:
            break
        trimmed.append(Segment(segment.status, segment.start, min(segment.end, now)))
    return trimmed


def _miles_until(segments: list[Segment], moment: datetime) -> float:
    total = 0.0
    for segment in segments:
        if segment.start >= moment:
            break
        if segment.status == "driving":
            end = min(segment.end, moment)
            total += (end - segment.start).total_seconds() / 3600 * AVG_MPH
    return total


def _hours_until(segments: list[Segment], moment: datetime, statuses: set[str]) -> float:
    total = 0.0
    for segment in segments:
        if segment.start >= moment:
            break
        if segment.status in statuses:
            total += (min(segment.end, moment) - segment.start).total_seconds() / 3600
    return total


def _clocks(segments: list[Segment], now: datetime) -> dict[str, int]:
    rest_statuses = {"off_duty", "sleeper_bed"}
    work_statuses = {"driving", "on_duty", "yard_move"}

    shift_start = None
    cycle_start = segments[0].start if segments else now
    rest_run_start = None
    for segment in segments:
        if segment.status in rest_statuses:
            rest_run_start = rest_run_start or segment.start
            rest_length = (segment.end - rest_run_start).total_seconds() / 3600
            if rest_length >= 34:
                cycle_start = segment.end
            if rest_length >= 10:
                shift_start = None
        else:
            if rest_run_start and (segment.start - rest_run_start).total_seconds() / 3600 >= 10:
                shift_start = segment.start
            elif shift_start is None:
                shift_start = segment.start
            rest_run_start = None

    drive_used = shift_used = 0.0
    if shift_start:
        drive_used = sum(
            (s.end - max(s.start, shift_start)).total_seconds() * 1000
            for s in segments
            if s.status == "driving" and s.end > shift_start
        )
        shift_used = (now - shift_start).total_seconds() * 1000

    since_break = 0.0
    for segment in reversed(segments):
        if segment.status != "driving" and (segment.end - segment.start).total_seconds() >= 1800:
            break
        if segment.status == "driving":
            since_break += (segment.end - segment.start).total_seconds() * 1000

    cycle_used = sum(
        (s.end - max(s.start, cycle_start)).total_seconds() * 1000
        for s in segments
        if s.status in work_statuses and s.end > cycle_start
    )
    return {
        "drive_remaining_ms": int(max(0, DRIVE_LIMIT_MS - drive_used)),
        "shift_remaining_ms": int(max(0, SHIFT_LIMIT_MS - shift_used)),
        "cycle_remaining_ms": int(max(0, CYCLE_LIMIT_MS - cycle_used)),
        "break_remaining_ms": int(max(0, BREAK_LIMIT_MS - since_break)),
    }


def build_sandbox_bundle(trucks, drivers, *, carrier_name: str | None = None) -> EldBundle:
    now = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    bundle = EldBundle(carrier_name=carrier_name or "ATONDA Sandbox Carrier", usdot_number="3849217")

    units = []
    active_trucks = [t for t in trucks if getattr(t, "is_active", True)][:12]
    if active_trucks:
        for truck in active_trucks:
            units.append({
                "external_id": truck.external_vehicle_id if truck.eld_provider == "sandbox" and truck.external_vehicle_id else f"sbx-veh-{truck.id}",
                "plate": truck.license_plate,
                "make": truck.make,
                "model": truck.model,
                "year": truck.year,
                "vin": truck.vin or _fake_vin(str(truck.id)),
                "truck_id": truck.id,
            })
    else:
        for index, (make, model, year) in enumerate(DEFAULT_TRUCKS):
            units.append({
                "external_id": f"sbx-veh-default-{index + 1}",
                "plate": f"SBX-{4100 + index * 37}",
                "make": make,
                "model": model,
                "year": year,
                "vin": _fake_vin(f"default-{index}"),
                "truck_id": None,
            })

    drivers_by_truck = {d.assigned_truck_id: d for d in drivers if getattr(d, "assigned_truck_id", None)}
    unassigned = [d for d in drivers if not getattr(d, "assigned_truck_id", None)]

    for index, unit in enumerate(units):
        corridor = CorridorPath(*CORRIDORS[index % len(CORRIDORS)])
        local_driver = drivers_by_truck.get(unit["truck_id"]) or (unassigned.pop(0) if unassigned else None)
        driver_name = local_driver.full_name if local_driver else DEFAULT_DRIVERS[index % len(DEFAULT_DRIVERS)]
        driver_ext = f"sbx-drv-{local_driver.id}" if local_driver else f"sbx-drv-default-{index + 1}"
        segments = _build_segments(index, now)
        base_miles = (index * 7919) % 2000
        base_odometer = 214_000 + index * 38_517
        base_engine_hours = 7_400 + index * 1_210

        def at(moment: datetime):
            miles = base_miles + _miles_until(segments, moment)
            lat, lng, place, state = corridor.position(miles)
            work_hours = _hours_until(segments, moment, {"driving", "on_duty"})
            return {
                "lat": round(lat, 5),
                "lng": round(lng, 5),
                "place": place,
                "state": state,
                "odometer": round(base_odometer + miles, 1),
                "engine_hours": round(base_engine_hours + work_hours, 1),
            }

        current = at(now)
        current_status = segments[-1].status if segments else "off_duty"

        bundle.vehicles.append(ProviderVehicle(
            external_id=unit["external_id"],
            license_plate=unit["plate"],
            make=unit["make"],
            model=unit["model"],
            year=unit["year"],
            vin=unit["vin"],
            latitude=current["lat"],
            longitude=current["lng"],
            odometer_km=current["odometer"] / 0.621371,
        ))

        for seg_index, segment in enumerate(segments):
            point = at(segment.start)
            ongoing = seg_index == len(segments) - 1 and segment.end >= now
            bundle.hos_logs.append({
                "external_id": f"{driver_ext}:{segment.start.isoformat()}",
                "driver_external_id": driver_ext,
                "driver_name": driver_name,
                "vehicle_external_id": unit["external_id"],
                "status": segment.status,
                "started_at": segment.start,
                "ended_at": None if ongoing else segment.end,
                "latitude": point["lat"],
                "longitude": point["lng"],
                "location_name": point["place"],
                "odometer_mi": point["odometer"],
                "engine_hours": point["engine_hours"],
                "origin": "auto" if segment.status == "driving" else "driver",
                "remarks": "Pre-trip inspection" if segment.status == "on_duty" and segment.end - segment.start <= timedelta(minutes=40) and seg_index and segments[seg_index - 1].status == "sleeper_bed" else None,
            })

        bundle.hos_clocks.append({
            "external_id": driver_ext,
            "driver_name": driver_name,
            "vehicle_external_id": unit["external_id"],
            "current_status": current_status,
            "status_started_at": segments[-1].start if segments else None,
            "cycle_rule": "USA 70 hour / 8 day",
            **_clocks(segments, now),
        })

        rng = _rng("stats", unit["external_id"], now.date())
        running = current_status in {"driving", "on_duty"}
        lifetime_miles = current["odometer"]
        mpg = round(6.3 + rng.random() * 1.1, 1)
        low_battery = index % 5 == 2
        bundle.vehicle_stats.append({
            "external_id": unit["external_id"],
            "vehicle_external_id": unit["external_id"],
            "recorded_at": now,
            "odometer_mi": current["odometer"],
            "engine_hours": current["engine_hours"],
            "engine_state": "on" if current_status == "driving" else "idle" if current_status == "on_duty" else "off",
            "fuel_level_pct": round(100 - ((lifetime_miles % 1100) / 1100) * 82, 1),
            "fuel_used_gal": round(lifetime_miles / mpg, 1),
            "idle_hours": round(current["engine_hours"] * 0.18, 1),
            "mpg": mpg,
            "def_level_pct": round(35 + rng.random() * 60, 1),
            "battery_voltage": (11.9 if low_battery else 13.9) if running else (11.8 if low_battery else 12.6),
            "coolant_temp_f": round(193 + rng.random() * 12, 1) if running else round(95 + rng.random() * 30, 1),
            "oil_pressure_psi": round(38 + rng.random() * 14, 1) if running else 0.0,
            "engine_rpm": round(1250 + rng.random() * 300) if current_status == "driving" else 650 if running else 0,
            "speed_mph": round(56 + rng.random() * 11, 1) if current_status == "driving" else 0.0,
            "heading": round(rng.random() * 359),
            "latitude": current["lat"],
            "longitude": current["lng"],
            "location_name": current["place"],
        })

        fault_rng = _rng("faults", unit["external_id"])
        fault_count = 0 if index % 3 == 0 else fault_rng.randint(1, 2)
        if low_battery:
            fault_count = max(fault_count, 1)
        picks = fault_rng.sample(FAULT_LIBRARY, k=min(fault_count, len(FAULT_LIBRARY)))
        if low_battery and not any(spn == 168 for spn, *_ in picks):
            picks[0] = FAULT_LIBRARY[2]
        for spn, fmi, description, mil in picks:
            observed = now - timedelta(hours=fault_rng.randint(2, 200))
            bundle.faults.append({
                "external_id": f"{unit['external_id']}:{spn}:{fmi}",
                "vehicle_external_id": unit["external_id"],
                "code": f"SPN {spn} FMI {fmi}",
                "protocol": "j1939",
                "spn": spn,
                "fmi": fmi,
                "description": description,
                "severity": fault_severity(spn, mil, description),
                "status": "closed" if fault_rng.random() < 0.2 else "open",
                "mil_on": mil,
                "observed_at": observed,
            })

        work_days = sorted({s.start.date() for s in segments if s.status == "driving"})[-3:]
        for day in work_days:
            day_segments = [s for s in segments if s.start.date() == day and s.status != "sleeper_bed"]
            if not day_segments:
                continue
            for inspection_type, moment in (("pre_trip", day_segments[0].start), ("post_trip", day_segments[-1].end)):
                if moment >= now:
                    continue
                dvir_rng = _rng("dvir", unit["external_id"], day, inspection_type)
                defects = []
                status = "safe"
                mechanic = None
                if dvir_rng.random() < 0.22:
                    component, note = dvir_rng.choice(DEFECT_LIBRARY)
                    corrected = dvir_rng.random() < 0.5
                    defects.append({"component": component, "note": note, "resolved": corrected})
                    status = "corrected" if corrected else "defects"
                    mechanic = moment + timedelta(hours=2) if corrected else None
                point = at(moment)
                bundle.dvirs.append({
                    "external_id": f"{unit['external_id']}:{day}:{inspection_type}",
                    "vehicle_external_id": unit["external_id"],
                    "driver_name": driver_name,
                    "inspection_type": inspection_type,
                    "status": status,
                    "defects": json.dumps(defects) if defects else None,
                    "odometer_mi": point["odometer"],
                    "location_name": point["place"],
                    "inspected_at": moment,
                    "mechanic_signed_at": mechanic,
                })

        driving_segments = [s for s in segments if s.status == "driving"]
        event_rng = _rng("safety", unit["external_id"])
        for event_index in range(event_rng.randint(1, 6)):
            if not driving_segments:
                break
            segment = event_rng.choice(driving_segments)
            span = max(1, int((segment.end - segment.start).total_seconds()))
            occurred = segment.start + timedelta(seconds=event_rng.randint(0, span - 1))
            event_type = event_rng.choices(
                ["harsh_brake", "speeding", "harsh_acceleration", "harsh_turn", "rolling_stop"],
                weights=[35, 30, 15, 15, 5],
            )[0]
            limit = event_rng.choice([55, 65, 65, 70, 75]) if event_type == "speeding" else None
            max_speed = (limit + event_rng.randint(6, 19)) if limit else round(35 + event_rng.random() * 30, 1)
            g_force = None if event_type in {"speeding", "rolling_stop"} else round(0.3 + event_rng.random() * 0.32, 2)
            point = at(occurred)
            bundle.safety_events.append({
                "external_id": f"{unit['external_id']}:evt:{event_index}",
                "vehicle_external_id": unit["external_id"],
                "driver_external_id": driver_ext,
                "driver_name": driver_name,
                "event_type": event_type,
                "severity": safety_severity(event_type, g_force, max_speed, limit),
                "max_speed_mph": max_speed,
                "speed_limit_mph": limit,
                "g_force": g_force,
                "latitude": point["lat"],
                "longitude": point["lng"],
                "location_name": point["place"],
                "occurred_at": occurred,
                "duration_s": round(2 + event_rng.random() * 40, 1) if event_type == "speeding" else round(1 + event_rng.random() * 2, 1),
            })

        weights = corridor.state_weights()
        month_cursor = now.replace(day=1)
        for months_back in range(4):
            month_start = month_cursor
            for _ in range(months_back):
                month_start = (month_start - timedelta(days=1)).replace(day=1)
            month_key = month_start.strftime("%Y-%m")
            ifta_rng = _rng("ifta", unit["external_id"], month_key)
            monthly_miles = 7_200 + ifta_rng.random() * 3_400
            if months_back == 0:
                monthly_miles *= min(1.0, now.day / 30)
            for state, weight in weights.items():
                bundle.ifta.append({
                    "external_id": f"{unit['external_id']}:{state}:{month_key}",
                    "vehicle_external_id": unit["external_id"],
                    "jurisdiction": state,
                    "month": month_key,
                    "miles": round(monthly_miles * weight * (0.9 + ifta_rng.random() * 0.2), 1),
                })

    return bundle
