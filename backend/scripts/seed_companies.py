"""Seed six demo companies (owner login + 12 trucks each) and log all owners in concurrently.

Set FLEET_DEMO_PASSWORD, then run from backend/:
    python scripts/seed_companies.py [--base-url http://localhost:8000]
"""
import argparse
import os
import random
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))

import httpx  # noqa: E402

import app.models  # noqa: E402,F401
from app.core.security import hash_password  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.truck import Truck, TruckStatus  # noqa: E402
from app.models.user import AccountType, User, UserRole  # noqa: E402

PASSWORD = os.environ.get("FLEET_DEMO_PASSWORD")
TRUCKS_PER_COMPANY = 12
COMPANIES = [
    ("Atonda Logistics", "atonda", (41.88, -87.63)),
    ("Northstar Freight", "northstar", (39.74, -104.99)),
    ("Bluewater Haulers", "bluewater", (29.76, -95.37)),
    ("Summit Transport", "summit", (33.45, -112.07)),
    ("Ironridge Carriers", "ironridge", (40.71, -74.01)),
    ("Pacific Coast Trucking", "pacificcoast", (34.05, -118.24)),
]
MAKES = [("Freightliner", "Cascadia"), ("Kenworth", "T680"), ("Peterbilt", "579"), ("Volvo", "VNL 860"), ("Mack", "Anthem")]


def seed():
    rng = random.Random(42)
    db = SessionLocal()
    try:
        for name, slug, (lat, lon) in COMPANIES:
            email = f"owner@{slug}.demo"
            user = db.query(User).filter(User.email == email).first()
            if not user:
                user = User(
                    email=email,
                    full_name=f"{name} Owner",
                    hashed_password=hash_password(PASSWORD),
                    account_type=AccountType.company,
                    company_name=name,
                    role=UserRole.owner,
                    is_active=True,
                    email_verified=True,
                )
                db.add(user)
                db.flush()
            company = db.query(Company).filter(Company.name == name).first()
            if not company:
                company = Company(name=name, owner_user_id=user.id)
                db.add(company)
                db.flush()
            user.company_id = company.id
            user.hashed_password = hash_password(PASSWORD)
            user.is_active = True
            user.email_verified = True

            have = db.query(Truck).filter(Truck.company_id == company.id).count()
            for i in range(have, TRUCKS_PER_COMPANY):
                make, model = rng.choice(MAKES)
                db.add(Truck(
                    owner_user_id=user.id,
                    company_id=company.id,
                    license_plate=f"{slug[:4].upper()}-{i + 1:03d}",
                    make=make,
                    model=model,
                    year=rng.randint(2018, 2025),
                    capacity_tons=rng.choice([20.0, 22.5, 25.0]),
                    status=TruckStatus.available,
                    mileage_miles=rng.randint(10000, 400000),
                    latitude=lat + rng.uniform(-0.4, 0.4),
                    longitude=lon + rng.uniform(-0.4, 0.4),
                    vin=f"1FU{slug[:3].upper()}{rng.randint(10**10, 10**11 - 1)}"[:17],
                ))
        db.commit()
    finally:
        db.close()


def login(base_url, slug):
    r = httpx.post(f"{base_url}/auth/login", json={"email": f"owner@{slug}.demo", "password": PASSWORD}, timeout=30)
    token = r.json().get("access_token") if r.status_code == 200 else None
    count = None
    if token:
        t = httpx.get(f"{base_url}/trucks", headers={"Authorization": f"Bearer {token}"}, timeout=30, follow_redirects=True)
        count = len(t.json()) if t.status_code == 200 else f"HTTP {t.status_code}"
    return slug, r.status_code, count


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://localhost:8000")
    args = ap.parse_args()
    if not PASSWORD:
        ap.error("FLEET_DEMO_PASSWORD must be set")
    seed()
    with ThreadPoolExecutor(max_workers=len(COMPANIES)) as pool:
        for slug, status, count in pool.map(lambda c: login(args.base_url, c[1]), COMPANIES):
            print(f"owner@{slug}.demo  login={status}  trucks={count}")
    print("Password for all:", PASSWORD)
