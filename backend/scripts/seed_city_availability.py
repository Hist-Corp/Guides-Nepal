#!/usr/bin/env python3
"""Dev seed: open city, trek, live listing and host calendars for one month.

The traveller pages list a guide in "Who you'll meet" only after the server
confirms the guide opened the chosen date for that experience. The city and
trek catalogues live in the frontend (`frontend/src/data/*RichData.ts` and
`TrekHikingPage.tsx`), so this seed opens matching availability rows for their
experience ids.

City catalogue ids are grouped by the catalogue that owns them: Kathmandu
(1-10, 21-27, 104, 107, 110), Pokhara (101-103, 105-106, 108-109, 111-114),
Lalitpur (201-203), Bhaktapur (601-607) and Bharatpur (701-706). The trek
catalogue uses 11-12 and 311-320. Shared ids are listed separately in
`SHARED_TOURS`. Live guide listings use `200000 + listing id`, and host-created
experiences use `100000 + experience id`; those are opened from the database so
their owners, guides and prices stay current.

Each catalogue tour lists the guides that open it; the rest stay closed, so
the filter still hides a guide who did not open the date. Live listing and host
experiences open the accounts of their owner or assigned guides.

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

from app.api.v1.public import GUIDE_LISTING_ID_OFFSET, HOST_EXPERIENCE_ID_OFFSET
from app.core.database import SessionLocal
from app.core.time import today_local
from app.models.booking import HostExperience
from app.models.guide import Guide
from app.models.guide_availability import GuideAvailabilityDate
from app.models.guide_listing import GuideListing
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User
from app.services.agency_availability_service import AgencyAvailabilityService
from app.services.guide_availability_service import GuideAvailabilityService
from scripts.catalog_guides import CATALOG_GUIDES

# City -> {experience id: (price per person, catalog guide ids that open it)}.
# The entries match the frontend city catalogues.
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
        21: (28.0, [445, 1001]),
        22: (45.0, [1001, 1004, 445]),
        23: (40.0, [9013, 267, 210]),
        24: (38.0, [445, 4, 267]),
        25: (45.0, [156, 342, 9013]),
        26: (20.0, [9016, 814, 267]),
        27: (59.0, [267, 210, 156]),
        104: (1456.0, [203, 287]),
        107: (690.0, [203, 287]),
        110: (610.0, [203, 287]),
    },
    "Pokhara": {
        101: (45.0, [156, 178]),
        102: (55.0, [203, 287]),
        103: (786.0, [203, 287]),
        105: (1250.0, [203, 287]),
        106: (445.0, [203, 287]),
        108: (520.0, [203, 287]),
        109: (585.0, [203, 287]),
        111: (35.0, [178, 156, 287]),
        112: (32.0, [287, 178, 445]),
        113: (90.0, [178, 287]),
        114: (89.0, [203, 287, 267]),
    },
    "Lalitpur": {
        201: (45.0, [420, 1002]),
        202: (50.0, [1002, 420]),
        203: (30.0, [1001, 420, 1002]),
    },
    "Bhaktapur": {
        601: (35.0, [9001, 9002, 933]),
        602: (30.0, [9002, 9003, 933]),
        603: (15.0, [9003, 9004, 933]),
        604: (40.0, [9004, 9001, 933]),
        605: (45.0, [9001, 933]),
        606: (50.0, [9002, 9003]),
        607: (35.0, [9001, 9002, 267]),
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

# Legacy trek/hike catalogue entries. Keep these values in sync with
# `frontend/src/pages/TrekHikingPage.tsx`; `test_hike_availability.py` checks
# them. Shivapuri (11) is led by Dorje and Tashi, the locals its page names.
TREK_TOURS = {
    "Shivapuri": {
        11: (29.0, [198, 267]),
    },
    "Nagarkot": {
        12: (99.0, [321, 156]),
    },
    # Trek catalogue routes 1-10 use ids 311-320 so they do not share the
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

# City pages that reuse a trek id with their own guides and price. Kathmandu's
# nagarkot-dhulikhel-hike page uses id 11, which the legacy Shivapuri hike also
# uses. Keeping this separate leaves TREK_TOURS matching the trek catalogue, and
# the seed keeps both guide sets open for id 11.
SHARED_TOURS = {
    "Kathmandu": {
        11: (99.0, [1, 2]),
    },
}

# Today and the next 30 days, covering the one-month calendar window.
DAYS = 31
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
    """Staff an experience with its listed guides so its calendar can resolve."""
    added = 0
    has_primary = (
        db.query(HostExperienceGuide.id)
        .filter(
            HostExperienceGuide.experience_id == int(experience_id),
            HostExperienceGuide.is_primary.is_(True),
        )
        .first()
        is not None
    )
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
        is_primary = not has_primary and index == 0
        db.add(
            HostExperienceGuide(
                host_id=int(link.host_id),
                experience_id=int(experience_id),
                guide_id=catalog_guide_id,
                is_primary=is_primary,
            )
        )
        if is_primary:
            has_primary = True
        added += 1
    db.commit()
    return added


def _assigned_guide_ids(db, experience_id: int) -> list[int]:
    """Catalog guide ids assigned to an experience, without duplicates."""
    rows = (
        db.query(HostExperienceGuide.guide_id)
        .filter(HostExperienceGuide.experience_id == int(experience_id))
        .distinct()
        .all()
    )
    return sorted({int(guide_id) for (guide_id,) in rows if guide_id is not None})


def _open_live_experiences(
    db, service: GuideAvailabilityService, dates: list[str]
) -> int:
    """Open current live guide listings and host-owned experiences.

    Their public ids, prices, owners and assigned guides come from the database,
    so adding or editing a listing or host experience needs no seed edit.
    """
    opened = 0

    listings = (
        db.query(GuideListing)
        .filter(GuideListing.is_active.is_(True))
        .order_by(GuideListing.id)
        .all()
    )
    for listing in listings:
        experience_id = GUIDE_LISTING_ID_OFFSET + int(listing.id)
        account_ids: list[int] = []
        if listing.guide_user_id is not None:
            account_ids.append(int(listing.guide_user_id))
        for catalog_guide_id in _assigned_guide_ids(db, experience_id):
            account_id = _account_id(db, catalog_guide_id)
            if account_id is not None and account_id not in account_ids:
                account_ids.append(account_id)
        for account_id in account_ids:
            service.set_dates(
                account_id,
                dates,
                "available",
                experience_id=experience_id,
                max_slots=SLOTS,
                price_per_person=float(listing.price or 0.0),
            )
            opened += 1
            print(
                f"{listing.city} listing {experience_id} ({listing.title}): "
                f"account {account_id} open {dates[0]}..{dates[-1]} "
                f"${float(listing.price or 0.0):.0f}"
            )

    hosts = (
        db.query(HostExperience)
        .filter(HostExperience.is_active.is_(True))
        .order_by(HostExperience.id)
        .all()
    )
    for experience in hosts:
        experience_id = HOST_EXPERIENCE_ID_OFFSET + int(experience.id)
        account_ids: list[int] = []
        for catalog_guide_id in _assigned_guide_ids(db, int(experience.id)):
            account_id = _account_id(db, catalog_guide_id)
            if account_id is not None and account_id not in account_ids:
                account_ids.append(account_id)
        if not account_ids:
            print(f"skip host experience {experience_id}: no assigned guide account")
            continue
        for account_id in account_ids:
            service.set_dates(
                account_id,
                dates,
                "available",
                experience_id=experience_id,
                max_slots=SLOTS,
                price_per_person=float(experience.price or 0.0),
            )
            opened += 1
            print(
                f"{experience.city} host experience {experience_id} "
                f"({experience.title}): account {account_id} open "
                f"{dates[0]}..{dates[-1]} ${float(experience.price or 0.0):.0f}"
            )

    return opened


def _open_live_agency_experiences(db, dates: list[str]) -> int:
    """Open each staffing agency's own calendar for live host experiences.

    An agency booking checks the agency calendar, not the guides' calendars, so
    the agency rows have to be opened for the host experience to be bookable
    through an agency pick.
    """
    opened = 0
    availability = AgencyAvailabilityService(db)
    hosts = (
        db.query(HostExperience)
        .filter(HostExperience.is_active.is_(True))
        .order_by(HostExperience.id)
        .all()
    )
    for experience in hosts:
        experience_id = HOST_EXPERIENCE_ID_OFFSET + int(experience.id)
        host_ids = sorted(
            {
                int(host_id)
                for (host_id,) in db.query(HostExperienceGuide.host_id)
                .filter(HostExperienceGuide.experience_id == int(experience.id))
                .all()
                if host_id is not None
            }
        )
        for host_id in host_ids:
            agency = db.get(User, host_id)
            if agency is None or agency.role != "host" or not agency.is_active:
                continue
            availability.set_dates(
                host_id,
                dates,
                "available",
                experience_id=experience_id,
                max_slots=SLOTS,
                price_per_person=float(experience.price or 0.0),
            )
            opened += 1
            print(
                f"{experience.city} host experience {experience_id} "
                f"({experience.title}): agency {host_id} open "
                f"{dates[0]}..{dates[-1]} ${float(experience.price or 0.0):.0f}"
            )
    return opened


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

        entries = [
            (city, experience_id, price, guide_ids)
            for group in (CITY_TOURS, TREK_TOURS, SHARED_TOURS)
            for city, tours in group.items()
            for experience_id, (price, guide_ids) in tours.items()
        ]
        allowed_by_experience: dict[int, set[int]] = {}
        for _city, experience_id, _price, guide_ids in entries:
            allowed = allowed_by_experience.setdefault(experience_id, set())
            for guide_id in guide_ids:
                account_id = _account_id(db, guide_id)
                if account_id is not None:
                    allowed.add(account_id)

        closed = 0
        for experience_id, allowed in allowed_by_experience.items():
            closed += close_stale_opens(db, service, dates, experience_id, allowed)

        for city, experience_id, price, guide_ids in entries:
            ensure_experience_guides(db, experience_id, guide_ids)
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

        opened += _open_live_experiences(db, service, dates)
        opened += _open_live_agency_experiences(db, dates)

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
