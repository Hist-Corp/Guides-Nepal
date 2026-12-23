#!/usr/bin/env python3
"""Dev seed: open every city catalog tour on its guides' calendars.

The traveller pages list a guide in "Who you'll meet" only after the server
confirms the guide opened the chosen date for that experience.  The city
catalogs live in the frontend (`frontend/src/data/*RichData.ts`) and post
bookings with their own experience ids, so without matching availability rows
every city page says "No guide is open for that date yet".  This seed writes
those rows for the next month.

The catalogs must not share experience ids: availability is stored per
experience, so two tours with the same id would borrow each other's guides.
Kathmandu uses 1-10, Pokhara 101-110, Lalitpur 201-202, Bhaktapur 601-606 and
Bharatpur 701-706.

Each tour lists the guides that open it; the rest stay closed, so the filter
still hides a guide who did not open the date.

Idempotent: the rows go through `GuideAvailabilityService.set_dates`, which
converges on an already-open date instead of duplicating it.

Usage (from ``backend/``)::

    ./.venv/Scripts/python.exe scripts/seed_city_availability.py
"""

import os
import sys
from datetime import timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi import HTTPException

from app.core.database import SessionLocal
from app.core.time import today_local
from app.models.guide import Guide
from app.models.guide_availability import GuideAvailabilityDate
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.services.guide_availability_service import GuideAvailabilityService
from scripts.catalog_guides import CATALOG_GUIDES

# City -> {experience id: (price per person, catalog guide ids that open it)}.
CITY_TOURS = {
    "Kathmandu": {
        1: (45.0, [1, 2]),
        2: (35.0, [57, 1]),
        3: (40.0, [814, 4]),
        4: (50.0, [9011, 2]),
        5: (60.0, [9012, 1]),
        6: (80.0, [9013, 2]),
        7: (55.0, [9014, 3]),
        8: (30.0, [9015, 3]),
        9: (90.0, [9016, 4]),
        10: (65.0, [9017, 2]),
    },
    # The guides of every tour live in the tour's own city, so a guide card
    # never says another city.
    "Pokhara": {
        101: (45.0, [156, 178]),
        102: (55.0, [203, 287]),
        103: (786.0, [203, 287]),
        104: (1456.0, [203, 287]),
        105: (1250.0, [203, 287]),
        106: (445.0, [203, 287]),
        107: (690.0, [203, 287]),
        108: (520.0, [203, 287]),
        109: (585.0, [203, 287]),
        110: (610.0, [203, 287]),
    },
    "Lalitpur": {
        201: (45.0, [420, 1002]),
        202: (50.0, [1002, 420]),
    },
    "Bhaktapur": {
        601: (35.0, [9001, 9002, 933]),
        602: (30.0, [9002, 9003, 933]),
        603: (15.0, [9003, 9004, 933]),
        604: (40.0, [9004, 9001, 933]),
        605: (45.0, [9001, 933]),
        606: (50.0, [9002, 9003]),
    },
    "Bharatpur": {
        701: (45.0, [9005, 9006, 9007]),
        702: (25.0, [9006, 9007, 9008]),
        703: (20.0, [9007, 9008, 9009]),
        704: (15.0, [9008, 9009, 9010]),
        705: (35.0, [9009, 9010, 9005]),
        706: (30.0, [9010, 9005, 9006]),
    },
}

# Trek/Hike tours from the frontend trek catalog that need their own rows.
# Shivapuri (11) is led by Dorje and Tashi, the locals its page names.
TREK_TOURS = {
    "Shivapuri": {
        11: (29.0, [198, 267]),
    },
    "Nagarkot": {
        12: (99.0, [321, 156]),
    },
    # Routes 1-10 use their own ids (311-320) so they never share the
    # Kathmandu city tours' ids 1-10 or those tours' guides.
    "TrekRoutes": {
        311: (899.0, [445, 342, 321]),
        312: (549.0, [287, 342]),
        313: (749.0, [287, 156]),
        314: (349.0, [203, 321]),
        315: (649.0, [198, 342]),
        316: (499.0, [287, 203]),
        317: (45.0, [321, 287]),
        318: (39.0, [198, 203]),
        319: (629.0, [203, 198, 287]),
        320: (529.0, [267, 342]),
    },
}

DAYS = 30
SLOTS = 4


def _account_id(db, catalog_guide_id: int) -> int | None:
    """The login account a catalog guide's dates are stored on."""
    link = (
        db.query(HostGuide)
        .filter(
            HostGuide.guide_id == catalog_guide_id,
            HostGuide.status == "active",
        )
        .order_by(HostGuide.id)
        .first()
    )
    return int(link.guide_user_id) if link else None


def ensure_experience_guides(db, experience_id: int, guide_ids: list[int]) -> int:
    """Staff a frontend-only experience so its no-guide calendar can resolve."""
    added = 0
    for index, catalog_guide_id in enumerate(guide_ids):
        link = (
            db.query(HostGuide)
            .filter(
                HostGuide.guide_id == catalog_guide_id,
                HostGuide.status == "active",
            )
            .order_by(HostGuide.id)
            .first()
        )
        if link is None:
            continue
        exists = (
            db.query(HostExperienceGuide.id)
            .filter(
                HostExperienceGuide.experience_id == int(experience_id),
                HostExperienceGuide.guide_id == catalog_guide_id,
            )
            .first()
        )
        if exists:
            continue
        db.add(
            HostExperienceGuide(
                host_id=int(link.host_id),
                experience_id=int(experience_id),
                guide_id=catalog_guide_id,
                is_primary=index == 0,
            )
        )
        added += 1
    db.commit()
    return added


def ensure_catalog_guides(db) -> int:
    """Create the catalog guides the city pages need, and keep their cities.

    A fresh database knows none of these guides, so every city page would show
    no cards. Existing rows keep their profile and only get the catalog's city
    list back, because the agency card reads the first city of its first guide.
    """
    created = 0
    cities_fixed = 0
    for profile in CATALOG_GUIDES:
        guide = db.get(Guide, profile["id"])
        if guide is None:
            db.add(Guide(is_active=True, **profile))
            created += 1
            continue
        if list(guide.cities or []) != list(profile["cities"]):
            guide.cities = list(profile["cities"])
            cities_fixed += 1
    db.commit()
    print(f"{created} guides created, {cities_fixed} city lists fixed")
    return created + cities_fixed


def _opens_experience(experience_ids: str | None, experience_id: int) -> bool:
    """Whether a calendar row is open for this experience id."""
    if not experience_ids:
        return False
    tokens = [token.strip() for token in experience_ids.split(",") if token.strip()]
    return str(experience_id) in tokens


def close_stale_opens(
    db,
    service: GuideAvailabilityService,
    days: list[str],
    experience_id: int,
    keep: set[int],
) -> int:
    """Close this experience for guides who no longer staff it.

    Runs of the seed with different guides leave their old dates open, which
    would put the old guide back in "Who you'll meet". Closing it only for this
    experience keeps the guide's other dates untouched.
    """
    first, last = days[0], days[-1]
    stale: dict[int, list[str]] = {}
    for row in (
        db.query(GuideAvailabilityDate)
        .filter(
            GuideAvailabilityDate.date >= first,
            GuideAvailabilityDate.date <= last,
            GuideAvailabilityDate.experience_ids.isnot(None),
        )
        .all()
    ):
        if row.guide_user_id in keep:
            continue
        if not _opens_experience(row.experience_ids, experience_id):
            continue
        stale.setdefault(int(row.guide_user_id), []).append(row.date.isoformat())

    closed = 0
    for account_id, dates in stale.items():
        try:
            service.set_dates(
                account_id, dates, "unavailable", experience_id=experience_id
            )
            closed += len(dates)
        except HTTPException as exc:
            print(
                f"keep guide account {account_id} open for {experience_id}: {exc.detail}"
            )
    return closed


def seed_city_availability() -> None:
    db = SessionLocal()
    try:
        ensure_catalog_guides(db)

        first = today_local()
        dates = [(first + timedelta(days=offset)).isoformat() for offset in range(DAYS)]
        service = GuideAvailabilityService(db)
        opened = 0

        closed = 0
        for city, tours in {**CITY_TOURS, **TREK_TOURS}.items():
            for experience_id, (price, guide_ids) in tours.items():
                if city in TREK_TOURS:
                    ensure_experience_guides(db, experience_id, guide_ids)
                allowed = {
                    account
                    for account in (_account_id(db, guide_id) for guide_id in guide_ids)
                    if account is not None
                }
                closed += close_stale_opens(db, service, dates, experience_id, allowed)
                for catalog_guide_id in guide_ids:
                    account_id = _account_id(db, catalog_guide_id)
                    if account_id is None:
                        print(f"skip guide {catalog_guide_id}: no active account link")
                        continue
                    service.set_dates(
                        account_id,
                        dates,
                        "available",
                        experience_id=experience_id,
                        max_slots=SLOTS,
                        price_per_person=price,
                    )
                    opened += 1
                    print(
                        f"{city} experience {experience_id}: guide {catalog_guide_id} "
                        f"(account {account_id}) open {dates[0]}..{dates[-1]} ${price:.0f}"
                    )

        print(
            f"{opened} guide calendars opened for {len(dates)} days, {closed} stale opens closed"
        )
    except Exception as exc:
        db.rollback()
        print(f"Error seeding city availability: {exc}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_city_availability()
