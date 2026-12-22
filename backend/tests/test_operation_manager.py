"""Tests for the Operation Manager role, authorization and workflows."""

import os
import secrets
from datetime import date, timedelta

import pytest

from app.core.roles import (
    ADMIN,
    CONTENT_MANAGER,
    CUSTOMER_SUPPORT,
    GUIDE,
    HOST,
    OPERATION_MANAGER,
    REGIONAL_HEAD,
    TRAVELER,
)
from app.core.security import create_access_token, get_password_hash
from app.models.booking import Booking
from app.models.guide import Guide
from app.models.host_guide import HostGuide
from app.models.message import Notification
from app.models.operation_manager import PaymentEvent, SpecialBookingRequest
from app.models.user import User
from app.services.guide_availability_service import GuideAvailabilityService

STRONG_PASSWORD = (
    os.environ.get("TEST_STRONG_PASSWORD") or secrets.token_urlsafe(16) + "Aa1@"
)
BASE = "/api/v1/operation-manager"


def _make_user(db_session, email: str, role: str, is_active: bool = True) -> User:
    user = User(
        email=email,
        hashed_password=get_password_hash(STRONG_PASSWORD),
        firstName=email.split("@")[0].replace(".", " ").title(),
        lastName="Test",
        role=role,
        is_active=is_active,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def _bearer(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _make_guide(db_session, email: str) -> tuple[User, Guide]:
    guide_user = _make_user(db_session, email, GUIDE)
    catalog = Guide(
        name=email.split("@")[0].title(),
        image="https://example.com/guide.jpg",
        role="Local guide",
        rating=4.5,
        reviews=3,
        bio="Experienced local guide",
        languages=["English"],
        cities=["Pokhara"],
        verified=True,
    )
    db_session.add(catalog)
    db_session.commit()
    db_session.refresh(catalog)
    return guide_user, catalog


def _future_day(days: int = 5) -> date:
    return date.today() + timedelta(days=days)


def _make_booking(
    db_session, traveler: User, guide_user_id=None, day=None, **overrides
) -> Booking:
    booking = Booking(
        user_id=traveler.id,
        guide_user_id=guide_user_id,
        experience_id=overrides.pop("experience_id", 42),
        experience_title=overrides.pop("experience_title", "Pokhara Lakeside Walk"),
        city=overrides.pop("city", "Pokhara"),
        date=day or _future_day(),
        guests=overrides.pop("guests", 2),
        price=overrides.pop("price", 25.0),
        total_price=overrides.pop("total_price", 50.0),
        currency=overrides.pop("currency", "EUR"),
        **overrides,
    )
    db_session.add(booking)
    db_session.commit()
    db_session.refresh(booking)
    return booking


class TestOperationManagerGuards:
    PROTECTED = [
        f"{BASE}/analytics/overview",
        f"{BASE}/analytics/agency-performance",
        f"{BASE}/analytics/guide-performance",
        f"{BASE}/analytics/booking-map",
        f"{BASE}/guides",
        f"{BASE}/guide-availability",
        f"{BASE}/special-bookings",
        f"{BASE}/payments/events",
    ]

    def test_anonymous_is_unauthenticated(self, client):
        for path in self.PROTECTED:
            assert client.get(path).status_code == 401

    @pytest.mark.parametrize(
        "role",
        [TRAVELER, GUIDE, HOST, CUSTOMER_SUPPORT, REGIONAL_HEAD, CONTENT_MANAGER],
    )
    def test_other_roles_are_forbidden(self, client, db_session, role: str):
        user = _make_user(db_session, f"{role}@example.com", role)
        for path in self.PROTECTED:
            response = client.get(path, headers=_bearer(user))
            assert response.status_code == 403, (role, path, response.text)

    def test_operation_manager_is_allowed(self, client, db_session):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        for path in self.PROTECTED:
            response = client.get(path, headers=_bearer(operator))
            assert response.status_code == 200, (path, response.text)

    def test_admin_is_implicitly_allowed(self, client, db_session):
        admin = _make_user(db_session, "admin@example.com", ADMIN)
        for path in self.PROTECTED:
            assert client.get(path, headers=_bearer(admin)).status_code == 200

    def test_suspended_operation_manager_is_forbidden(self, client, db_session):
        operator = _make_user(
            db_session, "suspended-ops@example.com", OPERATION_MANAGER, is_active=False
        )
        response = client.get(f"{BASE}/analytics/overview", headers=_bearer(operator))
        assert response.status_code == 403


class TestSpecialBookingRequests:
    def test_public_submission_creates_pending_request(self, client, db_session):
        day = _future_day(7)
        response = client.post(
            "/api/v1/special-booking-requests",
            json={
                "traveler_name": "Maya Traveller",
                "traveler_email": "maya@example.com",
                "traveler_phone": "+9779800000000",
                "experience_title": "Annapurna viewpoint trek",
                "city": "Pokhara",
                "region": "Gandaki",
                "preferred_date": day.isoformat(),
                "guests": 3,
                "budget": 300,
                "currency": "EUR",
                "message": "Sunrise start please.",
            },
        )
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["status"] == "ok"
        row = db_session.get(SpecialBookingRequest, body["id"])
        assert row is not None
        assert row.status == "pending"
        assert row.city == "Pokhara"
        assert row.preferred_date == day

    def test_public_submission_rejects_past_date(self, client):
        response = client.post(
            "/api/v1/special-booking-requests",
            json={
                "traveler_name": "Late Traveller",
                "traveler_email": "late@example.com",
                "preferred_date": (_future_day() - timedelta(days=30)).isoformat(),
            },
        )
        assert response.status_code == 422

    def test_auto_assignment_uses_availability_and_notifies_guide(
        self, client, db_session
    ):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        host = _make_user(db_session, "agency@example.com", HOST)
        guide_user, catalog = _make_guide(db_session, "guide@example.com")
        db_session.add(
            HostGuide(
                host_id=host.id,
                guide_user_id=guide_user.id,
                guide_id=catalog.id,
                full_name="Guide Test",
                email="guide@example.com",
                city="Pokhara",
                region="Gandaki",
                status="active",
            )
        )
        db_session.commit()
        day = _future_day(10)
        GuideAvailabilityService(db_session).set_dates(
            guide_user.id,
            [day.isoformat()],
            "available",
            max_slots=4,
            price_per_person=25,
        )

        created = client.post(
            "/api/v1/special-booking-requests",
            json={
                "traveler_name": "Asha Traveller",
                "traveler_email": "asha@example.com",
                "experience_title": "Lake walk",
                "city": "Pokhara",
                "region": "Gandaki",
                "preferred_date": day.isoformat(),
                "guests": 2,
            },
        )
        assert created.status_code == 201
        request_id = created.json()["id"]

        assigned = client.post(
            f"{BASE}/special-bookings/{request_id}/assign",
            json={},
            headers=_bearer(operator),
        )
        assert assigned.status_code == 200, assigned.text
        data = assigned.json()
        assert data["status"] == "assigned"
        assert data["assigned_guide_user_id"] == guide_user.id
        assert data["assigned_guide"]["name"]
        assert (
            db_session.query(Notification)
            .filter(
                Notification.user_id == guide_user.id,
                Notification.type == "special_booking_assigned",
            )
            .count()
            == 1
        )

    def test_auto_assignment_fails_when_no_guide_is_open(self, client, db_session):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        _make_guide(db_session, "closed-guide@example.com")
        created = client.post(
            "/api/v1/special-booking-requests",
            json={
                "traveler_name": "No Slot Traveller",
                "traveler_email": "noslot@example.com",
                "preferred_date": _future_day(12).isoformat(),
            },
        )
        assert created.status_code == 201
        response = client.post(
            f"{BASE}/special-bookings/{created.json()['id']}/assign",
            json={},
            headers=_bearer(operator),
        )
        assert response.status_code == 409

    def test_manual_assignment_rejects_unavailable_guide(self, client, db_session):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        guide_user, catalog = _make_guide(db_session, "busy-guide@example.com")
        db_session.add(
            HostGuide(
                host_id=operator.id,
                guide_user_id=guide_user.id,
                guide_id=catalog.id,
                full_name="Busy Guide",
                email="busy-guide@example.com",
                status="active",
            )
        )
        db_session.commit()
        created = client.post(
            "/api/v1/special-booking-requests",
            json={
                "traveler_name": "Busy Date Traveller",
                "traveler_email": "busydate@example.com",
                "preferred_date": _future_day(9).isoformat(),
            },
        )
        response = client.post(
            f"{BASE}/special-bookings/{created.json()['id']}/assign",
            json={"guide_id": guide_user.id},
            headers=_bearer(operator),
        )
        assert response.status_code == 409


class TestPaymentEvents:
    def test_successful_payment_updates_booking_and_redirects_guide(
        self, client, db_session
    ):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        traveler = _make_user(db_session, "traveller@example.com", TRAVELER)
        guide_user, _ = _make_guide(db_session, "paid-guide@example.com")
        booking = _make_booking(db_session, traveler, guide_user_id=guide_user.id)

        response = client.post(
            f"{BASE}/payments/events",
            json={
                "booking_id": booking.id,
                "method": "Khalti",
                "status": "paid",
                "amount": 50,
                "reference": "khalti-ref-001",
            },
            headers=_bearer(operator),
        )
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["status"] == "success"
        assert body["method"] == "khalti"
        assert body["guide_user_id"] == guide_user.id
        assert "redirected" in body["redirect_message"].lower()

        db_session.refresh(booking)
        assert booking.payment_status == "paid"
        assert booking.payment_method == "khalti"
        assert booking.paid_amount == 50
        assert booking.payment_reference == "khalti-ref-001"
        assert booking.paid_at is not None
        assert (
            db_session.query(Notification)
            .filter(
                Notification.user_id == guide_user.id,
                Notification.type == "payment_received",
            )
            .count()
            == 1
        )
        assert (
            db_session.query(Notification)
            .filter(
                Notification.user_id == traveler.id,
                Notification.type == "payment_confirmed",
            )
            .count()
            == 1
        )

        duplicate = client.post(
            f"{BASE}/payments/events",
            json={
                "booking_id": booking.id,
                "method": "khalti",
                "status": "success",
                "reference": "khalti-ref-001",
            },
            headers=_bearer(operator),
        )
        assert duplicate.status_code == 201
        assert duplicate.json()["duplicate"] is True
        assert db_session.query(PaymentEvent).count() == 1

    def test_unassigned_booking_payment_resolves_an_active_guide(
        self, client, db_session
    ):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        traveler = _make_user(db_session, "traveller@example.com", TRAVELER)
        guide_user, catalog = _make_guide(db_session, "fallback-guide@example.com")
        host = _make_user(db_session, "agency@example.com", HOST)
        db_session.add(
            HostGuide(
                host_id=host.id,
                guide_user_id=guide_user.id,
                guide_id=catalog.id,
                full_name="Fallback Guide",
                email="fallback-guide@example.com",
                status="active",
            )
        )
        db_session.commit()
        booking = _make_booking(db_session, traveler, guide_user_id=None)

        response = client.post(
            f"{BASE}/payments/events",
            json={
                "booking_id": booking.id,
                "method": "eSewa",
                "status": "success",
                "amount": 50,
            },
            headers=_bearer(operator),
        )
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["guide_user_id"] == guide_user.id
        db_session.refresh(booking)
        assert booking.guide_user_id == guide_user.id
        assert booking.payment_status == "paid"

    @pytest.mark.parametrize("method", ["bank_transfer", "card"])
    def test_all_supported_methods_are_accepted(self, client, db_session, method: str):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        traveler = _make_user(db_session, "traveller@example.com", TRAVELER)
        booking = _make_booking(db_session, traveler)
        response = client.post(
            f"{BASE}/payments/events",
            json={"booking_id": booking.id, "method": method, "status": "pending"},
            headers=_bearer(operator),
        )
        assert response.status_code == 201, response.text
        assert response.json()["method"] == method

    def test_unsupported_method_is_rejected(self, client, db_session):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        traveler = _make_user(db_session, "traveller@example.com", TRAVELER)
        booking = _make_booking(db_session, traveler)
        response = client.post(
            f"{BASE}/payments/events",
            json={"booking_id": booking.id, "method": "crypto"},
            headers=_bearer(operator),
        )
        assert response.status_code == 422

    def test_operation_manager_can_mark_pending_event_successful(
        self, client, db_session
    ):
        operator = _make_user(db_session, "operations@example.com", OPERATION_MANAGER)
        traveler = _make_user(db_session, "traveller@example.com", TRAVELER)
        guide_user, _ = _make_guide(db_session, "retry-guide@example.com")
        booking = _make_booking(db_session, traveler, guide_user_id=guide_user.id)
        created = client.post(
            f"{BASE}/payments/events",
            json={
                "booking_id": booking.id,
                "method": "bank_transfer",
                "status": "pending",
            },
            headers=_bearer(operator),
        )
        assert created.status_code == 201
        event_id = created.json()["id"]
        updated = client.patch(
            f"{BASE}/payments/events/{event_id}",
            json={"status": "success"},
            headers=_bearer(operator),
        )
        assert updated.status_code == 200, updated.text
        assert updated.json()["status"] == "success"
        assert updated.json()["guide_user_id"] == guide_user.id
        db_session.refresh(booking)
        assert booking.payment_status == "paid"
