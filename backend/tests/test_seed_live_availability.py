"""Live guide listings and host experiences get public-id availability.

`seed_city_availability.py` opens calendars for live `GuideListing` and
`HostExperience` rows. Their public ids are offset from the raw row ids, so
this test checks that the seed uses the same offsets as the public API and
that each owner or assigned guide can be found through the public id.
"""

import json
from datetime import date, timedelta

import pytest
from fastapi import HTTPException

from app.api.v1.public import GUIDE_LISTING_ID_OFFSET, HOST_EXPERIENCE_ID_OFFSET
from app.models.booking import HostExperience
from app.models.guide import Guide
from app.models.guide_availability import GuideAvailabilityDate
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.guide_listing import GuideListing
from app.models.user import User
from app.schemas.booking import BookingCreate
from app.services.booking_service import BookingService
from app.services.guide_availability_service import (
    GuideAvailabilityService,
    invalidate_availability_cache,
)
from scripts.seed_city_availability import (
    SLOTS,
    _open_live_agency_experiences,
    _open_live_experiences,
)
from app.services.agency_availability_service import AgencyAvailabilityService

OPEN_DAY = date.today() + timedelta(days=7)


def _user(db, email: str, first_name: str = "Test") -> User:
    user = User(
        email=email,
        firstName=first_name,
        lastName="Test",
        hashed_password="not-a-real-hash",
        role="guide",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _catalog_guide(db, guide_id: int, name: str) -> Guide:
    guide = Guide(
        id=guide_id,
        name=name,
        image="/images/placeholder.svg",
        role="Local Guide",
        bio="Leads this experience.",
        languages=["English"],
        cities=["Kathmandu"],
        is_active=True,
    )
    db.add(guide)
    db.commit()
    return guide


def _link(db, host: User, account: User, guide_id: int) -> None:
    db.add(
        HostGuide(
            host_id=host.id,
            guide_user_id=account.id,
            guide_id=guide_id,
            full_name=account.firstName,
            email=account.email,
            status="active",
        )
    )
    db.commit()


def _open(db):
    service = GuideAvailabilityService(db)
    opened = _open_live_experiences(db, service, [OPEN_DAY.isoformat()])
    invalidate_availability_cache()
    return opened


def _opened_account_ids(db, experience_id: int) -> list[int]:
    rows = (
        db.query(GuideAvailabilityDate)
        .filter(GuideAvailabilityDate.date == OPEN_DAY)
        .order_by(GuideAvailabilityDate.guide_user_id)
        .all()
    )
    opened = []
    for row in rows:
        tokens = [token.strip() for token in (row.experience_ids or "").split(",")]
        if str(experience_id) in tokens:
            opened.append(row.guide_user_id)
    return opened


def test_live_listing_opens_owner_and_assigned_guide_under_public_id(db_session):
    host = _user(db_session, "seed-host@example.com", "Host")
    owner = _user(db_session, "seed-owner@example.com", "Owner")
    assigned = _user(db_session, "seed-assigned@example.com", "Assigned")
    _catalog_guide(db_session, 701, "Assigned")
    _link(db_session, host, assigned, 701)

    listing = GuideListing(
        guide_user_id=owner.id,
        title="Live Walk",
        category="tour",
        city="Kathmandu",
        description="A live listing.",
        price=45.0,
        max_guests=8,
        is_active=True,
    )
    db_session.add(listing)
    db_session.commit()
    db_session.refresh(listing)

    experience_id = GUIDE_LISTING_ID_OFFSET + listing.id
    db_session.add(
        HostExperienceGuide(
            host_id=host.id,
            experience_id=experience_id,
            guide_id=701,
            is_primary=True,
        )
    )
    db_session.commit()

    assert _open(db_session) == 2

    detail = BookingService(db_session).month_detail(
        OPEN_DAY.year, OPEN_DAY.month, experience_id=experience_id
    )
    assert detail[OPEN_DAY.isoformat()]["price_per_person"] == 45.0
    assert detail[OPEN_DAY.isoformat()]["remaining"] == SLOTS

    assert _opened_account_ids(db_session, experience_id) == [owner.id, assigned.id]


def test_inactive_listing_is_not_opened(db_session):
    owner = _user(db_session, "seed-inactive-owner@example.com", "Owner")
    db_session.add(
        GuideListing(
            guide_user_id=owner.id,
            title="Hidden Walk",
            category="tour",
            city="Kathmandu",
            description="Not live.",
            price=45.0,
            is_active=False,
        )
    )
    db_session.commit()

    assert _open(db_session) == 0


def test_host_experience_opens_assigned_guides_under_public_id(db_session):
    host = _user(db_session, "seed-experience-host@example.com", "Host")
    first = _user(db_session, "seed-host-guide-one@example.com", "First")
    second = _user(db_session, "seed-host-guide-two@example.com", "Second")
    _catalog_guide(db_session, 702, "First")
    _catalog_guide(db_session, 703, "Second")
    _link(db_session, host, first, 702)
    _link(db_session, host, second, 703)

    experience = HostExperience(
        host_id=host.id,
        title="Host Cooking Class",
        slug="host-cooking-class",
        city="Pokhara",
        category="food",
        description="Cook with a local family.",
        price=153.0,
        duration="3 hours",
        is_active=True,
    )
    db_session.add(experience)
    db_session.commit()
    db_session.refresh(experience)

    for guide_id in (702, 703):
        db_session.add(
            HostExperienceGuide(
                host_id=host.id,
                experience_id=experience.id,
                guide_id=guide_id,
                is_primary=guide_id == 702,
            )
        )
    db_session.commit()

    experience_id = HOST_EXPERIENCE_ID_OFFSET + experience.id
    assert _open(db_session) == 2

    assert _opened_account_ids(db_session, experience_id) == [first.id, second.id]
    for account in (first, second):
        row = (
            db_session.query(GuideAvailabilityDate)
            .filter_by(guide_user_id=account.id, date=OPEN_DAY)
            .one()
        )
        offer = json.loads(row.offers)[str(experience_id)]
        assert offer == {"slots": SLOTS, "price": 153.0}

    # The traveller calendar resolves the public host id to its raw assignment
    # rows, so the opened dates are visible without picking a guide first.
    service = BookingService(db_session)
    detail = service.month_detail(
        OPEN_DAY.year, OPEN_DAY.month, experience_id=experience_id
    )
    assert detail[OPEN_DAY.isoformat()]["price_per_person"] == 153.0
    assert detail[OPEN_DAY.isoformat()]["remaining"] == SLOTS
    offer = service.availability_for_date(
        OPEN_DAY.isoformat(), experience_id=experience_id
    )
    assert offer["available"] is True
    assert offer["price_per_person"] == 153.0

    # The booking path accepts the same public id, but a host experience needs
    # a picked guide so the booking lands on the chosen guide's account.
    traveller = _user(db_session, "seed-host-traveller@example.com", "Traveller")
    traveller.role = "traveler"
    db_session.commit()
    payload = dict(
        experience_id=experience_id,
        experience_title=experience.title,
        city=experience.city,
        date=OPEN_DAY,
        guests=1,
        price=153.0,
    )
    with pytest.raises(HTTPException) as refused:
        service.create_booking(
            traveller.id, BookingCreate(**payload, guide_id=None)
        )
    assert refused.value.status_code == 422
    assert "guide or an agency" in refused.value.detail

    booking = service.create_booking(
        traveller.id, BookingCreate(**payload, guide_id=702)
    )
    assert booking.experience_id == experience_id
    assert booking.guide_user_id == first.id

    # Picking the agency books against the agency calendar and lands on the
    # guide chosen from that agency's staff.
    host.role = "host"
    db_session.commit()
    assert _open_live_agency_experiences(db_session, [OPEN_DAY.isoformat()]) == 1
    agency_day = AgencyAvailabilityService(db_session).calendar(
        host.id, OPEN_DAY, OPEN_DAY, experience_id
    )[0]
    assert agency_day["status"] == "available"
    assert agency_day["remaining"] == SLOTS

    agency_booking = service.create_booking(
        traveller.id,
        BookingCreate(**payload, guide_id=703, agency_id=host.id),
    )
    assert agency_booking.experience_id == experience_id
    assert agency_booking.guide_user_id == second.id
    assert agency_booking.agency_id == host.id


@pytest.mark.parametrize("offset", [GUIDE_LISTING_ID_OFFSET, HOST_EXPERIENCE_ID_OFFSET])
def test_public_offsets_stay_above_catalog_ids(offset):
    # Catalog and trek ids are small; a shift down to them would collide with
    # the hardcoded tours in the seed.
    assert offset >= 100000
