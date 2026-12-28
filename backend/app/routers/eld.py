"""Read API for synced ELD data (HOS, diagnostics, DVIR, safety, geofence, IFTA)."""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.eld_connection import EldConnection, EldConnectionStatus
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
from app.models.ifta import IFTARecord
from app.models.truck import Truck
from app.models.user import User
from app.services.eld_ingest import scope_filter, sync_connection_data

router = APIRouter(prefix="/eld", tags=["eld"])

DRIVE_MS = 11 * 3_600_000
SHIFT_MS = 14 * 3_600_000
CYCLE_MS = 70 * 3_600_000
BREAK_MS = 8 * 3_600_000


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.replace(microsecond=0).isoformat() + "Z"
    if isinstance(value, date):
        return value.isoformat()
    return value


def _serialize(row, skip: set[str] | None = None, **extra) -> dict[str, Any]:
    skip = (skip or set()) | {"owner_user_id", "company_id"}
    data = {c.name: _iso(getattr(row, c.name)) for c in row.__table__.columns if c.name not in skip}
    data.update({k: _iso(v) for k, v in extra.items()})
    return data


def _truck_labels(db: Session, current_user: User) -> dict[int, dict[str, Any]]:
    trucks = scope_filter(db.query(Truck), Truck, current_user).all()
    return {
        t.id: {"label": t.license_plate, "make": t.make, "model": t.model, "year": t.year, "vin": t.vin}
        for t in trucks
    }


def _scoped(db: Session, model, current_user: User):
    return scope_filter(db.query(model), model, current_user)


def _live_clock(clock: EldHosClock, now: datetime) -> dict[str, int | None]:
    """Count clocks down from the last sync so the UI stays current between syncs."""
    elapsed = max(0, int((now - clock.synced_at).total_seconds() * 1000)) if clock.synced_at else 0
    status = clock.current_status or "off_duty"
    working = status in {"driving", "on_duty", "yard_move"}

    def dec(value: int | None, applies: bool) -> int | None:
        if value is None:
            return None
        return max(0, value - elapsed) if applies else value

    return {
        "drive_remaining_ms": dec(clock.drive_remaining_ms, status == "driving"),
        "shift_remaining_ms": dec(clock.shift_remaining_ms, working),
        "cycle_remaining_ms": dec(clock.cycle_remaining_ms, working),
        "break_remaining_ms": dec(clock.break_remaining_ms, status == "driving"),
    }


def _clock_flags(clock: dict[str, Any]) -> tuple[list[str], list[str]]:
    violations: list[str] = []
    warnings: list[str] = []
    status = clock.get("current_status")
    working = status in {"driving", "on_duty", "yard_move"}
    for key, label in (("drive_remaining_ms", "11-hour drive limit"), ("shift_remaining_ms", "14-hour shift limit"), ("cycle_remaining_ms", "70-hour cycle limit")):
        value = clock.get(key)
        if value is None:
            continue
        if value <= 0 and (status == "driving" or (working and key != "drive_remaining_ms")):
            violations.append(label)
        elif value <= 3_600_000 and working:
            warnings.append(f"{label} in {round(value / 60000)} min")
    if clock.get("break_remaining_ms") == 0 and status == "driving":
        violations.append("30-minute break required")
    return violations, warnings


def _clock_rows(db: Session, current_user: User) -> list[dict[str, Any]]:
    now = _utcnow()
    trucks = _truck_labels(db, current_user)
    rows = []
    for clock in _scoped(db, EldHosClock, current_user).order_by(EldHosClock.driver_name).all():
        data = _serialize(clock, truck_label=(trucks.get(clock.truck_id) or {}).get("label"))
        data.update(_live_clock(clock, now))
        data["status_duration_ms"] = (
            int((now - clock.status_started_at).total_seconds() * 1000) if clock.status_started_at else None
        )
        data["limits"] = {"drive": DRIVE_MS, "shift": SHIFT_MS, "cycle": CYCLE_MS, "break": BREAK_MS}
        data["violations"], data["warnings"] = _clock_flags(data)
        rows.append(data)
    return rows


@router.get("/summary")
def eld_summary(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    now = _utcnow()
    trucks = _truck_labels(db, current_user)
    connections = (
        _scoped(db, EldConnection, current_user)
        .filter(EldConnection.status != EldConnectionStatus.disconnected)
        .order_by(EldConnection.created_at)
        .all()
    )
    clocks = _clock_rows(db, current_user)
    stats = _scoped(db, EldVehicleStat, current_user).all()
    open_faults = _scoped(db, EldFaultCode, current_user).filter(EldFaultCode.status != "closed").all()
    dvir_defects = (
        _scoped(db, EldDvir, current_user)
        .filter(EldDvir.status == "defects", EldDvir.inspected_at >= now - timedelta(days=14))
        .all()
    )
    week_events = _scoped(db, EldSafetyEvent, current_user).filter(EldSafetyEvent.occurred_at >= now - timedelta(days=7)).all()
    quarter_months = _quarter_months(_current_quarter(now))
    ifta_miles = scope_filter(db.query(func.sum(EldIftaMileage.miles)), EldIftaMileage, current_user).filter(
        EldIftaMileage.month.in_(quarter_months)
    ).scalar() or 0

    duty_counts: dict[str, int] = defaultdict(int)
    for clock in clocks:
        duty_counts[clock.get("current_status") or "off_duty"] += 1

    def label(truck_id):
        return (trucks.get(truck_id) or {}).get("label")

    alerts: list[dict[str, Any]] = []
    for clock in clocks:
        for violation in clock["violations"]:
            alerts.append({"category": "hos", "severity": "critical", "title": f"HOS violation · {clock['driver_name']}", "detail": violation, "truck_label": clock.get("truck_label"), "at": _iso(now)})
        for warning in clock["warnings"]:
            alerts.append({"category": "hos", "severity": "warning", "title": f"HOS clock running low · {clock['driver_name']}", "detail": warning, "truck_label": clock.get("truck_label"), "at": _iso(now)})
    for fault in open_faults:
        if fault.severity in {"critical", "warning"}:
            alerts.append({"category": "fault", "severity": fault.severity, "title": f"Engine fault {fault.code}", "detail": fault.description, "truck_label": label(fault.truck_id), "at": _iso(fault.observed_at)})
    for dvir in dvir_defects:
        defects = json.loads(dvir.defects or "[]")
        detail = ", ".join(f"{d.get('component')}: {d.get('note')}" for d in defects) or "Defect reported"
        alerts.append({"category": "dvir", "severity": "warning", "title": "Unresolved DVIR defect", "detail": detail, "truck_label": label(dvir.truck_id), "at": _iso(dvir.inspected_at)})
    for event in week_events:
        if event.severity == "high":
            alerts.append({"category": "safety", "severity": "warning", "title": f"{event.event_type.replace('_', ' ').title()} · {event.driver_name or 'Unknown driver'}", "detail": event.location_name, "truck_label": label(event.truck_id), "at": _iso(event.occurred_at)})
    for stat in stats:
        if stat.fuel_level_pct is not None and stat.fuel_level_pct < 20:
            alerts.append({"category": "fuel", "severity": "warning", "title": "Low fuel", "detail": f"{stat.fuel_level_pct:.0f}% remaining", "truck_label": label(stat.truck_id), "at": _iso(stat.recorded_at)})
        if stat.battery_voltage is not None and stat.battery_voltage < 12.2:
            alerts.append({"category": "battery", "severity": "warning", "title": "Low battery voltage", "detail": f"{stat.battery_voltage:.1f} V", "truck_label": label(stat.truck_id), "at": _iso(stat.recorded_at)})

    severity_rank = {"critical": 0, "warning": 1, "info": 2}
    alerts.sort(key=lambda a: a.get("at") or "", reverse=True)
    alerts.sort(key=lambda a: severity_rank.get(a["severity"], 3))

    last_sync = max((c.last_sync_at for c in connections if c.last_sync_at), default=None)
    primary = next((c for c in connections if c.carrier_name or c.usdot_number), None)
    return {
        "connected": bool(connections),
        "connections": [
            {
                "id": c.id,
                "provider": c.provider.value,
                "label": c.label,
                "status": c.status.value,
                "last_sync_at": _iso(c.last_sync_at),
                "vehicle_count": c.vehicle_count,
                "driver_count": c.driver_count,
                "carrier_name": c.carrier_name,
                "usdot_number": c.usdot_number,
                "last_error": c.last_error,
            }
            for c in connections
        ],
        "carrier_name": primary.carrier_name if primary else None,
        "usdot_number": primary.usdot_number if primary else None,
        "last_sync_at": _iso(last_sync),
        "drivers": len(clocks),
        "duty_counts": dict(duty_counts),
        "hos_violations": sum(len(c["violations"]) for c in clocks),
        "vehicles": len(stats),
        "moving": sum(1 for s in stats if (s.speed_mph or 0) > 0),
        "faults_open": len(open_faults),
        "faults_critical": sum(1 for f in open_faults if f.severity == "critical"),
        "dvir_defects": len(dvir_defects),
        "safety_events_7d": len(week_events),
        "safety_high_7d": sum(1 for e in week_events if e.severity == "high"),
        "ifta_miles_qtd": round(ifta_miles, 1),
        "alerts": alerts[:100],
    }


@router.get("/hos/clocks")
def hos_clocks(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return _clock_rows(db, current_user)


@router.get("/hos/logs")
def hos_logs(
    driver: str | None = Query(default=None, description="Provider driver id"),
    day: date | None = Query(default=None, description="UTC day to return (defaults to today)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    target = day or _utcnow().date()
    start = datetime.combine(target, datetime.min.time())
    end = start + timedelta(days=1)
    query = _scoped(db, EldHosLog, current_user).filter(EldHosLog.started_at < end)
    if driver:
        query = query.filter(EldHosLog.driver_external_id == driver)
    logs = query.order_by(EldHosLog.started_at).all()
    logs = [log for log in logs if (log.ended_at or _utcnow()) > start]
    trucks = _truck_labels(db, current_user)

    totals: dict[str, float] = defaultdict(float)
    now = _utcnow()
    for log in logs:
        seg_start = max(log.started_at, start)
        seg_end = min(log.ended_at or now, end, now)
        if seg_end > seg_start:
            totals[log.status] += (seg_end - seg_start).total_seconds() * 1000
    return {
        "day": target.isoformat(),
        "driver": driver,
        "totals_ms": {k: int(v) for k, v in totals.items()},
        "logs": [_serialize(log, truck_label=(trucks.get(log.truck_id) or {}).get("label")) for log in logs],
    }


@router.get("/vehicles")
def vehicle_health(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    trucks = _truck_labels(db, current_user)
    faults_by_truck: dict[int, list[EldFaultCode]] = defaultdict(list)
    for fault in _scoped(db, EldFaultCode, current_user).filter(EldFaultCode.status != "closed").all():
        faults_by_truck[fault.truck_id].append(fault)
    inspected_order = EldDvir.inspected_at.desc()
    inspected_order = inspected_order.nulls_first() if db.get_bind().dialect.name == "postgresql" else inspected_order.nulls_last()
    ranked_dvirs = _scoped(db, EldDvir, current_user).with_entities(
        EldDvir.id,
        func.row_number().over(
            partition_by=EldDvir.truck_id,
            order_by=(inspected_order, EldDvir.id.desc()),
        ).label("rank"),
    ).subquery()
    latest_dvir = {
        dvir.truck_id: dvir
        for dvir in _scoped(db, EldDvir, current_user).join(
            ranked_dvirs, ranked_dvirs.c.id == EldDvir.id
        ).filter(ranked_dvirs.c.rank == 1).all()
    }
    clocks_by_truck = {c.truck_id: c for c in _scoped(db, EldHosClock, current_user).all() if c.truck_id}

    rows = []
    for stat in _scoped(db, EldVehicleStat, current_user).all():
        truck = trucks.get(stat.truck_id) or {}
        faults = faults_by_truck.get(stat.truck_id, [])
        dvir = latest_dvir.get(stat.truck_id)
        clock = clocks_by_truck.get(stat.truck_id)
        critical = sum(1 for f in faults if f.severity == "critical")
        health = "critical" if critical or (dvir and dvir.status == "defects") else "attention" if faults else "good"
        rows.append(_serialize(
            stat,
            truck_label=truck.get("label"),
            make=truck.get("make"),
            model=truck.get("model"),
            year=truck.get("year"),
            vin=truck.get("vin"),
            open_faults=len(faults),
            critical_faults=critical,
            last_dvir_status=dvir.status if dvir else None,
            last_dvir_at=dvir.inspected_at if dvir else None,
            driver_name=clock.driver_name if clock else None,
            duty_status=clock.current_status if clock else None,
            health=health,
        ))
    rows.sort(key=lambda r: ({"critical": 0, "attention": 1, "good": 2}[r["health"]], r.get("truck_label") or ""))
    return rows


@router.get("/faults")
def fault_codes(
    status: str = Query(default="open", pattern="^(open|closed|all)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trucks = _truck_labels(db, current_user)
    query = _scoped(db, EldFaultCode, current_user)
    if status == "open":
        query = query.filter(EldFaultCode.status != "closed")
    elif status == "closed":
        query = query.filter(EldFaultCode.status == "closed")
    faults = query.order_by(EldFaultCode.observed_at.desc()).limit(500).all()
    return [_serialize(f, truck_label=(trucks.get(f.truck_id) or {}).get("label")) for f in faults]


@router.get("/dvirs")
def dvirs(
    days: int = Query(default=14, ge=1, le=90),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trucks = _truck_labels(db, current_user)
    rows = (
        _scoped(db, EldDvir, current_user)
        .filter(EldDvir.inspected_at >= _utcnow() - timedelta(days=days))
        .order_by(EldDvir.inspected_at.desc())
        .limit(500)
        .all()
    )
    return [
        _serialize(d, skip={"defects"}, defects=json.loads(d.defects or "[]"), truck_label=(trucks.get(d.truck_id) or {}).get("label"))
        for d in rows
    ]


@router.get("/safety")
def safety(
    days: int = Query(default=30, ge=1, le=90),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trucks = _truck_labels(db, current_user)
    since = _utcnow() - timedelta(days=days)
    events = (
        _scoped(db, EldSafetyEvent, current_user)
        .filter(EldSafetyEvent.occurred_at >= since)
        .order_by(EldSafetyEvent.occurred_at.desc())
        .all()
    )
    weights = {"low": 1, "medium": 3, "high": 6}
    drivers: dict[str, dict[str, Any]] = {}
    by_type: dict[str, int] = defaultdict(int)
    for event in events:
        by_type[event.event_type] += 1
        key = event.driver_name or "Unassigned"
        entry = drivers.setdefault(key, {"driver_name": key, "events": 0, "penalty": 0, "by_type": defaultdict(int)})
        entry["events"] += 1
        entry["penalty"] += weights.get(event.severity or "medium", 3)
        entry["by_type"][event.event_type] += 1
    for clock in _scoped(db, EldHosClock, current_user).all():
        if clock.driver_name and clock.driver_name not in drivers:
            drivers[clock.driver_name] = {"driver_name": clock.driver_name, "events": 0, "penalty": 0, "by_type": {}}
    scorecards = sorted(
        (
            {**d, "by_type": dict(d["by_type"]), "score": max(0, 100 - d["penalty"])}
            for d in drivers.values()
        ),
        key=lambda d: d["score"],
    )
    speeding = [e for e in events if e.event_type == "speeding" and e.max_speed_mph and e.speed_limit_mph]
    high_groups: dict[str, dict[str, Any]] = {}
    for event in events:
        if event.severity != "high":
            continue
        key = event.driver_name or "Unassigned"
        entry = high_groups.get(key)
        if entry is None:
            entry = {
                "driver_name": key,
                "count": 0,
                "by_type": defaultdict(int),
                "latest_type": event.event_type,
                "latest_at": _iso(event.occurred_at),
                "truck_label": (trucks.get(event.truck_id) or {}).get("label"),
                "location_name": event.location_name,
                "max_speed_mph": event.max_speed_mph,
                "speed_limit_mph": event.speed_limit_mph,
                "g_force": event.g_force,
            }
            high_groups[key] = entry
        entry["count"] += 1
        entry["by_type"][event.event_type] += 1
    high_risk = sorted(high_groups.values(), key=lambda row: row["count"], reverse=True)
    for row in high_risk:
        row["by_type"] = dict(row["by_type"])
    return {
        "days": days,
        "total": len(events),
        "by_type": dict(by_type),
        "by_severity": {s: sum(1 for e in events if e.severity == s) for s in ("high", "medium", "low")},
        "high_risk": high_risk,
        "avg_over_limit_mph": round(sum(e.max_speed_mph - e.speed_limit_mph for e in speeding) / len(speeding), 1) if speeding else None,
        "fleet_score": round(sum(d["score"] for d in scorecards) / len(scorecards)) if scorecards else None,
        "scorecards": scorecards,
        "events": [_serialize(e, truck_label=(trucks.get(e.truck_id) or {}).get("label")) for e in events[:300]],
    }


@router.get("/geofence-events")
def geofence_events(
    days: int = Query(default=7, ge=1, le=90),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trucks = _truck_labels(db, current_user)
    rows = (
        _scoped(db, EldGeofenceEvent, current_user)
        .filter(EldGeofenceEvent.occurred_at >= _utcnow() - timedelta(days=days))
        .order_by(EldGeofenceEvent.occurred_at.desc())
        .limit(300)
        .all()
    )
    return [_serialize(r, truck_label=(trucks.get(r.truck_id) or {}).get("label")) for r in rows]


def _current_quarter(now: datetime) -> str:
    return f"{now.year}-Q{(now.month - 1) // 3 + 1}"


def _quarter_months(quarter: str) -> list[str]:
    try:
        year_text, q_text = quarter.upper().split("-Q")
        year, q = int(year_text), int(q_text)
        if q not in (1, 2, 3, 4):
            raise ValueError
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Quarter must look like 2026-Q3") from exc
    return [f"{year}-{month:02d}" for month in range(q * 3 - 2, q * 3 + 1)]


@router.get("/ifta")
def ifta_mileage(
    quarter: str | None = Query(default=None, description="e.g. 2026-Q3"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = _utcnow()
    quarter = quarter or _current_quarter(now)
    months = _quarter_months(quarter)
    trucks = _truck_labels(db, current_user)
    rows = _scoped(db, EldIftaMileage, current_user).filter(EldIftaMileage.month.in_(months)).all()
    available_months = scope_filter(
        db.query(EldIftaMileage.month), EldIftaMileage, current_user
    ).distinct().all()

    available = sorted(
        {f"{month[:4]}-Q{(int(month[5:7]) - 1) // 3 + 1}" for (month,) in available_months if len(month) >= 7},
        reverse=True,
    )

    by_state: dict[str, float] = defaultdict(float)
    by_month: dict[str, float] = defaultdict(float)
    vehicles: dict[int | None, dict[str, Any]] = {}
    for row in rows:
        by_state[row.jurisdiction] += row.miles
        by_month[row.month] += row.miles
        entry = vehicles.setdefault(row.truck_id, {
            "truck_id": row.truck_id,
            "truck_label": (trucks.get(row.truck_id) or {}).get("label") or row.vehicle_external_id,
            "total_miles": 0.0,
            "by_jurisdiction": defaultdict(float),
        })
        entry["total_miles"] += row.miles
        entry["by_jurisdiction"][row.jurisdiction] += row.miles
    total = sum(by_state.values())

    q_start = date(int(months[0][:4]), int(months[0][5:7]), 1)
    q_end_month = int(months[-1][5:7])
    q_end = date(q_start.year + (1 if q_end_month == 12 else 0), 1 if q_end_month == 12 else q_end_month + 1, 1)
    fuel = (
        scope_filter(db.query(IFTARecord), IFTARecord, current_user)
        .filter(IFTARecord.period_start < q_end, IFTARecord.period_end >= q_start)
        .all()
    )
    gallons_by_state: dict[str, float] = defaultdict(float)
    rate_by_state: dict[str, float] = {}
    for record in fuel:
        gallons_by_state[record.jurisdiction.upper()] += record.gallons_purchased
        rate_by_state[record.jurisdiction.upper()] = record.tax_rate_per_gallon
    total_gallons = sum(gallons_by_state.values())
    fleet_mpg = round(total / total_gallons, 2) if total_gallons else None

    jurisdictions = []
    for state, miles in sorted(by_state.items(), key=lambda item: -item[1]):
        taxable = round(miles / fleet_mpg, 1) if fleet_mpg else None
        purchased = round(gallons_by_state.get(state, 0.0), 1)
        rate = rate_by_state.get(state)
        jurisdictions.append({
            "jurisdiction": state,
            "miles": round(miles, 1),
            "pct": round(miles / total * 100, 1) if total else 0,
            "taxable_gallons": taxable,
            "purchased_gallons": purchased if fleet_mpg else None,
            "tax_rate": rate,
            "net_tax": round((taxable - purchased) * rate, 2) if fleet_mpg and rate is not None and taxable is not None else None,
        })

    return {
        "quarter": quarter,
        "months": months,
        "available_quarters": available or [quarter],
        "total_miles": round(total, 1),
        "fleet_mpg": fleet_mpg,
        "total_gallons": round(total_gallons, 1) if total_gallons else None,
        "by_month": {m: round(by_month.get(m, 0.0), 1) for m in months},
        "jurisdictions": jurisdictions,
        "vehicles": sorted(
            (
                {**v, "total_miles": round(v["total_miles"], 1), "by_jurisdiction": {k: round(val, 1) for k, val in v["by_jurisdiction"].items()}}
                for v in vehicles.values()
            ),
            key=lambda v: -v["total_miles"],
        ),
    }


@router.post("/sync")
async def sync_all(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    connections = (
        _scoped(db, EldConnection, current_user)
        .filter(EldConnection.status != EldConnectionStatus.disconnected)
        .all()
    )
    if not connections:
        raise HTTPException(status_code=400, detail="No ELD provider connected yet. Connect one under ELD Integrations.")
    results = []
    for connection in connections:
        try:
            result = await sync_connection_data(db, connection, current_user)
            results.append({"connection_id": connection.id, "ok": True, "message": result.message, "warnings": result.warnings})
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            connection.status = EldConnectionStatus.error
            connection.last_error = str(exc)[:400]
            db.add(connection)
            db.commit()
            results.append({"connection_id": connection.id, "ok": False, "message": connection.last_error})
    return {"results": results}
