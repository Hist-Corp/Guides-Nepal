"""Experience lockup periods: rules, enforcement and exception workflow.

A lockup period is a mandatory buffer set by a Content Manager for one
experience.  The locked window is:

* **fixed**: when ``experience_start_date`` is set, the ``lockup_days`` days
  immediately before that date (``start - days`` through ``start - 1``);
* **rolling**: when no start date is set, today through
  ``today + lockup_days - 1``.

Guides cannot open availability for any date in the window.  They can submit
an exception request with a formal reason; a Content Manager approves, narrows
or denies it.  An approval opens only the requesting guide's calendar for the
approved interval and never touches other guides or existing bookings.

Existing data is protected: applying a lockup closes open dates inside the
window only when they hold no active booking and no approved override.  Dates
with active bookings stay open, so confirmed trips are never disrupted.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Iterable, Optional, Sequence

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.enums import BookingStatus
from app.core.time import today_local
from app.models.booking import Booking, HostExperience
from app.models.experience_lockup import (
    LOCKUP_REQUEST_APPROVED,
    LOCKUP_REQUEST_CANCELLED,
    LOCKUP_REQUEST_PENDING,
    LOCKUP_REQUEST_REJECTED,
    ExperienceLockup,
    LockupExceptionRequest,
)
from app.models.guide_availability import GuideAvailabilityDate
from app.models.guide_listing import GuideListing
from app.models.user import User
from app.services.guide_availability_service import (
    ACTIVE_BOOKING_STATUSES,
    _account_ids,
    _is_open_for,
    _scoped,
    as_date,
    invalidate_availability_cache,
)

MAX_LOCKUP_DAYS = 365
MAX_OVERRIDE_DAYS = 366
MIN_REASON_LENGTH = 10


def _resolve_experience(db: Session, experience_id: int) -> Optional[dict]:
    """Resolve a public experience id through the shared resolver (lazy import)."""
    from app.api.v1.public import resolve_experience_reference

    return resolve_experience_reference(db, experience_id)


def _to_date(value) -> Optional[date]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return as_date(value)


def _iso(value) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value)


def lockup_window(
    experience_start_date: Optional[date],
    lockup_days: int,
    today: Optional[date] = None,
) -> Optional[tuple[date, date]]:
    """Inclusive ``(start, end)`` of the locked window, or ``None`` when off."""
    days = int(lockup_days or 0)
    if days <= 0:
        return None
    start_ref = _to_date(experience_start_date)
    if start_ref is not None:
        return (
            start_ref - timedelta(days=days),
            start_ref - timedelta(days=1),
        )
    today = today or today_local()
    return today, today + timedelta(days=days - 1)


def _window_from_row(
    row: Optional[ExperienceLockup], today: Optional[date] = None
) -> Optional[tuple[date, date]]:
    if row is None or not row.is_active:
        return None
    return lockup_window(row.experience_start_date, row.lockup_days, today)


def _date_range(start: date, end: date) -> list[date]:
    return [start + timedelta(days=offset) for offset in range((end - start).days + 1)]


class LockupService:
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------ rules

    def _row(self, experience_id: int) -> Optional[ExperienceLockup]:
        return (
            self.db.query(ExperienceLockup)
            .filter(ExperienceLockup.experience_id == int(experience_id))
            .first()
        )

    def _lockup_dict(
        self, row: ExperienceLockup, today: Optional[date] = None
    ) -> dict:
        today = today or today_local()
        window = _window_from_row(row, today)
        return {
            "id": row.id,
            "experience_id": int(row.experience_id),
            "experience_title": row.experience_title,
            "lockup_days": int(row.lockup_days or 0),
            "experience_start_date": _iso(row.experience_start_date),
            "is_active": bool(row.is_active),
            "window_start": _iso(window[0]) if window else None,
            "window_end": _iso(window[1]) if window else None,
            "created_at": _iso(row.created_at),
            "updated_at": _iso(row.updated_at),
        }

    def get_lockup_info(self, experience_id: int) -> Optional[dict]:
        """Serialized lockup rule plus current window for one experience."""
        row = self._row(experience_id)
        return self._lockup_dict(row) if row is not None else None

    def list_experiences(self) -> list[dict]:
        """Every database experience with its lockup rule and locked window."""
        rows = (
            self.db.query(ExperienceLockup)
            .order_by(ExperienceLockup.experience_id)
            .all()
        )
        by_experience = {int(row.experience_id): row for row in rows}
        today = today_local()

        experiences: list[dict] = []
        for listing in (
            self.db.query(GuideListing).order_by(GuideListing.title).all()
        ):
            public_id = 200000 + int(listing.id)
            rule = by_experience.get(public_id)
            experiences.append(
                self._experience_entry(
                    public_id,
                    listing.title,
                    listing.city,
                    "guide_listing",
                    rule,
                    today,
                )
            )
        for host_exp in (
            self.db.query(HostExperience).order_by(HostExperience.title).all()
        ):
            public_id = 100000 + int(host_exp.id)
            rule = by_experience.get(public_id)
            experiences.append(
                self._experience_entry(
                    public_id,
                    host_exp.title,
                    host_exp.city,
                    "host_experience",
                    rule,
                    today,
                )
            )
        experiences.sort(key=lambda item: ((item["title"] or "").lower(), item["experience_id"]))
        return experiences

    def _experience_entry(
        self,
        experience_id: int,
        title: str | None,
        city: str | None,
        source: str,
        rule: Optional[ExperienceLockup],
        today: date,
    ) -> dict:
        window = _window_from_row(rule, today)
        return {
            "experience_id": int(experience_id),
            "title": title,
            "city": city,
            "source": source,
            "lockup_days": int(rule.lockup_days or 0) if rule else 0,
            "experience_start_date": _iso(rule.experience_start_date) if rule else None,
            "is_active": bool(rule.is_active) if rule else False,
            "configured": rule is not None,
            "window_start": _iso(window[0]) if window else None,
            "window_end": _iso(window[1]) if window else None,
        }

    def list_guide_lockups(self) -> list[dict]:
        """Active lockups a guide can request an exception against."""
        today = today_local()
        rows = (
            self.db.query(ExperienceLockup)
            .filter(ExperienceLockup.is_active.is_(True))
            .order_by(ExperienceLockup.experience_id)
            .all()
        )
        result: list[dict] = []
        for row in rows:
            window = _window_from_row(row, today)
            if window is None or window[1] < today:
                continue
            entry = self._lockup_dict(row, today)
            if not entry.get("experience_title"):
                resolved = _resolve_experience(self.db, int(row.experience_id))
                entry["experience_title"] = (resolved or {}).get("title")
            result.append(entry)
        return result

    def upsert_lockup(
        self,
        actor: User,
        experience_id: int,
        lockup_days: int,
        experience_start_date: Optional[date],
        is_active: bool,
    ) -> dict:
        days = int(lockup_days or 0)
        if days < 0 or days > MAX_LOCKUP_DAYS:
            raise HTTPException(
                status_code=422,
                detail=f"Lockup days must be between 0 and {MAX_LOCKUP_DAYS}.",
            )
        resolved = _resolve_experience(self.db, int(experience_id))
        if resolved is None:
            raise HTTPException(status_code=404, detail="Experience not found.")
        start_date = _to_date(experience_start_date)

        row = self._row(experience_id)
        if row is None:
            row = ExperienceLockup(
                experience_id=int(experience_id),
                created_by_user_id=int(actor.id),
            )
            self.db.add(row)
        row.experience_title = resolved.get("title")
        row.lockup_days = days
        row.experience_start_date = start_date
        row.is_active = bool(is_active)
        row.updated_by_user_id = int(actor.id)
        self.db.commit()
        self.db.refresh(row)

        # Apply the new rule to already-open dates.  Active bookings and
        # approved overrides are left untouched.
        window = _window_from_row(row)
        summary = self.enforce_window(int(experience_id), window)
        data = self._lockup_dict(row)
        data["enforcement"] = summary
        return data

    def deactivate_lockup(self, actor: User, experience_id: int) -> dict:
        row = self._row(experience_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Lockup period not found.")
        row.is_active = False
        row.updated_by_user_id = int(actor.id)
        self.db.commit()
        self.db.refresh(row)
        invalidate_availability_cache()
        return self._lockup_dict(row)

    def enforce_window(
        self,
        experience_id: int,
        window: Optional[tuple[date, date]],
    ) -> dict:
        """Close open dates inside ``window`` that can be closed safely.

        A date is kept open when the guide's own row has an approved override
        covering it, or when it holds an active booking.  Protected dates are
        reported so the manager can see what the lockup did not change.
        """
        if window is None:
            return {"closed": 0, "kept_for_bookings": 0, "kept_for_overrides": 0}
        today = today_local()
        start = max(window[0], today)
        end = window[1]
        if start > end:
            return {"closed": 0, "kept_for_bookings": 0, "kept_for_overrides": 0}

        key = str(int(experience_id))
        rows = (
            self.db.query(GuideAvailabilityDate)
            .filter(
                GuideAvailabilityDate.date >= start,
                GuideAvailabilityDate.date <= end,
                GuideAvailabilityDate.status == "available",
            )
            .all()
        )
        closed = kept_bookings = kept_overrides = 0
        for row in rows:
            if not _is_open_for(row.experience_ids, key):
                continue
            day = as_date(row.date)
            if self._approved_override_exists(
                int(row.guide_user_id), int(experience_id), day
            ):
                kept_overrides += 1
                continue
            if self.has_active_booking(int(row.guide_user_id), int(experience_id), day):
                kept_bookings += 1
                continue
            row.experience_ids = _scoped(row.experience_ids, key, False)
            if row.experience_ids is None:
                self.db.delete(row)
            closed += 1
        if closed:
            self.db.commit()
            invalidate_availability_cache()
        return {
            "closed": closed,
            "kept_for_bookings": kept_bookings,
            "kept_for_overrides": kept_overrides,
        }

    # -------------------------------------------------------------- overrides

    def _approved_override_exists(
        self, guide_user_id: int, experience_id: int, day: date
    ) -> bool:
        return (
            self.db.query(LockupExceptionRequest.id)
            .filter(
                LockupExceptionRequest.guide_user_id == int(guide_user_id),
                LockupExceptionRequest.experience_id == int(experience_id),
                LockupExceptionRequest.status == LOCKUP_REQUEST_APPROVED,
                LockupExceptionRequest.approved_start.isnot(None),
                LockupExceptionRequest.approved_end.isnot(None),
                LockupExceptionRequest.approved_start <= day,
                LockupExceptionRequest.approved_end >= day,
            )
            .first()
            is not None
        )

    def override_dates(
        self,
        guide_user_id: int | Sequence[int],
        experience_id: int,
        start: date,
        end: date,
    ) -> set[date]:
        """Dates in ``[start, end]`` covered by an approved override for a guide."""
        ids = (
            [int(guide_user_id)]
            if isinstance(guide_user_id, int)
            else [int(value) for value in guide_user_id]
        )
        rows = (
            self.db.query(LockupExceptionRequest)
            .filter(
                LockupExceptionRequest.guide_user_id.in_(ids),
                LockupExceptionRequest.experience_id == int(experience_id),
                LockupExceptionRequest.status == LOCKUP_REQUEST_APPROVED,
                LockupExceptionRequest.approved_start.isnot(None),
                LockupExceptionRequest.approved_end.isnot(None),
                LockupExceptionRequest.approved_start <= end,
                LockupExceptionRequest.approved_end >= start,
            )
            .all()
        )
        covered: set[date] = set()
        for row in rows:
            lo = max(start, row.approved_start)
            hi = min(end, row.approved_end)
            if lo <= hi:
                covered.update(_date_range(lo, hi))
        return covered

    def has_active_booking(
        self, guide_user_id: int, experience_id: int, day: date
    ) -> bool:
        """Whether an active booking for this guide/experience holds ``day``."""
        ids = _account_ids(guide_user_id)
        return (
            self.db.query(Booking.id)
            .filter(
                Booking.guide_user_id.in_(ids),
                Booking.experience_id == int(experience_id),
                Booking.status.in_(ACTIVE_BOOKING_STATUSES),
                Booking.agency_id.is_(None),
                Booking.date <= day,
                or_(Booking.checkout.is_(None), Booking.checkout > day),
            )
            .first()
            is not None
        )

    # --------------------------------------------------------------- requests

    def _request_dict(
        self,
        row: LockupExceptionRequest,
        guide: Optional[User] = None,
        experience_title: Optional[str] = None,
    ) -> dict:
        if experience_title is None:
            lockup = self.db.get(ExperienceLockup, row.lockup_id)
            experience_title = lockup.experience_title if lockup else None
            if not experience_title:
                resolved = _resolve_experience(self.db, int(row.experience_id))
                experience_title = (resolved or {}).get("title")
        name = None
        email = None
        if guide is not None:
            name = f"{guide.firstName or ''} {guide.lastName or ''}".strip() or guide.email
            email = guide.email
        return {
            "id": row.id,
            "lockup_id": row.lockup_id,
            "experience_id": int(row.experience_id),
            "experience_title": experience_title,
            "guide_user_id": int(row.guide_user_id),
            "guide_name": name,
            "guide_email": email,
            "interval_start": _iso(row.interval_start),
            "interval_end": _iso(row.interval_end),
            "reason": row.reason,
            "status": row.status,
            "approved_start": _iso(row.approved_start),
            "approved_end": _iso(row.approved_end),
            "decided_by_user_id": row.decided_by_user_id,
            "decided_by_role": row.decided_by_role,
            "decided_at": _iso(row.decided_at),
            "decision_notes": row.decision_notes,
            "created_at": _iso(row.created_at),
            "updated_at": _iso(row.updated_at),
        }

    def submit_request(
        self,
        guide: User,
        experience_id: int,
        interval_start: date,
        interval_end: date,
        reason: str,
    ) -> dict:
        row = self._row(experience_id)
        window = _window_from_row(row)
        if row is None or window is None:
            raise HTTPException(
                status_code=422,
                detail="This experience has no active lockup period.",
            )
        start = _to_date(interval_start)
        end = _to_date(interval_end)
        if start is None or end is None:
            raise HTTPException(status_code=422, detail="Both interval dates are required.")
        if end < start:
            raise HTTPException(
                status_code=422,
                detail="The interval end date must be on or after the start date.",
            )
        if (end - start).days + 1 > MAX_OVERRIDE_DAYS:
            raise HTTPException(
                status_code=422,
                detail=f"A request cannot exceed {MAX_OVERRIDE_DAYS} days.",
            )
        today = today_local()
        if start < today:
            raise HTTPException(
                status_code=422,
                detail="The requested interval must start today or later.",
            )
        if start < window[0] or end > window[1]:
            raise HTTPException(
                status_code=422,
                detail=(
                    "The requested interval must fall inside the locked window "
                    f"({window[0].isoformat()} to {window[1].isoformat()})."
                ),
            )
        cleaned = (reason or "").strip()
        if len(cleaned) < MIN_REASON_LENGTH:
            raise HTTPException(
                status_code=422,
                detail=(
                    "A formal reason is required. Write at least "
                    f"{MIN_REASON_LENGTH} characters explaining the request."
                ),
            )

        overlap = (
            self.db.query(LockupExceptionRequest)
            .filter(
                LockupExceptionRequest.guide_user_id == int(guide.id),
                LockupExceptionRequest.experience_id == int(experience_id),
                LockupExceptionRequest.status == LOCKUP_REQUEST_PENDING,
                LockupExceptionRequest.interval_start <= end,
                LockupExceptionRequest.interval_end >= start,
            )
            .first()
        )
        if overlap is not None:
            raise HTTPException(
                status_code=409,
                detail=(
                    "A pending lockup exception request already covers part of "
                    "this interval."
                ),
            )

        request = LockupExceptionRequest(
            lockup_id=row.id,
            experience_id=int(experience_id),
            guide_user_id=int(guide.id),
            interval_start=start,
            interval_end=end,
            reason=cleaned,
            status=LOCKUP_REQUEST_PENDING,
        )
        self.db.add(request)
        self.db.commit()
        self.db.refresh(request)
        return self._request_dict(request, guide=guide)

    def list_my_requests(self, guide_user_id: int) -> list[dict]:
        rows = (
            self.db.query(LockupExceptionRequest)
            .filter(LockupExceptionRequest.guide_user_id == int(guide_user_id))
            .order_by(LockupExceptionRequest.created_at.desc(), LockupExceptionRequest.id.desc())
            .all()
        )
        return [self._request_dict(row) for row in rows]

    def cancel_request(self, guide_user_id: int, request_id: int) -> dict:
        row = self.db.get(LockupExceptionRequest, int(request_id))
        if row is None or int(row.guide_user_id) != int(guide_user_id):
            raise HTTPException(status_code=404, detail="Request not found.")
        if row.status != LOCKUP_REQUEST_PENDING:
            raise HTTPException(
                status_code=409,
                detail="Only a pending request can be cancelled.",
            )
        row.status = LOCKUP_REQUEST_CANCELLED
        row.decided_at = datetime.now(timezone.utc)
        row.decision_notes = "Cancelled by the guide."
        self.db.commit()
        self.db.refresh(row)
        return self._request_dict(row)

    def queue(self, status: Optional[str] = None) -> list[dict]:
        query = self.db.query(LockupExceptionRequest, User).join(
            User, LockupExceptionRequest.guide_user_id == User.id
        )
        if status and status != "all":
            if status not in {
                LOCKUP_REQUEST_PENDING,
                LOCKUP_REQUEST_APPROVED,
                LOCKUP_REQUEST_REJECTED,
                LOCKUP_REQUEST_CANCELLED,
            }:
                raise HTTPException(status_code=422, detail="Unknown request status.")
            query = query.filter(LockupExceptionRequest.status == status)
        rows = query.order_by(
            LockupExceptionRequest.created_at.asc(), LockupExceptionRequest.id.asc()
        ).all()
        return [self._request_dict(row, guide=guide) for row, guide in rows]

    def decide_request(
        self,
        actor: User,
        request_id: int,
        action: str,
        notes: Optional[str] = None,
        override_start: Optional[date] = None,
        override_end: Optional[date] = None,
    ) -> dict:
        row = self.db.get(LockupExceptionRequest, int(request_id))
        if row is None:
            raise HTTPException(status_code=404, detail="Request not found.")
        if row.status != LOCKUP_REQUEST_PENDING:
            raise HTTPException(
                status_code=409,
                detail="This request has already been decided.",
            )
        decision = (action or "").strip().lower()
        if decision in {"deny", "denied", "rejected"}:
            decision = "reject"
        if decision not in {"approve", "reject"}:
            raise HTTPException(
                status_code=422, detail="Action must be approve or reject."
            )
        clean_notes = (notes or "").strip() or None

        if decision == "reject":
            if not clean_notes:
                raise HTTPException(
                    status_code=422,
                    detail="A decision note is required when denying a request.",
                )
            row.status = LOCKUP_REQUEST_REJECTED
            row.decided_by_user_id = int(actor.id)
            row.decided_by_role = actor.role
            row.decided_at = datetime.now(timezone.utc)
            row.decision_notes = clean_notes
            self.db.commit()
            self.db.refresh(row)
            return {
                "request": self._request_dict(row),
                "opened_dates": [],
            }

        # Approval: choose the interval to open.  It defaults to the requested
        # interval and may be narrowed or adjusted by the manager, but must
        # stay inside the locked window and in the future.
        today = today_local()
        start = _to_date(override_start) or _to_date(row.interval_start)
        end = _to_date(override_end) or _to_date(row.interval_end)
        if start is None or end is None or end < start:
            raise HTTPException(
                status_code=422,
                detail="The override end date must be on or after the start date.",
            )
        if (end - start).days + 1 > MAX_OVERRIDE_DAYS:
            raise HTTPException(
                status_code=422,
                detail=f"An override cannot exceed {MAX_OVERRIDE_DAYS} days.",
            )
        if start < today:
            raise HTTPException(
                status_code=422,
                detail="The override interval cannot include past dates.",
            )

        lockup = self.db.get(ExperienceLockup, row.lockup_id)
        window = _window_from_row(lockup, today)
        if window is not None:
            if start < window[0] or end > window[1]:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        "The override interval must fall inside the locked "
                        f"window ({window[0].isoformat()} to {window[1].isoformat()})."
                    ),
                )
        elif start < row.interval_start or end > row.interval_end:
            raise HTTPException(
                status_code=422,
                detail=(
                    "The lockup is no longer active, so the override must stay "
                    "inside the requested interval."
                ),
            )

        row.status = LOCKUP_REQUEST_APPROVED
        row.approved_start = start
        row.approved_end = end
        row.decided_by_user_id = int(actor.id)
        row.decided_by_role = actor.role
        row.decided_at = datetime.now(timezone.utc)
        row.decision_notes = clean_notes
        dates = [day.isoformat() for day in _date_range(start, end)]
        try:
            # Flush first so the availability guard sees this approved override.
            self.db.flush()
            from app.services.guide_availability_service import (
                GuideAvailabilityService,
            )

            result = GuideAvailabilityService(self.db).set_dates(
                int(row.guide_user_id),
                dates,
                "available",
                int(row.experience_id),
            )
        except HTTPException:
            self.db.rollback()
            raise
        except Exception:
            self.db.rollback()
            raise
        self.db.refresh(row)
        return {
            "request": self._request_dict(row),
            "opened_dates": result.get("dates", dates),
        }

    def revoke_override(
        self, actor: User, request_id: int, notes: Optional[str] = None
    ) -> dict:
        row = self.db.get(LockupExceptionRequest, int(request_id))
        if row is None:
            raise HTTPException(status_code=404, detail="Request not found.")
        if row.status != LOCKUP_REQUEST_APPROVED or row.approved_start is None:
            raise HTTPException(
                status_code=409,
                detail="Only an approved override can be revoked.",
            )
        today = today_local()
        start = _to_date(row.approved_start)
        end = _to_date(row.approved_end) or start
        closable: list[str] = []
        kept: list[str] = []
        if end >= today:
            for day in _date_range(max(start, today), end):
                if self.has_active_booking(
                    int(row.guide_user_id), int(row.experience_id), day
                ):
                    kept.append(day.isoformat())
                else:
                    closable.append(day.isoformat())
        if closable:
            from app.services.guide_availability_service import GuideAvailabilityService

            GuideAvailabilityService(self.db).set_dates(
                int(row.guide_user_id),
                closable,
                "unavailable",
                int(row.experience_id),
            )
        row = self.db.get(LockupExceptionRequest, int(request_id))
        row.status = LOCKUP_REQUEST_CANCELLED
        row.decided_by_user_id = int(actor.id)
        row.decided_by_role = actor.role
        row.decided_at = datetime.now(timezone.utc)
        clean_notes = (notes or "").strip() or "Override revoked by Content Manager."
        row.decision_notes = clean_notes
        self.db.commit()
        self.db.refresh(row)
        return {
            "request": self._request_dict(row),
            "closed_dates": closable,
            "kept_for_bookings": kept,
        }


# --------------------------------------------------------------------------
# Guards shared with the availability and booking services
# --------------------------------------------------------------------------


def blocked_opening_dates(
    db: Session,
    guide_user_id: int | Sequence[int],
    experience_id: Optional[int],
    days: Iterable[date | str],
) -> list[date]:
    """Dates in ``days`` the guide may not open because of an active lockup."""
    today = today_local()
    wanted = [as_date(value) for value in days]
    if not wanted:
        return []

    if experience_id is not None:
        row = (
            db.query(ExperienceLockup)
            .filter(ExperienceLockup.experience_id == int(experience_id))
            .first()
        )
        window = _window_from_row(row, today)
        if window is None:
            return []
        locked = {
            day for day in wanted if day >= today and window[0] <= day <= window[1]
        }
        if not locked:
            return []
        overrides = LockupService(db).override_dates(
            guide_user_id, int(experience_id), min(locked), max(locked)
        )
        return sorted(locked - overrides)

    # Shared (whole-date) openings open every experience, so any active lockup
    # covering one of the dates blocks the whole-cell change.
    locked: set[date] = set()
    rows = (
        db.query(ExperienceLockup)
        .filter(ExperienceLockup.is_active.is_(True))
        .all()
    )
    for row in rows:
        window = _window_from_row(row, today)
        if window is None:
            continue
        for day in wanted:
            if day >= today and window[0] <= day <= window[1]:
                locked.add(day)
    return sorted(locked)


def locked_calendar_days(
    db: Session,
    guide_user_id: int | Sequence[int],
    experience_id: Optional[int],
    start: date,
    end: date,
) -> set[date]:
    """Locked dates in a calendar range, minus this guide's approved overrides."""
    today = today_local()
    lo_bound = max(start, today)
    if lo_bound > end:
        return set()

    if experience_id is not None:
        row = (
            db.query(ExperienceLockup)
            .filter(ExperienceLockup.experience_id == int(experience_id))
            .first()
        )
        window = _window_from_row(row, today)
        if window is None:
            return set()
        lo = max(lo_bound, window[0])
        hi = min(end, window[1])
        if lo > hi:
            return set()
        locked = set(_date_range(lo, hi))
        overrides = LockupService(db).override_dates(
            guide_user_id, int(experience_id), lo, hi
        )
        return locked - overrides

    locked: set[date] = set()
    rows = (
        db.query(ExperienceLockup)
        .filter(ExperienceLockup.is_active.is_(True))
        .all()
    )
    for row in rows:
        window = _window_from_row(row, today)
        if window is None:
            continue
        lo = max(lo_bound, window[0])
        hi = min(end, window[1])
        if lo <= hi:
            locked.update(_date_range(lo, hi))
    return locked


def booking_lockup_block(
    db: Session,
    guide_user_ids: Sequence[int],
    experience_id: int,
    nights: Sequence[date],
) -> Optional[date]:
    """First night blocked by a lockup for a new booking, or ``None``.

    An approved override for the guide lifts the block for its interval.  Dates
    under a lockup cannot take a *new* booking; existing bookings stay valid.
    """
    row = (
        db.query(ExperienceLockup)
        .filter(ExperienceLockup.experience_id == int(experience_id))
        .first()
    )
    today = today_local()
    window = _window_from_row(row, today)
    if window is None:
        return None
    ids = [int(value) for value in guide_user_ids]
    for night in nights:
        if night < today or not (window[0] <= night <= window[1]):
            continue
        overridden = (
            db.query(LockupExceptionRequest.id)
            .filter(
                LockupExceptionRequest.experience_id == int(experience_id),
                LockupExceptionRequest.status == LOCKUP_REQUEST_APPROVED,
                LockupExceptionRequest.guide_user_id.in_(ids),
                LockupExceptionRequest.approved_start.isnot(None),
                LockupExceptionRequest.approved_end.isnot(None),
                LockupExceptionRequest.approved_start <= night,
                LockupExceptionRequest.approved_end >= night,
            )
            .first()
        )
        if overridden is None:
            return night
    return None
