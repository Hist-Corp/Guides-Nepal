"""Operation Manager business logic.

Covers the four operational areas:

1. Analytics: overview counts, agency performance, guide performance and a
   traveller → guide → geographic-area booking map.
2. Payments: receive payment events for travellers (Khalti, eSewa, bank
   transfer, card) and redirect successful payments to the suitable guide.
3. Special booking requests: list requests submitted from the public
   frontend and assign them to available guides using the existing opt-in
   availability calendar and host/guide assignment links.
4. Guide availability monitor: open slots and availability by date for every
   active guide, read from ``GuideAvailabilityService`` (the same source of
   truth bookings are validated against).
"""

from __future__ import annotations

import json
import logging
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, aliased

from app.core.roles import GUIDE, HOST
from app.core.time import today_local
from app.models.booking import Booking, HostExperience
from app.models.guide import Guide
from app.models.guide_listing import GuideProfile, GuideListing
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.message import Notification
from app.models.operation_manager import (
    PAYMENT_METHODS,
    PAYMENT_STATUSES,
    SPECIAL_REQUEST_STATUSES,
    PaymentEvent,
    SpecialBookingRequest,
)
from app.models.review import Review
from app.models.user import User
from app.services.booking_service import BookingService
from app.services.guide_availability_service import (
    GuideAvailabilityService,
    invalidate_availability_cache,
)

logger = logging.getLogger(__name__)

HOST_EXPERIENCE_ID_OFFSET = 100000

_METHOD_ALIASES = {
    "khalti": "khalti",
    "e_sewa": "esewa",
    "esewa": "esewa",
    "bank": "bank_transfer",
    "banktransfer": "bank_transfer",
    "bank_transfer": "bank_transfer",
    "bank-transfer": "bank_transfer",
    "bank transfer": "bank_transfer",
    "card": "card",
    "credit_card": "card",
    "debit_card": "card",
    "visa": "card",
    "mastercard": "card",
}

_STATUS_ALIASES = {
    "paid": "success",
    "completed": "success",
    "complete": "success",
    "success": "success",
    "succeeded": "success",
    "pending": "pending",
    "initiated": "pending",
    "processing": "pending",
    "failed": "failed",
    "failure": "failed",
    "cancelled": "failed",
    "canceled": "failed",
    "declined": "failed",
    "refunded": "refunded",
    "refund": "refunded",
}


def normalize_payment_method(value: str) -> str:
    cleaned = (value or "").strip().lower().replace(" ", "_")
    method = _METHOD_ALIASES.get(cleaned) or _METHOD_ALIASES.get(
        cleaned.replace("_", "")
    )
    if method not in PAYMENT_METHODS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Unsupported payment method '{value}'. "
                f"Supported: {', '.join(PAYMENT_METHODS)}."
            ),
        )
    return method


def normalize_payment_status(value: str) -> str:
    cleaned = (value or "").strip().lower()
    status = _STATUS_ALIASES.get(cleaned)
    if status not in PAYMENT_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Unsupported payment status '{value}'. "
                f"Supported: {', '.join(PAYMENT_STATUSES)}."
            ),
        )
    return status


def _display_name(user: Optional[User]) -> str:
    if user is None:
        return "Unknown"
    name = f"{user.firstName or ''} {user.lastName or ''}".strip()
    return name or user.email


def _status_value(booking: Booking) -> str:
    return str(getattr(booking.status, "value", booking.status))


def _booking_amount(booking: Booking) -> float:
    if booking.total_price is not None:
        return float(booking.total_price or 0.0)
    return float(booking.price or 0.0) * int(booking.guests or 1)


def _is_revenue_status(status: str) -> bool:
    return status not in {"cancelled", "rejected"}


class OperationManagerService:
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------ helpers

    def _notify(
        self,
        user_id: int,
        notification_type: str,
        title: str,
        body: str,
        data: dict,
    ) -> None:
        try:
            self.db.add(
                Notification(
                    user_id=int(user_id),
                    type=notification_type,
                    title=title,
                    body=body,
                    data=json.dumps(data, default=str),
                    is_read=False,
                )
            )
        except Exception as exc:  # noqa: BLE001 - notifications are best effort
            logger.warning("Could not queue notification for user %s: %s", user_id, exc)

    def _guide_info(self, user_id: Optional[int]) -> dict:
        """Catalog profile, ownership link and area details for a guide account."""
        info = {
            "guide_id": None,
            "name": None,
            "cities": [],
            "region": None,
            "rating": 0.0,
            "reviews": 0,
        }
        if user_id is None:
            return info
        link = (
            self.db.query(HostGuide)
            .filter(
                HostGuide.guide_user_id == int(user_id),
                HostGuide.status == "active",
            )
            .order_by(HostGuide.id.desc())
            .first()
        )
        guide = self.db.get(Guide, link.guide_id) if link and link.guide_id else None
        if guide is None and link is None:
            guide = (
                self.db.query(Guide)
                .join(HostGuide, HostGuide.guide_id == Guide.id)
                .filter(HostGuide.guide_user_id == int(user_id))
                .order_by(HostGuide.id.desc())
                .first()
            )
        profile = (
            self.db.query(GuideProfile)
            .filter(GuideProfile.guide_user_id == int(user_id))
            .first()
        )
        user = self.db.get(User, int(user_id))
        cities = list(guide.cities or []) if guide else []
        if not cities and profile:
            cities = list(profile.cities or [])
        if not cities and link and link.city:
            cities = [link.city]
        region = (link.region if link else None) or (user.region if user else None)
        info.update(
            {
                "guide_id": int(guide.id) if guide else None,
                "name": guide.name if guide else _display_name(user),
                "cities": cities,
                "region": region,
                "rating": float(guide.rating or 0.0) if guide else 0.0,
                "reviews": int(guide.reviews or 0) if guide else 0,
            }
        )
        return info

    @staticmethod
    def _guide_rating_from_reviews(reviews: list[Review]) -> float:
        if not reviews:
            return 0.0
        return round(sum(int(r.rating or 0) for r in reviews) / len(reviews), 2)

    # --------------------------------------------------------------- analytics

    def overview(self) -> dict:
        bookings = self.db.query(Booking).all()
        revenue = round(
            sum(
                _booking_amount(b)
                for b in bookings
                if _is_revenue_status(_status_value(b))
            ),
            2,
        )
        paid_revenue = round(
            sum(
                float(b.paid_amount or 0.0)
                for b in bookings
                if b.payment_status == "paid"
            ),
            2,
        )
        cities = Counter(
            (b.city or "Unassigned").strip() or "Unassigned" for b in bookings
        )
        return {
            "agencies": self.db.query(User).filter(User.role == HOST).count(),
            "guides": self.db.query(User)
            .filter(User.role == GUIDE, User.is_active.is_(True))
            .count(),
            "bookings": len(bookings),
            "revenue": revenue,
            "paid_revenue": paid_revenue,
            "paid_bookings": sum(1 for b in bookings if b.payment_status == "paid"),
            "pending_payments": sum(
                1
                for b in bookings
                if (b.payment_status or "unpaid") in {"unpaid", "pending"}
            ),
            "special_requests_total": self.db.query(SpecialBookingRequest).count(),
            "special_requests_pending": self.db.query(SpecialBookingRequest)
            .filter(SpecialBookingRequest.status == "pending")
            .count(),
            "payment_events_total": self.db.query(PaymentEvent).count(),
            "payment_events_success": self.db.query(PaymentEvent)
            .filter(PaymentEvent.status == "success")
            .count(),
            "top_areas": [
                {"area": area, "count": count} for area, count in cities.most_common(5)
            ],
        }

    def agency_performance(self) -> list[dict]:
        hosts = (
            self.db.query(User).filter(User.role == HOST).order_by(User.id.asc()).all()
        )
        results: list[dict] = []
        for host in hosts:
            links = self.db.query(HostGuide).filter(HostGuide.host_id == host.id).all()
            guide_accounts = sorted(
                {int(link.guide_user_id) for link in links if link.guide_user_id}
            )
            guide_catalog_ids = sorted(
                {int(link.guide_id) for link in links if link.guide_id}
            )
            experiences = (
                self.db.query(HostExperience)
                .filter(HostExperience.host_id == host.id)
                .all()
            )
            public_ids = [HOST_EXPERIENCE_ID_OFFSET + int(e.id) for e in experiences]
            booking_filters = [Booking.agency_id == host.id]
            if public_ids:
                booking_filters.append(Booking.experience_id.in_(public_ids))
            bookings = self.db.query(Booking).filter(or_(*booking_filters)).all()
            active_bookings = [
                b for b in bookings if _is_revenue_status(_status_value(b))
            ]
            reviews = (
                self.db.query(Review)
                .filter(
                    Review.guide_id.in_(guide_accounts),
                    Review.status == "published",
                )
                .all()
                if guide_accounts
                else []
            )
            results.append(
                {
                    "agency_id": host.id,
                    "name": _display_name(host),
                    "email": host.email,
                    "region": host.region,
                    "city": experiences[0].city if experiences else host.region,
                    "active": bool(host.is_active),
                    "guides_count": len(guide_accounts),
                    "catalog_guides_count": len(guide_catalog_ids),
                    "experiences_count": len(experiences),
                    "active_experiences": sum(1 for e in experiences if e.is_active),
                    "bookings_count": len(bookings),
                    "completed_bookings": sum(
                        1 for b in bookings if _status_value(b) == "completed"
                    ),
                    "revenue": round(
                        sum(_booking_amount(b) for b in active_bookings), 2
                    ),
                    "paid_revenue": round(
                        sum(
                            float(b.paid_amount or 0.0)
                            for b in bookings
                            if b.payment_status == "paid"
                        ),
                        2,
                    ),
                    "rating": self._guide_rating_from_reviews(reviews),
                    "reviews_count": len(reviews),
                }
            )
        results.sort(
            key=lambda row: (-row["revenue"], -row["bookings_count"], row["name"])
        )
        return results

    def guide_performance(self) -> list[dict]:
        guides = (
            self.db.query(User).filter(User.role == GUIDE).order_by(User.id.asc()).all()
        )
        results: list[dict] = []
        for guide_user in guides:
            info = self._guide_info(guide_user.id)
            bookings = (
                self.db.query(Booking)
                .filter(Booking.guide_user_id == guide_user.id)
                .all()
            )
            statuses = Counter(_status_value(b) for b in bookings)
            active_bookings = [
                b for b in bookings if _is_revenue_status(_status_value(b))
            ]
            listings_count = (
                self.db.query(GuideListing)
                .filter(
                    GuideListing.guide_user_id == guide_user.id,
                    GuideListing.is_active.is_(True),
                )
                .count()
            )
            results.append(
                {
                    "guide_user_id": guide_user.id,
                    "guide_id": info["guide_id"],
                    "name": info["name"] or _display_name(guide_user),
                    "email": guide_user.email,
                    "region": info["region"],
                    "cities": info["cities"],
                    "active": bool(guide_user.is_active),
                    "listings_count": listings_count,
                    "bookings_count": len(bookings),
                    "accepted_bookings": statuses.get("accepted", 0),
                    "completed_bookings": statuses.get("completed", 0),
                    "cancelled_bookings": statuses.get("cancelled", 0)
                    + statuses.get("rejected", 0),
                    "upcoming_bookings": statuses.get("upcoming", 0),
                    "guests_served": sum(
                        int(b.guests or 0)
                        for b in bookings
                        if statuses and _status_value(b) == "completed"
                    ),
                    "revenue": round(
                        sum(_booking_amount(b) for b in active_bookings), 2
                    ),
                    "paid_revenue": round(
                        sum(
                            float(b.paid_amount or 0.0)
                            for b in bookings
                            if b.payment_status == "paid"
                        ),
                        2,
                    ),
                    "rating": info["rating"],
                    "reviews_count": info["reviews"],
                }
            )
        results.sort(
            key=lambda row: (-row["revenue"], -row["bookings_count"], row["name"])
        )
        return results

    def booking_map(
        self,
        city: Optional[str] = None,
        region: Optional[str] = None,
        status: Optional[str] = None,
    ) -> dict:
        traveler = aliased(User)
        guide_user = aliased(User)
        query = (
            self.db.query(Booking, traveler, guide_user)
            .join(traveler, Booking.user_id == traveler.id)
            .outerjoin(guide_user, Booking.guide_user_id == guide_user.id)
        )
        if status:
            try:
                from app.models.booking import BookingStatus

                query = query.filter(Booking.status == BookingStatus(status))
            except ValueError:
                raise HTTPException(status_code=422, detail="Invalid booking status")
        rows = query.order_by(Booking.date.desc(), Booking.id.desc()).all()

        mappings: list[dict] = []
        for booking, traveler_user, guide in rows:
            info = self._guide_info(booking.guide_user_id)
            area_city = (booking.city or "").strip()
            area_region = (info["region"] or "").strip()
            if city and city.strip().lower() not in area_city.lower():
                continue
            if (
                region
                and region.strip().lower()
                not in {
                    area_region.lower(),
                    area_city.lower(),
                }
                and region.strip().lower() not in area_city.lower()
            ):
                continue
            mappings.append(
                {
                    "booking_id": booking.id,
                    "traveler": {
                        "id": traveler_user.id,
                        "name": _display_name(traveler_user),
                        "email": traveler_user.email,
                        "phone": traveler_user.phone or booking.contact_phone,
                    },
                    "guide": (
                        {
                            "user_id": guide.id,
                            "catalog_guide_id": info["guide_id"],
                            "name": info["name"] or _display_name(guide),
                            "email": guide.email,
                            "cities": info["cities"],
                            "region": info["region"],
                        }
                        if guide is not None
                        else None
                    ),
                    "area": {
                        "city": area_city or None,
                        "region": area_region or None,
                        "guide_cities": info["cities"],
                    },
                    "experience_title": booking.experience_title,
                    "date": booking.date.isoformat() if booking.date else None,
                    "checkout": (
                        booking.checkout.isoformat() if booking.checkout else None
                    ),
                    "guests": int(booking.guests or 0),
                    "status": _status_value(booking),
                    "total_price": round(_booking_amount(booking), 2),
                    "currency": booking.currency or "EUR",
                    "payment_status": booking.payment_status or "unpaid",
                    "payment_method": booking.payment_method,
                    "agency_id": booking.agency_id,
                    "created_at": (
                        booking.created_at.isoformat() if booking.created_at else None
                    ),
                }
            )

        area_counts = Counter(item["area"]["city"] or "Unassigned" for item in mappings)
        region_counts = Counter(
            item["area"]["region"] or "Unassigned" for item in mappings
        )
        return {
            "total": len(mappings),
            "mappings": mappings,
            "area_summary": [
                {"area": area, "bookings": count}
                for area, count in area_counts.most_common()
            ],
            "region_summary": [
                {"region": region_name, "bookings": count}
                for region_name, count in region_counts.most_common()
            ],
        }

    # --------------------------------------------------------- guide directory

    def list_guides(self) -> list[dict]:
        guides = (
            self.db.query(User)
            .filter(User.role == GUIDE, User.is_active.is_(True))
            .order_by(User.id.asc())
            .all()
        )
        results = []
        for user in guides:
            info = self._guide_info(user.id)
            results.append(
                {
                    "id": user.id,
                    "catalog_guide_id": info["guide_id"],
                    "name": info["name"] or _display_name(user),
                    "email": user.email,
                    "phone": user.phone,
                    "region": info["region"],
                    "cities": info["cities"],
                    "rating": info["rating"],
                    "reviews": info["reviews"],
                }
            )
        return results

    def guide_availability_monitor(
        self,
        start: Optional[str] = None,
        end: Optional[str] = None,
        city: Optional[str] = None,
        region: Optional[str] = None,
        guide_id: Optional[int] = None,
    ) -> dict:
        availability = GuideAvailabilityService(self.db)
        today = today_local()
        if start or end:
            default_end = today + timedelta(days=14)
            try:
                start_date, end_date = availability.parse_range(
                    start or today.isoformat(),
                    end or default_end.isoformat(),
                )
            except ValueError as exc:
                raise HTTPException(status_code=422, detail=str(exc))
        else:
            start_date = today
            end_date = today + timedelta(days=14)
        if (end_date - start_date).days > 90:
            raise HTTPException(
                status_code=422, detail="Availability range cannot exceed 91 days."
            )

        query = self.db.query(User).filter(User.role == GUIDE)
        if guide_id is not None:
            account_ids = BookingService(self.db)._guide_user_ids(int(guide_id))
            if not account_ids:
                user = (
                    self.db.query(User)
                    .filter(
                        User.id == int(guide_id),
                        User.role == GUIDE,
                        User.is_active.is_(True),
                    )
                    .first()
                )
                account_ids = [int(user.id)] if user else []
            if not account_ids:
                raise HTTPException(status_code=404, detail="Guide not found")
            query = query.filter(User.id.in_(account_ids))
        guides = query.order_by(User.id.asc()).all()

        cards: list[dict] = []
        for guide_user in guides:
            info = self._guide_info(guide_user.id)
            cities = info["cities"]
            if city and not any(city.strip().lower() in c.lower() for c in cities):
                continue
            if (
                region
                and (info["region"] or "").strip().lower() != region.strip().lower()
            ):
                continue
            try:
                days = availability.calendar(guide_user.id, start_date, end_date)
            except (
                Exception
            ) as exc:  # noqa: BLE001 - one bad calendar must not break the view
                logger.warning(
                    "Availability monitor failed for guide %s: %s", guide_user.id, exc
                )
                days = []
            open_slots = [
                {
                    "date": day["date"],
                    "status": day["status"],
                    "remaining": day["remaining"],
                    "capacity": day["capacity"],
                    "price_per_person": day["price_per_person"],
                    "bookings": day["bookings"],
                    "guests": day["guests"],
                }
                for day in days
                if day["status"] in {"available", "booked"}
                and (day["status"] == "available" or day["capacity"] is not None)
            ]
            available_days = [
                slot for slot in open_slots if slot["status"] == "available"
            ]
            cards.append(
                {
                    "guide_user_id": guide_user.id,
                    "guide_id": info["guide_id"],
                    "name": info["name"] or _display_name(guide_user),
                    "email": guide_user.email,
                    "region": info["region"],
                    "cities": cities,
                    "active": bool(guide_user.is_active),
                    "rating": info["rating"],
                    "reviews": info["reviews"],
                    "open_days_count": len(available_days),
                    "booked_days_count": sum(
                        1 for slot in open_slots if slot["status"] == "booked"
                    ),
                    "open_slots_total": sum(
                        int(slot["capacity"] or 0) for slot in available_days
                    ),
                    "remaining_slots_total": sum(
                        int(slot["remaining"] or 0) for slot in available_days
                    ),
                    "open_slots": open_slots,
                }
            )
        cards.sort(key=lambda card: (-card["open_days_count"], card["name"]))
        return {
            "start": start_date.isoformat(),
            "end": end_date.isoformat(),
            "guides": cards,
        }

    # -------------------------------------------------- special booking requests

    def _serialize_special_request(self, row: SpecialBookingRequest) -> dict:
        guide = (
            self.db.get(User, row.assigned_guide_user_id)
            if row.assigned_guide_user_id
            else None
        )
        info = self._guide_info(row.assigned_guide_user_id)
        return {
            "id": row.id,
            "user_id": row.user_id,
            "traveler_name": row.traveler_name,
            "traveler_email": row.traveler_email,
            "traveler_phone": row.traveler_phone,
            "experience_id": row.experience_id,
            "experience_title": row.experience_title,
            "city": row.city,
            "region": row.region,
            "preferred_date": (
                row.preferred_date.isoformat() if row.preferred_date else None
            ),
            "guests": row.guests,
            "budget": row.budget,
            "currency": row.currency,
            "message": row.message,
            "status": row.status,
            "assigned_guide_user_id": row.assigned_guide_user_id,
            "assigned_guide": (
                {
                    "user_id": guide.id,
                    "catalog_guide_id": info["guide_id"],
                    "name": info["name"] or _display_name(guide),
                    "email": guide.email,
                    "cities": info["cities"],
                    "region": info["region"],
                }
                if guide is not None
                else None
            ),
            "assigned_at": row.assigned_at.isoformat() if row.assigned_at else None,
            "assigned_by": row.assigned_by,
            "assignment_note": row.assignment_note,
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        }

    def create_special_request(self, payload, user: Optional[User] = None) -> dict:
        if payload.preferred_date and payload.preferred_date < today_local():
            raise HTTPException(
                status_code=422, detail="Preferred date cannot be in the past."
            )
        row = SpecialBookingRequest(
            user_id=int(user.id) if user is not None else None,
            traveler_name=payload.traveler_name.strip(),
            traveler_email=str(payload.traveler_email).strip().lower(),
            traveler_phone=(payload.traveler_phone or "").strip() or None,
            experience_id=payload.experience_id,
            experience_title=(payload.experience_title or "").strip() or None,
            city=(payload.city or "").strip() or None,
            region=(payload.region or "").strip() or None,
            preferred_date=payload.preferred_date,
            guests=int(payload.guests or 1),
            budget=payload.budget,
            currency=(payload.currency or "EUR").upper()[:3],
            message=(payload.message or "").strip() or None,
            status="pending",
        )
        self.db.add(row)
        self.db.commit()
        self.db.refresh(row)
        logger.info("Special booking request created id=%s", row.id)
        return self._serialize_special_request(row)

    def list_special_requests(self, status: Optional[str] = None) -> list[dict]:
        query = self.db.query(SpecialBookingRequest)
        if status:
            if status not in SPECIAL_REQUEST_STATUSES:
                raise HTTPException(status_code=422, detail="Invalid request status")
            query = query.filter(SpecialBookingRequest.status == status)
        rows = query.order_by(
            SpecialBookingRequest.created_at.desc(), SpecialBookingRequest.id.desc()
        ).all()
        return [self._serialize_special_request(row) for row in rows]

    def _explicit_guide_accounts(self, guide_id: int) -> list[int]:
        accounts = BookingService(self.db)._guide_user_ids(int(guide_id))
        if not accounts:
            user = (
                self.db.query(User)
                .filter(
                    User.id == int(guide_id),
                    User.role == GUIDE,
                    User.is_active.is_(True),
                )
                .first()
            )
            if user is not None:
                accounts = [int(user.id)]
        if not accounts:
            raise HTTPException(
                status_code=422, detail="Guide not found or not active."
            )
        return accounts

    def _available_account_on(
        self, account_ids: list[int], day: date, experience_id: Optional[int]
    ) -> Optional[int]:
        availability = GuideAvailabilityService(self.db)
        for account_id in account_ids:
            user = self.db.get(User, account_id)
            if user is None or user.role != GUIDE or not user.is_active:
                continue
            entry = availability.day_entry(account_id, day, experience_id)
            if entry.get("status") == "available":
                return int(account_id)
        return None

    def _auto_select_guide(self, row: SpecialBookingRequest) -> int:
        availability = GuideAvailabilityService(self.db)
        candidates: list[int] = []
        preferred_day = row.preferred_date
        if preferred_day is not None:
            open_scopes = availability.open_guides(preferred_day)
            active_ids = {
                int(user_id)
                for (user_id,) in self.db.query(User.id)
                .filter(
                    User.id.in_(list(open_scopes.keys()) or [-1]),
                    User.role == GUIDE,
                    User.is_active.is_(True),
                )
                .all()
            }
            for account_id, raw in open_scopes.items():
                if int(account_id) not in active_ids:
                    continue
                if row.experience_id and not availability.opens(
                    raw, int(row.experience_id)
                ):
                    continue
                entry = availability.day_entry(
                    int(account_id), preferred_day, row.experience_id
                )
                if entry.get("status") == "available":
                    candidates.append(int(account_id))
            if not candidates:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"No guide has an open slot on {preferred_day.isoformat()} "
                        "for this request."
                    ),
                )
        else:
            candidates = [
                int(user.id)
                for user in self.db.query(User)
                .filter(User.role == GUIDE, User.is_active.is_(True))
                .all()
            ]
            if not candidates:
                raise HTTPException(
                    status_code=409, detail="No active guides available."
                )

        requested_city = (row.city or "").strip().lower()
        requested_region = (row.region or "").strip().lower()

        def score(account_id: int) -> tuple:
            info = self._guide_info(account_id)
            cities = [str(c).strip().lower() for c in info["cities"]]
            region = (info["region"] or "").strip().lower()
            city_match = bool(requested_city) and any(
                requested_city in c or c in requested_city for c in cities
            )
            region_match = bool(requested_region) and requested_region == region
            return (
                0 if city_match else 1,
                0 if region_match else 1,
                -float(info["rating"] or 0.0),
                -int(info["reviews"] or 0),
                account_id,
            )

        return sorted(candidates, key=score)[0]

    def assign_special_request(
        self, request_id: int, payload, actor: Optional[User] = None
    ) -> dict:
        row = self.db.get(SpecialBookingRequest, request_id)
        if row is None:
            raise HTTPException(
                status_code=404, detail="Special booking request not found"
            )
        if row.status in {"cancelled", "rejected", "completed"}:
            raise HTTPException(
                status_code=409,
                detail=f"Request is {row.status} and cannot be assigned.",
            )

        if payload.guide_id is not None:
            accounts = self._explicit_guide_accounts(int(payload.guide_id))
            chosen: Optional[int] = accounts[0]
            if row.preferred_date is not None:
                chosen = self._available_account_on(
                    accounts, row.preferred_date, row.experience_id
                )
                if chosen is None:
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            "The selected guide is not available on "
                            f"{row.preferred_date.isoformat()}. Choose an available guide."
                        ),
                    )
        else:
            chosen = self._auto_select_guide(row)

        guide = self.db.get(User, chosen)
        if guide is None or not guide.is_active:
            raise HTTPException(status_code=409, detail="Selected guide is not active")
        info = self._guide_info(chosen)
        row.assigned_guide_user_id = int(chosen)
        row.status = "assigned"
        row.assigned_at = datetime.now(UTC)
        row.assigned_by = int(actor.id) if actor is not None else None
        if payload.note:
            row.assignment_note = payload.note.strip()

        when = (
            row.preferred_date.isoformat() if row.preferred_date else "flexible dates"
        )
        place = row.city or row.region or "Nepal"
        body = (
            f"Special booking request #{row.id} from {row.traveler_name}: "
            f"{row.experience_title or 'custom experience'} in {place} on {when} "
            f"for {row.guests} guest(s)."
        )
        if row.message:
            body += f" Notes: {row.message}"
        self._notify(
            chosen,
            "special_booking_assigned",
            "New special booking request",
            body,
            {
                "special_request_id": row.id,
                "preferred_date": (
                    row.preferred_date.isoformat() if row.preferred_date else None
                ),
                "guests": row.guests,
                "city": row.city,
            },
        )
        if row.user_id:
            self._notify(
                row.user_id,
                "special_booking_assigned",
                "Special booking request assigned",
                (
                    f"Your request was sent to guide "
                    f"{info['name'] or _display_name(guide)}."
                ),
                {"special_request_id": row.id, "guide_user_id": chosen},
            )
        self.db.commit()
        self.db.refresh(row)
        logger.info(
            "Special booking request id=%s assigned to guide_user_id=%s by=%s",
            row.id,
            chosen,
            actor.id if actor is not None else None,
        )
        return self._serialize_special_request(row)

    def update_special_request_status(
        self, request_id: int, status: str, note: Optional[str] = None
    ) -> dict:
        cleaned = (status or "").strip().lower()
        if cleaned not in SPECIAL_REQUEST_STATUSES:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Invalid status. Supported: "
                    + ", ".join(sorted(SPECIAL_REQUEST_STATUSES))
                ),
            )
        row = self.db.get(SpecialBookingRequest, request_id)
        if row is None:
            raise HTTPException(
                status_code=404, detail="Special booking request not found"
            )
        if cleaned == "assigned" and not row.assigned_guide_user_id:
            raise HTTPException(
                status_code=409,
                detail="Assign a guide before marking the request as assigned.",
            )
        row.status = cleaned
        if note:
            row.assignment_note = note.strip()
        self.db.commit()
        self.db.refresh(row)
        return self._serialize_special_request(row)

    # ---------------------------------------------------------------- payments

    def _serialize_payment_event(self, event: PaymentEvent) -> dict:
        booking = self.db.get(Booking, event.booking_id)
        traveler = (
            self.db.get(User, event.traveler_user_id)
            if event.traveler_user_id
            else None
        )
        guide = self.db.get(User, event.guide_user_id) if event.guide_user_id else None
        info = self._guide_info(event.guide_user_id)
        return {
            "id": event.id,
            "booking_id": event.booking_id,
            "external_reference": event.external_reference,
            "method": event.method,
            "status": event.status,
            "amount": float(event.amount or 0.0),
            "currency": event.currency or "EUR",
            "traveler_user_id": event.traveler_user_id,
            "traveler_name": _display_name(traveler) if traveler else None,
            "traveler_email": traveler.email if traveler else None,
            "guide_user_id": event.guide_user_id,
            "guide_name": (info["name"] or _display_name(guide)) if guide else None,
            "guide_email": guide.email if guide else None,
            "redirected_at": (
                event.redirected_at.isoformat() if event.redirected_at else None
            ),
            "redirect_message": event.redirect_message,
            "processed_by": event.processed_by,
            "created_at": event.created_at.isoformat() if event.created_at else None,
            "booking": (
                {
                    "experience_title": booking.experience_title if booking else None,
                    "city": booking.city if booking else None,
                    "date": (
                        booking.date.isoformat() if booking and booking.date else None
                    ),
                    "status": _status_value(booking) if booking else None,
                    "payment_status": booking.payment_status if booking else None,
                    "total_price": (
                        round(_booking_amount(booking), 2) if booking else None
                    ),
                    "currency": booking.currency if booking else None,
                }
                if booking
                else None
            ),
        }

    def _resolve_guide_for_booking(self, booking: Booking) -> Optional[User]:
        """Find the guide a successful payment should be redirected to.

        Prefers the already-assigned active guide, then the listing owner,
        then the host-experience assignment, then the agency's own guides,
        then a guide who is open on the booking date, and finally any active
        guide so a paid booking is never left without a recipient.
        """
        if booking.guide_user_id:
            current = self.db.get(User, booking.guide_user_id)
            if (
                current is not None
                and current.role == GUIDE
                and bool(current.is_active)
            ):
                return current

        booking_service = BookingService(self.db)
        listing = booking_service._guide_listing_for(booking.experience_id)
        if listing is not None and listing.guide_user_id:
            candidate = self.db.get(User, listing.guide_user_id)
            if (
                candidate is not None
                and candidate.role == GUIDE
                and bool(candidate.is_active)
            ):
                return candidate

        exp_ids = [int(booking.experience_id)]
        if HOST_EXPERIENCE_ID_OFFSET <= int(booking.experience_id) < 200000:
            exp_ids.append(int(booking.experience_id) - HOST_EXPERIENCE_ID_OFFSET)
        for exp_id in exp_ids:
            assignment_rows = (
                self.db.query(HostExperienceGuide)
                .filter(HostExperienceGuide.experience_id == exp_id)
                .order_by(
                    HostExperienceGuide.is_primary.desc(),
                    HostExperienceGuide.id.asc(),
                )
                .all()
            )
            for assignment in assignment_rows:
                link = (
                    self.db.query(HostGuide)
                    .filter(
                        HostGuide.guide_id == assignment.guide_id,
                        HostGuide.status == "active",
                        HostGuide.guide_user_id.isnot(None),
                    )
                    .order_by(HostGuide.id.desc())
                    .first()
                )
                if link is not None:
                    candidate = self.db.get(User, link.guide_user_id)
                    if (
                        candidate is not None
                        and candidate.role == GUIDE
                        and bool(candidate.is_active)
                    ):
                        return candidate

        if booking.agency_id:
            from app.services.agency_service import (
                agency_catalog_guide_ids,
                agency_guide_account_ids,
            )

            catalog_ids = agency_catalog_guide_ids(
                self.db, int(booking.agency_id), booking.experience_id
            )
            account_ids = agency_guide_account_ids(
                self.db, int(booking.agency_id), catalog_ids
            )
            for account_id in account_ids:
                candidate = self.db.get(User, account_id)
                if (
                    candidate is not None
                    and candidate.role == GUIDE
                    and bool(candidate.is_active)
                ):
                    return candidate

        try:
            cards = booking_service.available_guides(booking.date.isoformat())
            for card in cards:
                catalog_id = card.get("guide_id")
                account_ids = booking_service._guide_user_ids(int(catalog_id))
                for account_id in account_ids:
                    candidate = self.db.get(User, account_id)
                    if (
                        candidate is not None
                        and candidate.role == GUIDE
                        and bool(candidate.is_active)
                    ):
                        return candidate
        except Exception:  # noqa: BLE001 - past dates / missing calendar are fine
            pass

        return (
            self.db.query(User)
            .filter(User.role == GUIDE, User.is_active.is_(True))
            .order_by(User.id.asc())
            .first()
        )

    def _apply_payment_success(self, event: PaymentEvent, booking: Booking) -> None:
        now = datetime.now(UTC)
        guide = self._resolve_guide_for_booking(booking)
        if guide is not None:
            booking.guide_user_id = int(guide.id)
            event.guide_user_id = int(guide.id)
            event.redirected_at = now
            event.redirect_message = (
                f"Payment redirected to guide {_display_name(guide)}."
            )
            body = (
                f"{_display_name(self.db.get(User, booking.user_id))} paid "
                f"{event.currency} {float(event.amount or 0.0):.2f} via {event.method} "
                f"for {booking.experience_title} on "
                f"{booking.date.isoformat() if booking.date else 'the selected date'}. "
                "The paid booking is now assigned to you."
            )
            self._notify(
                guide.id,
                "payment_received",
                "Payment received — new paid booking",
                body,
                {
                    "booking_id": booking.id,
                    "payment_event_id": event.id,
                    "method": event.method,
                    "amount": float(event.amount or 0.0),
                    "currency": event.currency,
                },
            )
        else:
            event.redirected_at = now
            event.redirect_message = (
                "Payment received, but no active guide was available to redirect it to."
            )
            logger.warning(
                "Payment event id=%s paid booking=%s but no guide was resolved",
                event.id,
                booking.id,
            )
        booking.payment_status = "paid"
        booking.payment_method = event.method
        booking.paid_amount = float(event.amount or 0.0)
        booking.payment_reference = event.external_reference
        booking.paid_at = now
        self._notify(
            booking.user_id,
            "payment_confirmed",
            "Payment successful",
            (
                f"Your payment of {event.currency} "
                f"{float(event.amount or 0.0):.2f} via {event.method} for "
                f"{booking.experience_title} was successful"
                + (
                    f" and forwarded to {_display_name(guide)}."
                    if guide is not None
                    else "."
                )
            ),
            {
                "booking_id": booking.id,
                "payment_event_id": event.id,
                "guide_user_id": guide.id if guide is not None else None,
            },
        )

    def record_payment_event(self, payload, actor: Optional[User] = None) -> dict:
        method = normalize_payment_method(payload.method)
        status = normalize_payment_status(payload.status)
        reference = (payload.reference or "").strip() or None
        if reference:
            existing = (
                self.db.query(PaymentEvent)
                .filter(PaymentEvent.external_reference == reference)
                .first()
            )
            if existing is not None:
                return {**self._serialize_payment_event(existing), "duplicate": True}

        booking = self.db.get(Booking, int(payload.booking_id))
        if booking is None:
            raise HTTPException(status_code=404, detail="Booking not found")

        amount = (
            float(payload.amount)
            if payload.amount is not None
            else _booking_amount(booking)
        )
        if status == "success" and amount <= 0:
            raise HTTPException(
                status_code=422, detail="Payment amount must be greater than zero."
            )
        if amount < 0:
            raise HTTPException(
                status_code=422, detail="Payment amount cannot be negative."
            )
        currency = (payload.currency or booking.currency or "EUR").upper()[:3]

        event = PaymentEvent(
            booking_id=int(booking.id),
            external_reference=reference,
            method=method,
            status=status,
            amount=amount,
            currency=currency,
            traveler_user_id=int(booking.user_id),
            payload=json.dumps(payload.payload or {}, default=str),
            processed_by=int(actor.id) if actor is not None else None,
        )
        self.db.add(event)
        self.db.flush()

        if status == "success":
            self._apply_payment_success(event, booking)
        else:
            if booking.payment_status != "paid":
                booking.payment_status = status

        self.db.commit()
        self.db.refresh(event)
        invalidate_availability_cache()
        logger.info(
            "Payment event id=%s booking=%s method=%s status=%s guide=%s",
            event.id,
            event.booking_id,
            event.method,
            event.status,
            event.guide_user_id,
        )
        return self._serialize_payment_event(event)

    def list_payment_events(
        self, status: Optional[str] = None, method: Optional[str] = None
    ) -> list[dict]:
        query = self.db.query(PaymentEvent)
        if status:
            query = query.filter(
                PaymentEvent.status == normalize_payment_status(status)
            )
        if method:
            query = query.filter(
                PaymentEvent.method == normalize_payment_method(method)
            )
        rows = query.order_by(PaymentEvent.id.desc()).all()
        return [self._serialize_payment_event(row) for row in rows]

    def update_payment_event_status(
        self, event_id: int, status: str, actor: Optional[User] = None
    ) -> dict:
        new_status = normalize_payment_status(status)
        event = self.db.get(PaymentEvent, int(event_id))
        if event is None:
            raise HTTPException(status_code=404, detail="Payment event not found")
        if event.status == "success" and new_status != "success":
            raise HTTPException(
                status_code=409,
                detail="A successful payment event cannot be reversed here.",
            )
        booking = self.db.get(Booking, event.booking_id)
        if booking is None:
            raise HTTPException(status_code=404, detail="Booking not found")
        event.status = new_status
        if actor is not None:
            event.processed_by = int(actor.id)
        if new_status == "success":
            self._apply_payment_success(event, booking)
        self.db.commit()
        self.db.refresh(event)
        return self._serialize_payment_event(event)
