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

from app.core.database import SessionLocal
from app.core.time import today_local
from app.models.host_guide import HostGuide
from app.services.guide_availability_service import GuideAvailabilityService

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
    "Pokhara": {
        101: (45.0, [2, 4]),
        102: (55.0, [4, 3]),
        103: (786.0, [4, 3]),
        104: (1456.0, [4, 3]),
        105: (1250.0, [4, 3]),
        106: (445.0, [4, 3]),
        107: (690.0, [4, 3]),
        108: (520.0, [4, 3]),
        109: (585.0, [4, 3]),
        110: (610.0, [4, 3]),
    },
    "Lalitpur": {
        201: (45.0, [2, 1]),
        202: (50.0, [1, 4]),
    },
    "Bhaktapur": {
        601: (35.0, [9001, 2]),
        602: (30.0, [9002, 3]),
        603: (15.0, [9003, 1]),
        604: (40.0, [9004, 1]),
        605: (45.0, [9001, 2]),
        606: (50.0, [9002, 3]),
    },
    "Bharatpur": {
        701: (45.0, [9005, 4]),
        702: (25.0, [9006, 3]),
        703: (20.0, [9007, 1]),
        704: (15.0, [9008, 4]),
        705: (35.0, [9009, 2]),
        706: (30.0, [9010, 1]),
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


def seed_city_availability() -> None:
    db = SessionLocal()
    try:
        first = today_local()
        dates = [(first + timedelta(days=offset)).isoformat() for offset in range(DAYS)]
        service = GuideAvailabilityService(db)
        opened = 0

        for city, tours in CITY_TOURS.items():
            for experience_id, (price, guide_ids) in tours.items():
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

        print(f"{opened} guide calendars opened for {len(dates)} days")
    except Exception as exc:
        db.rollback()
        print(f"Error seeding city availability: {exc}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_city_availability()
