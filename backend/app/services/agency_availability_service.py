"""Opt-in availability calendar for agencies (host accounts).

An agency opens dates for itself, independently from its guides.  A guide
opening a date only opens it for that guide; the agency stays closed until it
opens the date on its own calendar.  Agency slots come from the agency's offer
and the guests held by bookings made through that agency (``Booking.agency_id``).
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import List, Sequence

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.time import today_local
from app.models.agency_availability import AgencyAvailabilityDate
from app.models.booking import Booking
from app.services.guide_availability_service import (
    ACTIVE_BOOKING_STATUSES,
    GuideAvailabilityService,
    HOLDING_BOOKING_STATUSES,
    MAX_RANGE_DAYS,
    _is_open_for,
    _nights,
    _offer,
    _scoped,
    as_date,
)


class AgencyAvailabilityService:
    def __init__(self, db: Session):
        self.db = db

    def parse_range(self, start: str, end: str) -> tuple[date, date]:
        try:
            start_date = as_date(start)
            end_date = as_date(end)
        except (TypeError, ValueError):
            raise ValueError("Dates must be ISO dates (YYYY-MM-DD).")
        if end_date < start_date:
            raise ValueError("The end date must be on or after the start date.")
        if (end_date - start_date).days + 1 > MAX_RANGE_DAYS:
            raise ValueError(f"A single range cannot exceed {MAX_RANGE_DAYS} days.")
        return start_date, end_date

    # ----------------------------------------------------------------- reads

    def _opened_days(
        self,
        agency_id: int,
        start: date,
        end: date,
        experience_id: int | None = None,
    ) -> dict[date, tuple[int | None, float | None]]:
        rows = (
            self.db.query(
                AgencyAvailabilityDate.date,
                AgencyAvailabilityDate.experience_ids,
                AgencyAvailabilityDate.offers,
            )
            .filter(
                AgencyAvailabilityDate.agency_id == int(agency_id),
                AgencyAvailabilityDate.date >= start,
                AgencyAvailabilityDate.date <= end,
                AgencyAvailabilityDate.status == "available",
            )
            .all()
        )
        key = None if experience_id is None else str(int(experience_id))
        opened: dict[date, tuple[int | None, float | None]] = {}
        for day, raw, raw_offers in rows:
            if key is not None and not _is_open_for(raw, key):
                continue
            opened[as_date(day)] = _offer(raw_offers, key)
        return opened

    def _held_by_day(
        self,
        agency_id: int,
        start: date,
        end: date,
        experience_id: int | None = None,
        statuses: Sequence = HOLDING_BOOKING_STATUSES,
    ) -> dict[date, int]:
        query = self.db.query(Booking).filter(
            Booking.agency_id == int(agency_id),
            Booking.date <= end,
            or_(Booking.checkout.is_(None), Booking.checkout > start),
            Booking.status.in_(statuses),
        )
        if experience_id is not None:
            query = query.filter(Booking.experience_id == int(experience_id))
        held: dict[date, int] = {}
        for booking in query.all():
            for night in _nights(booking.date, booking.checkout):
                night_date = night.date() if hasattr(night, "date") else night
                if start <= night_date <= end:
                    held[night_date] = held.get(night_date, 0) + int(
                        booking.guests or 0
                    )
        return held

    def calendar(
        self,
        agency_id: int,
        start: date,
        end: date,
        experience_id: int | None = None,
    ) -> List[dict]:
        opened = self._opened_days(agency_id, start, end, experience_id)
        query = self.db.query(Booking).filter(
            Booking.agency_id == int(agency_id),
            Booking.date <= end,
            or_(Booking.checkout.is_(None), Booking.checkout > start),
            Booking.status.in_(HOLDING_BOOKING_STATUSES),
        )
        if experience_id is not None:
            query = query.filter(Booking.experience_id == int(experience_id))
        held_by_day: dict[date, int] = {}
        by_day: dict[date, int] = {}
        for booking in query.all():
            booking_day = as_date(booking.date)
            if (
                start <= booking_day <= end
                and booking.status in ACTIVE_BOOKING_STATUSES
            ):
                by_day[booking_day] = by_day.get(booking_day, 0) + 1
            checkout = as_date(booking.checkout) if booking.checkout else None
            for night in _nights(booking_day, checkout):
                if start <= night <= end:
                    held_by_day[night] = held_by_day.get(night, 0) + int(
                        booking.guests or 0
                    )

        days: List[dict] = []
        day = start
        while day <= end:
            slots, price = opened.get(day, (None, None))
            capacity = slots
            remaining = (
                None if capacity is None else max(capacity - held_by_day.get(day, 0), 0)
            )
            if day in opened and (remaining is None or remaining > 0):
                status = "available"
            elif by_day.get(day, 0) > 0:
                status = "booked"
            else:
                status = "unavailable"
            days.append(
                {
                    "date": day.isoformat(),
                    "status": status,
                    "bookings": by_day.get(day, 0),
                    "guests": held_by_day.get(day, 0),
                    "remaining": None if status == "unavailable" else remaining,
                    "capacity": capacity,
                    "max_slots": slots,
                    "price_per_person": price,
                }
            )
            day += timedelta(days=1)
        return days

    def available_for_stay(
        self,
        agency_id: int,
        experience_id: int | None,
        first: date,
        checkout: date | None = None,
    ) -> bool:
        nights = _nights(first, checkout)
        entries = self.calendar(agency_id, nights[0], nights[-1], experience_id)
        return len(entries) == len(nights) and all(
            entry["status"] == "available" for entry in entries
        )

    # ---------------------------------------------------------------- writes

    def set_dates(
        self,
        agency_id: int,
        dates: Sequence[str],
        status: str,
        experience_id: int | None = None,
        max_slots: int | None = None,
        price_per_person: float | None = None,
    ) -> dict:
        if status not in ("available", "unavailable"):
            raise HTTPException(
                status_code=422, detail="status must be available or unavailable"
            )
        try:
            days = sorted({as_date(value) for value in dates})
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=422, detail="Dates must be ISO dates (YYYY-MM-DD)."
            )
        if not days:
            raise HTTPException(status_code=422, detail="Select at least one date.")
        if len(days) > MAX_RANGE_DAYS:
            raise HTTPException(
                status_code=422,
                detail=f"At most {MAX_RANGE_DAYS} dates can be changed at once.",
            )
        today = today_local()
        if days[0] < today:
            raise HTTPException(
                status_code=422,
                detail=f"{days[0].isoformat()} is in the past. Only today and future dates can be changed.",
            )

        key = None if experience_id is None else str(int(experience_id))
        by_day = {
            as_date(row.date): row
            for row in self.db.query(AgencyAvailabilityDate)
            .filter(
                AgencyAvailabilityDate.agency_id == int(agency_id),
                AgencyAvailabilityDate.date >= days[0],
                AgencyAvailabilityDate.date <= days[-1],
            )
            .all()
        }
        opening = status == "available"
        slots = None if max_slots is None else int(max_slots)
        price = None if price_per_person is None else float(price_per_person)
        if price is not None and price < 0:
            raise HTTPException(status_code=422, detail="The price cannot be negative.")
        if opening and slots is not None:
            for day in days:
                booked = self._held_by_day(agency_id, day, day, experience_id).get(
                    day, 0
                )
                if booked > slots:
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            f"{day.isoformat()} already has {booked} guest"
                            f"{'s' if booked != 1 else ''} booked. "
                            "Slots cannot be lower than that."
                        ),
                    )

        if not opening:
            blocking = self.db.query(Booking).filter(
                Booking.agency_id == int(agency_id),
                Booking.status.in_(ACTIVE_BOOKING_STATUSES),
                Booking.date <= days[-1],
                or_(Booking.checkout.is_(None), Booking.checkout > days[0]),
            )
            if experience_id is not None:
                blocking = blocking.filter(Booking.experience_id == int(experience_id))
            wanted = set(days)
            blocked: dict[str, int] = {}
            for booking in blocking.all():
                for night in _nights(booking.date, booking.checkout):
                    if night in wanted:
                        blocked[night] = blocked.get(night, 0) + 1
            if blocked:
                first = min(blocked)
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"{first} still has {blocked[first]} active booking"
                        f"{'s' if blocked[first] != 1 else ''}. "
                        "Cancel or move those bookings before closing the date."
                    ),
                )

        changed = 0
        for day in days:
            row = by_day.get(day)
            if row is None:
                if opening:
                    row = AgencyAvailabilityDate(
                        agency_id=int(agency_id),
                        date=day,
                        status="available",
                        experience_ids=key,
                    )
                    GuideAvailabilityService._write_offer(row, key, slots, price)
                    self.db.add(row)
                    changed += 1
                continue
            if key is None:
                if opening:
                    if not row.experience_ids:
                        continue
                    row.experience_ids = None
                else:
                    self.db.delete(row)
            elif _is_open_for(row.experience_ids, key) != opening:
                row.experience_ids = _scoped(row.experience_ids, key, opening)
                if not opening and row.experience_ids is None:
                    self.db.delete(row)
            else:
                continue
            if opening:
                GuideAvailabilityService._write_offer(row, key, slots, price)
            changed += 1

        try:
            self.db.commit()
        except IntegrityError:  # pragma: no cover - concurrent double submit
            self.db.rollback()
        return {
            "status": status,
            "dates": [day.isoformat() for day in days],
            "changed": changed,
        }
