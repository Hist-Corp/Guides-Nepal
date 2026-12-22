"""Guide-profile reviews: POST /reviews/ with a ``guide_id``.

The guide profile page has no experience in hand, so its "Leave a review" form
posts the guide instead.  The experience and the booking are resolved from the
traveller's own completed booking with that guide, and the review is listed back
under the same ``guide_id`` the profile page reads.
"""

from datetime import date, datetime, timedelta

from app.core.enums import BookingStatus
from app.core.roles import GUIDE, TRAVELER
from app.core.security import create_access_token
from app.models.booking import Booking
from app.models.user import User

EXPERIENCE_ID = 200016


def _user(db, email: str, role: str) -> User:
    user = User(
        email=email,
        firstName=role.title(),
        lastName="Test",
        hashed_password="not-a-real-hash",
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _booking(
    db,
    traveler: User,
    guide: User,
    *,
    status: BookingStatus = BookingStatus.completed,
    completed_at: datetime | None = datetime(2024, 1, 1, 12, 0),
) -> Booking:
    booking = Booking(
        user_id=traveler.id,
        guide_user_id=guide.id,
        experience_id=EXPERIENCE_ID,
        experience_title="Chhapiya Village Walk",
        city="Kathmandu",
        date=date.today() - timedelta(days=2),
        guests=1,
        price=380.0,
        total_price=380.0,
        status=status,
        completed_at=completed_at,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def test_guide_review_is_tied_to_the_completed_booking(client, db_session):
    guide = _user(db_session, "sujal@example.com", GUIDE)
    traveler = _user(db_session, "traveler@example.com", TRAVELER)
    booking = _booking(db_session, traveler, guide)

    response = client.post(
        "/api/v1/reviews/",
        json={"guide_id": guide.id, "rating": 4, "comment": "Test Review"},
        headers=_auth(traveler),
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["guide_id"] == guide.id
    assert body["experience_id"] == booking.experience_id
    assert body["booking_id"] == booking.id
    assert body["user_id"] == traveler.id
    assert body["rating"] == 4
    assert body["comment"] == "Test Review"

    listed = client.get(f"/api/v1/reviews/?guide_id={guide.id}")
    assert listed.status_code == 200
    assert [(r["rating"], r["comment"]) for r in listed.json()] == [(4, "Test Review")]


def test_guide_review_needs_a_completed_booking(client, db_session):
    guide = _user(db_session, "guide2@example.com", GUIDE)
    traveler = _user(db_session, "traveler2@example.com", TRAVELER)
    _booking(
        db_session,
        traveler,
        guide,
        status=BookingStatus.upcoming,
        completed_at=None,
    )

    response = client.post(
        "/api/v1/reviews/",
        json={"guide_id": guide.id, "rating": 4, "comment": "Test Review"},
        headers=_auth(traveler),
    )

    assert response.status_code == 403
    assert client.get(f"/api/v1/reviews/?guide_id={guide.id}").json() == []


def test_guide_eligibility_matches_what_the_post_accepts(client, db_session):
    guide = _user(db_session, "guide5@example.com", GUIDE)
    traveler = _user(db_session, "traveler5@example.com", TRAVELER)
    eligibility = f"/api/v1/reviews/can-review?guide_id={guide.id}"

    assert (
        client.get(eligibility, headers=_auth(traveler)).json()["can_review"] is False
    )

    _booking(db_session, traveler, guide)
    allowed = client.get(eligibility, headers=_auth(traveler))
    assert allowed.status_code == 200
    assert allowed.json()["can_review"] is True

    posted = client.post(
        "/api/v1/reviews/",
        json={"guide_id": guide.id, "rating": 4, "comment": "Test Review"},
        headers=_auth(traveler),
    )
    assert posted.status_code == 201, posted.text

    assert (
        client.get(eligibility, headers=_auth(traveler)).json()["can_review"] is False
    )


def test_guide_review_rejects_another_travellers_booking(client, db_session):
    guide = _user(db_session, "guide3@example.com", GUIDE)
    booker = _user(db_session, "booker@example.com", TRAVELER)
    stranger = _user(db_session, "stranger@example.com", TRAVELER)
    _booking(db_session, booker, guide)

    response = client.post(
        "/api/v1/reviews/",
        json={"guide_id": guide.id, "rating": 5, "comment": "Not mine"},
        headers=_auth(stranger),
    )

    assert response.status_code == 403


def test_guide_review_is_posted_once(client, db_session):
    guide = _user(db_session, "guide4@example.com", GUIDE)
    traveler = _user(db_session, "traveler4@example.com", TRAVELER)
    _booking(db_session, traveler, guide)

    first = client.post(
        "/api/v1/reviews/",
        json={"guide_id": guide.id, "rating": 4, "comment": "Test Review"},
        headers=_auth(traveler),
    )
    second = client.post(
        "/api/v1/reviews/",
        json={"guide_id": guide.id, "rating": 5, "comment": "Again"},
        headers=_auth(traveler),
    )

    assert first.status_code == 201, first.text
    assert second.status_code == 409
    assert len(client.get(f"/api/v1/reviews/?guide_id={guide.id}").json()) == 1
