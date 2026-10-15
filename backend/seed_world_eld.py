"""Continuously simulate ELD telematics for a truck fleet spread across every continent.

Nothing about the fleet is hardcoded: hubs come from the GeoNames city database
(geonamescache), drivers / plates / VINs / phones come from Faker using the locale
of each truck's home country, and every position, duty status, engine reading,
fault, DVIR, safety event and IFTA mile is produced by a running simulation.

Trucks haul loads between real cities in the same or neighbouring countries,
follow FMCSA property-carrying hours-of-service rules (11h drive, 14h shift,
30-min break after 8h, 70h cycle with 34h restart), stop for fuel, and report
through the same ingest pipeline as Samsara / Motive / Terminal connections.

Run from the backend/ folder:
    python seed_world_eld.py                    # seed 120 trucks, then stream every 10 s
    python seed_world_eld.py --trucks 250 --interval 5
    python seed_world_eld.py --once             # seed (or advance) a single tick and exit
    python seed_world_eld.py --reset            # remove simulator trucks, drivers and ELD rows
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import geonamescache  # noqa: E402
from faker import Faker  # noqa: E402
from faker.config import AVAILABLE_LOCALES  # noqa: E402

import app.models  # noqa: E402,F401
from app.core.crypto import encrypt_secret  # noqa: E402
from app.database import Base, SessionLocal, engine, ensure_sqlite_columns  # noqa: E402
from app.models.driver import Driver, LicenseClass  # noqa: E402
from app.models.eld_connection import EldConnection, EldConnectionStatus, EldProvider  # noqa: E402
from app.models.eld_data import EldGeofenceEvent, EldHosLog  # noqa: E402
from app.models.truck import Truck  # noqa: E402
from app.models.user import User  # noqa: E402
from app.services.eld_bundle import EldBundle, fault_severity, safety_severity  # noqa: E402
from app.services.eld_ingest import delete_connection_data, ingest_bundle, scope_filter  # noqa: E402
from app.services.eld_providers import ProviderVehicle  # noqa: E402
from app.services.eld_sandbox import DEFECT_LIBRARY, FAULT_LIBRARY  # noqa: E402

STATE_FILE = BACKEND_DIR / ".world_eld_sim.json"
SIM_AUTH_METHOD = "simulator"
SIM_EXTERNAL_PREFIX = "wsim-"
SIM_EMAIL_DOMAIN = "fleet-sim.example"
KM_TO_MI = 0.621371
L_TO_GAL = 0.264172
EARTH_KM = 6371.0088

DRIVE_LIMIT_S = 11 * 3600
SHIFT_LIMIT_S = 14 * 3600
BREAK_AFTER_S = 8 * 3600
CYCLE_LIMIT_S = 70 * 3600
DAILY_REST_S = 10 * 3600
RESTART_S = 34 * 3600
HISTORY_DAYS = 8

# Regional operating profile: typical cruise speed and posted truck limit (km/h).
REGION_PROFILE = {
    "NA": {"cruise": 100, "limit": 105},
    "SA": {"cruise": 76, "limit": 80},
    "EU": {"cruise": 82, "limit": 80},
    "AF": {"cruise": 66, "limit": 80},
    "AS": {"cruise": 72, "limit": 80},
    "OC": {"cruise": 95, "limit": 100},
    "AN": {"cruise": 12, "limit": 20},
}

# Heavy-truck models actually sold in each market (reference catalogue, not fleet data).
REGION_MODELS = {
    "NA": [("Freightliner", "Cascadia 126"), ("Kenworth", "T680"), ("Peterbilt", "579"), ("Volvo", "VNL 860"), ("International", "LT625"), ("Mack", "Anthem 64T")],
    "SA": [("Volvo", "FH 540"), ("Scania", "R 450"), ("Mercedes-Benz", "Actros 2651"), ("Volkswagen", "Constellation 25.420"), ("Iveco", "S-Way 480")],
    "EU": [("Volvo", "FH16 750"), ("Scania", "R 500"), ("Mercedes-Benz", "Actros L 1863"), ("MAN", "TGX 18.510"), ("DAF", "XG+ 530"), ("Iveco", "S-Way 490"), ("Renault", "T High 520")],
    "AF": [("Mercedes-Benz", "Actros 3345"), ("MAN", "TGS 33.480"), ("Scania", "G 460"), ("Tata", "Prima 4028.S"), ("FAW", "JH6 420"), ("UD Trucks", "Quester GWE 370")],
    "AS": [("Tata", "Prima 5530.S"), ("Ashok Leyland", "4220"), ("Sinotruk", "HOWO TX 440"), ("FAW", "Jiefang J7"), ("Isuzu", "Giga"), ("Hino", "700 Series"), ("Hyundai", "Xcient"), ("Dongfeng", "KX 520")],
    "OC": [("Kenworth", "T909"), ("Volvo", "FH16 700"), ("Mack", "Super-Liner"), ("Scania", "R 620"), ("Western Star", "4900FXC")],
    "AN": [("Caterpillar", "Challenger MT865"), ("Case IH", "Steiger Quadtrac 620")],
}

# GeoNames has no cities in Antarctica; these are the two ends of the South Pole Traverse,
# the only regular overland heavy-haul route on the continent.
ANTARCTIC_STATIONS = [
    {"name": "McMurdo Station", "cc": "AQ", "admin1": "", "lat": -77.8463, "lng": 166.6682, "pop": 1000},
    {"name": "Amundsen-Scott South Pole Station", "cc": "AQ", "admin1": "", "lat": -89.9978, "lng": 139.2729, "pop": 150},
]

SAFETY_TYPES = ["harsh_brake", "speeding", "harsh_acceleration", "harsh_turn", "rolling_stop"]
SAFETY_WEIGHTS = [34, 30, 14, 16, 6]


# ─── Geography ───────────────────────────────────────────────────────────────

def haversine_km(a_lat, a_lng, b_lat, b_lng) -> float:
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = p2 - p1, math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_KM * math.asin(min(1.0, math.sqrt(h)))


def slerp(a_lat, a_lng, b_lat, b_lng, f) -> tuple[float, float]:
    p1, l1, p2, l2 = map(math.radians, (a_lat, a_lng, b_lat, b_lng))
    d = 2 * math.asin(math.sqrt(math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2))
    if d < 1e-9:
        return a_lat, a_lng
    a = math.sin((1 - f) * d) / math.sin(d)
    b = math.sin(f * d) / math.sin(d)
    x = a * math.cos(p1) * math.cos(l1) + b * math.cos(p2) * math.cos(l2)
    y = a * math.cos(p1) * math.sin(l1) + b * math.cos(p2) * math.sin(l2)
    z = a * math.sin(p1) + b * math.sin(p2)
    return math.degrees(math.atan2(z, math.hypot(x, y))), math.degrees(math.atan2(y, x))


def bearing_deg(a_lat, a_lng, b_lat, b_lng) -> float:
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dl = math.radians(b_lng - a_lng)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def move(lat, lng, brg, km) -> tuple[float, float]:
    p1, l1, t = math.radians(lat), math.radians(lng), math.radians(brg)
    d = km / EARTH_KM
    p2 = math.asin(math.sin(p1) * math.cos(d) + math.cos(p1) * math.sin(d) * math.cos(t))
    l2 = l1 + math.atan2(math.sin(t) * math.sin(d) * math.cos(p1), math.cos(d) - math.sin(p1) * math.sin(p2))
    return math.degrees(p2), (math.degrees(l2) + 540) % 360 - 180


class World:
    """Real cities grouped for routing (hubs) and for reverse-geocoding (all towns)."""

    def __init__(self, min_hub_population: int):
        gc = geonamescache.GeonamesCache()
        self.countries = gc.get_countries()
        self.hubs_by_country: dict[str, list[dict]] = defaultdict(list)
        self.hubs_by_continent: dict[str, list[dict]] = defaultdict(list)
        self.towns_by_cell: dict[tuple[int, int], list[dict]] = defaultdict(list)

        for raw in gc.get_cities().values():
            country = self.countries.get(raw["countrycode"])
            if not country:
                continue
            city = {
                "name": raw["name"],
                "cc": raw["countrycode"],
                "admin1": raw.get("admin1code") or "",
                "lat": float(raw["latitude"]),
                "lng": float(raw["longitude"]),
                "pop": int(raw["population"] or 0),
                "continent": country["continentcode"],
            }
            if city["pop"] >= 40_000:
                self.towns_by_cell[self._cell(city["lat"], city["lng"])].append(city)
            if city["pop"] >= min_hub_population:
                self.hubs_by_country[city["cc"]].append(city)
                self.hubs_by_continent[city["continent"]].append(city)

        for station in ANTARCTIC_STATIONS:
            city = {**station, "continent": "AN"}
            self.hubs_by_country["AQ"].append(city)
            self.hubs_by_continent["AN"].append(city)
            self.towns_by_cell[self._cell(city["lat"], city["lng"])].append(city)

        self.locales_by_country: dict[str, list[str]] = defaultdict(list)
        self.locales_by_continent: dict[str, list[str]] = defaultdict(list)
        for locale in AVAILABLE_LOCALES:
            if "_" not in locale:
                continue
            cc = locale.split("_", 1)[1]
            self.locales_by_country[cc].append(locale)
            continent = (self.countries.get(cc) or {}).get("continentcode")
            if continent:
                self.locales_by_continent[continent].append(locale)

    @staticmethod
    def _cell(lat, lng) -> tuple[int, int]:
        return int(math.floor(lat / 2)), int(math.floor(lng / 2))

    def nearest_town(self, lat, lng) -> dict:
        cy, cx = self._cell(lat, lng)
        for radius in range(0, 8):
            candidates = [
                town
                for dy in range(-radius, radius + 1)
                for dx in range(-radius, radius + 1)
                if max(abs(dy), abs(dx)) == radius or radius == 0
                for town in self.towns_by_cell.get((cy + dy, cx + dx), [])
            ]
            if candidates:
                return min(candidates, key=lambda t: haversine_km(lat, lng, t["lat"], t["lng"]))
        return min((t for towns in self.towns_by_cell.values() for t in towns), key=lambda t: haversine_km(lat, lng, t["lat"], t["lng"]))

    def locale_for(self, cc: str, continent: str, rng: random.Random) -> str:
        options = self.locales_by_country.get(cc) or self.locales_by_continent.get(continent) or ["en_US"]
        return rng.choice(sorted(options))

    def pick_home(self, continent: str, rng: random.Random) -> dict:
        hubs = [h for h in self.hubs_by_continent[continent] if len(self.hubs_by_country[h["cc"]]) >= 2]
        hubs = hubs or self.hubs_by_continent[continent]
        return rng.choices(hubs, weights=[math.sqrt(max(h["pop"], 1)) for h in hubs])[0]

    def pick_destination(self, origin: dict, continent: str, rng: random.Random) -> dict:
        def within(hubs):
            return [
                h for h in hubs
                if h["continent"] == continent and h["name"] != origin["name"]
                and 60 <= haversine_km(origin["lat"], origin["lng"], h["lat"], h["lng"]) <= 1400
            ]

        candidates = within(self.hubs_by_country.get(origin["cc"], []))
        neighbours = [n for n in ((self.countries.get(origin["cc"]) or {}).get("neighbours") or "").split(",") if n]
        if neighbours and (not candidates or rng.random() < 0.25):
            for cc in neighbours:
                candidates += within(self.hubs_by_country.get(cc, []))
        if not candidates:
            candidates = [h for h in self.hubs_by_country.get(origin["cc"], []) if h["name"] != origin["name"]]
        if not candidates:
            others = [h for h in self.hubs_by_continent[continent] if h["name"] != origin["name"]]
            others.sort(key=lambda h: haversine_km(origin["lat"], origin["lng"], h["lat"], h["lng"]))
            candidates = others[:6] or [origin]
        return rng.choices(candidates, weights=[math.sqrt(max(h["pop"], 1)) for h in candidates])[0]


def jurisdiction(city: dict) -> str:
    return city["admin1"] if city["cc"] == "US" and city["admin1"] else city["cc"]


# ─── Simulation ──────────────────────────────────────────────────────────────

def iso(dt: datetime | None) -> str | None:
    return dt.isoformat() if dt else None


def parse(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def allocate_fleet(world: World, total: int) -> dict[str, int]:
    weights = {c: math.sqrt(len(world.hubs_by_continent[c])) for c in REGION_PROFILE if c != "AN" and world.hubs_by_continent[c]}
    antarctic = 2 if world.hubs_by_continent["AN"] and total >= 20 else 0
    remaining = max(0, total - antarctic)
    scale = sum(weights.values()) or 1
    floor = max(3, total // 20)
    counts = {c: max(floor, round(remaining * w / scale)) for c, w in weights.items()}
    while sum(counts.values()) > remaining and max(counts.values()) > floor:
        counts[max(counts, key=counts.get)] -= 1
    while sum(counts.values()) < remaining:
        counts[max(weights, key=weights.get)] += 1
    if antarctic:
        counts["AN"] = antarctic
    return counts


def new_truck(world: World, index: int, continent: str, rng: random.Random, start: datetime) -> dict:
    home = world.pick_home(continent, rng)
    locale = world.locale_for(home["cc"], continent, rng)
    fake = Faker(locale)
    fake.seed_instance(rng.randrange(1 << 30))
    fallback = Faker("en_US")
    fallback.seed_instance(rng.randrange(1 << 30))

    def gen(attr: str) -> str:
        try:
            return getattr(fake, attr)()
        except AttributeError:
            return getattr(fallback, attr)()

    make, model = rng.choice(REGION_MODELS[continent])
    ext = f"{SIM_EXTERNAL_PREFIX}{index + 1:04d}"
    first, last = gen("first_name"), gen("last_name")
    plate = gen("license_plate")
    truck = {
        "ext": ext,
        "continent": continent,
        "home_cc": home["cc"],
        "locale": locale,
        "plate": f"{plate} ({home['cc']})"[:60],
        "make": make,
        "model": model,
        "year": rng.randint(start.year - 9, start.year),
        "vin": gen("vin"),
        "driver": {
            "ext": f"{ext}-drv",
            "name": f"{first} {last}",
            "phone": gen("phone_number"),
            "license_state": home["admin1"] if home["cc"] == "US" else home["cc"],
            "db_id": None,
        },
        "tank_l": rng.choice([400, 500, 600, 700, 800]),
        "burn_l_100km": round(rng.uniform(28, 38), 1),
        "weak_battery": rng.random() < 0.06,
        "odometer_km": round(rng.uniform(40_000, 900_000), 1),
        "engine_hours": round(rng.uniform(2_000, 22_000), 1),
        "idle_hours": 0.0,
        "fuel_used_l": 0.0,
        "fuel_pct": round(rng.uniform(35, 98), 1),
        "def_pct": round(rng.uniform(40, 95), 1),
        "coolant_f": 90.0,
        "speed_kph": 0.0,
        "heading": 0.0,
        "status": "sleeper_bed",
        "status_since": iso(start),
        "activity": "rest",
        "activity_left_s": rng.uniform(0, DAILY_REST_S),
        "rest_s": 0.0,
        "shift_start": None,
        "drive_shift_s": 0.0,
        "since_break_s": 0.0,
        "cycle_s": rng.uniform(0, 40 * 3600),
        "leg": None,
        "segments": [],
        "faults": [],
        "ifta": {},
    }
    truck["rest_s"] = DAILY_REST_S - truck["activity_left_s"]
    start_leg(world, truck, home, rng, progress=rng.random())
    pos = position(truck)
    truck["segments"].append(segment_record("sleeper_bed", start, truck, pos))
    return truck


def start_leg(world: World, truck: dict, origin: dict, rng: random.Random, progress: float = 0.0) -> None:
    dest = world.pick_destination(origin, truck["continent"], rng)
    total = max(1.0, haversine_km(origin["lat"], origin["lng"], dest["lat"], dest["lng"]) * rng.uniform(1.12, 1.3))
    truck["leg"] = {
        "origin": origin,
        "dest": dest,
        "total_km": round(total, 1),
        "done_km": round(total * progress, 1),
        "bend": rng.uniform(-0.06, 0.06),
        "wiggle": rng.uniform(0.002, 0.008),
    }


def position(truck: dict, done_km: float | None = None) -> tuple[float, float]:
    leg = truck["leg"]
    o, d = leg["origin"], leg["dest"]
    f = min(1.0, max(0.0, (leg["done_km"] if done_km is None else done_km) / leg["total_km"]))
    lat, lng = slerp(o["lat"], o["lng"], d["lat"], d["lng"], f)
    straight = haversine_km(o["lat"], o["lng"], d["lat"], d["lng"])
    lateral = straight * (leg["bend"] * math.sin(math.pi * f) + leg["wiggle"] * math.sin(f * straight / 18))
    if abs(lateral) > 0.01:
        lat, lng = move(lat, lng, bearing_deg(lat, lng, d["lat"], d["lng"]) + 90, lateral)
    return round(max(-89.99, min(89.99, lat)), 5), round(lng, 5)


def segment_record(status: str, at: datetime, truck: dict, pos: tuple[float, float]) -> dict:
    return {
        "status": status,
        "start": iso(at),
        "end": None,
        "lat": pos[0],
        "lng": pos[1],
        "odometer_mi": round(truck["odometer_km"] * KM_TO_MI, 1),
        "engine_hours": round(truck["engine_hours"], 1),
    }


class Simulator:
    def __init__(self, world: World, state: dict, rng: random.Random):
        self.world = world
        self.state = state
        self.rng = rng
        self.outbox = state.setdefault("outbox", {"dvirs": [], "safety_events": []})
        self.ifta_dirty: set[str] = set(state.setdefault("ifta_dirty", []))
        self.counters = defaultdict(int)

    # duty status bookkeeping
    def set_status(self, truck: dict, status: str, at: datetime, activity: str, seconds: float) -> None:
        truck["activity"] = activity
        truck["activity_left_s"] = seconds
        if truck["status"] == status:
            return
        if truck["segments"]:
            truck["segments"][-1]["end"] = iso(at)
        truck["status"] = status
        truck["status_since"] = iso(at)
        truck["segments"].append(segment_record(status, at, truck, position(truck)))
        horizon = at - timedelta(days=HISTORY_DAYS + 1)
        truck["segments"] = [s for s in truck["segments"] if not s["end"] or parse(s["end"]) > horizon]

    def begin_driving(self, truck: dict, at: datetime) -> None:
        if truck["shift_start"] is None:
            truck["shift_start"] = iso(at)
        self.set_status(truck, "driving", at, "drive", 0)

    def step(self, truck: dict, at: datetime, dt: float) -> None:
        while dt > 0.5:
            if truck["status"] == "driving":
                used = self.drive(truck, at, dt)
            else:
                used = self.rest_or_work(truck, at, dt)
            used = max(used, 1.0)
            at += timedelta(seconds=used)
            dt -= used

    def drive(self, truck: dict, at: datetime, dt: float) -> float:
        rng = self.rng
        leg = truck["leg"]
        profile = REGION_PROFILE[truck["continent"]]
        near_city = leg["done_km"] < 15 or leg["total_km"] - leg["done_km"] < 15
        congested = near_city and rng.random() < 0.35
        speed = profile["cruise"] * (rng.uniform(0.25, 0.55) if congested else rng.uniform(0.86, 1.1))
        shift_elapsed = (at - parse(truck["shift_start"])).total_seconds() if truck["shift_start"] else 0
        left_km = leg["total_km"] - leg["done_km"]
        chunk = min(
            dt,
            max(1.0, BREAK_AFTER_S - truck["since_break_s"]),
            max(1.0, DRIVE_LIMIT_S - truck["drive_shift_s"]),
            max(1.0, SHIFT_LIMIT_S - shift_elapsed),
            max(1.0, CYCLE_LIMIT_S - truck["cycle_s"]),
            max(1.0, left_km / speed * 3600),
        )
        km = speed * chunk / 3600
        litres = km * truck["burn_l_100km"] / 100
        before = position(truck)
        leg["done_km"] = round(min(leg["total_km"], leg["done_km"] + km), 3)
        after = position(truck)

        truck["speed_kph"] = round(speed, 1)
        truck["heading"] = round(bearing_deg(*before, *after), 0) if before != after else truck["heading"]
        truck["odometer_km"] += km
        truck["engine_hours"] += chunk / 3600
        truck["fuel_used_l"] += litres
        truck["fuel_pct"] = max(2.0, truck["fuel_pct"] - litres / truck["tank_l"] * 100)
        truck["def_pct"] = max(3.0, truck["def_pct"] - litres * 0.03 / 60 * 100)
        truck["coolant_f"] = min(205.0, truck["coolant_f"] + chunk / 60)
        truck["drive_shift_s"] += chunk
        truck["since_break_s"] += chunk
        truck["cycle_s"] += chunk
        truck["rest_s"] = 0.0

        f = leg["done_km"] / leg["total_km"]
        region = leg["origin"] if f < 0.5 else leg["dest"]
        month = at.strftime("%Y-%m")
        key = f"{truck['ext']}:{jurisdiction(region)}:{month}"
        truck["ifta"][key] = round(truck["ifta"].get(key, 0.0) + km * KM_TO_MI, 2)
        self.ifta_dirty.add(key)

        self.maybe_safety_event(truck, at, chunk, speed, profile["limit"])
        self.maybe_fault(truck, at, chunk)

        end = at + timedelta(seconds=chunk)
        shift_elapsed += chunk
        if leg["done_km"] >= leg["total_km"] - 0.01:
            self.set_status(truck, "on_duty", end, "unload", rng.uniform(35, 110) * 60)
        elif truck["cycle_s"] >= CYCLE_LIMIT_S:
            self.add_dvir(truck, end, "post_trip")
            self.set_status(truck, "off_duty", end, "restart", RESTART_S)
        elif truck["drive_shift_s"] >= DRIVE_LIMIT_S or shift_elapsed >= SHIFT_LIMIT_S:
            self.add_dvir(truck, end, "post_trip")
            self.set_status(truck, "sleeper_bed", end, "rest", DAILY_REST_S + rng.uniform(0, 90) * 60)
        elif truck["since_break_s"] >= BREAK_AFTER_S:
            self.set_status(truck, "off_duty", end, "break", rng.uniform(30, 50) * 60)
        elif truck["fuel_pct"] < 15:
            self.set_status(truck, "on_duty", end, "fuel", rng.uniform(18, 35) * 60)
        return chunk

    def rest_or_work(self, truck: dict, at: datetime, dt: float) -> float:
        rng = self.rng
        chunk = min(dt, max(1.0, truck["activity_left_s"]))
        truck["speed_kph"] = 0.0
        truck["activity_left_s"] -= chunk
        if truck["status"] == "on_duty":
            truck["cycle_s"] += chunk
            truck["engine_hours"] += chunk / 3600 * 0.5
            truck["idle_hours"] += chunk / 3600 * 0.5
            truck["rest_s"] = 0.0
        else:
            truck["rest_s"] += chunk
            truck["coolant_f"] = max(70.0, truck["coolant_f"] - chunk / 30)

        if truck["activity_left_s"] > 0.5:
            return chunk

        end = at + timedelta(seconds=chunk)
        activity = truck["activity"]
        if truck["rest_s"] >= RESTART_S:
            truck["cycle_s"] = 0.0
        if truck["rest_s"] >= DAILY_REST_S:
            truck["shift_start"] = None
            truck["drive_shift_s"] = 0.0
            truck["since_break_s"] = 0.0
        elif activity == "break":
            truck["since_break_s"] = 0.0

        if activity == "fuel":
            truck["fuel_pct"] = round(rng.uniform(92, 100), 1)
            if truck["def_pct"] < 35:
                truck["def_pct"] = round(rng.uniform(90, 100), 1)
            self.begin_driving(truck, end)
        elif activity == "unload":
            start_leg(self.world, truck, truck["leg"]["dest"], rng)
            self.begin_driving(truck, end)
        elif activity in {"rest", "restart"}:
            truck["shift_start"] = iso(end)
            self.add_dvir(truck, end, "pre_trip")
            self.set_status(truck, "on_duty", end, "pre_trip", rng.uniform(15, 30) * 60)
        else:
            self.begin_driving(truck, end)
        return chunk

    # events
    def maybe_safety_event(self, truck: dict, at: datetime, chunk: float, speed: float, limit: float) -> None:
        rng = self.rng
        if rng.random() >= 1 - math.exp(-0.12 * chunk / 3600):
            return
        occurred = at + timedelta(seconds=rng.uniform(0, chunk))
        event_type = rng.choices(SAFETY_TYPES, weights=SAFETY_WEIGHTS)[0]
        limit_mph = round(limit * KM_TO_MI) if event_type == "speeding" else None
        max_speed = round(limit_mph + rng.uniform(5, 20), 1) if limit_mph else round(speed * KM_TO_MI * rng.uniform(0.6, 1.0), 1)
        g_force = None if event_type in {"speeding", "rolling_stop"} else round(rng.uniform(0.28, 0.65), 2)
        lat, lng = position(truck)
        self.outbox["safety_events"].append({
            "external_id": f"{truck['ext']}:evt:{occurred.isoformat()}",
            "vehicle_external_id": truck["ext"],
            "driver_external_id": truck["driver"]["ext"],
            "driver_name": truck["driver"]["name"],
            "event_type": event_type,
            "severity": safety_severity(event_type, g_force, max_speed, limit_mph),
            "max_speed_mph": max_speed,
            "speed_limit_mph": limit_mph,
            "g_force": g_force,
            "latitude": lat,
            "longitude": lng,
            "location_name": None,
            "occurred_at": iso(occurred),
            "duration_s": round(rng.uniform(3, 45), 1) if event_type == "speeding" else round(rng.uniform(0.8, 3), 1),
        })
        self.counters["safety"] += 1

    def maybe_fault(self, truck: dict, at: datetime, chunk: float) -> None:
        rng = self.rng
        for fault in truck["faults"]:
            if fault["status"] == "open" and rng.random() < 1 - math.exp(-chunk / (48 * 3600)):
                fault["status"] = "closed"
        horizon = at - timedelta(days=3)
        truck["faults"] = [f for f in truck["faults"] if f["status"] == "open" or parse(f["observed_at"]) > horizon]

        rate = 0.006 * (3 if truck["weak_battery"] else 1)
        if rng.random() >= 1 - math.exp(-rate * chunk / 3600):
            return
        spn, fmi, description, mil = FAULT_LIBRARY[2] if truck["weak_battery"] and rng.random() < 0.6 else rng.choice(FAULT_LIBRARY)
        if any(f["spn"] == spn and f["status"] == "open" for f in truck["faults"]):
            return
        observed = at + timedelta(seconds=rng.uniform(0, chunk))
        truck["faults"].append({
            "external_id": f"{truck['ext']}:{spn}:{fmi}:{observed.isoformat()}",
            "spn": spn,
            "fmi": fmi,
            "description": description,
            "mil": mil,
            "status": "open",
            "observed_at": iso(observed),
        })
        self.counters["faults"] += 1

    def add_dvir(self, truck: dict, at: datetime, inspection_type: str) -> None:
        rng = self.rng
        defects, status, mechanic = [], "safe", None
        if rng.random() < 0.16:
            component, note = rng.choice(DEFECT_LIBRARY)
            corrected = rng.random() < 0.55
            defects.append({"component": component, "note": note, "resolved": corrected})
            status = "corrected" if corrected else "defects"
            mechanic = at + timedelta(minutes=rng.randint(40, 180)) if corrected else None
        lat, lng = position(truck)
        town = self.world.nearest_town(lat, lng)
        self.outbox["dvirs"].append({
            "external_id": f"{truck['ext']}:{inspection_type}:{at.isoformat()}",
            "vehicle_external_id": truck["ext"],
            "driver_name": truck["driver"]["name"],
            "inspection_type": inspection_type,
            "status": status,
            "defects": json.dumps(defects) if defects else None,
            "odometer_mi": round(truck["odometer_km"] * KM_TO_MI, 1),
            "location_name": f"{town['name']}, {town['cc']}",
            "inspected_at": iso(at),
            "mechanic_signed_at": iso(mechanic),
        })

    # bundle for ingest
    def build_bundle(self, now: datetime, full: bool) -> EldBundle:
        last_emit = parse(self.state.get("last_emit_at"))
        bundle = EldBundle(carrier_name=self.state.get("carrier_name"), usdot_number=self.state.get("usdot_number"))
        for truck in self.state["trucks"]:
            lat, lng = position(truck)
            town = self.world.nearest_town(lat, lng)
            place = f"near {town['name']}, {town['cc']}"
            driver = truck["driver"]
            status = truck["status"]
            running = status in {"driving", "on_duty"}
            rng = self.rng

            bundle.vehicles.append(ProviderVehicle(
                external_id=truck["ext"],
                license_plate=truck["plate"],
                make=truck["make"],
                model=truck["model"],
                year=truck["year"],
                vin=truck["vin"],
                latitude=lat,
                longitude=lng,
                odometer_km=round(truck["odometer_km"], 1),
            ))

            battery = (11.9 if truck["weak_battery"] else 13.9) if running else (11.7 if truck["weak_battery"] else 12.6)
            bundle.vehicle_stats.append({
                "external_id": truck["ext"],
                "vehicle_external_id": truck["ext"],
                "recorded_at": now,
                "odometer_mi": round(truck["odometer_km"] * KM_TO_MI, 1),
                "engine_hours": round(truck["engine_hours"], 1),
                "engine_state": "on" if status == "driving" else "idle" if status == "on_duty" else "off",
                "fuel_level_pct": round(truck["fuel_pct"], 1),
                "fuel_used_gal": round(truck["fuel_used_l"] * L_TO_GAL, 1),
                "idle_hours": round(truck["idle_hours"], 1),
                "mpg": round(235.215 / truck["burn_l_100km"], 1),
                "def_level_pct": round(truck["def_pct"], 1),
                "battery_voltage": round(battery + rng.uniform(-0.15, 0.15), 2),
                "coolant_temp_f": round(truck["coolant_f"] + (rng.uniform(-3, 3) if running else 0), 1),
                "oil_pressure_psi": round(rng.uniform(36, 54), 1) if running else 0.0,
                "engine_rpm": round(rng.uniform(1150, 1550)) if status == "driving" else 650 if running else 0,
                "speed_mph": round(truck["speed_kph"] * KM_TO_MI, 1),
                "heading": truck["heading"],
                "latitude": lat,
                "longitude": lng,
                "location_name": place,
            })

            shift_elapsed = (now - parse(truck["shift_start"])).total_seconds() if truck["shift_start"] else 0
            bundle.hos_clocks.append({
                "external_id": driver["ext"],
                "driver_name": driver["name"],
                "vehicle_external_id": truck["ext"],
                "current_status": status,
                "status_started_at": parse(truck["status_since"]),
                "cycle_rule": "USA 70 hour / 8 day",
                "drive_remaining_ms": int(max(0, DRIVE_LIMIT_S - truck["drive_shift_s"]) * 1000),
                "shift_remaining_ms": int(max(0, SHIFT_LIMIT_S - shift_elapsed) * 1000),
                "cycle_remaining_ms": int(max(0, CYCLE_LIMIT_S - truck["cycle_s"]) * 1000),
                "break_remaining_ms": int(max(0, BREAK_AFTER_S - truck["since_break_s"]) * 1000),
            })

            for seg in truck["segments"]:
                ended = parse(seg["end"])
                if not full and ended and last_emit and ended < last_emit:
                    continue
                seg_town = self.world.nearest_town(seg["lat"], seg["lng"])
                bundle.hos_logs.append({
                    "external_id": f"{driver['ext']}:{seg['start']}",
                    "driver_external_id": driver["ext"],
                    "driver_name": driver["name"],
                    "vehicle_external_id": truck["ext"],
                    "status": seg["status"],
                    "started_at": parse(seg["start"]),
                    "ended_at": ended,
                    "latitude": seg["lat"],
                    "longitude": seg["lng"],
                    "location_name": f"near {seg_town['name']}, {seg_town['cc']}",
                    "odometer_mi": seg["odometer_mi"],
                    "engine_hours": seg["engine_hours"],
                    "origin": "auto" if seg["status"] == "driving" else "driver",
                    "remarks": None,
                })

            for fault in truck["faults"]:
                bundle.faults.append({
                    "external_id": fault["external_id"],
                    "vehicle_external_id": truck["ext"],
                    "code": f"SPN {fault['spn']} FMI {fault['fmi']}",
                    "protocol": "j1939",
                    "spn": fault["spn"],
                    "fmi": fault["fmi"],
                    "description": fault["description"],
                    "severity": fault_severity(fault["spn"], fault["mil"], fault["description"]),
                    "status": fault["status"],
                    "mil_on": fault["mil"],
                    "observed_at": parse(fault["observed_at"]),
                })

            ifta_keys = truck["ifta"].keys() if full else [k for k in truck["ifta"] if k in self.ifta_dirty]
            for key in ifta_keys:
                _, jur, month = key.rsplit(":", 2)
                bundle.ifta.append({
                    "external_id": key,
                    "vehicle_external_id": truck["ext"],
                    "jurisdiction": jur,
                    "month": month,
                    "miles": round(truck["ifta"][key], 1),
                })

        for event in self.outbox["safety_events"]:
            town = self.world.nearest_town(event["latitude"], event["longitude"])
            bundle.safety_events.append({**event, "location_name": f"near {town['name']}, {town['cc']}", "occurred_at": parse(event["occurred_at"])})
        for dvir in self.outbox["dvirs"]:
            bundle.dvirs.append({**dvir, "inspected_at": parse(dvir["inspected_at"]), "mechanic_signed_at": parse(dvir["mechanic_signed_at"])})
        return bundle

    def mark_emitted(self, now: datetime) -> None:
        self.outbox["safety_events"].clear()
        self.outbox["dvirs"].clear()
        self.ifta_dirty.clear()
        self.state["last_emit_at"] = iso(now)

    def save(self) -> None:
        self.state["ifta_dirty"] = sorted(self.ifta_dirty)
        tmp = STATE_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.state), encoding="utf-8")
        tmp.replace(STATE_FILE)


# ─── Database plumbing ───────────────────────────────────────────────────────

def owner_fields(user: User) -> dict:
    return {"owner_user_id": None if user.company_id else user.id, "company_id": user.company_id}


def get_user(db, email: str) -> User:
    user = db.query(User).filter(User.email == email).first()
    if not user:
        sys.exit(f"No user with email {email}. Start the API once (it creates the demo user) or pass --email.")
    return user


def ensure_connection(db, user: User, state: dict) -> EldConnection:
    connection = db.get(EldConnection, state.get("connection_id")) if state.get("connection_id") else None
    if connection is None:
        connection = scope_filter(
            db.query(EldConnection).filter(EldConnection.auth_method == SIM_AUTH_METHOD), EldConnection, user
        ).first()
    if connection is None:
        now = utcnow()
        connection = EldConnection(
            **owner_fields(user),
            provider=EldProvider.other,
            label="Global ELD simulator",
            status=EldConnectionStatus.connected,
            credentials_encrypted=encrypt_secret(SIM_AUTH_METHOD),
            token_hint=SIM_AUTH_METHOD,
            auth_method=SIM_AUTH_METHOD,
            vehicle_count=0,
            connected_at=now,
            created_at=now,
            updated_at=now,
        )
        db.add(connection)
        db.commit()
        db.refresh(connection)
    elif connection.status == EldConnectionStatus.disconnected:
        connection.status = EldConnectionStatus.connected
        db.commit()
    state["connection_id"] = connection.id
    return connection


def ensure_drivers(db, user: User, state: dict, rng: random.Random) -> None:
    owner = owner_fields(user)
    today = date.today()
    for truck in state["trucks"]:
        info = truck["driver"]
        driver = db.get(Driver, info["db_id"]) if info.get("db_id") else None
        if driver is None:
            slug = "".join(ch for ch in info["name"].lower() if ch.isascii() and ch.isalnum())[:20] or "driver"
            driver = Driver(
                **owner,
                full_name=info["name"],
                email=f"{slug}.{truck['ext']}@{SIM_EMAIL_DOMAIN}",
                phone=info["phone"][:40],
                license_number=f"{truck['home_cc']}-{rng.randint(10**8, 10**9 - 1)}",
                license_class=LicenseClass.A if truck["continent"] == "NA" else LicenseClass.C,
                license_state=info["license_state"],
                license_issue_date=today - timedelta(days=rng.randint(400, 7000)),
                license_expiry=today + timedelta(days=rng.choice([rng.randint(-20, 30), rng.randint(31, 1500), rng.randint(31, 1500), rng.randint(31, 1500)])),
                date_of_birth=today - timedelta(days=rng.randint(23 * 365, 63 * 365)),
                notes=f"Simulated ELD driver based in {truck['home_cc']}",
                is_active=True,
            )
            db.add(driver)
            db.flush()
            info["db_id"] = driver.id
    db.commit()


def assign_trucks(db, user: User, state: dict) -> None:
    trucks = scope_filter(
        db.query(Truck).filter(Truck.external_vehicle_id.like(f"{SIM_EXTERNAL_PREFIX}%")), Truck, user
    ).all()
    by_ext = {t.external_vehicle_id: t for t in trucks}
    for truck in state["trucks"]:
        record = by_ext.get(truck["ext"])
        driver = db.get(Driver, truck["driver"]["db_id"]) if truck["driver"].get("db_id") else None
        if record and driver and driver.assigned_truck_id != record.id:
            driver.assigned_truck_id = record.id
        if record and record.height_m is None:
            record.height_m = 4.0 if truck["continent"] in {"EU", "AS", "AF", "SA"} else 4.1
            record.length_m = 16.5 if truck["continent"] == "EU" else 21.0
    db.commit()


def prune_history(db, connection: EldConnection, now: datetime) -> None:
    cutoff = now - timedelta(days=HISTORY_DAYS + 1)
    db.query(EldHosLog).filter(EldHosLog.connection_id == connection.id, EldHosLog.started_at < cutoff).delete(synchronize_session=False)
    db.commit()


def push(sim: Simulator, email: str, now: datetime, full: bool) -> str:
    with SessionLocal() as db:
        user = get_user(db, email)
        connection = ensure_connection(db, user, sim.state)
        if full:
            ensure_drivers(db, user, sim.state, sim.rng)
        result = ingest_bundle(db, connection, sim.build_bundle(now, full), user)
        if full:
            assign_trucks(db, user, sim.state)
        prune_history(db, connection, now)
    sim.mark_emitted(now)
    sim.save()
    return result.message


def reset(email: str) -> None:
    with SessionLocal() as db:
        user = get_user(db, email)
        connections = scope_filter(
            db.query(EldConnection).filter(EldConnection.auth_method == SIM_AUTH_METHOD), EldConnection, user
        ).all()
        for connection in connections:
            delete_connection_data(db, connection.id)
            db.delete(connection)
        drivers = scope_filter(db.query(Driver).filter(Driver.email.like(f"%@{SIM_EMAIL_DOMAIN}")), Driver, user).all()
        for driver in drivers:
            db.delete(driver)
        db.flush()
        trucks = scope_filter(db.query(Truck).filter(Truck.external_vehicle_id.like(f"{SIM_EXTERNAL_PREFIX}%")), Truck, user).all()
        truck_ids = [t.id for t in trucks]
        if truck_ids:
            db.query(EldGeofenceEvent).filter(EldGeofenceEvent.truck_id.in_(truck_ids)).delete(synchronize_session=False)
        for truck in trucks:
            db.delete(truck)
        db.commit()
    STATE_FILE.unlink(missing_ok=True)
    print(f"Removed {len(trucks)} simulated trucks, {len(drivers)} drivers and {len(connections)} simulator connection(s).")


# ─── CLI ─────────────────────────────────────────────────────────────────────

def bootstrap(world: World, args, rng: random.Random) -> Simulator:
    now = utcnow()
    start = now - timedelta(days=HISTORY_DAYS)
    counts = allocate_fleet(world, args.trucks)
    trucks, index = [], 0
    for continent, count in counts.items():
        for _ in range(count):
            trucks.append(new_truck(world, index, continent, rng, start))
            index += 1
    carrier = Faker("en_US")
    carrier.seed_instance(rng.randrange(1 << 30))
    state = {
        "version": 1,
        "sim_now": iso(start),
        "trucks": trucks,
        "carrier_name": f"{carrier.last_name()} Global Logistics",
        "usdot_number": str(rng.randint(1_000_000, 3_999_999)),
    }
    print("Fleet by continent: " + ", ".join(f"{c} {n}" for c, n in counts.items()))
    return Simulator(world, state, rng)


def advance(sim: Simulator, target: datetime, max_step_s: float) -> None:
    current = parse(sim.state["sim_now"])
    horizon = target - timedelta(days=HISTORY_DAYS)
    if current < horizon:
        current = horizon
    while current < target:
        dt = min(max_step_s, (target - current).total_seconds())
        for truck in sim.state["trucks"]:
            sim.step(truck, current, dt)
        current += timedelta(seconds=dt)
    sim.state["sim_now"] = iso(target)


def summary(sim: Simulator) -> str:
    statuses = defaultdict(int)
    for truck in sim.state["trucks"]:
        statuses[truck["status"]] += 1
    parts = ", ".join(f"{k.replace('_', ' ')} {v}" for k, v in sorted(statuses.items()))
    extra = f" · +{sim.counters['safety']} safety events, +{sim.counters['faults']} faults" if sim.counters else ""
    sim.counters.clear()
    return f"{len(sim.state['trucks'])} trucks ({parts}){extra}"


def main() -> None:
    parser = argparse.ArgumentParser(description="Stream simulated worldwide ELD data into AtondaFleet.")
    parser.add_argument("--email", default="demo@truckappdemo.com", help="Account that owns the simulated fleet")
    parser.add_argument("--trucks", type=int, default=120, help="Fleet size when seeding (default 120)")
    parser.add_argument("--interval", type=float, default=10.0, help="Seconds between live updates (default 10)")
    parser.add_argument("--min-population", type=int, default=150_000, help="Smallest city used as a freight hub")
    parser.add_argument("--seed", type=int, default=None, help="Random seed for a reproducible fleet")
    parser.add_argument("--once", action="store_true", help="Run a single update and exit")
    parser.add_argument("--reset", action="store_true", help="Delete the simulated fleet and exit")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()

    if args.reset:
        reset(args.email)
        return

    rng = random.Random(args.seed)
    print("Loading world cities…")
    world = World(args.min_population)

    if STATE_FILE.exists():
        sim = Simulator(world, json.loads(STATE_FILE.read_text(encoding="utf-8")), rng)
        print(f"Resuming {len(sim.state['trucks'])} simulated trucks from {STATE_FILE.name}")
        full = False
    else:
        sim = bootstrap(world, args, rng)
        full = True

    now = utcnow()
    print(f"Simulating up to {now:%Y-%m-%d %H:%M:%S} UTC…")
    advance(sim, now, 300 if full else 60)
    print(push(sim, args.email, now, full))
    print(f"[{now:%H:%M:%S}] {summary(sim)}")
    if args.once:
        return

    print(f"Streaming live ELD data every {args.interval:g}s. Press Ctrl+C to stop (state is kept in {STATE_FILE.name}).")
    try:
        while True:
            time.sleep(args.interval)
            now = utcnow()
            advance(sim, now, 60)
            try:
                push(sim, args.email, now, False)
                print(f"[{now:%H:%M:%S}] {summary(sim)}")
            except Exception as exc:  # noqa: BLE001
                print(f"[{now:%H:%M:%S}] update failed, will retry: {exc}")
    except KeyboardInterrupt:
        sim.save()
        print("\nStopped. Run the script again to resume the same fleet.")


if __name__ == "__main__":
    main()
