"""Regression tests for the public guide availability calendar endpoints.

The profile calendar must expose only public availability states and date
prices.  Slot counts, guest counts, booking counts and capacities stay private,
and only open dates return offers.
"""

from datetime import date, timedelta

from app.core.enums import BookingStatus
from app.models.booking import Booking
from app.models.guide import Guide
from app.models.guide_listing import GuideListing
from app.models.host_guide import HostGuide
from app.models.user import User
from app.services.guide_availability_service import (
    GuideAvailabilityService,
    invalidate_availability_cache,
)

LISTING_OFFSET = 200000

# The next calendar month, so opened dates are always in the future.
_month_start = (date.today().replace(day=1) + timedelta(days=32)).replace(day=1)
YEAR = _month_start.year
MONTH = _month_start.month
AVAILABLE_DAY = _month_start.replace(day=5)
LIMITED_DAY = _month_start.replace(day=6)
BOOKED_DAY = _month_start.replace(day=7)
CLOSED_DAY = _month_start.replace(day=8)


def _user(db, email: str, role: str, name: str = "Test") -> User:
    user = User(
        email=email,
        firstName=name,
        lastName="User",
        hashed_password="not-a-real-hash",
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _seed(db):
    host = _user(db, "availability-host@example.com", "host")
    guide_user = _user(db, "availability-guide@example.com", "guide")
    traveller = _user(db, "availability-traveller@example.com", "traveler")

    profile = Guide(
        name="Availability Guide",
        image="/images/placeholder.svg",
        role="Trekking Guide",
        bio="Local guide.",
        languages=["English"],
        cities=["Kathmandu"],
        is_active=True,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)

    db.add(
        HostGuide(
            host_id=host.id,
            guide_user_id=guide_user.id,
            guide_id=profile.id,
            full_name=profile.name,
            email=guide_user.email,
            status="active",
        )
    )
    listing = GuideListing(
        guide_user_id=guide_user.id,
        title="Test Walk",
        city="Kathmandu",
        category="trekking",
        description="A test walk.",
        duration="1 day",
        price=40.0,
        max_guests=10,
        is_active=True,
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)

    experience_id = LISTING_OFFSET + int(listing.id)
    service = GuideAvailabilityService(db)
    service.set_dates(
        guide_user.id,
        [AVAILABLE_DAY.isoformat()],
        "available",
        experience_id,
        max_slots=5,
        price_per_person=50.0,
    )
    service.set_dates(
        guide_user.id,
        [LIMITED_DAY.isoformat()],
        "available",
        experience_id,
        max_slots=2,
        price_per_person=55.0,
    )
    service.set_dates(
        guide_user.id,
        [BOOKED_DAY.isoformat()],
        "available",
        experience_id,
        max_slots=1,
        price_per_person=60.0,
    )
    db.add(
        Booking(
            user_id=traveller.id,
            guide_user_id=guide_user.id,
            experience_id=experience_id,
            experience_title=listing.title,
            city=listing.city,
            date=BOOKED_DAY,
            guests=1,
            price=60.0,
            status=BookingStatus.upcoming,
        )
    )
    db.commit()
    invalidate_availability_cache()
    return profile, guide_user, experience_id


def _all_keys(value) -> set[str]:
    keys: set[str] = set()
    if isinstance(value, dict):
        for key, child in value.items():
            keys.add(key)
            keys.update(_all_keys(child))
    elif isinstance(value, list):
        for child in value:
            keys.update(_all_keys(child))
    return keys


def test_public_month_maps_safe_statuses_and_hides_private_fields(client, db_session):
    profile, _, _ = _seed(db_session)

    response = client.get(
        f"/api/v1/guides/{profile.id}/availability"
        f"?year={YEAR}&month={MONTH}"
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body.keys()) == {"guide_id", "year", "month", "days"}

    by_date = {entry["date"]: entry for entry in body["days"]}
    assert all(set(entry.keys()) == {"date", "status"} for entry in body["days"])

    assert by_date[AVAILABLE_DAY.isoformat()]["status"] == "available"
    assert by_date[LIMITED_DAY.isoformat()]["status"] == "limited"
    assert by_date[BOOKED_DAY.isoformat()]["status"] == "booked"
    assert by_date[CLOSED_DAY.isoformat()]["status"] == "unavailable"

    private_fields = {
        "remaining",
        "capacity",
        "max_slots",
        "max_guests",
        "maxGuests",
        "bookedGuests",
        "guests",
        "bookings",
        "booked_guests",
        "price_per_person",
        "offers",
        "experience_ids",
    }
    assert not (private_fields & _all_keys(body))


def test_public_day_returns_only_open_offers_and_date_prices(client, db_session):
    profile, _, experience_id = _seed(db_session)

    open_response = client.get(
        f"/api/v1/guides/{profile.id}/availability/day"
        f"?date={AVAILABLE_DAY.isoformat()}"
    )

    assert open_response.status_code == 200, open_response.text
    body = open_response.json()
    assert set(body.keys()) == {"date", "offers"}
    assert body["date"] == AVAILABLE_DAY.isoformat()
    assert body["offers"] == [
        {"experience_id": experience_id, "price_per_person": 50.0}
    ]
    assert all(
        set(offer.keys()) == {"experience_id", "price_per_person"}
        for offer in body["offers"]
    )
    private_fields = {
        "remaining",
        "capacity",
        "max_slots",
        "max_guests",
        "maxGuests",
        "bookedGuests",
        "guests",
        "bookings",
        "booked_guests",
        "slots",
        "experience_ids",
    }
    assert not (private_fields & _all_keys(body))


def test_public_day_returns_no_offers_for_closed_or_booked_dates(client, db_session):
    profile, _, _ = _seed(db_session)

    for day in (CLOSED_DAY, BOOKED_DAY):
        response = client.get(
            f"/api/v1/guides/{profile.id}/availability/day"
            f"?date={day.isoformat()}"
        )
        assert response.status_code == 200, response.text
        assert response.json() == {"date": day.isoformat(), "offers": []}


def test_open_date_without_public_offers_is_not_available(client, db_session):
    host = _user(db_session, "no-offer-host@example.com", "host")
    guide_user = _user(db_session, "no-offer-guide@example.com", "guide")
    profile = Guide(
        name="No Offer Guide",
        image="/images/placeholder.svg",
        role="Trekking Guide",
        bio="No listings yet.",
        is_active=True,
    )
    db_session.add(profile)
    db_session.commit()
    db_session.refresh(profile)
    db_session.add(
        HostGuide(
            host_id=host.id,
            guide_user_id=guide_user.id,
            guide_id=profile.id,
            full_name=profile.name,
            email=guide_user.email,
            status="active",
        )
    )
    db_session.commit()
    GuideAvailabilityService(db_session).set_dates(
        guide_user.id, [AVAILABLE_DAY.isoformat()], "available"
    )
    invalidate_availability_cache()

    month_response = client.get(
        f"/api/v1/guides/{profile.id}/availability"
        f"?year={YEAR}&month={MONTH}"
    )
    assert month_response.status_code == 200, month_response.text
    by_date = {entry["date"]: entry for entry in month_response.json()["days"]}
    assert by_date[AVAILABLE_DAY.isoformat()]["status"] == "unavailable"

    day_response = client.get(
        f"/api/v1/guides/{profile.id}/availability/day"
        f"?date={AVAILABLE_DAY.isoformat()}"
    )
    assert day_response.status_code == 200, day_response.text
    assert day_response.json()["offers"] == []


def test_public_availability_rejects_invalid_month_and_date(client, db_session):
    profile, _, _ = _seed(db_session)
    base = f"/api/v1/guides/{profile.id}/availability"

    for query in (
        f"year={YEAR}&month=0",
        f"year={YEAR}&month=13",
        f"year=2019&month={MONTH}",
        f"year={YEAR}",
        f"month={MONTH}",
    ):
        response = client.get(f"{base}?{query}")
        assert response.status_code == 422, (query, response.text)

    for value in ("not-a-date", "2026-2-3", "2026-13-40", "2026-02-30"):
        response = client.get(f"{base}/day?date={value}")
        assert response.status_code == 422, (value, response.text)
