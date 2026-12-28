"""GET /host/bookings as an agency shows marketplace bookings made with it.

When a traveller picks an agency, the booking keeps ``agency_id``.  The agency
dashboard lists that booking and opens its details without a 404.
"""

from datetime import date, timedelta

from app.core.enums import BookingStatus
from app.core.security import create_access_token
from app.models.booking import Booking, HostBooking, HostExperience
from app.models.user import User

DAY = date.today() + timedelta(days=12)


def _user(db, email: str, role: str, first_name: str = "Test") -> User:
    user = User(
        email=email,
        firstName=first_name,
        lastName="User",
        hashed_password="not-a-real-hash",
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _host_experience(db, agency: User, title: str) -> HostExperience:
    experience = HostExperience(
        host_id=agency.id,
        title=title,
        slug="agency-own-tour",
        city="Kathmandu",
        category="Tour",
        description="An experience the agency owns and sells directly.",
        price=50.0,
        duration="1 day",
        is_active=True,
    )
    db.add(experience)
    db.commit()
    db.refresh(experience)
    return experience


def _host_booking(
    db, *, agency: User, experience: HostExperience
) -> HostBooking:
    booking = HostBooking(
        host_id=agency.id,
        experience_id=experience.id,
        guest_name="Own Guest",
        guest_email="own-guest@example.com",
        date=DAY,
        guests=1,
        total_price=50.0,
        status="upcoming",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def _booking(
    db,
    *,
    agency: User,
    traveller: User,
    title: str,
    experience_id: int = 100001,
) -> Booking:
    booking = Booking(
        user_id=traveller.id,
        guide_user_id=None,
        agency_id=agency.id,
        experience_id=experience_id,
        experience_title=title,
        city="Kathmandu",
        date=DAY,
        guests=2,
        price=153.0,
        total_price=306.0,
        status=BookingStatus.upcoming,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def test_agency_bookings_include_marketplace_booking_and_detail(client, db_session):
    agency = _user(db_session, "agency-bookings@example.com", "host", "Himalayan Trails")
    other_agency = _user(db_session, "other-agency@example.com", "host", "Other Agency")
    traveller = _user(db_session, "agency-traveller@example.com", "traveler", "Test")
    booking = _booking(db_session, agency=agency, traveller=traveller, title="test tour")
    _booking(
        db_session,
        agency=other_agency,
        traveller=traveller,
        title="other tour",
        experience_id=100002,
    )

    headers = _auth(agency)
    listed = client.get("/api/v1/host/bookings", headers=headers)

    assert listed.status_code == 200, listed.text
    body = listed.json()
    assert len(body) == 1
    row = body[0]
    assert row["id"] == booking.id
    assert row["experience_title"] == "test tour"
    assert row["experience_city"] == "Kathmandu"
    assert row["guest_name"] == "Test User"
    assert row["guest_email"] == "agency-traveller@example.com"
    assert row["date"] == DAY.isoformat()
    assert row["guests"] == 2
    assert row["total_price"] == 306.0
    assert row["status"] == "upcoming"
    assert row["source"] == "marketplace"
    assert row["timeline"] == []

    detail = client.get(f"/api/v1/host/bookings/{booking.id}", headers=headers)
    assert detail.status_code == 200, detail.text
    assert detail.json()["id"] == booking.id
    assert detail.json()["experience_title"] == "test tour"
    assert detail.json()["total_price"] == 306.0

    # Another agency cannot see this booking.
    other = client.get(
        f"/api/v1/host/bookings/{booking.id}?source=marketplace",
        headers=_auth(other_agency),
    )
    assert other.status_code == 404


def test_booking_detail_uses_source_when_ids_collide(client, db_session):
    agency = _user(db_session, "agency-collide@example.com", "host", "Himalayan Trails")
    traveller = _user(db_session, "collide-traveller@example.com", "traveler", "Test")
    experience = _host_experience(db_session, agency, "Agency own tour")
    own = _host_booking(db_session, agency=agency, experience=experience)
    market = _booking(db_session, agency=agency, traveller=traveller, title="test tour")
    # Separate tables both start at id 1 in a fresh test database.
    assert own.id == market.id

    headers = _auth(agency)
    listed = client.get("/api/v1/host/bookings", headers=headers)
    assert listed.status_code == 200, listed.text
    rows = listed.json()
    assert len(rows) == 2
    by_source = {row["source"]: row for row in rows}
    assert set(by_source) == {"host", "marketplace"}
    assert by_source["host"]["experience_title"] == "Agency own tour"
    assert by_source["marketplace"]["experience_title"] == "test tour"

    market_detail = client.get(
        f"/api/v1/host/bookings/{market.id}?source=marketplace", headers=headers
    )
    assert market_detail.status_code == 200, market_detail.text
    assert market_detail.json()["source"] == "marketplace"
    assert market_detail.json()["experience_title"] == "test tour"

    own_detail = client.get(
        f"/api/v1/host/bookings/{own.id}?source=host", headers=headers
    )
    assert own_detail.status_code == 200, own_detail.text
    assert own_detail.json()["source"] == "host"
    assert own_detail.json()["experience_title"] == "Agency own tour"

    # Without a source, the host booking still wins (old behaviour).
    default_detail = client.get(f"/api/v1/host/bookings/{own.id}", headers=headers)
    assert default_detail.status_code == 200, default_detail.text
    assert default_detail.json()["source"] == "host"


def test_agency_decide_targets_the_marketplace_booking_on_id_collision(
    client, db_session
):
    agency = _user(db_session, "agency-decide@example.com", "host", "Himalayan Trails")
    traveller = _user(db_session, "decide-traveller@example.com", "traveler", "Test")
    experience = _host_experience(db_session, agency, "Agency own tour")
    own = _host_booking(db_session, agency=agency, experience=experience)
    market = _booking(db_session, agency=agency, traveller=traveller, title="test tour")
    assert own.id == market.id
    headers = _auth(agency)

    accepted = client.patch(
        f"/api/v1/host/bookings/{market.id}?source=marketplace",
        json={"status": "accepted"},
        headers=headers,
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["source"] == "marketplace"
    db_session.refresh(market)
    db_session.refresh(own)
    assert market.status == BookingStatus.accepted
    assert own.status == "upcoming"

    completed = client.patch(
        f"/api/v1/host/bookings/{market.id}?source=marketplace",
        json={"status": "completed"},
        headers=headers,
    )
    assert completed.status_code == 200, completed.text
    db_session.refresh(market)
    db_session.refresh(own)
    assert market.status == BookingStatus.completed
    assert own.status == "upcoming"

    rejected = client.patch(
        f"/api/v1/host/bookings/{own.id}?source=host",
        json={"status": "rejected"},
        headers=headers,
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["source"] == "host"
    db_session.refresh(own)
    db_session.refresh(market)
    assert own.status == "rejected"
    assert market.status == BookingStatus.completed


def test_agency_messages_stay_with_their_own_booking_source(client, db_session):
    agency = _user(db_session, "agency-msg@example.com", "host", "Himalayan Trails")
    traveller = _user(db_session, "msg-traveller@example.com", "traveler", "Test")
    experience = _host_experience(db_session, agency, "Agency own tour")
    own = _host_booking(db_session, agency=agency, experience=experience)
    market = _booking(db_session, agency=agency, traveller=traveller, title="test tour")
    assert own.id == market.id
    headers = _auth(agency)

    sent = client.post(
        f"/api/v1/host/bookings/{market.id}/message?source=marketplace",
        json={"message": "See you at 9"},
        headers=headers,
    )
    assert sent.status_code == 200, sent.text

    market_detail = client.get(
        f"/api/v1/host/bookings/{market.id}?source=marketplace", headers=headers
    )
    assert market_detail.status_code == 200, market_detail.text
    timeline = market_detail.json()["timeline"]
    assert len(timeline) == 1
    assert timeline[0]["event_type"] == "message"
    assert timeline[0]["description"] == "See you at 9"
    assert timeline[0]["actor"] == "host"

    # The colliding host booking got no message.
    own_detail = client.get(
        f"/api/v1/host/bookings/{own.id}?source=host", headers=headers
    )
    assert own_detail.status_code == 200, own_detail.text
    assert own_detail.json()["timeline"] == []

    other_agency = _user(db_session, "other-msg@example.com", "host", "Other Agency")
    missing = client.post(
        f"/api/v1/host/bookings/{market.id}/message?source=marketplace",
        json={"message": "Hello"},
        headers=_auth(other_agency),
    )
    assert missing.status_code == 404

    empty = client.post(
        f"/api/v1/host/bookings/{market.id}/message?source=marketplace",
        json={"message": "  "},
        headers=headers,
    )
    assert empty.status_code == 422


def test_agency_earnings_count_marketplace_bookings(client, db_session):
    agency = _user(db_session, "agency-earnings@example.com", "host", "Himalayan Trails")
    other_agency = _user(db_session, "other-earnings@example.com", "host", "Other Agency")
    traveller = _user(db_session, "earnings-traveller@example.com", "traveler", "Test")
    booking = _booking(db_session, agency=agency, traveller=traveller, title="test tour")
    _booking(
        db_session,
        agency=other_agency,
        traveller=traveller,
        title="other tour",
        experience_id=100002,
    )
    experience = _host_experience(db_session, agency, "Agency own tour")
    own = _host_booking(db_session, agency=agency, experience=experience)
    headers = _auth(agency)

    # Both sources count as upcoming, not as money earned yet.
    earnings = client.get("/api/v1/host/earnings", headers=headers)
    assert earnings.status_code == 200, earnings.text
    body = earnings.json()
    assert body["upcoming_bookings"] == 2
    assert body["completed_bookings"] == 0
    assert body["total_earnings"] == 0
    assert body["revenue_this_month"] == 0

    # When both tours complete, the agency's earnings include both.
    booking.status = BookingStatus.completed
    own.status = "completed"
    db_session.commit()

    earnings = client.get("/api/v1/host/earnings", headers=headers)
    body = earnings.json()
    assert body["completed_bookings"] == 2
    assert body["upcoming_bookings"] == 0
    assert body["total_earnings"] == 356.0
    assert body["revenue_this_month"] == 356.0

    summary = client.get("/api/v1/host/earnings/summary", headers=headers)
    assert summary.status_code == 200, summary.text
    detail = summary.json()
    assert detail["total_earnings"] == 356.0
    assert detail["avg_per_booking"] == 178.0
    assert detail["best_day"]["amount"] == 306.0
    assert {item["label"]: item["value"] for item in detail["by_experience"]} == {
        "Agency own tour": 50.0,
        "test tour": 306.0,
    }
