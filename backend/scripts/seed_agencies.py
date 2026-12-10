#!/usr/bin/env python3
"""Seed demo agencies (host accounts) and their experience assignments.

An agency appears in "Who you'll meet" only when it staffs the experience, i.e.
has ``host_experience_guides`` rows for it.  This script creates two demo agency
accounts, links the existing catalog guides to them (``host_guides`` ownership),
and assigns those guides to a small set of experiences so the Agencies tab can
be exercised end to end.

Idempotent — existing rows are updated, never duplicated.

Usage (from ``backend/``)::

    ./.venv/Scripts/python.exe scripts/seed_agencies.py
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app import models  # noqa: F401  (register all models)
from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models.guide import Guide
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User

AGENCY_PASSWORD = "Agency@2024"

# email, first name, last name, region, bio
AGENCIES = [
    (
        "himalayan-trails@guides-nepal.com",
        "Himalayan Trails",
        "Collective",
        "Bagmati",
        "A Kathmandu-based collective of licensed trekking and heritage guides.",
    ),
    (
        "pokhara-mountain-guides@guides-nepal.com",
        "Pokhara Mountain",
        "Guides",
        "Gandaki",
        "Lakeside agency running sunrise treks and Annapurna foothill walks.",
    ),
]

# catalog guide id -> guide login account id (existing seed accounts)
GUIDES = {
    1: 8,   # Apicha
    2: 17,  # Sujal
    3: 18,  # Priya
    4: 19,  # Rohan
    9001: 45,  # Krishna
    9002: 46,  # Radha
    9003: 47,  # Prakash
    9004: 48,  # Laxmi
    9005: 49,  # Ram
    9006: 50,  # Sita
    9007: 51,  # Bishnu
    9008: 52,  # Kumar
    9009: 53,  # Ramesh
    9010: 54,  # Pandit
}

# agency email -> experiences it staffs, as (public experience id, guide ids)
ASSIGNMENTS = {
    "himalayan-trails@guides-nepal.com": [
        (1, [1, 2]),
        (2, [1, 2]),
        (5, [2]),
        (200016, [2]),
        # Bhaktapur catalog tours (601-606) and Bharatpur catalog tours
        # (701-706). These ids are separate from the mock ids above so a tour
        # only shows the agency that actually staffs it.
        (601, [9001, 2]),
        (602, [9002, 3]),
        (603, [9003, 1]),
        (604, [9004, 1]),
        (605, [9001, 2]),
        (606, [9002, 3]),
        (701, [9005, 4]),
        (702, [9006, 3]),
        (703, [9007, 1]),
        (704, [9008, 4]),
        (705, [9009, 2]),
        (706, [9010, 1]),
    ],
    "pokhara-mountain-guides@guides-nepal.com": [
        (3, [3, 4]),
        (4, [3, 4]),
        (7, [4]),
        (11, [3]),
        (12, [3, 4]),
    ],
}


def _ensure_agency(db, email: str, first: str, last: str, region: str, bio: str) -> User:
    agency = db.query(User).filter(User.email == email).first()
    if agency is None:
        agency = User(
            email=email,
            firstName=first,
            lastName=last,
            hashed_password=get_password_hash(AGENCY_PASSWORD),
            role="host",
            region=region,
            bio=bio,
            is_active=True,
        )
        db.add(agency)
        db.flush()
    else:
        agency.role = "host"
        agency.is_active = True
        agency.region = region
        agency.bio = bio
    return agency


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        agencies = {
            email: _ensure_agency(db, email, first, last, region, bio)
            for email, first, last, region, bio in AGENCIES
        }
        db.flush()

        created_ownership = 0
        created_assignments = 0
        for email, experiences in ASSIGNMENTS.items():
            agency = agencies[email]
            for experience_id, guide_ids in experiences:
                for index, catalog_id in enumerate(guide_ids):
                    if catalog_id not in GUIDES:
                        continue
                    account_id = GUIDES[catalog_id]
                    if db.get(Guide, catalog_id) is None:
                        continue

                    ownership = (
                        db.query(HostGuide)
                        .filter(
                            HostGuide.host_id == agency.id,
                            HostGuide.guide_id == catalog_id,
                        )
                        .first()
                    )
                    if ownership is None:
                        db.add(
                            HostGuide(
                                host_id=agency.id,
                                guide_user_id=account_id,
                                guide_id=catalog_id,
                                full_name=db.get(Guide, catalog_id).name,
                                email=f"guide-{catalog_id}@guides-nepal.com",
                                status="active",
                            )
                        )
                        created_ownership += 1
                    else:
                        ownership.guide_user_id = account_id
                        ownership.status = "active"

                    assignment = (
                        db.query(HostExperienceGuide)
                        .filter(
                            HostExperienceGuide.host_id == agency.id,
                            HostExperienceGuide.experience_id == experience_id,
                            HostExperienceGuide.guide_id == catalog_id,
                        )
                        .first()
                    )
                    if assignment is None:
                        db.add(
                            HostExperienceGuide(
                                host_id=agency.id,
                                experience_id=experience_id,
                                guide_id=catalog_id,
                                is_primary=index == 0,
                            )
                        )
                        created_assignments += 1
                    else:
                        assignment.is_primary = index == 0
        db.commit()
        print(
            f"Seeded {len(agencies)} agencies, "
            f"{created_ownership} guide ownership rows, "
            f"{created_assignments} experience assignments."
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
