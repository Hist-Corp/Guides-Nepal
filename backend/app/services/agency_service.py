"""Agencies (hosts) that offer an experience, and the guides behind them.

An agency publishes an experience by assigning its own guides to it
(``host_experience_guides``), so that table is the single source of truth for
"which agencies offer this experience".  The traveller-facing "Who you'll meet"
section lists them next to individual guides, and a booking made through an
agency is resolved to one of that agency's guide accounts.
"""

from __future__ import annotations

from typing import Optional

from sqlalchemy.orm import Session

from app.models.guide import Guide
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.review import Review
from app.models.user import User
from app.services.agency_availability_service import AgencyAvailabilityService
from app.services.guide_availability_service import as_date


def _internal_experience_id(experience_id: int) -> Optional[int]:
    """The record id behind a public offset id (``100000`` / ``200000``).

    Host experience and guide listing rows are exposed publicly with an offset,
    while the assignment tables may hold either form.
    """
    if 200000 <= int(experience_id) < 300000:
        return int(experience_id) - 200000
    if 100000 <= int(experience_id) < 200000:
        return int(experience_id) - 100000
    return None


def _agency_host_ids(db: Session, experience_id: Optional[int]) -> list[int]:
    query = db.query(HostExperienceGuide.host_id).distinct()
    if experience_id is not None:
        filter_ids = [int(experience_id)]
        hosts = [
            int(host_id)
            for (host_id,) in query.filter(
                HostExperienceGuide.experience_id == int(experience_id)
            ).all()
            if host_id is not None
        ]
        internal = _internal_experience_id(int(experience_id))
        if not hosts and internal is not None:
            # Older rows were written with the internal record id.
            filter_ids.append(internal)
        else:
            return hosts
        query = query.filter(HostExperienceGuide.experience_id.in_(filter_ids))
    return [int(host_id) for (host_id,) in query.all() if host_id is not None]


def agency_catalog_guide_ids(
    db: Session, agency_id: int, experience_id: Optional[int] = None
) -> list[int]:
    """Catalog guide ids this agency put on an experience (all when omitted)."""
    query = db.query(HostExperienceGuide.guide_id).filter(
        HostExperienceGuide.host_id == int(agency_id)
    )
    if experience_id is not None:
        direct = query.filter(
            HostExperienceGuide.experience_id == int(experience_id)
        ).all()
        internal = _internal_experience_id(int(experience_id))
        if not direct and internal is not None:
            query = query.filter(HostExperienceGuide.experience_id == internal)
        else:
            query = query.filter(
                HostExperienceGuide.experience_id == int(experience_id)
            )
    ids: list[int] = []
    for (guide_id,) in query.all():
        if guide_id is not None and int(guide_id) not in ids:
            ids.append(int(guide_id))
    return ids


def agency_guide_account_ids(
    db: Session, agency_id: int, catalog_guide_ids: list[int]
) -> list[int]:
    """Login accounts of the guides the agency owns among these catalog ids.

    ``host_guides`` is the ownership link the booking path already follows, so
    an agency booking lands on an account whose calendar is authoritative.
    """
    if not catalog_guide_ids:
        return []
    rows = (
        db.query(HostGuide.guide_user_id)
        .filter(
            HostGuide.host_id == int(agency_id),
            HostGuide.guide_id.in_([int(g) for g in catalog_guide_ids]),
            HostGuide.status == "active",
            HostGuide.guide_user_id.isnot(None),
        )
        .all()
    )
    accounts: list[int] = []
    for (account_id,) in rows:
        if account_id is not None and int(account_id) not in accounts:
            accounts.append(int(account_id))
    return accounts


def agency_name(user: User) -> str:
    name = " ".join(part for part in (user.firstName, user.lastName) if part).strip()
    return name or user.email


def _agency_card(
    db: Session,
    host: User,
    experience_id: Optional[int],
    availability: Optional[AgencyAvailabilityService] = None,
    first=None,
    last=None,
) -> Optional[dict]:
    """Build one traveller-facing agency card from the live account row."""
    catalog_ids = agency_catalog_guide_ids(db, int(host.id), experience_id)
    guides = (
        db.query(Guide).filter(Guide.id.in_(catalog_ids), Guide.is_active.is_(True))
        # Sorted so the card's city (its first guide's first city) and the
        # cover image never depend on the order the rows come back in.
        .order_by(Guide.id.asc()).all()
        if catalog_ids
        else []
    )
    if experience_id is not None and not guides:
        # The agency has nothing staffed on this experience (its guide may
        # have been removed), so it is not a choice a traveller can make.
        return None
    accounts = agency_guide_account_ids(db, int(host.id), [g.id for g in guides])
    reviews = (
        db.query(Review)
        .filter(
            Review.guide_id.in_(accounts),
            Review.status == "published",
        )
        .all()
        if accounts
        else []
    )
    rating = (
        round(sum(int(r.rating) for r in reviews) / len(reviews), 2) if reviews else 0.0
    )
    cities = [c for g in guides for c in (g.cities or [])]
    available = True
    if availability is not None and first is not None:
        available = availability.available_for_stay(
            int(host.id), experience_id, first, last
        )
    return {
        "id": int(host.id),
        "name": agency_name(host),
        "image": host.avatar_url or (guides[0].image if guides else ""),
        "bio": host.bio,
        "phone": host.phone,
        # The agency's own region is the live field it can edit in settings;
        # show it first so profile updates reach the traveller-facing card.
        "city": host.region or (cities[0] if cities else None),
        "region": host.region,
        "verified": bool(guides) and all(bool(g.verified) for g in guides),
        "rating": rating,
        "reviews": len(reviews),
        "guide_count": len(guides),
        "guide_ids": [g.id for g in guides],
        "available": available,
        "guides": [
            {
                "id": g.id,
                "name": g.name,
                "image": g.image,
                "role": g.role,
            }
            for g in guides
        ],
    }


def list_agencies(
    db: Session,
    experience_id: Optional[int] = None,
    date: Optional[str] = None,
    checkout: Optional[str] = None,
) -> list[dict]:
    """Public agency cards, live rating included.

    Only active ``role = "host"`` accounts are agencies; a guide who happens to
    own an assignment row must never surface as one.  When a date is given,
    ``available`` comes from the agency's own calendar, never from its guides'.
    """
    availability = AgencyAvailabilityService(db) if date else None
    first = as_date(date) if date else None
    last = as_date(checkout) if checkout else None
    host_ids = _agency_host_ids(db, experience_id)
    if not host_ids:
        return []
    hosts = (
        db.query(User)
        .filter(
            User.id.in_(host_ids),
            User.role == "host",
            User.is_active.is_(True),
        )
        .order_by(User.id.asc())
        .all()
    )
    agencies: list[dict] = []
    for host in hosts:
        card = _agency_card(
            db, host, experience_id, availability=availability, first=first, last=last
        )
        if card is not None:
            agencies.append(card)
    return agencies


def get_agency(
    db: Session,
    agency_id: int,
    experience_id: Optional[int] = None,
) -> Optional[dict]:
    """Fresh public profile of one active agency, read from its live account."""
    host = (
        db.query(User)
        .filter(
            User.id == int(agency_id),
            User.role == "host",
            User.is_active.is_(True),
        )
        .first()
    )
    if host is None:
        return None
    if experience_id is not None and not agency_catalog_guide_ids(
        db, int(host.id), experience_id
    ):
        return None
    return _agency_card(db, host, experience_id)


def agency_offers_experience(db: Session, agency_id: int, experience_id: int) -> bool:
    return bool(agency_catalog_guide_ids(db, agency_id, experience_id))
