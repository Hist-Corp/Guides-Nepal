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
from datetime import timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app import models  # noqa: F401  (register all models)
from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models.guide import Guide
from app.models.host_application import HostApplication
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User
from app.services.agency_availability_service import AgencyAvailabilityService
from app.core.time import today_local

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
    57: 21,    # Jojo
    156: 22,   # Mingma
    178: 23,   # Ang
    203: 27,   # Pasang
    287: 30,   # Pema
    420: 33,   # Araya
    445: 34,   # Lhakpa
    933: 37,   # Zarut
    1002: 39,  # Chef Sita
    1003: 40,  # Maya
    1005: 42,  # Bikash
}

# agency email -> experiences it staffs, as (public experience id, guide ids)
#
# Every catalog tour of every city has an agency, so the Agencies tab shows
# on every experience page. Only guides that the city availability seed opens
# for that tour are listed, so the agency also passes the date check.
ASSIGNMENTS = {
    "himalayan-trails@guides-nepal.com": [
        # Kathmandu catalog tours (1-10).
        (1, [1, 2]),
        (2, [1]),
        (3, [4]),
        (4, [2]),
        (5, [1]),
        (6, [2]),
        (7, [3]),
        (8, [3]),
        (9, [4]),
        (10, [2]),
        # Lalitpur catalog tours (201-202).
        (201, [420, 1002]),
        (202, [1002, 420]),
        (200016, [2]),
        # Bhaktapur catalog tours (601-606) and Bharatpur catalog tours
        # (701-706) use their own ids, and only the guides who live there.
        (601, [9001, 9002, 933]),
        (602, [9002, 9003, 933]),
        (603, [9003, 9004, 933]),
        (604, [9004, 9001, 933]),
        (605, [9001, 933]),
        (606, [9002, 9003]),
        (701, [9005, 9006, 9007]),
        (702, [9006, 9007, 9008]),
        (703, [9007, 9008, 9009]),
        (704, [9008, 9009, 9010]),
        (705, [9009, 9010, 9005]),
        (706, [9010, 9005, 9006]),
    ],
    "pokhara-mountain-guides@guides-nepal.com": [
        # Pokhara catalog tours (101-110), staffed by Pokhara guides only, so
        # the agency card never names another city on a Pokhara page.
        (101, [156, 178]),
        (102, [203, 287]),
        (103, [203, 287]),
        (104, [203, 287]),
        (105, [203, 287]),
        (106, [203, 287]),
        (107, [203, 287]),
        (108, [203, 287]),
        (109, [203, 287]),
        (110, [203, 287]),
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
    # Demo agencies sign in with a unified provider login, which needs an
    # approved host application on file.
    db.flush()
    application = (
        db.query(HostApplication)
        .filter(HostApplication.email == email)
        .order_by(HostApplication.id.desc())
        .first()
    )
    if application is None:
        db.add(
            HostApplication(
                host_name=f"{first} {last}".strip(),
                email=email,
                region=region,
                status="approved",
                user_id=agency.id,
                reviewed_by="seed",
            )
        )
    else:
        application.status = "approved"
        application.user_id = agency.id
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

        # Drop assignments these agencies no longer staff, so an old row cannot
        # make an agency appear on an experience it does not run, or offer a
        # guide who was replaced by one from the tour's own city.
        pruned_assignments = 0
        for email, experiences in ASSIGNMENTS.items():
            agency = agencies[email]
            keep = {
                (experience_id, catalog_id)
                for experience_id, guide_ids in experiences
                for catalog_id in guide_ids
            }
            for row in (
                db.query(HostExperienceGuide)
                .filter(HostExperienceGuide.host_id == agency.id)
                .all()
            ):
                if (row.experience_id, row.guide_id) not in keep:
                    db.delete(row)
                    pruned_assignments += 1

        db.commit()

        # Each agency opens its own dates for its own calendar. Guide dates do
        # not open agency dates, so seed them separately.
        from scripts.seed_city_availability import CITY_TOURS

        prices = {
            experience_id: price
            for tours in CITY_TOURS.values()
            for experience_id, (price, _guides) in tours.items()
        }
        today = today_local()
        open_dates = [(today + timedelta(days=i)).isoformat() for i in range(30)]
        availability = AgencyAvailabilityService(db)
        opened = 0
        for email, experiences in ASSIGNMENTS.items():
            agency = agencies[email]
            for experience_id, _guide_ids in experiences:
                result = availability.set_dates(
                    int(agency.id),
                    open_dates,
                    "available",
                    experience_id,
                    max_slots=4,
                    price_per_person=prices.get(experience_id, 45.0),
                )
                opened += result["changed"]
        print(
            f"Seeded {len(agencies)} agencies, "
            f"{created_ownership} guide ownership rows, "
            f"{created_assignments} experience assignments, "
            f"{pruned_assignments} removed, "
            f"{opened} agency date rows opened."
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
