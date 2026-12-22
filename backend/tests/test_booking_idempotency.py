"""Idempotency: a retried create with the same client reference returns the
same booking instead of holding the date twice."""

from datetime import date, timedelta

import pytest
from fastapi import HTTPException

from app.models.guide_listing import GuideListing
from app.schemas.booking import BookingCreate
from app.services.booking_service import BookingService
from app.services.guide_availability_service import GuideAvailabilityService

DAY = date.today() + timedelta(days=12)


def _user(db, email, role):
    from app.models.user import User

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


def test_same_client_reference_returns_same_booking(db_session):
    guide = _user(db_session, "guide-idem@example.com", "guide")
    traveller = _user(db_session, "traveller-idem@example.com", "traveler")
    listing = GuideListing(
        guide_user_id=guide.id,
        title="Idem trek",
        city="Kathmandu",
        category="trekking",
        description="d",
        duration="1 day",
        price=40.0,
        max_guests=10,
    )
    db_session.add(listing)
    db_session.commit()
    db_session.refresh(listing)
    experience_id = 200000 + listing.id
    GuideAvailabilityService(db_session).set_dates(
        guide.id,
        [DAY.isoformat()],
        "available",
        experience_id,
        max_slots=4,
        price_per_person=37.5,
    )

    ref = "client-ref-123"
    first = BookingService(db_session).create_booking(
        traveller.id,
        BookingCreate(
            experience_id=experience_id,
            experience_title="Idem trek",
            city="Kathmandu",
            date=DAY,
            guests=2,
            price=40.0,
            guide_id=guide.id,
            client_reference=ref,
        ),
    )
    second = BookingService(db_session).create_booking(
        traveller.id,
        BookingCreate(
            experience_id=experience_id,
            experience_title="Idem trek",
            city="Kathmandu",
            date=DAY,
            guests=2,
            price=40.0,
            guide_id=guide.id,
            client_reference=ref,
        ),
    )
    assert first.id == second.id
