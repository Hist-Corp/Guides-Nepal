#!/usr/bin/env python3
import re
from collections import defaultdict
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import BookingStatus
from app.core.security import get_user_id_from_token
from app.models.booking import Booking, HostBooking, HostExperience, HostTour
from app.models.booking_event import BookingEvent
from app.models.booking_message import BookingMessage
from app.models.host_guide import HostExperienceGuide
from app.models.user import User
from app.schemas.guide_availability import GuideAvailabilityUpdate
from app.schemas.host import (
    EarningsSummaryDetail,
    ExperiencePublishResponse,
    HostBookingCreate,
    HostBookingResponse,
    HostEarningsSummary,
    HostExperienceCreate,
    HostExperienceResponse,
    HostTourCreate,
    HostTourResponse,
    NotificationSettings,
    Payout,
    PayoutRequest,
    PayoutSettings,
)
from app.services.agency_availability_service import AgencyAvailabilityService
from app.services.booking_service import BookingService
from app.services.guide_availability_service import invalidate_availability_cache

router = APIRouter(prefix="/host", tags=["host"])

# Public experience ids carry their source: host ``100000 + id`` and guide
# listing ``200000 + id``.  Participation rows may hold either form.
HOST_EXPERIENCE_ID_OFFSET = 100000
GUIDE_LISTING_ID_OFFSET = 200000


def current_host(request: Request, db: Session = Depends(get_db)) -> User:
    auth = request.headers.get("Authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    user_id = get_user_id_from_token(auth.split(" ", 1)[1])
    user = (
        db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
        if user_id
        else None
    )
    if not user or user.role != "host":
        raise HTTPException(status_code=403, detail="Host account required")
    return user


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


@router.get("/availability")
def host_get_availability(
    start: str = Query(description="First calendar date (YYYY-MM-DD)"),
    end: str = Query(description="Last calendar date (YYYY-MM-DD)"),
    experience_id: int | None = Query(default=None),
    host: User = Depends(current_host),
    db: Session = Depends(get_db),
) -> dict:
    """The signed-in agency's own availability calendar for a date range."""
    service = AgencyAvailabilityService(db)
    try:
        start_date, end_date = service.parse_range(start, end)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {
        "start": start_date.isoformat(),
        "end": end_date.isoformat(),
        "days": service.calendar(int(host.id), start_date, end_date, experience_id),
    }


@router.put("/availability")
def host_set_availability(
    payload: GuideAvailabilityUpdate,
    host: User = Depends(current_host),
    db: Session = Depends(get_db),
) -> dict:
    """Open or close dates on the signed-in agency's own calendar."""
    return AgencyAvailabilityService(db).set_dates(
        int(host.id),
        payload.dates,
        payload.status,
        payload.experience_id,
        payload.max_slots,
        payload.price_per_person,
    )


@router.get("/experiences", response_model=list[HostExperienceResponse])
def list_host_experiences(
    db: Session = Depends(get_db), host: User = Depends(current_host)
):
    """Experiences this agency owns or is explicitly linked to as a participant.

    The list is strictly scoped: an experience appears only when the agency is
    its owner (``host_experiences.host_id``) or has a participation row in
    ``host_experience_guides``.  Experiences related only through another
    agency or a public catalogue entry are never returned.
    """
    host_id = int(host.id)
    participant_rows = db.query(
        HostExperienceGuide.experience_id, HostExperienceGuide.host_id
    ).all()
    host_experience_ids: set[int] = set()
    participants_by_experience: dict[int, set[int]] = defaultdict(set)
    for raw_experience_id, row_host_id in participant_rows:
        try:
            value = int(raw_experience_id)
        except (TypeError, ValueError):
            continue
        # host_experience_guides can address a host experience by its raw row
        # id, its public ``100000 + id`` id, or a guide listing (``200000 +``).
        if HOST_EXPERIENCE_ID_OFFSET <= value < GUIDE_LISTING_ID_OFFSET:
            internal_id = value - HOST_EXPERIENCE_ID_OFFSET
        elif 0 < value < HOST_EXPERIENCE_ID_OFFSET:
            internal_id = value
        else:
            continue
        if row_host_id is not None:
            participants_by_experience[internal_id].add(int(row_host_id))
        if row_host_id is not None and int(row_host_id) == host_id:
            host_experience_ids.add(internal_id)

    owned = db.query(HostExperience).filter(HostExperience.host_id == host_id).all()
    for experience in owned:
        host_experience_ids.add(int(experience.id))
        participants_by_experience[int(experience.id)].add(host_id)

    if not host_experience_ids:
        return []

    experiences = (
        db.query(HostExperience)
        .filter(HostExperience.id.in_(sorted(host_experience_ids)))
        .order_by(HostExperience.created_at.desc(), HostExperience.id.desc())
        .all()
    )
    booking_counts = dict(
        db.query(HostBooking.experience_id, func.count(HostBooking.id))
        .filter(HostBooking.experience_id.in_([int(e.id) for e in experiences]))
        .group_by(HostBooking.experience_id)
        .all()
    )
    rows: list[dict] = []
    for experience in experiences:
        exp_id = int(experience.id)
        participant_ids = sorted(participants_by_experience.get(exp_id, set()))
        rows.append(
            {
                "id": exp_id,
                "slug": experience.slug,
                "title": experience.title,
                "city": experience.city,
                "category": experience.category,
                "description": experience.description,
                "price": experience.price,
                "duration": experience.duration,
                "hero_image": experience.hero_image,
                "host_id": int(experience.host_id),
                "is_active": bool(experience.is_active),
                "status": "listed" if experience.is_active else "draft",
                "participant_host_ids": participant_ids,
                "is_participant": host_id in participant_ids,
                "bookings_count": int(booking_counts.get(exp_id, 0)),
                "rating": 0.0,
                "review_count": 0,
                "created_at": (
                    experience.created_at.isoformat() if experience.created_at else None
                ),
                "updated_at": (
                    experience.updated_at.isoformat() if experience.updated_at else None
                ),
            }
        )
    return rows


@router.post("/experiences", response_model=HostExperienceResponse, status_code=201)
def create_host_experience(
    payload: HostExperienceCreate,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    slug = slugify(payload.title)
    if (
        db.query(HostExperience)
        .filter(HostExperience.host_id == host.id, HostExperience.slug == slug)
        .first()
    ):
        raise HTTPException(
            status_code=409, detail="You already have an experience with this title"
        )
    experience = HostExperience(host_id=host.id, slug=slug, **payload.model_dump())
    db.add(experience)
    db.commit()
    db.refresh(experience)
    return experience


@router.patch("/experiences/{experience_id}", response_model=HostExperienceResponse)
def update_host_experience(
    experience_id: int,
    payload: HostExperienceCreate,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    experience = (
        db.query(HostExperience)
        .filter(HostExperience.id == experience_id, HostExperience.host_id == host.id)
        .first()
    )
    if not experience:
        raise HTTPException(status_code=404, detail="Experience not found")
    slug = slugify(payload.title)
    duplicate = (
        db.query(HostExperience)
        .filter(
            HostExperience.host_id == host.id,
            HostExperience.slug == slug,
            HostExperience.id != experience_id,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=409, detail="You already have an experience with this title"
        )
    for key, value in payload.model_dump().items():
        setattr(experience, key, value)
    experience.slug = slug
    db.commit()
    db.refresh(experience)
    return experience


@router.delete("/experiences/{experience_id}")
def remove_host_experience(
    experience_id: int,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    experience = (
        db.query(HostExperience)
        .filter(HostExperience.id == experience_id, HostExperience.host_id == host.id)
        .first()
    )
    if not experience:
        raise HTTPException(status_code=404, detail="Experience not found")
    db.delete(experience)
    db.commit()
    return {"status": "ok"}


@router.post(
    "/experiences/{experience_id}/publish", response_model=ExperiencePublishResponse
)
def publish_host_experience(
    experience_id: int,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    experience = (
        db.query(HostExperience)
        .filter(HostExperience.id == experience_id, HostExperience.host_id == host.id)
        .first()
    )
    if not experience:
        raise HTTPException(status_code=404, detail="Experience not found")
    experience.is_active = True
    db.commit()
    db.refresh(experience)
    return {
        "id": int(experience.id),
        "is_active": bool(experience.is_active),
        "status": "listed" if experience.is_active else "draft",
    }


@router.post(
    "/experiences/{experience_id}/unpublish", response_model=ExperiencePublishResponse
)
def unpublish_host_experience(
    experience_id: int,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    experience = (
        db.query(HostExperience)
        .filter(HostExperience.id == experience_id, HostExperience.host_id == host.id)
        .first()
    )
    if not experience:
        raise HTTPException(status_code=404, detail="Experience not found")
    experience.is_active = False
    db.commit()
    db.refresh(experience)
    return {
        "id": int(experience.id),
        "is_active": bool(experience.is_active),
        "status": "listed" if experience.is_active else "draft",
    }


@router.get("/tours", response_model=list[HostTourResponse])
def list_host_tours(db: Session = Depends(get_db), host: User = Depends(current_host)):
    return (
        db.query(HostTour)
        .filter(HostTour.host_id == host.id)
        .order_by(HostTour.created_at.desc())
        .all()
    )


@router.post("/tours", response_model=HostTourResponse, status_code=201)
def create_host_tour(
    payload: HostTourCreate,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    tour = HostTour(host_id=host.id, **payload.model_dump())
    db.add(tour)
    db.commit()
    db.refresh(tour)
    return tour


@router.patch("/tours/{tour_id}", response_model=HostTourResponse)
def update_host_tour(
    tour_id: int,
    payload: HostTourCreate,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    tour = (
        db.query(HostTour)
        .filter(HostTour.id == tour_id, HostTour.host_id == host.id)
        .first()
    )
    if not tour:
        raise HTTPException(status_code=404, detail="Tour not found")
    for key, value in payload.model_dump().items():
        setattr(tour, key, value)
    db.commit()
    db.refresh(tour)
    return tour


@router.delete("/tours/{tour_id}")
def remove_host_tour(
    tour_id: int, db: Session = Depends(get_db), host: User = Depends(current_host)
):
    tour = (
        db.query(HostTour)
        .filter(HostTour.id == tour_id, HostTour.host_id == host.id)
        .first()
    )
    if not tour:
        raise HTTPException(status_code=404, detail="Tour not found")
    db.delete(tour)
    db.commit()
    return {"status": "ok"}


def _agency_marketplace_filters(db: Session, host: User) -> list:
    """Marketplace bookings this agency may see: picked or owned experience."""
    owned_ids = [
        int(row[0])
        for row in db.query(HostExperience.id)
        .filter(HostExperience.host_id == host.id)
        .all()
    ]
    public_ids = [HOST_EXPERIENCE_ID_OFFSET + exp_id for exp_id in owned_ids]
    filters = [Booking.agency_id == host.id]
    if public_ids:
        filters.append(Booking.experience_id.in_(public_ids))
    return filters


def _resolve_agency_booking(
    db: Session, host: User, booking_id: int, source: str | None
) -> tuple[str | None, HostBooking | Booking | None]:
    """Find one booking by id and source so the two id spaces never mix."""
    if source != "marketplace":
        own = (
            db.query(HostBooking)
            .filter(HostBooking.id == booking_id, HostBooking.host_id == host.id)
            .first()
        )
        if own:
            return "host", own
    if source != "host":
        booking = (
            db.query(Booking)
            .filter(
                Booking.id == booking_id,
                Booking.status != BookingStatus.archived,
                or_(*_agency_marketplace_filters(db, host)),
            )
            .first()
        )
        if booking:
            return "marketplace", booking
    return None, None


def _booking_timeline(db: Session, booking_id: int, source: str) -> list[dict]:
    rows = (
        db.query(BookingMessage)
        .filter(
            BookingMessage.booking_id == booking_id,
            BookingMessage.source == source,
        )
        .order_by(BookingMessage.id)
        .all()
    )
    return [
        {
            "id": message.id,
            "booking_id": message.booking_id,
            "event_type": "message",
            "description": message.body,
            "created_at": message.created_at,
            "actor": message.sender_role,
        }
        for message in rows
    ]


def _agency_marketplace_bookings(
    db: Session, host: User, booking_id: int | None = None
) -> list[dict]:
    """Traveller bookings that belong to this agency's dashboard.

    These are bookings made with the agency picked (``agency_id``) or made on
    a host experience the agency owns. The guide account on the booking still
    does the work; the agency only sees the record here.
    """
    query = (
        db.query(Booking, User)
        .outerjoin(User, Booking.user_id == User.id)
        .filter(
            or_(*_agency_marketplace_filters(db, host)),
            Booking.status != BookingStatus.archived,
        )
    )
    if booking_id is not None:
        query = query.filter(Booking.id == booking_id)
    rows = query.order_by(Booking.date).all()
    result: list[dict] = []
    for booking, traveler in rows:
        parts = [
            part
            for part in (
                traveler.firstName if traveler else None,
                traveler.lastName if traveler else None,
            )
            if part
        ]
        name = " ".join(parts).strip() or (traveler.email if traveler else "Guest")
        result.append(
            {
                "id": booking.id,
                "experience_id": booking.experience_id,
                "experience_title": booking.experience_title,
                "experience_city": booking.city or "",
                "guest_id": booking.user_id,
                "guest_name": name,
                "guest_email": traveler.email if traveler else "",
                "guest_phone": booking.contact_phone
                or (traveler.phone if traveler else None),
                "date": booking.date,
                "guests": int(booking.guests or 1),
                "total_price": round(
                    float(booking.total_price or booking.price or 0), 2
                ),
                "notes": booking.notes,
                "status": (
                    booking.status.value
                    if hasattr(booking.status, "value")
                    else str(booking.status)
                ),
                "source": "marketplace",
                "created_at": booking.created_at,
                "updated_at": booking.updated_at,
                "timeline": [],
            }
        )
    return result


def _agency_booking_rows(db: Session, host: User) -> list[dict]:
    """All bookings for this agency: its own book plus marketplace bookings."""
    rows = (
        db.query(HostBooking, HostExperience)
        .join(HostExperience, HostBooking.experience_id == HostExperience.id)
        .filter(HostBooking.host_id == host.id)
        .order_by(HostBooking.date)
        .all()
    )
    own = [
        {
            **booking.__dict__,
            "experience_title": experience.title,
            "source": "host",
        }
        for booking, experience in rows
    ]
    merged = own + _agency_marketplace_bookings(db, host)
    merged.sort(key=lambda row: row["date"])
    return merged


def _in_month(created_at: datetime | None, month_start: datetime) -> bool:
    if created_at is None:
        return False
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=UTC)
    return created_at >= month_start


@router.get("/bookings", response_model=list[HostBookingResponse])
def list_host_bookings(
    db: Session = Depends(get_db), host: User = Depends(current_host)
):
    return _agency_booking_rows(db, host)


@router.get("/bookings/{booking_id}", response_model=HostBookingResponse)
def get_host_booking(
    booking_id: int,
    source: Literal["host", "marketplace"] | None = Query(default=None),
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    """One booking for this agency, from its own book or the marketplace.

    The two tables have separate ids, so a host booking and a marketplace
    booking can share an id. Callers pass ``source`` to pick the right one;
    without it, a host booking wins (the old behaviour).
    """
    if source != "marketplace":
        own = (
            db.query(HostBooking, HostExperience)
            .join(HostExperience, HostBooking.experience_id == HostExperience.id)
            .filter(HostBooking.id == booking_id, HostBooking.host_id == host.id)
            .first()
        )
        if own:
            booking, experience = own
            return {
                **booking.__dict__,
                "experience_title": experience.title,
                "source": "host",
                "timeline": _booking_timeline(db, booking.id, "host"),
            }
    if source != "host":
        for row in _agency_marketplace_bookings(db, host, booking_id=booking_id):
            row["timeline"] = _booking_timeline(db, booking_id, "marketplace")
            return row
    raise HTTPException(status_code=404, detail="Booking not found")


@router.post("/bookings", response_model=HostBookingResponse, status_code=201)
def create_host_booking(
    payload: HostBookingCreate,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    experience = (
        db.query(HostExperience)
        .filter(
            HostExperience.id == payload.experience_id,
            HostExperience.host_id == host.id,
            HostExperience.is_active.is_(True),
        )
        .first()
    )
    if not experience:
        raise HTTPException(status_code=404, detail="Experience not found")
    # Basic capacity guard: host bookings share a default ceiling per
    # experience/date so a host cannot silently over-book the same day.

    booking_day = payload.date.date() if hasattr(payload.date, "date") else payload.date
    existing_guests = (
        db.query(HostBooking)
        .filter(
            HostBooking.experience_id == payload.experience_id,
            HostBooking.status.notin_(["rejected", "cancelled"]),
        )
        .all()
    )
    held = sum(
        int(b.guests or 0)
        for b in existing_guests
        if (b.date.date() if hasattr(b.date, "date") else b.date) == booking_day
    )
    HOST_DEFAULT_CAPACITY = 10
    if held + int(payload.guests or 0) > HOST_DEFAULT_CAPACITY:
        raise HTTPException(
            status_code=409,
            detail=f"Only {max(HOST_DEFAULT_CAPACITY - held, 0)} slot(s) left for this date.",
        )
    booking = HostBooking(
        host_id=host.id,
        total_price=round(experience.price * payload.guests, 2),
        **payload.model_dump(),
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return {**booking.__dict__, "experience_title": experience.title}


@router.patch("/bookings/{booking_id}")
def decide_host_booking(
    booking_id: int,
    payload: dict,
    source: Literal["host", "marketplace"] | None = Query(default=None),
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    status = (payload or {}).get("status")
    if status not in {"accepted", "rejected", "completed"}:
        raise HTTPException(
            status_code=422,
            detail="Status must be accepted, rejected or completed",
        )
    resolved_source, booking = _resolve_agency_booking(db, host, booking_id, source)
    if booking is None:
        raise HTTPException(status_code=404, detail="Booking not found")
    if resolved_source == "host":
        booking.status = status
        db.commit()
        return {"status": status, "source": "host"}

    service = BookingService(db)
    from_status = (
        booking.status.value if hasattr(booking.status, "value") else booking.status
    )
    if status == "rejected" and booking.status in (
        BookingStatus.upcoming,
        BookingStatus.accepted,
    ):
        service.release_capacity(booking)
    booking.status = BookingStatus(status)
    db.add(
        BookingEvent(
            booking_id=booking.id,
            from_status=str(from_status),
            to_status=status,
            actor_id=host.id,
        )
    )
    db.commit()
    invalidate_availability_cache()
    db.refresh(booking)
    service.notify_booking_decision(booking, status)
    return {"status": status, "source": "marketplace"}


@router.post("/bookings/{booking_id}/message")
def message_host_guest(
    booking_id: int,
    payload: dict,
    source: Literal["host", "marketplace"] | None = Query(default=None),
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    text = (payload or {}).get("message")
    if not isinstance(text, str) or not text.strip():
        raise HTTPException(status_code=422, detail="Message is required")
    resolved_source, booking = _resolve_agency_booking(db, host, booking_id, source)
    if booking is None:
        raise HTTPException(status_code=404, detail="Booking not found")
    message = BookingMessage(
        booking_id=booking_id,
        source=resolved_source,
        sender_role="host",
        sender_id=host.id,
        body=text.strip(),
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    return {"status": "ok", "id": message.id}


@router.get("/earnings", response_model=HostEarningsSummary)
def get_host_earnings(
    db: Session = Depends(get_db), host: User = Depends(current_host)
):
    bookings = _agency_booking_rows(db, host)
    now = datetime.now(UTC)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    completed = [b for b in bookings if b["status"] == "completed"]
    upcoming = [b for b in bookings if b["status"] in ("upcoming", "accepted")]
    pending = [b for b in bookings if b["status"] == "pending"]

    total_earnings = round(sum(float(b["total_price"] or 0) for b in completed), 2)
    pending_earnings = round(sum(float(b["total_price"] or 0) for b in pending), 2)
    revenue_this_month = round(
        sum(
            float(b["total_price"] or 0)
            for b in completed
            if _in_month(b.get("created_at"), month_start)
        ),
        2,
    )

    return {
        "total_earnings": total_earnings,
        "pending_earnings": pending_earnings,
        "completed_bookings": len(completed),
        "upcoming_bookings": len(upcoming),
        "revenue_this_month": revenue_this_month,
    }


@router.get("/earnings/summary", response_model=EarningsSummaryDetail)
def get_host_earnings_summary(
    db: Session = Depends(get_db), host: User = Depends(current_host)
):
    bookings = _agency_booking_rows(db, host)
    completed = [b for b in bookings if b["status"] == "completed"]
    total_earnings = round(sum(float(b["total_price"] or 0) for b in completed), 2)

    by_experience = defaultdict(float)
    for b in completed:
        by_experience[b["experience_title"]] += float(b["total_price"] or 0)

    best_day = max(by_experience.items(), key=lambda x: x[1], default=("", 0))

    return {
        "total_earnings": total_earnings,
        "this_period": total_earnings,
        "best_day": {"date": best_day[0] or "—", "amount": round(best_day[1], 2)},
        "avg_per_booking": (
            round(total_earnings / len(completed), 2) if completed else 0
        ),
        "by_experience": [
            {"label": k, "value": round(v, 2), "display": f"${round(v, 2)}"}
            for k, v in by_experience.items()
        ],
    }


@router.get("/payouts", response_model=list[Payout])
def list_host_payouts(
    db: Session = Depends(get_db), host: User = Depends(current_host)
):
    # No persistent payout table yet; return an empty list so the frontend
    # renders the payouts section gracefully until a payout model is added.
    return []


@router.post("/payouts", response_model=Payout, status_code=201)
def request_host_payout(
    payload: PayoutRequest,
    db: Session = Depends(get_db),
    host: User = Depends(current_host),
):
    # No persistent payout table yet; echo back a pending payout record.
    return {
        "id": f"PO-{host.id}-{int(datetime.now(UTC).timestamp())}",
        "date": datetime.now(UTC).strftime("%Y-%m-%d"),
        "amount": payload.amount,
        "status": "pending",
        "items": 0,
        "method": "bank_transfer",
    }


@router.get("/settings/notifications", response_model=NotificationSettings)
def get_host_notification_settings(
    host: User = Depends(current_host),
):
    # No persistent settings table yet; return sensible defaults so the
    # frontend renders the notifications section gracefully.
    return NotificationSettings()


@router.patch("/settings/notifications", response_model=NotificationSettings)
def update_host_notification_settings(
    payload: NotificationSettings,
    host: User = Depends(current_host),
):
    # No persistent settings table yet; echo back the submitted settings.
    return payload


@router.get("/settings/payout", response_model=PayoutSettings)
def get_host_payout_settings(
    host: User = Depends(current_host),
):
    # No persistent settings table yet; return sensible defaults so the
    # frontend renders the payout section gracefully.
    return PayoutSettings()


@router.patch("/settings/payout", response_model=PayoutSettings)
def update_host_payout_settings(
    payload: PayoutSettings,
    host: User = Depends(current_host),
):
    # No persistent settings table yet; echo back the submitted settings.
    return payload
