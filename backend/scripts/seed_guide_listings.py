#!/usr/bin/env python3
"""Dev seed: recreate guide-owned listings 200004 and 200016.

The public traveller pages address guide listings as ``guide-<id>`` with a
``GUIDE_LISTING_ID_OFFSET`` of 200000, so listing 4 is ``/experience/200004``
and listing 16 is ``/experience/200016``.  The two rows cover both shapes of
listing owner a guide listing can have:

* 200004 — owner with a catalog profile ("Apicha"), linked through
  ``host_guides``, so her "Who you'll meet" card carries a profile link.
* 200016 — owner with no catalog profile and no ``host_guides`` row, so her
  card is exposed by account id and offers no profile link.

Idempotent: accounts are matched by email, the catalog profile and its link by
name, and the listings by primary key, so re-running converges instead of
duplicating (or resetting bookings already made against them).

Usage (from ``backend/``)::

    ./.venv/Scripts/python.exe scripts/seed_guide_listings.py
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.core.database import SessionLocal
from app.core.roles import GUIDE
from app.core.security import get_password_hash
from app.models.guide import Guide
from app.models.guide_listing import GuideListing
from app.models.host_guide import HostGuide
from app.models.user import User

LINKED_OWNER = {
    "email": "guide@guides-nepal.com",
    "firstName": "Apicha",
    "lastName": "Tamang",
    "password": "Guide@2024",
}
UNLINKED_OWNER = {
    "email": "ram123@ram.com",
    "firstName": "Ram",
    "lastName": "LAang",
    "password": "Ram@2024",
}

CATALOG_GUIDE = {
    "name": "Apicha",
    "image": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?ixlib=rb-4.0.3&auto=format&fit=crop&w=128&h=128&q=80",
    "role": "Experience Guide",
    "rating": 4.9,
    "reviews": 12,
    "bio": "Kathmandu-born heritage guide.",
    "languages": ["English", "Nepali"],
    "livesIn": "Kathmandu",
    "cities": ["Kathmandu"],
    "verified": True,
}

LISTINGS = [
    {
        "id": 4,
        "title": "Kathmandu Heritage Walk",
        "category": "tour",
        "city": "Kathmandu",
        "description": "Durbar Square, the stupa and the old lanes, led by the guide who listed it.",
        "duration": "3 hours",
        "difficulty": "Easy",
        "price": 45.0,
        "max_guests": 8,
    },
    {
        "id": 16,
        "title": "Chhapiya Village Walk",
        "category": "tour",
        "city": "Pokhara",
        "description": "A slow walk through Chhapiya with a guide who lists straight from her account.",
        "duration": "3 hours",
        "difficulty": "Easy",
        "price": 38.0,
        "max_guests": 8,
    },
]


def _guide_account(db, spec: dict) -> User:
    """The guide's login account, created when the dev DB does not have it."""
    user = db.query(User).filter(User.email == spec["email"]).first()
    if user is not None:
        return user
    user = User(
        email=spec["email"],
        firstName=spec["firstName"],
        lastName=spec["lastName"],
        hashed_password=get_password_hash(spec["password"]),
        role=GUIDE,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _catalog_profile(db) -> Guide:
    """An active catalog profile for the linked owner.

    ``seed_guides.py`` already creates "Apicha", so an existing profile is
    reused rather than overwritten with this seed's placeholder fields.
    """
    guide = (
        db.query(Guide)
        .filter(Guide.name == CATALOG_GUIDE["name"], Guide.is_active.is_(True))
        .first()
    )
    if guide is not None:
        return guide
    guide = Guide(
        name=CATALOG_GUIDE["name"],
        image=CATALOG_GUIDE["image"],
        role=CATALOG_GUIDE["role"],
        rating=CATALOG_GUIDE["rating"],
        reviews=CATALOG_GUIDE["reviews"],
        bio=CATALOG_GUIDE["bio"],
        languages=list(CATALOG_GUIDE["languages"]),
        verified=CATALOG_GUIDE["verified"],
        lives_in=CATALOG_GUIDE["livesIn"],
        cities=list(CATALOG_GUIDE["cities"]),
        gallery=[],
        is_active=True,
    )
    db.add(guide)
    db.commit()
    db.refresh(guide)
    return guide


def _link_owner(db, owner: User, guide: Guide) -> None:
    """Active ``host_guides`` row so the booking path resolves owner → profile."""
    link = (
        db.query(HostGuide)
        .filter(HostGuide.guide_user_id == owner.id, HostGuide.guide_id == guide.id)
        .first()
    )
    if link is None:
        link = HostGuide(
            host_id=owner.id,
            guide_user_id=owner.id,
            guide_id=guide.id,
            full_name=f"{owner.firstName} {owner.lastName}".strip(),
            email=owner.email,
            documents=[],
        )
        db.add(link)
    link.status = "active"


def _listing(db, spec: dict, owner: User) -> GuideListing:
    """Row for this id, converged on the seed's fields (bookings untouched)."""
    row = db.get(GuideListing, spec["id"])
    if row is None:
        row = GuideListing(
            id=spec["id"],
            guide_user_id=owner.id,
            booked_guests=0,
            availability_status="open",
        )
        db.add(row)
    row.guide_user_id = owner.id
    row.title = spec["title"]
    row.category = spec["category"]
    row.city = spec["city"]
    row.description = spec["description"]
    row.duration = spec["duration"]
    row.difficulty = spec["difficulty"]
    row.price = spec["price"]
    row.max_guests = spec["max_guests"]
    row.is_active = True
    return row


def seed_guide_listings() -> None:
    """Recreate both owners and their guide-owned listings."""
    db = SessionLocal()
    try:
        linked_owner = _guide_account(db, LINKED_OWNER)
        unlinked_owner = _guide_account(db, UNLINKED_OWNER)
        catalog = _catalog_profile(db)
        _link_owner(db, linked_owner, catalog)

        rows = [
            _listing(
                db,
                spec,
                linked_owner if spec["id"] == 4 else unlinked_owner,
            )
            for spec in LISTINGS
        ]
        db.commit()

        for row in rows:
            print(
                f"listing {200000 + row.id} (guide-{row.id}): {row.title!r} "
                f"owned by user {row.guide_user_id} {row.city}, ${row.price:.0f}"
            )
        print(
            f"linked owner {linked_owner.email} -> catalog guide {catalog.id} "
            f"{catalog.name!r}; unlinked owner {unlinked_owner.email} has no profile"
        )
    except Exception as exc:
        db.rollback()
        print(f"Error seeding guide listings: {exc}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_guide_listings()
