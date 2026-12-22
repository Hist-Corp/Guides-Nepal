#!/usr/bin/env python3
"""Dev seed: create Traveller (traveler) + legacy Guide sample accounts.
Seeds 4 travellers and a handful of non-catalog sample guides. Catalog guide
accounts are owned by ``seed_frontend_guide_accounts.py`` and are skipped here
so this script cannot overwrite their names, passwords or approval records.
Idempotent — upserts by email, so it is safe to re-run.

Usage (from ``backend/``)::

    python seed_traveler_guide.py

Override passwords via environment variables::

    SEED_TRAVELER_PASSWORD=... SEED_GUIDE_PASSWORD=... python seed_traveler_guide.py

NOTE on spelling: the task says "Traveller" (British English) but the
codebase canonical role is ``traveler`` (American English, see
``app/core/roles.py`` -> ``TRAVELER = "traveler"``). This script seeds the
canonical ``traveler`` role, which is what the API / frontend expect.
"""

import os
import json
from pathlib import Path

from app.core.database import Base, engine, SessionLocal
from app.core.roles import GUIDE, TRAVELER
from app.core.security import (
    get_password_hash,
    validate_password_strength,
    verify_password,
)
from app import models  # noqa: F401  (register all models so create_all sees them)
from app.models.guide_application import GuideApplication
from app.models.user import User

# Default passwords meet the backend password policy (min 8, upper, number, special).
DEFAULT_TRAVELER_PASSWORD = "Traveler@2024"
DEFAULT_GUIDE_PASSWORD = "Guide@2024"


def _catalog_managed_guide_emails() -> set[str]:
    """Guide accounts owned by the frontend-catalog manifest.

    ``seed_frontend_guide_accounts.py`` is the authoritative seed for every
    guide travellers can see.  Skipping those emails here keeps this script's
    legacy sample accounts from overwriting the catalog names, passwords and
    approval records when the two seeds are run in either order.
    """
    manifest = Path(__file__).resolve().parent / "data" / "guide_accounts.json"
    if not manifest.is_file():
        return set()
    try:
        rows = json.loads(manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return set()
    return {
        str(row.get("email", "")).strip().lower()
        for row in rows
        if isinstance(row, dict) and row.get("email")
    }


def _password(env_key: str, default: str) -> str:
    return os.environ.get(env_key, default)


USERS = [
    # ---- Travelers (Guests) ----
    {
        "email": "traveler@guides-nepal.com",
        "firstName": "Test",
        "lastName": "Traveler",
        "role": TRAVELER,
        "password": _password("SEED_TRAVELER_PASSWORD", DEFAULT_TRAVELER_PASSWORD),
    },
    {
        "email": "traveler2@guides-nepal.com",
        "firstName": "Sita",
        "lastName": "Tamang",
        "role": TRAVELER,
        "password": _password("SEED_TRAVELER2_PASSWORD", "Traveler2@2024"),
    },
    {
        "email": "traveler3@guides-nepal.com",
        "firstName": "Ramesh",
        "lastName": "Gurung",
        "role": TRAVELER,
        "password": _password("SEED_TRAVELER3_PASSWORD", "Traveler3@2024"),
    },
    {
        "email": "traveler4@guides-nepal.com",
        "firstName": "Maya",
        "lastName": "Rai",
        "role": TRAVELER,
        "password": _password("SEED_TRAVELER4_PASSWORD", "Traveler4@2024"),
    },
    # ---- Guides (Guests) ----
    {
        "email": "anita@guides-nepal.com",
        "firstName": "Anita",
        "lastName": "Sherpa",
        "role": GUIDE,
        "password": _password("SEED_GUIDE1_PASSWORD", "Anita@2024"),
    },
    {
        "email": "kiran@guides-nepal.com",
        "firstName": "Kiran",
        "lastName": "Thapa",
        "role": GUIDE,
        "password": _password("SEED_GUIDE2_PASSWORD", "Kiran@2024"),
    },
    {
        "email": "sujal@guides-nepal.com",
        "firstName": "Sujal",
        "lastName": "Lama",
        "role": GUIDE,
        "password": _password("SEED_GUIDE3_PASSWORD", "Sujal@2024"),
    },
    {
        "email": "priya@guides-nepal.com",
        "firstName": "Priya",
        "lastName": "Sharma",
        "role": GUIDE,
        "password": _password("SEED_GUIDE4_PASSWORD", "Priya@2024"),
    },
    {
        "email": "naturist@guides-nepal.com",
        "firstName": "Naturist",
        "lastName": "NatureLover",
        "role": GUIDE,
        "password": _password("SEED_GUIDE5_PASSWORD", "Naturist@2024"),
    },
    {
        "email": "adventurer@guides-nepal.com",
        "firstName": "Adventurer",
        "lastName": "ThrillSeeker",
        "role": GUIDE,
        "password": _password("SEED_GUIDE6_PASSWORD", "Adventurer@2024"),
    },
    {
        "email": "safari@guides-nepal.com",
        "firstName": "Safari",
        "lastName": "WildlifeExpert",
        "role": GUIDE,
        "password": _password("SEED_GUIDE7_PASSWORD", "Safari@2024"),
    },
    {
        "email": "kathmandu@guides-nepal.com",
        "firstName": "Kathmandu",
        "lastName": "LocalExpert",
        "role": GUIDE,
        "password": _password("SEED_GUIDE8_PASSWORD", "Kathmandu@2024"),
    },
]


def _ensure_guide_application(db, user: User, seed: dict) -> None:
    """Back a seeded guide account with an approved application row.

    Guide login is gated on an approved ``guide_applications`` entry, so a seed
    that only writes the ``users`` row leaves the documented credentials unable
    to sign in ("Your guide account is not active yet").
    """
    existing = (
        db.query(GuideApplication)
        .filter(GuideApplication.email == user.email)
        .order_by(GuideApplication.id.desc())
        .first()
    )
    if existing is None:
        db.add(
            GuideApplication(
                full_name=f"{seed['firstName']} {seed['lastName']}".strip(),
                email=user.email,
                status="approved",
                user_id=user.id,
                reviewed_by="seed",
            )
        )
    else:
        existing.status = "approved"
        existing.user_id = user.id
    db.commit()


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    catalog_managed = _catalog_managed_guide_emails()
    try:
        for u in USERS:
            if u["role"] == GUIDE and u["email"].lower() in catalog_managed:
                print(
                    f"  [SKIP] {u['email']} - managed by "
                    "seed_frontend_guide_accounts.py"
                )
                continue
            valid, msg = validate_password_strength(u["password"])
            if not valid:
                print(f"  [SKIP] {u['email']} - weak password: {msg}")
                continue
            existing = db.query(User).filter(User.email == u["email"]).first()
            hashed = get_password_hash(u["password"])
            if existing:
                existing.role = u["role"]
                existing.hashed_password = hashed
                existing.is_active = True
                if not existing.firstName:
                    existing.firstName = u["firstName"]
                if not existing.lastName:
                    existing.lastName = u["lastName"]
                db.commit()
                db.refresh(existing)
                ok = verify_password(u["password"], str(existing.hashed_password))
                print(
                    f"  [UPDATED] {u['email']:30s} | role: {u['role']:10s} "
                    f"| password: {u['password']:15s} | verified: {ok}"
                )
            else:
                db.add(
                    User(
                        email=u["email"],
                        firstName=u["firstName"],
                        lastName=u["lastName"],
                        hashed_password=hashed,
                        role=u["role"],
                        is_active=True,
                    )
                )
                db.commit()
                created = db.query(User).filter(User.email == u["email"]).first()
                ok = verify_password(u["password"], str(created.hashed_password))
                print(
                    f"  [CREATED] {u['email']:30s} | role: {u['role']:10s} "
                    f"| password: {u['password']:15s} | verified: {ok}"
                )
            account = db.query(User).filter(User.email == u["email"]).first()
            if account is not None and u["role"] == GUIDE:
                _ensure_guide_application(db, account, u)
        print(f"Total users: {db.query(User).count()}")
        print("Done.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
