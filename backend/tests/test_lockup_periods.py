"""Tests for the per-experience lockup period feature.

Covers the rule setup, the availability/booking guards, the guide exception
workflow, the Content Manager review queue, and override revocation without
disrupting existing bookings.
"""

from datetime import date, timedelta

import pytest
from fastapi import HTTPException

from app.core.enums import BookingStatus
from app.core.roles import ADMIN, CONTENT_MANAGER, CUSTOMER_SUPPORT, GUIDE, HOST, TRAVELER
from app.core.security import create_access_token, get_password_hash
from app.core.time import today_local
from app.models.booking import Booking
from app.models.experience_lockup import (
    LOCKUP_REQUEST_APPROVED,
    LOCKUP_REQUEST_CANCELLED,
    LOCKUP_REQUEST_PENDING,
    LOCKUP_REQUEST_REJECTED,
)
from app.models.guide_listing import GuideListing
from app.models.user import User
from app.schemas.booking import BookingCreate
from app.services.booking_service import BookingService
from app.services.guide_availability_service import (
    GuideAvailabilityService,
    invalidate_availability_cache,
)
from app.services.lockup_service import LockupService, lockup_window

BASE = "/api/v1/lockups"
LISTING_OFFSET = 200000
PASSWORD = "Guide@2024"


def _make_user(db, email: str, role: str) -> User:
    user = User(
        email=email,
        hashed_password=get_password_hash(PASSWORD),
        firstName=email.split("@")[0].title(),
        lastName="Tester",
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _bearer(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _make_listing(db, guide: User, title: str = "Bhaktapur Walk") -> GuideListing:
    listing = GuideListing(
        guide_user_id=guide.id,
        title=title,
        category="tour",
        city="Bhaktapur",
        description="A test experience.",
        duration="1 day",
        price=50.0,
        max_guests=10,
        is_active=True,
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return listing


def _seed(db):
    manager = _make_user(db, "lockup-manager@example.com", CONTENT_MANAGER)
    guide = _make_user(db, "lockup-guide@example.com", GUIDE)
    other_guide = _make_user(db, "lockup-guide2@example.com", GUIDE)
    traveller = _make_user(db, "lockup-traveller@example.com", TRAVELER)
    listing = _make_listing(db, guide)
    experience_id = LISTING_OFFSET + listing.id
    return manager, guide, other_guide, traveller, listing, experience_id


def _set_lockup(client, manager, experience_id, days, start_date=None, active=True):
    res = client.put(
        f"{BASE}/experiences/{experience_id}",
        json={
            "lockup_days": days,
            "experience_start_date": start_date,
            "is_active": active,
        },
        headers=_bearer(manager),
    )
    assert res.status_code == 200, res.text
    return res.json()


def _request(client, guide, experience_id, start, end, reason="Annual festival logistics."):
    return client.post(
        f"{BASE}/guide/requests",
        json={
            "experience_id": experience_id,
            "interval_start": start,
            "interval_end": end,
            "reason": reason,
        },
        headers=_bearer(guide),
    )


FUTURE_START = today_local() + timedelta(days=30)
LOCKUP_DAYS = 5
WINDOW_START = FUTURE_START - timedelta(days=LOCKUP_DAYS)
WINDOW_END = FUTURE_START - timedelta(days=1)


class TestLockupRules:
    def test_window_before_experience_start(self):
        start, end = lockup_window(FUTURE_START, 5)
        assert start == FUTURE_START - timedelta(days=5)
        assert end == FUTURE_START - timedelta(days=1)

    def test_rolling_window_without_start_date(self):
        today = today_local()
        start, end = lockup_window(None, 3, today)
        assert start == today
        assert end == today + timedelta(days=2)

    def test_content_manager_sets_and_lists_lockup(self, client, db_session):
        manager, _, _, _, _, experience_id = _seed(db_session)
        body = _set_lockup(
            client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat()
        )
        assert body["lockup_days"] == LOCKUP_DAYS
        assert body["window_start"] == WINDOW_START.isoformat()
        assert body["window_end"] == WINDOW_END.isoformat()

        listed = client.get(f"{BASE}/experiences", headers=_bearer(manager))
        assert listed.status_code == 200
        row = next(
            item for item in listed.json() if item["experience_id"] == experience_id
        )
        assert row["configured"] is True
        assert row["lockup_days"] == LOCKUP_DAYS
        assert row["window_start"] == WINDOW_START.isoformat()

    def test_unknown_experience_is_rejected(self, client, db_session):
        manager, *_ = _seed(db_session)
        res = client.put(
            f"{BASE}/experiences/999999999",
            json={"lockup_days": 3, "is_active": True},
            headers=_bearer(manager),
        )
        assert res.status_code == 404

    def test_invalid_days_are_rejected(self, client, db_session):
        manager, _, _, _, _, experience_id = _seed(db_session)
        res = client.put(
            f"{BASE}/experiences/{experience_id}",
            json={"lockup_days": 400, "is_active": True},
            headers=_bearer(manager),
        )
        assert res.status_code == 422

    @pytest.mark.parametrize("role", [GUIDE, TRAVELER, HOST, CUSTOMER_SUPPORT])
    def test_only_managers_configure_lockups(self, client, db_session, role):
        _, _, _, _, _, experience_id = _seed(db_session)
        outsider = _make_user(db_session, f"no-config-{role}@example.com", role)
        res = client.put(
            f"{BASE}/experiences/{experience_id}",
            json={"lockup_days": 3, "is_active": True},
            headers=_bearer(outsider),
        )
        assert res.status_code == 403

    def test_admin_is_implicitly_authorized(self, client, db_session):
        _, _, _, _, _, experience_id = _seed(db_session)
        admin = _make_user(db_session, "lockup-admin@example.com", ADMIN)
        body = _set_lockup(client, admin, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        assert body["lockup_days"] == LOCKUP_DAYS

    def test_deactivate_turns_lockup_off(self, client, db_session):
        manager, _, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        res = client.delete(f"{BASE}/experiences/{experience_id}", headers=_bearer(manager))
        assert res.status_code == 200
        assert res.json()["is_active"] is False
        assert res.json()["window_start"] is None


class TestAvailabilityGuard:
    def test_guide_cannot_open_locked_date(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        res = client.put(
            "/api/v1/guide/availability",
            json={
                "dates": [WINDOW_START.isoformat()],
                "status": "available",
                "experience_id": experience_id,
                "max_slots": 4,
                "price_per_person": 40.0,
            },
            headers=_bearer(guide),
        )
        assert res.status_code == 409
        assert "lockup period" in res.json()["detail"]

    def test_guide_can_open_date_outside_lockup(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        open_day = FUTURE_START + timedelta(days=2)
        res = client.put(
            "/api/v1/guide/availability",
            json={
                "dates": [open_day.isoformat()],
                "status": "available",
                "experience_id": experience_id,
                "max_slots": 4,
                "price_per_person": 40.0,
            },
            headers=_bearer(guide),
        )
        assert res.status_code == 200, res.text
        assert res.json()["changed"] == 1

    def test_shared_opening_is_blocked_when_any_lockup_covers(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        res = client.put(
            "/api/v1/guide/availability",
            json={"dates": [WINDOW_START.isoformat()], "status": "available"},
            headers=_bearer(guide),
        )
        assert res.status_code == 409

    def test_calendar_flags_locked_dates(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        res = client.get(
            "/api/v1/guide/availability",
            params={
                "start": WINDOW_START.isoformat(),
                "end": WINDOW_END.isoformat(),
                "experience_id": experience_id,
            },
            headers=_bearer(guide),
        )
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["lockup"]["lockup_days"] == LOCKUP_DAYS
        assert all(day["locked"] is True for day in body["days"])

    def test_applying_lockup_closes_open_dates_but_keeps_booked_dates(
        self, client, db_session
    ):
        manager, guide, _, traveller, listing, experience_id = _seed(db_session)
        service = GuideAvailabilityService(db_session)
        free_day = WINDOW_START
        booked_day = WINDOW_START + timedelta(days=1)
        service.set_dates(
            guide.id,
            [free_day.isoformat(), booked_day.isoformat()],
            "available",
            experience_id,
            max_slots=5,
            price_per_person=50.0,
        )
        db_session.add(
            Booking(
                user_id=traveller.id,
                guide_user_id=guide.id,
                experience_id=experience_id,
                experience_title=listing.title,
                city=listing.city,
                date=booked_day,
                guests=1,
                price=50.0,
                status=BookingStatus.upcoming,
            )
        )
        db_session.commit()
        invalidate_availability_cache()

        body = _set_lockup(
            client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat()
        )
        assert body["enforcement"]["closed"] == 1
        assert body["enforcement"]["kept_for_bookings"] == 1

        calendar = GuideAvailabilityService(db_session).calendar(
            guide.id, free_day, booked_day, experience_id
        )
        by_date = {entry["date"]: entry for entry in calendar}
        assert by_date[free_day.isoformat()]["status"] == "unavailable"
        assert by_date[booked_day.isoformat()]["status"] == "available"

    def test_closing_a_locked_date_is_always_allowed(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        day = FUTURE_START + timedelta(days=1)
        GuideAvailabilityService(db_session).set_dates(
            guide.id, [day.isoformat()], "available", experience_id, max_slots=4
        )
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        res = client.put(
            "/api/v1/guide/availability",
            json={
                "dates": [day.isoformat()],
                "status": "unavailable",
                "experience_id": experience_id,
            },
            headers=_bearer(guide),
        )
        assert res.status_code == 200, res.text


class TestExceptionWorkflow:
    def test_guide_submits_request_with_formal_reason(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        res = _request(
            client,
            guide,
            experience_id,
            WINDOW_START.isoformat(),
            WINDOW_END.isoformat(),
        )
        assert res.status_code == 201, res.text
        body = res.json()
        assert body["status"] == LOCKUP_REQUEST_PENDING
        assert body["reason"] == "Annual festival logistics."
        assert body["experience_title"] == "Bhaktapur Walk"
        assert body["guide_email"] == guide.email

    def test_reason_is_mandatory_and_formal(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        for reason in ("", "   ", "short", "too short"):
            res = _request(
                client,
                guide,
                experience_id,
                WINDOW_START.isoformat(),
                WINDOW_END.isoformat(),
                reason=reason,
            )
            assert res.status_code == 422, (reason, res.text)

    def test_interval_must_fall_inside_locked_window(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        outside = _request(
            client,
            guide,
            experience_id,
            (WINDOW_END + timedelta(days=1)).isoformat(),
            (WINDOW_END + timedelta(days=2)).isoformat(),
        )
        assert outside.status_code == 422
        spanning = _request(
            client,
            guide,
            experience_id,
            (WINDOW_START - timedelta(days=1)).isoformat(),
            WINDOW_END.isoformat(),
        )
        assert spanning.status_code == 422

    def test_request_requires_active_lockup(self, client, db_session):
        _, guide, _, _, _, experience_id = _seed(db_session)
        res = _request(
            client,
            guide,
            experience_id,
            WINDOW_START.isoformat(),
            WINDOW_END.isoformat(),
        )
        assert res.status_code == 422

    def test_past_interval_is_rejected(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        # Rolling lockup starts today, so a past date is outside the window too.
        _set_lockup(client, manager, experience_id, 5, None)
        res = _request(
            client,
            guide,
            experience_id,
            (today_local() - timedelta(days=1)).isoformat(),
            today_local().isoformat(),
        )
        assert res.status_code == 422

    def test_duplicate_pending_request_is_rejected(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        assert _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).status_code == 201
        again = _request(
            client,
            guide,
            experience_id,
            (WINDOW_START + timedelta(days=1)).isoformat(),
            WINDOW_END.isoformat(),
        )
        assert again.status_code == 409

    def test_guide_sees_only_own_requests_and_can_cancel_pending(self, client, db_session):
        manager, guide, other_guide, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        assert client.get(f"{BASE}/guide/requests", headers=_bearer(other_guide)).json() == []
        assert len(client.get(f"{BASE}/guide/requests", headers=_bearer(guide)).json()) == 1

        # Guide B cannot cancel Guide A's request.
        forbidden = client.post(
            f"{BASE}/guide/requests/{created['id']}/cancel", headers=_bearer(other_guide)
        )
        assert forbidden.status_code == 404
        cancelled = client.post(
            f"{BASE}/guide/requests/{created['id']}/cancel", headers=_bearer(guide)
        )
        assert cancelled.status_code == 200
        assert cancelled.json()["status"] == LOCKUP_REQUEST_CANCELLED

    def test_manager_approves_and_override_opens_dates(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()

        queue = client.get(f"{BASE}/requests?status=pending", headers=_bearer(manager))
        assert queue.status_code == 200
        assert [row["id"] for row in queue.json()] == [created["id"]]

        res = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "approve", "notes": "Festival stall approved."},
            headers=_bearer(manager),
        )
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["request"]["status"] == LOCKUP_REQUEST_APPROVED
        assert body["request"]["approved_start"] == WINDOW_START.isoformat()
        assert body["request"]["approved_end"] == WINDOW_END.isoformat()
        assert body["request"]["decided_by_role"] == CONTENT_MANAGER
        assert len(body["opened_dates"]) == LOCKUP_DAYS

        # The approved guide can now see those dates open and not locked.
        calendar = client.get(
            "/api/v1/guide/availability",
            params={
                "start": WINDOW_START.isoformat(),
                "end": WINDOW_END.isoformat(),
                "experience_id": experience_id,
            },
            headers=_bearer(guide),
        ).json()
        assert all(day["locked"] is False for day in calendar["days"])
        assert all(day["status"] == "available" for day in calendar["days"])

    def test_granted_override_allows_booking(self, client, db_session):
        manager, guide, _, traveller, listing, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        approve = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "approve"},
            headers=_bearer(manager),
        )
        assert approve.status_code == 200, approve.text
        booking = BookingService(db_session).create_booking(
            traveller.id,
            BookingCreate(
                experience_id=experience_id,
                experience_title=listing.title,
                city=listing.city,
                date=WINDOW_START,
                guests=1,
                price=50.0,
                guide_id=guide.id,
            ),
        )
        assert booking.experience_id == experience_id

    def test_booking_on_locked_date_is_refused_without_override(
        self, db_session
    ):
        manager, guide, _, traveller, listing, experience_id = _seed(db_session)
        # Open the date first, and add an active booking so the lockup keeps it
        # open; a *new* booking on the locked day must still be refused.
        service = GuideAvailabilityService(db_session)
        service.set_dates(
            guide.id,
            [WINDOW_START.isoformat()],
            "available",
            experience_id,
            max_slots=5,
            price_per_person=50.0,
        )
        db_session.add(
            Booking(
                user_id=traveller.id,
                guide_user_id=guide.id,
                experience_id=experience_id,
                experience_title=listing.title,
                city=listing.city,
                date=WINDOW_START,
                guests=1,
                price=50.0,
                status=BookingStatus.upcoming,
            )
        )
        db_session.commit()
        LockupService(db_session).upsert_lockup(
            manager,
            experience_id,
            LOCKUP_DAYS,
            FUTURE_START,
            True,
        )
        invalidate_availability_cache()
        with pytest.raises(HTTPException) as excinfo:
            BookingService(db_session).create_booking(
                traveller.id,
                BookingCreate(
                    experience_id=experience_id,
                    experience_title=listing.title,
                    city=listing.city,
                    date=WINDOW_START,
                    guests=1,
                    price=50.0,
                    guide_id=guide.id,
                ),
            )
        assert excinfo.value.status_code == 409
        assert "lockup period" in excinfo.value.detail

    def test_manager_can_narrow_override_interval(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        narrower_start = WINDOW_START + timedelta(days=1)
        narrower_end = WINDOW_START + timedelta(days=2)
        res = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={
                "action": "approve",
                "notes": "Only two days approved.",
                "override_start": narrower_start.isoformat(),
                "override_end": narrower_end.isoformat(),
            },
            headers=_bearer(manager),
        )
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["request"]["approved_start"] == narrower_start.isoformat()
        assert body["request"]["approved_end"] == narrower_end.isoformat()
        assert body["opened_dates"] == [
            narrower_start.isoformat(),
            narrower_end.isoformat(),
        ]

    def test_override_outside_locked_window_is_rejected(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        res = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={
                "action": "approve",
                "override_start": FUTURE_START.isoformat(),
                "override_end": (FUTURE_START + timedelta(days=1)).isoformat(),
            },
            headers=_bearer(manager),
        )
        assert res.status_code == 422

    def test_deny_requires_note_and_sets_rejected(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        no_note = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "deny"},
            headers=_bearer(manager),
        )
        assert no_note.status_code == 422
        denied = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "deny", "notes": "Overlaps a protected festival day."},
            headers=_bearer(manager),
        )
        assert denied.status_code == 200
        assert denied.json()["request"]["status"] == LOCKUP_REQUEST_REJECTED
        assert denied.json()["opened_dates"] == []

    def test_decided_request_cannot_be_decided_again(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        first = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "reject", "notes": "No."},
            headers=_bearer(manager),
        )
        assert first.status_code == 200
        second = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "approve"},
            headers=_bearer(manager),
        )
        assert second.status_code == 409

    @pytest.mark.parametrize("role", [GUIDE, TRAVELER, HOST, CUSTOMER_SUPPORT])
    def test_only_managers_review_requests(self, client, db_session, role):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        outsider = _make_user(db_session, f"no-review-{role}@example.com", role)
        assert client.get(f"{BASE}/requests", headers=_bearer(outsider)).status_code == 403
        res = client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "approve"},
            headers=_bearer(outsider),
        )
        assert res.status_code == 403

    def test_revoke_override_closes_free_dates_and_keeps_booked_dates(
        self, client, db_session
    ):
        manager, guide, _, traveller, listing, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        assert client.post(
            f"{BASE}/requests/{created['id']}/decision",
            json={"action": "approve"},
            headers=_bearer(manager),
        ).status_code == 200

        # A traveller books one of the override-opened dates.
        booked_day = WINDOW_START + timedelta(days=1)
        free_day = WINDOW_START
        db_session.add(
            Booking(
                user_id=traveller.id,
                guide_user_id=guide.id,
                experience_id=experience_id,
                experience_title=listing.title,
                city=listing.city,
                date=booked_day,
                guests=1,
                price=50.0,
                status=BookingStatus.accepted,
            )
        )
        db_session.commit()

        revoked = client.post(
            f"{BASE}/requests/{created['id']}/revoke",
            json={"notes": "Festival cancelled."},
            headers=_bearer(manager),
        )
        assert revoked.status_code == 200, revoked.text
        body = revoked.json()
        assert body["request"]["status"] == LOCKUP_REQUEST_CANCELLED
        assert free_day.isoformat() in body["closed_dates"]
        assert booked_day.isoformat() in body["kept_for_bookings"]

        calendar = GuideAvailabilityService(db_session).calendar(
            guide.id, free_day, booked_day, experience_id
        )
        by_date = {entry["date"]: entry for entry in calendar}
        assert by_date[free_day.isoformat()]["status"] == "unavailable"
        assert by_date[booked_day.isoformat()]["status"] == "available"

    def test_revoke_rejects_pending_request(self, client, db_session):
        manager, guide, _, _, _, experience_id = _seed(db_session)
        _set_lockup(client, manager, experience_id, LOCKUP_DAYS, FUTURE_START.isoformat())
        created = _request(
            client, guide, experience_id, WINDOW_START.isoformat(), WINDOW_END.isoformat()
        ).json()
        res = client.post(
            f"{BASE}/requests/{created['id']}/revoke",
            json={},
            headers=_bearer(manager),
        )
        assert res.status_code == 409
