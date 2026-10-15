"""Provider adapters for established US ELD platforms.

Real API pulls run when the company saves valid credentials.
Responses are normalized so AtondaFleet can upsert trucks.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx

from app.models.eld_connection import EldProvider


@dataclass
class ProviderVehicle:
    external_id: str
    license_plate: str
    make: str | None = None
    model: str | None = None
    year: int | None = None
    vin: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    odometer_km: float | None = None


FULL_COVERAGE = ["GPS", "HOS logs", "HOS clocks", "Engine & odometer", "Fault codes", "Safety events", "IFTA miles"]

PROVIDER_CATALOG = [
    {
        "id": EldProvider.samsara,
        "name": "Samsara",
        "description": "Pull GPS, HOS clocks and logs, engine stats, fault codes, DVIRs, safety events, and IFTA miles from your Samsara organization.",
        "credential_label": "Samsara API token",
        "docs_url": "https://developers.samsara.com/docs/authentication",
        "supports_test": True,
        "data_coverage": [*FULL_COVERAGE, "DVIRs"],
    },
    {
        "id": EldProvider.motive,
        "name": "Motive (KeepTruckin)",
        "description": "Import Motive vehicles, available time, HOS logs, fault codes, inspection reports, driver performance events, and IFTA.",
        "credential_label": "Motive API key",
        "docs_url": "https://developer.gomotive.com/",
        "supports_test": True,
        "data_coverage": [*FULL_COVERAGE, "DVIRs"],
    },
    {
        "id": EldProvider.rockeld,
        "name": "RockELD",
        "description": "Connect Rock ELD through Terminal (recommended). Fleet managers authorize via OAuth-style Terminal Link; we pull vehicle locations (~every 120s), HOS, diagnostics, safety events, and IFTA.",
        "credential_label": "Connected via Terminal Link",
        "docs_url": "https://docs.withterminal.com/providers/tsp/rock-eld",
        "supports_test": True,
        "auth_method": "terminal",
        "terminal_provider_code": "rock-eld",
        "data_coverage": FULL_COVERAGE,
    },
    {
        "id": EldProvider.geotab,
        "name": "Geotab",
        "description": "Sync Geotab MyGeotab vehicles and telematics into your fleet portal.",
        "credential_label": "Geotab database + credentials",
        "docs_url": "https://developers.geotab.com/",
        "supports_test": True,
        "data_coverage": ["Vehicles", "GPS"],
    },
    {
        "id": EldProvider.other,
        "name": "Other ELD provider",
        "description": "Connect another FMCSA-registered ELD vendor using their API token and base URL.",
        "credential_label": "API token",
        "docs_url": None,
        "supports_test": False,
        "data_coverage": ["Vehicles", "GPS"],
    },
    {
        "id": EldProvider.sandbox,
        "name": "Sandbox ELD feed",
        "description": "Preview every ELD screen with an FMCSA-realistic test feed (HOS, diagnostics, DVIRs, safety, IFTA) before your provider keys are live. Disconnect anytime.",
        "credential_label": "No credentials required",
        "docs_url": None,
        "supports_test": True,
        "auth_method": "sandbox",
        "data_coverage": [*FULL_COVERAGE, "DVIRs"],
    },
]


async def test_provider_credentials(
    provider: EldProvider,
    api_token: str,
    *,
    account_id: str | None = None,
    api_base_url: str | None = None,
) -> tuple[bool, str]:
    try:
        vehicles = await fetch_provider_vehicles(
            provider,
            api_token,
            account_id=account_id,
            api_base_url=api_base_url,
            limit=1,
        )
        return True, f"Credentials accepted. Provider reachable ({len(vehicles)} sample vehicle(s))."
    except Exception as exc:  # noqa: BLE001 - surface provider message to admin UI
        return False, str(exc)[:400]


async def fetch_provider_vehicles(
    provider: EldProvider,
    api_token: str,
    *,
    account_id: str | None = None,
    api_base_url: str | None = None,
    limit: int = 200,
) -> list[ProviderVehicle]:
    if provider == EldProvider.samsara:
        return await _fetch_samsara(api_token, limit=limit)
    if provider == EldProvider.motive:
        return await _fetch_motive(api_token, limit=limit)
    if provider == EldProvider.rockeld:
        return await _fetch_rockeld(api_token, api_base_url=api_base_url, limit=limit)
    if provider == EldProvider.geotab:
        return await _fetch_geotab(api_token, account_id=account_id, api_base_url=api_base_url, limit=limit)
    if provider == EldProvider.other:
        return await _fetch_generic(api_token, api_base_url=api_base_url, limit=limit)
    raise ValueError(f"Unsupported provider: {provider}")


async def _fetch_samsara(api_token: str, *, limit: int) -> list[ProviderVehicle]:
    headers = {"Authorization": f"Bearer {api_token}"}
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(
            "https://api.samsara.com/fleet/vehicles",
            headers=headers,
            params={"limit": min(limit, 100)},
        )
        if response.status_code >= 400:
            raise ValueError(_provider_error("Samsara", response))
        payload = response.json()
        rows = payload.get("data") or payload.get("vehicles") or []
        vehicles: list[ProviderVehicle] = []
        for row in rows[:limit]:
            vehicles.append(
                ProviderVehicle(
                    external_id=str(row.get("id") or row.get("vehicleId") or ""),
                    license_plate=_plate(row),
                    make=_nested(row, "make") or row.get("make"),
                    model=_nested(row, "model") or row.get("model"),
                    year=_as_int(row.get("year")),
                    vin=row.get("vin") or _nested(row, "vin"),
                    latitude=_gps(row, "latitude"),
                    longitude=_gps(row, "longitude"),
                    odometer_km=_odometer_km(row),
                )
            )
        return [v for v in vehicles if v.external_id and v.license_plate]


async def _fetch_motive(api_token: str, *, limit: int) -> list[ProviderVehicle]:
    headers = {"Authorization": f"Bearer {api_token}", "Accept": "application/json"}
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(
            "https://api.gomotive.com/v1/vehicles",
            headers=headers,
            params={"per_page": min(limit, 100)},
        )
        if response.status_code >= 400:
            # Older Motive/KeepTruckin hosts
            response = await client.get(
                "https://api.keeptruckin.com/v1/vehicles",
                headers=headers,
                params={"per_page": min(limit, 100)},
            )
        if response.status_code >= 400:
            raise ValueError(_provider_error("Motive", response))
        payload = response.json()
        rows = payload.get("vehicles") or payload.get("data") or []
        vehicles: list[ProviderVehicle] = []
        for item in rows[:limit]:
            row = item.get("vehicle") if isinstance(item, dict) and "vehicle" in item else item
            if not isinstance(row, dict):
                continue
            vehicles.append(
                ProviderVehicle(
                    external_id=str(row.get("id") or row.get("number") or ""),
                    license_plate=_plate(row),
                    make=row.get("make"),
                    model=row.get("model"),
                    year=_as_int(row.get("year")),
                    vin=row.get("vin"),
                    latitude=_gps(row, "latitude"),
                    longitude=_gps(row, "longitude"),
                    odometer_km=_odometer_km(row),
                )
            )
        return [v for v in vehicles if v.external_id and v.license_plate]


async def _fetch_rockeld(api_token: str, *, api_base_url: str | None, limit: int) -> list[ProviderVehicle]:
    base = (api_base_url or "https://api.rockeld.com").rstrip("/")
    headers = {"Authorization": f"Bearer {api_token}", "Accept": "application/json"}
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(f"{base}/v1/vehicles", headers=headers)
        if response.status_code >= 400:
            response = await client.get(f"{base}/vehicles", headers=headers)
        if response.status_code >= 400:
            raise ValueError(_provider_error("RockELD", response))
        return _normalize_generic_list(response.json(), limit=limit)


async def _fetch_geotab(
    api_token: str,
    *,
    account_id: str | None,
    api_base_url: str | None,
    limit: int,
) -> list[ProviderVehicle]:
    """Geotab uses session auth; api_token may be 'user:password' and account_id the database."""
    if not account_id:
        raise ValueError("Geotab requires your database name in Account / Org ID.")
    base = (api_base_url or "https://my.geotab.com").rstrip("/")
    user, _, password = api_token.partition(":")
    if not user or not password:
        raise ValueError("Geotab credentials must be formatted as username:password")
    async with httpx.AsyncClient(timeout=25.0) as client:
        auth = await client.post(
            f"{base}/apiv1",
            json={
                "method": "Authenticate",
                "params": {
                    "database": account_id,
                    "userName": user,
                    "password": password,
                },
            },
        )
        if auth.status_code >= 400:
            raise ValueError(_provider_error("Geotab", auth))
        auth_payload = auth.json()
        credentials = (auth_payload.get("result") or {}).get("credentials")
        if not credentials:
            raise ValueError("Geotab authentication failed. Check database name and credentials.")
        devices = await client.post(
            f"{base}/apiv1",
            json={
                "method": "Get",
                "params": {
                    "typeName": "Device",
                    "credentials": credentials,
                    "resultsLimit": limit,
                },
            },
        )
        if devices.status_code >= 400:
            raise ValueError(_provider_error("Geotab", devices))
        rows = devices.json().get("result") or []
        vehicles: list[ProviderVehicle] = []
        for row in rows[:limit]:
            vehicles.append(
                ProviderVehicle(
                    external_id=str(row.get("id") or row.get("hardwareId") or ""),
                    license_plate=str(row.get("licensePlate") or row.get("name") or f"GT-{row.get('id')}"),
                    make=row.get("vehicleIdentificationNumber") and None,
                    model=None,
                    year=None,
                    vin=row.get("vehicleIdentificationNumber"),
                )
            )
        return [v for v in vehicles if v.external_id and v.license_plate]


async def _fetch_generic(api_token: str, *, api_base_url: str | None, limit: int) -> list[ProviderVehicle]:
    if not api_base_url:
        raise ValueError("Other ELD providers require an API base URL.")
    base = api_base_url.rstrip("/")
    headers = {"Authorization": f"Bearer {api_token}", "Accept": "application/json"}
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(f"{base}/vehicles", headers=headers)
        if response.status_code >= 400:
            response = await client.get(f"{base}/v1/vehicles", headers=headers)
        if response.status_code >= 400:
            raise ValueError(_provider_error("ELD provider", response))
        return _normalize_generic_list(response.json(), limit=limit)


def _normalize_generic_list(payload: Any, *, limit: int) -> list[ProviderVehicle]:
    if isinstance(payload, list):
        rows = payload
    elif isinstance(payload, dict):
        rows = payload.get("data") or payload.get("vehicles") or payload.get("results") or []
    else:
        rows = []
    vehicles: list[ProviderVehicle] = []
    for row in rows[:limit]:
        if not isinstance(row, dict):
            continue
        vehicles.append(
            ProviderVehicle(
                external_id=str(row.get("id") or row.get("vehicle_id") or row.get("external_id") or ""),
                license_plate=_plate(row),
                make=row.get("make"),
                model=row.get("model"),
                year=_as_int(row.get("year")),
                vin=row.get("vin"),
                latitude=_gps(row, "latitude"),
                longitude=_gps(row, "longitude"),
                odometer_km=_odometer_km(row),
            )
        )
    return [v for v in vehicles if v.external_id and v.license_plate]


def _provider_error(name: str, response: httpx.Response) -> str:
    detail = ""
    try:
        body = response.json()
        detail = str(body.get("message") or body.get("error") or body.get("detail") or body)[:240]
    except Exception:  # noqa: BLE001
        detail = (response.text or "")[:240]
    return f"{name} rejected the credentials (HTTP {response.status_code}). {detail}".strip()


def _plate(row: dict) -> str:
    return str(
        row.get("licensePlate")
        or row.get("license_plate")
        or row.get("plate")
        or row.get("name")
        or row.get("number")
        or ""
    ).strip()


def _nested(row: dict, key: str) -> Any:
    vehicle_info = row.get("vehicleInfo") or row.get("staticAssignedDriver") or {}
    if isinstance(vehicle_info, dict):
        return vehicle_info.get(key)
    return None


def _gps(row: dict, key: str) -> float | None:
    for container_key in ("gps", "location", "lastKnownLocation", "currentLocation"):
        container = row.get(container_key)
        if isinstance(container, dict) and container.get(key) is not None:
            try:
                return float(container[key])
            except (TypeError, ValueError):
                return None
    if row.get(key) is not None:
        try:
            return float(row[key])
        except (TypeError, ValueError):
            return None
    return None


def _odometer_km(row: dict) -> float | None:
    for key in ("odometerMeters", "odometer_meters", "odometerKm", "odometer_km", "odometer"):
        if row.get(key) is None:
            continue
        try:
            value = float(row[key])
        except (TypeError, ValueError):
            continue
        if key.lower().endswith("meters"):
            return value / 1000.0
        return value
    return None


def _as_int(value: Any) -> int | None:
    try:
        return int(value) if value is not None else None
    except (TypeError, ValueError):
        return None
