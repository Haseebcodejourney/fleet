"""Provider-agnostic container for one ELD sync.

Every adapter (Terminal, Samsara, Motive, sandbox) returns an EldBundle with
records already normalized to US units (miles, gallons, °F, mph) and UTC times.
Record dicts reference vehicles/drivers by provider id; ingestion maps them
to local trucks/drivers.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Awaitable

from app.services.eld_providers import ProviderVehicle

KM_TO_MI = 0.621371
L_TO_GAL = 0.264172


@dataclass
class EldBundle:
    vehicles: list[ProviderVehicle] = field(default_factory=list)
    hos_logs: list[dict[str, Any]] = field(default_factory=list)
    hos_clocks: list[dict[str, Any]] = field(default_factory=list)
    vehicle_stats: list[dict[str, Any]] = field(default_factory=list)
    faults: list[dict[str, Any]] = field(default_factory=list)
    dvirs: list[dict[str, Any]] = field(default_factory=list)
    safety_events: list[dict[str, Any]] = field(default_factory=list)
    ifta: list[dict[str, Any]] = field(default_factory=list)
    carrier_name: str | None = None
    usdot_number: str | None = None
    warnings: list[str] = field(default_factory=list)


async def collect(bundle: EldBundle, label: str, awaitable: Awaitable[Any]) -> Any:
    """Run one provider call; a failing section becomes a warning instead of failing the sync."""
    try:
        return await awaitable
    except Exception as exc:  # noqa: BLE001
        bundle.warnings.append(f"{label}: {str(exc)[:200]}")
        return None


def parse_dt(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        dt = value
    elif isinstance(value, (int, float)):
        seconds = value / 1000.0 if value > 1e11 else float(value)
        dt = datetime.fromtimestamp(seconds, tz=timezone.utc)
    else:
        text = str(value).strip().replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(text)
        except ValueError:
            return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def as_float(value: Any) -> float | None:
    try:
        return float(value) if value is not None and value != "" else None
    except (TypeError, ValueError):
        return None


def as_int(value: Any) -> int | None:
    try:
        return int(float(value)) if value is not None and value != "" else None
    except (TypeError, ValueError):
        return None


def km_to_mi(value: Any) -> float | None:
    number = as_float(value)
    return round(number * KM_TO_MI, 1) if number is not None else None


def kph_to_mph(value: Any) -> float | None:
    number = as_float(value)
    return round(number * KM_TO_MI, 1) if number is not None else None


def liters_to_gal(value: Any) -> float | None:
    number = as_float(value)
    return round(number * L_TO_GAL, 1) if number is not None else None


def c_to_f(value: Any) -> float | None:
    number = as_float(value)
    return round(number * 9 / 5 + 32, 1) if number is not None else None


def ref_id(value: Any) -> str | None:
    """Terminal / provider references are either an id string or an expanded object."""
    if isinstance(value, dict):
        raw = value.get("id")
        return str(raw) if raw is not None else None
    if value is None or value == "":
        return None
    return str(value)


def person_name(value: Any) -> str | None:
    if not isinstance(value, dict):
        return None
    if value.get("name"):
        return str(value["name"])
    first = value.get("firstName") or value.get("first_name") or ""
    last = value.get("lastName") or value.get("last_name") or ""
    full = f"{first} {last}".strip()
    return full or None


def normalize_hos_status(value: Any) -> str:
    text = str(value or "").strip().lower().replace("-", "_").replace(" ", "_")
    mapping = {
        "off": "off_duty",
        "offduty": "off_duty",
        "off_duty": "off_duty",
        "sb": "sleeper_bed",
        "sleeper": "sleeper_bed",
        "sleeperbed": "sleeper_bed",
        "sleeper_bed": "sleeper_bed",
        "sleeper_berth": "sleeper_bed",
        "sleeperberth": "sleeper_bed",
        "d": "driving",
        "driving": "driving",
        "on": "on_duty",
        "onduty": "on_duty",
        "on_duty": "on_duty",
        "yardmove": "yard_move",
        "yard_move": "yard_move",
        "ym": "yard_move",
        "personalconveyance": "personal_conveyance",
        "personal_conveyance": "personal_conveyance",
        "pc": "personal_conveyance",
        "waiting_time": "on_duty",
        "waitingtime": "on_duty",
    }
    return mapping.get(text, mapping.get(text.replace("_", ""), "off_duty"))


def normalize_safety_type(value: Any) -> str:
    text = str(value or "").strip().lower().replace("-", "_").replace(" ", "_")
    compact = text.replace("_", "")
    if "brak" in compact:
        return "harsh_brake"
    if "accel" in compact:
        return "harsh_acceleration"
    if "turn" in compact or "corner" in compact:
        return "harsh_turn"
    if "speed" in compact:
        return "speeding"
    if "crash" in compact or "collision" in compact:
        return "crash"
    if "rollingstop" in compact or "stopsign" in compact:
        return "rolling_stop"
    if "distract" in compact or "phone" in compact:
        return "distracted_driving"
    if "seatbelt" in compact:
        return "seatbelt"
    return text or "other"


def safety_severity(event_type: str, g_force: float | None, max_speed: float | None, limit: float | None) -> str:
    if event_type == "crash":
        return "high"
    if event_type == "speeding" and max_speed and limit:
        over = max_speed - limit
        return "high" if over >= 15 else "medium" if over >= 8 else "low"
    if g_force is not None:
        magnitude = abs(g_force)
        return "high" if magnitude >= 0.5 else "medium" if magnitude >= 0.35 else "low"
    return "medium"


CRITICAL_SPNS = {100, 110, 111, 190, 1569, 5246}
WARNING_SPNS = {168, 3251, 3216, 3226, 4364, 5394, 3719, 3364, 94, 157}


def fault_severity(spn: int | None, mil_on: bool | None, description: str | None) -> str:
    text = (description or "").lower()
    if spn in CRITICAL_SPNS or "derate" in text or "shutdown" in text or "oil pressure" in text:
        return "critical"
    if mil_on or spn in WARNING_SPNS:
        return "warning"
    return "info"
