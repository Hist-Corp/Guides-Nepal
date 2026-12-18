"""Agencies in "Who you'll meet": listing, availability and agency bookings.

An agency offers an experience by stafffing it with its own guides
(``host_experience_guides``).  The traveller can pick the agency instead of an
individual guide; the booking is still fulfilled by one of the agency's guide
accounts and records the agency it was made through.
"""

from datetime import date, datetime, timedelta

from app.core.security import create_access_token
from app.models.booking import Booking
from app.models.guide import Guide
from app.models.guide_listing import GuideListing
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User
from app.services.agency_availability_service import AgencyAvailabilityService
from app.services.guide_availability_service import GuideAvailabilityService

DAY = date.today() + timedelta(days=12)
LISTING_OFFSET = 200000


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


def _listing(db, guide: User) -> GuideListing:
    listing = GuideListing(
        guide_user_id=guide.id,
        title="Agency trek",
        city="Kathmandu",
        category="trekking",
        description="A listed trek offered by an agency.",
        duration="1 day",
        price=60.0,
        max_guests=10,
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return listing


def _seed(db, *, staffed: bool = True, agency_open: bool = False):
    agency = _user(db, "agency@example.com", "host", "Himalayan Trails")
    guide_user = _user(db, "agency-guide@example.com", "guide", "Sujal")
    profile = Guide(
        name="Sujal",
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
            host_id=agency.id,
            guide_user_id=guide_user.id,
            guide_id=profile.id,
            full_name="Sujal",
            email="agency-guide@example.com",
            status="active",
        )
    )
    listing = _listing(db, guide_user)
    if staffed:
        db.add(
            HostExperienceGuide(
                host_id=agency.id,
                experience_id=LISTING_OFFSET + int(listing.id),
                guide_id=profile.id,
                is_primary=True,
            )
        )
    db.commit()
    experience_id = LISTING_OFFSET + int(listing.id)
    # The guide opens the date on their own calendar.
    GuideAvailabilityService(db).set_dates(
        guide_user.id, [DAY.isoformat()], "available", experience_id, max_slots=5
    )
    if agency_open:
        _open_agency_date(db, agency.id, experience_id)
    return agency, guide_user, profile, experience_id


def _open_agency_date(db, agency_id: int, experience_id: int) -> None:
    AgencyAvailabilityService(db).set_dates(
        agency_id,
        [DAY.isoformat()],
        "available",
        experience_id,
        max_slots=5,
        price_per_person=55.0,
    )


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def test_agency_listing_lists_the_agency_and_its_guides(client, db_session):
    agency, _guide, profile, experience_id = _seed(db_session)

    response = client.get(f"/api/v1/agencies?experience_id={experience_id}")

    assert response.status_code == 200, response.text
    body = response.json()
    assert len(body) == 1
    assert body[0]["id"] == agency.id
    assert body[0]["name"] == "Himalayan Trails User"
    assert body[0]["guide_ids"] == [profile.id]
    assert [g["name"] for g in body[0]["guides"]] == ["Sujal"]


def test_agencies_without_staffing_are_not_offered(client, db_session):
    _agency, _guide, _profile, experience_id = _seed(db_session, staffed=False)

    response = client.get(f"/api/v1/agencies?experience_id={experience_id}")

    assert response.status_code == 200
    assert response.json() == []


def test_agency_availability_reads_its_own_calendar(client, db_session):
    agency, _guide, _profile, experience_id = _seed(db_session)
    traveller = _user(db_session, "traveller@example.com", "traveler")
    url = (
        f"/api/v1/agencies/{agency.id}/availability"
        f"?experience_id={experience_id}&date={DAY.isoformat()}"
    )

    # The guide opened the date, but that does not open it for the agency.
    response = client.get(url, headers=_auth(traveller))
    assert response.status_code == 200, response.text
    assert response.json()["available"] is False

    # The agency opens its own date.
    _open_agency_date(db_session, agency.id, experience_id)
    response = client.get(url, headers=_auth(traveller))
    assert response.status_code == 200, response.text
    assert response.json()["available"] is True


def test_agency_listing_reports_agency_calendar_availability(client, db_session):
    agency, _guide, _profile, experience_id = _seed(db_session)
    url = f"/api/v1/agencies?experience_id={experience_id}&date={DAY.isoformat()}"

    assert client.get(url).json()[0]["available"] is False
    _open_agency_date(db_session, agency.id, experience_id)
    assert client.get(url).json()[0]["available"] is True


def test_agency_month_availability_reads_its_own_calendar(client, db_session):
    agency, _guide, _profile, experience_id = _seed(db_session, agency_open=True)
    traveller = _user(db_session, "traveller-month@example.com", "traveler")
    headers = _auth(traveller)
    scope = f"year={DAY.year}&month={DAY.month}&agency_id={agency.id}&experience_id={experience_id}"

    detail = client.get(
        f"/api/v1/bookings/availability/month-detail?{scope}", headers=headers
    )
    assert detail.status_code == 200, detail.text
    day_detail = detail.json()["availability"][DAY.isoformat()]
    assert day_detail["remaining"] == 5
    assert day_detail["max_capacity"] == 5
    assert day_detail["price_per_person"] == 55.0

    month = client.get(
        f"/api/v1/bookings/availability/month?{scope}", headers=headers
    )
    assert month.status_code == 200, month.text
    assert DAY.isoformat() not in month.json()["unavailable"]


def test_agency_booking_requires_the_agency_to_open_the_date(client, db_session):
    agency, _guide_user, _profile, experience_id = _seed(db_session)
    traveller = _user(db_session, "traveller-closed@example.com", "traveler")

    response = client.post(
        "/api/v1/bookings/",
        json={
            "experience_id": experience_id,
            "experience_title": "Agency trek",
            "city": "Kathmandu",
            "date": DAY.isoformat(),
            "guests": 1,
            "price": 60.0,
            "agency_id": agency.id,
        },
        headers=_auth(traveller),
    )

    assert response.status_code == 409
    assert "agency" in response.json()["detail"].lower()


def test_booking_through_agency_lands_on_its_guide(client, db_session):
    agency, guide_user, profile, experience_id = _seed(db_session, agency_open=True)
    traveller = _user(db_session, "traveller2@example.com", "traveler")

    response = client.post(
        "/api/v1/bookings/",
        json={
            "experience_id": experience_id,
            "experience_title": "Agency trek",
            "city": "Kathmandu",
            "date": DAY.isoformat(),
            "guests": 1,
            "price": 60.0,
            "agency_id": agency.id,
        },
        headers=_auth(traveller),
    )

    assert response.status_code in (200, 201), response.text
    body = response.json()
    assert body["agency_id"] == agency.id
    assert body["guide_user_id"] == guide_user.id
    booking = db_session.query(Booking).filter(Booking.id == body["id"]).first()
    assert booking is not None and booking.agency_id == agency.id


def test_agency_booking_with_guide_selected_by_name_books_that_guide(
    client, db_session
):
    agency, guide_user, profile, experience_id = _seed(db_session, agency_open=True)
    traveller = _user(db_session, "traveller-named@example.com", "traveler")

    # The traveller picks the agency card and its guide "Sujal" by name.
    cards = client.get(
        f"/api/v1/agencies?experience_id={experience_id}&date={DAY.isoformat()}"
    ).json()
    card = next(item for item in cards if item["available"] is True)
    chosen = next(guide for guide in card["guides"] if guide["name"] == profile.name)

    response = client.post(
        "/api/v1/bookings/",
        json={
            "experience_id": experience_id,
            "experience_title": "Agency trek",
            "city": "Kathmandu",
            "date": DAY.isoformat(),
            "guests": 2,
            "price": 60.0,
            "guide_id": chosen["id"],
            "agency_id": card["id"],
        },
        headers=_auth(traveller),
    )

    assert response.status_code in (200, 201), response.text
    body = response.json()
    assert body["agency_id"] == agency.id
    assert body["guide_user_id"] == guide_user.id
    booking = db_session.query(Booking).filter(Booking.id == body["id"]).one()
    assert booking.guide_user_id == guide_user.id
    assert booking.agency_id == agency.id

    # The booking holds agency slots, not the guide's own calendar slots.
    agency_day = AgencyAvailabilityService(db_session).calendar(
        agency.id, DAY, DAY, experience_id
    )[0]
    assert agency_day["remaining"] == 3
    guide_day = GuideAvailabilityService(db_session).calendar(
        guide_user.id, DAY, DAY, experience_id
    )[0]
    assert guide_day["remaining"] == 5


def test_agency_booking_rejects_a_guide_outside_the_agency(client, db_session):
    agency, _guide, _profile, experience_id = _seed(db_session)
    outsider = _user(db_session, "outsider@example.com", "guide", "Outsider")
    traveller = _user(db_session, "traveller3@example.com", "traveler")

    response = client.post(
        "/api/v1/bookings/",
        json={
            "experience_id": experience_id,
            "experience_title": "Agency trek",
            "city": "Kathmandu",
            "date": DAY.isoformat(),
            "guests": 1,
            "price": 60.0,
            "guide_id": outsider.id,
            "agency_id": agency.id,
        },
        headers=_auth(traveller),
    )

    assert response.status_code == 422
    assert "not part of this agency" in response.json()["detail"]
