from calendar import monthrange
from datetime import UTC, date, datetime, timedelta

import logging

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.roles import GUIDE
from app.core.time import today_local
from app.models.booking import Booking, BookingStatus, HostExperience
from app.models.booking_event import BookingEvent
from app.models.guide import Guide
from app.models.guide_daily_capacity import GuideDailyCapacity
from app.models.guide_listing import GuideListing, GuideProfile
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User
from app.schemas.booking import BookingCreate
from app.services.agency_availability_service import AgencyAvailabilityService
from app.services.guide_availability_service import (
    invalidate_availability_cache,
    ACTIVE_BOOKING_STATUSES,
    GuideAvailabilityService,
    as_date,
)

logger = logging.getLogger(__name__)


def _public_guide_listing_id(listing_id: int) -> int:
    """The traveller-facing id of a guide listing (``200000 + id``).

    Imported here, not at module level: ``app.api.v1.public`` imports booking
    code, so a top-level import makes the two modules circle each other and a
    script that imports this one first fails on a partly loaded module.
    """
    from app.api.v1.public import GUIDE_LISTING_ID_OFFSET

    return GUIDE_LISTING_ID_OFFSET + int(listing_id)


def _resolve_experience(db, experience_id):
    """Same lazy import, for the public experience-id resolver."""
    from app.api.v1.public import resolve_experience_reference

    return resolve_experience_reference(db, experience_id)


def _utc_midnight(day: date) -> datetime:
    """Midnight UTC of a calendar day, the form capacity rows are keyed by."""
    return datetime(day.year, day.month, day.day, tzinfo=UTC)


def _nights(first: date, checkout: date | None) -> list[date]:
    """Every night a stay keeps the guide: check-in up to (not including) check-out."""
    if checkout is None or checkout <= first:
        return [first]
    return [first + timedelta(days=offset) for offset in range((checkout - first).days)]


class BookingService:
    def __init__(self, db: Session):
        self.db = db

    def _log_event(
        self,
        booking_id: int,
        from_status: str | None,
        to_status: str,
        actor_id: int | None = None,
        reason: str | None = None,
    ) -> None:
        try:
            self.db.add(
                BookingEvent(
                    booking_id=booking_id,
                    from_status=from_status,
                    to_status=to_status,
                    actor_id=actor_id,
                    reason=reason,
                )
            )
        except Exception:
            pass

    def get_user_bookings(self, user_id: int) -> list[Booking]:
        return self.db.query(Booking).filter(Booking.user_id == user_id).all()

    def get_booking_guide(self) -> User:
        guide = (
            self.db.query(User)
            .filter(
                User.email == "guide@guides-nepal.com",
                User.role == GUIDE,
                User.is_active.is_(True),
            )
            .first()
        )
        if not guide:
            raise HTTPException(
                status_code=503, detail="The booking guide is unavailable"
            )
        return guide

    # ------------------------------------------------------------------
    # Daily recurring capacity management
    # ------------------------------------------------------------------

    def reset_daily_capacity(self, guide_user_id: int | None = None) -> int:
        """Refresh the rolling day counter without ever reopening a booked day.

        Only rows for today or earlier are considered, and a row is skipped
        when its day still holds an active booking — zeroing it would let more
        guests book a day that is already taken. Future rows always keep their
        advance bookings. Optionally scoped to one guide.
        """
        now = datetime.now(UTC)
        # Capacity rows are keyed by UTC midnight of a calendar day; the day
        # itself is the business (Nepal) day.
        today_start = _utc_midnight(today_local())
        query = self.db.query(GuideDailyCapacity).filter(
            GuideDailyCapacity.is_active.is_(True),
            GuideDailyCapacity.booking_date <= today_start,
        )
        if guide_user_id is not None:
            query = query.filter(GuideDailyCapacity.guide_user_id == guide_user_id)
        rows = query.all()
        if not rows:
            return 0

        booking_query = self.db.query(Booking.guide_user_id, Booking.date).filter(
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.date <= today_start.date(),
            Booking.agency_id.is_(None),
        )
        if guide_user_id is not None:
            booking_query = booking_query.filter(Booking.guide_user_id == guide_user_id)
        booked_days = {(int(uid), day) for uid, day in booking_query.all()}

        reset_count = 0
        for row in rows:
            if (int(row.guide_user_id), row.booking_date.date()) in booked_days:
                continue
            row.booked_capacity = 0
            row.reset_at = now
            reset_count += 1
        if reset_count:
            self.db.commit()
        return reset_count

    def _claim_day(
        self, guide_user_id: int, night: date, fallback_limit: int
    ) -> GuideDailyCapacity:
        """Create, size and lock the guide-day row before deciding a booking.

        The lock is the serialization point that makes the slot check atomic:
        every booking for this guide and night waits here, so the guests read
        for the limit can never be a stale snapshot.  A no-op UPDATE is used
        instead of ``SELECT ... FOR UPDATE`` because SQLite ignores the latter
        and the race would stay open there; on Postgres the UPDATE takes the
        same row lock.

        The row's ``max_capacity`` is the guide's own offer for that day (the
        sum of the slots they opened), not the listing's guest limit, so every
        reader of the row agrees with what a booking will accept.
        """
        day_start = _utc_midnight(night)
        scope = (
            GuideDailyCapacity.guide_user_id == guide_user_id,
            GuideDailyCapacity.booking_date == day_start,
        )

        def lock() -> int:
            # A write is deliberately the first statement of the claim: SQLite
            # then takes its write lock here (a read that upgrades later can
            # fail immediately instead of waiting) and Postgres locks the row.
            return (
                self.db.query(GuideDailyCapacity)
                .filter(*scope)
                .update(
                    {"booked_capacity": GuideDailyCapacity.booked_capacity},
                    synchronize_session=False,
                )
            )

        if not lock():
            # Seed the row with guests already booked that day, so bookings made
            # before this per-day table existed are still counted.
            already_booked = sum(
                int(booking.guests or 0)
                for booking in self.db.query(Booking)
                .filter(
                    Booking.guide_user_id == guide_user_id,
                    Booking.date == night,
                    Booking.status.in_(
                        [BookingStatus.upcoming, BookingStatus.accepted]
                    ),
                    Booking.agency_id.is_(None),
                )
                .all()
            )
            try:
                with self.db.begin_nested():
                    self.db.add(
                        GuideDailyCapacity(
                            guide_user_id=guide_user_id,
                            booking_date=day_start,
                            max_capacity=max(int(fallback_limit or 1), 1),
                            booked_capacity=already_booked,
                            is_active=True,
                            reset_at=None,
                        )
                    )
                    self.db.flush()
            except IntegrityError:  # a concurrent request created it first
                pass
            lock()

        row = self.db.query(GuideDailyCapacity).filter(*scope).populate_existing().one()
        capacity = GuideAvailabilityService(self.db).day_capacity(
            guide_user_id, night, int(fallback_limit or 1)
        )
        if int(row.max_capacity or 0) != capacity:
            row.max_capacity = capacity
        return row

    def _day_row(self, guide_user_id: int, night: date) -> GuideDailyCapacity:
        """The current guide-day row, re-read after its lock was taken."""
        return (
            self.db.query(GuideDailyCapacity)
            .filter(
                GuideDailyCapacity.guide_user_id == guide_user_id,
                GuideDailyCapacity.booking_date == _utc_midnight(night),
            )
            .populate_existing()
            .one()
        )

    def daily_availability(
        self, date: str, guide_id: int | None = None, experience_id: int | None = None
    ) -> dict:
        """Remaining slots for one date, from that date's capacity row.

        This is the same row ``create_booking`` checks, so the numbers agree.
        Until the day has a row (i.e. before its first booking) ``remaining``
        and ``max_capacity`` are ``None`` rather than an invented estimate.
        """
        guide_user_ids = self._resolve_availability_guides(guide_id, experience_id)
        if not guide_user_ids:
            return {
                "available": False,
                "remaining": 0,
                "max_capacity": None,
                "booked_capacity": 0,
            }

        entry = GuideAvailabilityService(self.db).day_entry(
            guide_user_ids, as_date(date), experience_id
        )
        return {
            "available": entry["status"] == "available",
            "remaining": 0 if entry["status"] == "unavailable" else entry["remaining"],
            "max_capacity": entry["capacity"],
            "booked_capacity": entry["guests"],
            "price_per_person": entry["price_per_person"],
        }

    # ------------------------------------------------------------------
    # Date-first booking search
    # ------------------------------------------------------------------

    def available_guides(
        self, day: str, exclude_user_id: int | None = None
    ) -> list[dict]:
        """Guides who opened ``day``, still have room, and list a bookable experience.

        This is step 2 of the date-first flow: the date is chosen before the
        guide, so availability is read once for every guide instead of probing
        one at a time.  Only listings the guide opened *that day* are returned,
        so the traveller can never pick an experience whose date is still
        closed.  ``spots_left`` comes from the same capacity row
        :meth:`create_booking` checks; a guide without a row that day has room
        but no number yet, so ``spots_left`` is ``None`` rather than invented.
        """
        try:
            day_date = as_date(day)
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=422, detail="Dates must be ISO dates (YYYY-MM-DD)."
            )
        if day_date < today_local():
            raise HTTPException(
                status_code=422, detail="Past dates cannot be searched."
            )

        availability = GuideAvailabilityService(self.db)
        open_scopes = availability.open_guides(
            day_date, exclude_user_id=exclude_user_id
        )
        if not open_scopes:
            return []
        open_ids = list(open_scopes)

        day_start = datetime(day_date.year, day_date.month, day_date.day, tzinfo=UTC)
        capacity = {
            int(row.guide_user_id): row
            for row in self.db.query(GuideDailyCapacity)
            .filter(
                GuideDailyCapacity.guide_user_id.in_(open_ids),
                GuideDailyCapacity.booking_date == day_start,
                GuideDailyCapacity.is_active.is_(True),
            )
            .all()
        }

        # A guide is only available while the day's row still has room; a guide
        # whose row is full drops out of the list entirely.
        room: dict[int, int | None] = {}
        for guide_user_id in open_ids:
            row = capacity.get(guide_user_id)
            if row is None:
                room[guide_user_id] = None
                continue
            remaining = max(
                int(row.max_capacity or 0) - int(row.booked_capacity or 0), 0
            )
            if remaining > 0:
                room[guide_user_id] = remaining
        if not room:
            return []

        accounts = {
            int(account.id): account
            for account in self.db.query(User)
            .filter(User.id.in_(room), User.role == GUIDE, User.is_active.is_(True))
            .all()
        }
        if not accounts:
            return []

        links = {
            int(link.guide_user_id): int(link.guide_id)
            for link in self.db.query(HostGuide)
            .filter(
                HostGuide.guide_user_id.in_(accounts),
                HostGuide.guide_id.isnot(None),
                HostGuide.status == "active",
            )
            .all()
        }
        profiles = {
            int(profile.id): profile
            for profile in self.db.query(Guide)
            .filter(Guide.id.in_(links.values()), Guide.is_active.is_(True))
            .all()
        }

        listings = (
            self.db.query(GuideListing)
            .filter(
                GuideListing.guide_user_id.in_(accounts),
                GuideListing.is_active.is_(True),
                GuideListing.availability_status == "open",
            )
            .order_by(GuideListing.price.asc())
            .all()
        )
        # A listing can carry a forced recharge date on top of being open; the
        # date-first search must not offer it before that date either.
        listings = [
            listing
            for listing in listings
            if not self._listing_closed_reason(listing, day_date)
        ]

        cards = []
        for guide_user_id, account in accounts.items():
            # Only experiences the guide opened this day for are bookable, so a
            # guide whose openings are all for other experiences drops out.
            scope = open_scopes[guide_user_id]
            guide_listings = [
                listing
                for listing in listings
                if int(listing.guide_user_id) == guide_user_id
                and availability.opens(scope, _public_guide_listing_id(listing.id))
            ]
            if not guide_listings:
                continue

            profile = profiles.get(links.get(guide_user_id))
            account_name = f"{account.firstName or ''} {account.lastName or ''}".strip()
            cities = list(profile.cities or []) if profile else []
            cards.append(
                {
                    # Catalog id is what the booking form sends; without a
                    # catalog profile the guide's account id is used instead.
                    "guide_id": int(profile.id) if profile else guide_user_id,
                    "name": (profile.name if profile and profile.name else account_name)
                    or account.email,
                    "image": (
                        profile.image
                        if profile and profile.image
                        else account.avatar_url
                    )
                    or "/images/placeholder.svg",
                    "role": profile.role if profile else "Experience Guide",
                    "rating": float(profile.rating or 0) if profile else 0.0,
                    "reviews": int(profile.reviews or 0) if profile else 0,
                    "verified": bool(profile.verified) if profile else False,
                    "cities": cities
                    or sorted(
                        {listing.city for listing in guide_listings if listing.city}
                    ),
                    "languages": list(profile.languages or []) if profile else [],
                    "spots_left": room[guide_user_id],
                    "listings": [
                        self._listing_card(listing) for listing in guide_listings
                    ],
                }
            )

        cards.sort(key=lambda card: (-card["rating"], -card["reviews"], card["name"]))
        return cards

    @staticmethod
    def _listing_card(listing: GuideListing) -> dict:
        """The bookable parts of one guide listing, as the search list shows them."""
        return {
            "id": _public_guide_listing_id(listing.id),
            "title": listing.title,
            "city": listing.city,
            "category": listing.category,
            "price": float(listing.price or 0.0),
            "duration": listing.duration,
            "max_guests": int(listing.max_guests or 0),
        }

    def _guide_user_ids(self, catalog_guide_id: int | None) -> list[int]:
        """Every active guide account behind a catalog guide id, newest link first.

        The frontend sends the catalog profile id from the ``guides`` table, not
        the ``users`` id, and ``host_guides`` links them.  One profile can be
        linked to more than one login account (a host re-creating the account, or
        two hosts managing the same guide), so all of them are returned instead
        of silently taking whichever row happened to come first: the openings a
        guide makes from one account must still reach travellers, and the other
        account's openings must not disappear.
        """
        if catalog_guide_id is None:
            return []
        links = (
            self.db.query(HostGuide.guide_user_id)
            .filter(
                HostGuide.guide_id == catalog_guide_id,
                HostGuide.status == "active",
                HostGuide.guide_user_id.isnot(None),
            )
            .order_by(HostGuide.id.desc())
            .all()
        )
        candidates: list[int] = []
        for (guide_user_id,) in links:
            if guide_user_id and int(guide_user_id) not in candidates:
                candidates.append(int(guide_user_id))
        if candidates:
            active = {
                int(guide.id)
                for guide in self.db.query(User)
                .filter(
                    User.id.in_(candidates),
                    User.role == GUIDE,
                    User.is_active.is_(True),
                )
                .all()
            }
            candidates = [guid for guid in candidates if guid in active]
        if candidates:
            return candidates
        # Fallback: direct user id lookup (legacy / direct account id).
        guide = (
            self.db.query(User)
            .filter(
                User.id == catalog_guide_id,
                User.role == GUIDE,
                User.is_active.is_(True),
            )
            .first()
        )
        return [int(guide.id)] if guide else []

    def available_guide_ids(
        self,
        experience_id: int,
        day: str,
        checkout: str | None = None,
        catalog_guide_ids: list[int] | None = None,
        exclude_user_id: int | None = None,
    ) -> list[int]:
        """Catalog guides whose calendar has every night of the stay open.

        Availability is opt-in and scoped per experience, so a guide is listed
        only when one of their linked accounts opened each night of the range
        for this experience and still has slots on it.  Anything else is what
        :meth:`create_booking` would reject, so "Who you'll meet" never offers a
        guide the reservation cannot use.
        """
        try:
            first = as_date(day)
            checkout_date = as_date(checkout) if checkout else None
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=422, detail="Dates must be ISO dates (YYYY-MM-DD)."
            )
        nights = _nights(first, checkout_date)
        availability = GuideAvailabilityService(self.db)

        # A paused listing, or one inside its forced recharge window, is not
        # available at all: keeping it in "Who you'll meet" would offer a guide
        # the booking path then refuses.
        listing = self._guide_listing_for(int(experience_id))
        if listing is not None and self._listing_closed_reason(listing, first):
            return []

        available: list[int] = []
        for catalog_guide_id in catalog_guide_ids or []:
            accounts = [
                account_id
                for account_id in self._guide_user_ids(catalog_guide_id)
                if exclude_user_id is None or int(account_id) != int(exclude_user_id)
            ]
            # One range read per account instead of one day_entry per night.
            opened_every_night = any(
                (
                    days := availability.calendar(
                        account_id, nights[0], nights[-1], experience_id
                    )
                )
                and len(days) == len(nights)
                and all(entry["status"] == "available" for entry in days)
                for account_id in accounts
            )
            if opened_every_night:
                available.append(int(catalog_guide_id))
        return available

    def _agency_context(
        self, agency_id: int, experience_id: int
    ) -> tuple[list[int], list[int]]:
        """Validate an agency booking request and return its guide ids/accounts."""
        from app.services.agency_service import (
            agency_catalog_guide_ids,
            agency_guide_account_ids,
        )

        agency = self.db.query(User).filter(User.id == int(agency_id)).first()
        if agency is None or agency.role != "host" or not agency.is_active:
            raise HTTPException(
                status_code=422,
                detail="That agency is no longer taking bookings.",
            )
        catalog_ids = agency_catalog_guide_ids(self.db, int(agency_id), experience_id)
        if not catalog_ids:
            raise HTTPException(
                status_code=422,
                detail="That agency does not offer this experience.",
            )
        account_ids = agency_guide_account_ids(self.db, int(agency_id), catalog_ids)
        if not account_ids:
            raise HTTPException(
                status_code=422,
                detail="That agency has no guide available for this experience.",
            )
        return catalog_ids, account_ids

    def _resolve_guide_user_id(self, catalog_guide_id: int | None) -> int | None:
        """The guide account a booking for this catalog profile lands on."""
        accounts = self._guide_user_ids(catalog_guide_id)
        return accounts[0] if accounts else None

    def prevent_self_hosted_booking(
        self, user_id: int, booking_in: BookingCreate
    ) -> None:
        """Reject a booking when the current user hosts the experience they are
        trying to book.

        Guides are permitted to book experiences led by *other* guides, but an
        experience's host may never book their own experience.  This is enforced
        regardless of which ``guide_id`` the traveler selected on the form.
        """
        experience_id = booking_in.experience_id

        resolved = _resolve_experience(self.db, experience_id)
        if not resolved:
            return  # Unknown experience — let other validators handle it.

        source = resolved.get("source")
        record_id = resolved.get("record_id")

        if source == "guide_listing" and record_id is not None:
            listing = self.db.get(GuideListing, record_id)
            if listing and listing.guide_user_id == user_id:
                raise HTTPException(
                    status_code=400,
                    detail="You cannot book an experience that you are hosting.",
                )
        elif source == "host_experience" and record_id is not None:
            experience = self.db.get(HostExperience, record_id)
            if experience and experience.host_id == user_id:
                raise HTTPException(
                    status_code=400,
                    detail="You cannot book an experience that you are hosting.",
                )
        # ``source == "mock"`` has no persistent host record; skip the check.

    def catalog_guide_id_for(self, guide_user_id: int | None) -> int | None:
        """The catalog profile id behind a guide login account, if linked.

        ``Booking`` stores the login account (``guide_user_id``) because that is
        who acts on the request, but clients send/expect the catalog id.  This
        resolves it back so a response can round-trip.
        """
        if not guide_user_id:
            return None
        link = (
            self.db.query(HostGuide)
            .filter(
                HostGuide.guide_user_id == int(guide_user_id),
                HostGuide.status == "active",
                HostGuide.guide_id.isnot(None),
            )
            .order_by(HostGuide.id.desc())
            .first()
        )
        return int(link.guide_id) if link and link.guide_id else None

    def _get_guide_portfolio(self, guide_user_id: int) -> dict | None:
        """Build guide portfolio from guide catalog profile and listings."""
        # Get the guide catalog profile (guides table)
        link = (
            self.db.query(HostGuide)
            .filter(
                HostGuide.guide_user_id == guide_user_id, HostGuide.status == "active"
            )
            .first()
        )
        if not link or not link.guide_id:
            return None

        catalog_guide = (
            self.db.query(Guide)
            .filter(Guide.id == link.guide_id, Guide.is_active.is_(True))
            .first()
        )
        if not catalog_guide:
            return None

        # Get guide profile
        profile = (
            self.db.query(GuideProfile)
            .filter(GuideProfile.guide_user_id == guide_user_id)
            .first()
        )

        # Count listings
        listings_count = (
            self.db.query(GuideListing)
            .filter(
                GuideListing.guide_user_id == guide_user_id,
                GuideListing.is_active.is_(True),
            )
            .count()
        )

        return {
            "id": catalog_guide.id,
            "name": catalog_guide.name,
            "image": catalog_guide.image,
            "role": catalog_guide.role,
            "rating": catalog_guide.rating,
            "reviews": catalog_guide.reviews,
            "bio": catalog_guide.bio,
            "languages": catalog_guide.languages,
            "verified": catalog_guide.verified,
            "lives_in": catalog_guide.lives_in,
            "cities": catalog_guide.cities,
            "gallery": catalog_guide.gallery,
            "years_experience": profile.years_experience if profile else None,
            "expertise_areas": profile.expertise_areas if profile else [],
            "listings_count": listings_count,
        }

    def _assignment_experience_id(self, experience_id: int | None) -> int | None:
        """Id that ``host_experience_guides`` rows use for this experience.

        A host experience is addressed publicly as ``100000 + row id``, but its
        assignment rows keep the raw row id.  Guide listings keep the public
        id, so only host experiences are mapped back.
        """
        if experience_id is None:
            return None
        resolved = _resolve_experience(self.db, experience_id)
        if resolved and resolved.get("source") == "host_experience":
            return int(resolved["record_id"])
        return int(experience_id)

    def _resolve_availability_guides(
        self, guide_id: int | None, experience_id: int | None = None
    ) -> list[int]:
        """Every account whose openings make up this guide's calendar.

        Traveller pages send the *catalog* guide id, and one profile can be
        linked to several login accounts, so the calendar is the union of them.

        When no guide is sent, the resolver follows the same rule as
        :meth:`create_booking`: the owner of the experience being viewed.  It
        deliberately does **not** fall back to a hard-coded default guide,
        because availability and booking would then disagree about whose
        calendar the traveller is looking at.
        """
        if guide_id is not None:
            # A guide id that does not resolve is a closed calendar, not an
            # invitation to read some other guide's one.
            return self._guide_user_ids(guide_id)
        if experience_id is not None:
            owner = self._guide_listing_for(experience_id)
            if owner is not None and owner.guide_user_id:
                return [int(owner.guide_user_id)]
            # Catalogue and host experiences have no single owner: read every
            # guide staffed on the experience, so the traveller calendar shows
            # the dates one of them can take it before a guide is picked.
            rows = (
                self.db.query(HostExperienceGuide.guide_id)
                .filter(
                    HostExperienceGuide.experience_id
                    == self._assignment_experience_id(experience_id)
                )
                .all()
            )
            accounts: list[int] = []
            for (catalog_guide_id,) in rows:
                if catalog_guide_id is None:
                    continue
                for account_id in self._guide_user_ids(int(catalog_guide_id)):
                    if account_id not in accounts:
                        accounts.append(account_id)
            if accounts:
                return accounts
        return []

    def _month_entries(
        self,
        year: int,
        month: int,
        guide_id: int | None = None,
        experience_id: int | None = None,
        agency_id: int | None = None,
    ) -> list[dict] | None:
        """Calendar entries for one month: the agency's, or the guide's."""
        if agency_id is not None:
            first = date(year, month, 1)
            last = date(year, month, monthrange(year, month)[1])
            return AgencyAvailabilityService(self.db).calendar(
                int(agency_id), first, last, experience_id
            )
        guide_user_ids = self._resolve_availability_guides(guide_id, experience_id)
        if not guide_user_ids:
            return None
        return GuideAvailabilityService(self.db).month_days(
            guide_user_ids, year, month, experience_id
        )

    def month_detail(
        self,
        year: int,
        month: int,
        guide_id: int | None = None,
        experience_id: int | None = None,
        agency_id: int | None = None,
    ) -> dict:
        """Per-date spots and date price for a month, read with one calendar pass.

        Only dates with a real capacity are returned (the agency's or guide's
        own slots for the date), so the calendar never shows an invented spot
        count. ``price_per_person`` is the price for the date that a booking
        will be written with.
        """
        entries = self._month_entries(year, month, guide_id, experience_id, agency_id)
        if entries is None:
            return {}
        detail: dict[str, dict] = {}
        for entry in entries:
            if entry["capacity"] is None:
                continue
            detail[entry["date"]] = {
                "remaining": entry["remaining"],
                "max_capacity": entry["capacity"],
                "price_per_person": entry["price_per_person"],
            }
        return detail

    def availability_for_date(
        self, date: str, guide_id: int | None = None, experience_id: int | None = None
    ) -> dict:
        """Whether a traveller may book this guide on this date.

        A date is bookable only when the guide opened it from the dashboard
        calendar and capacity remains; every other date is closed by default.
        """
        guide_user_ids = self._resolve_availability_guides(guide_id, experience_id)
        if not guide_user_ids:
            return {"available": False, "status": "unavailable"}

        entry = GuideAvailabilityService(self.db).day_entry(
            guide_user_ids, as_date(date), experience_id
        )
        if entry["status"] == "available":
            return {
                "available": True,
                "status": "free",
                "remaining": entry["remaining"],
                "price_per_person": entry["price_per_person"],
            }
        return {
            "available": False,
            "status": entry["status"],
            "remaining": 0,
            "price_per_person": entry["price_per_person"],
        }

    @staticmethod
    def _public_day_status(entries: list[dict]) -> str:
        """Aggregate per-experience day states into one public status."""
        available = [entry for entry in entries if entry.get("status") == "available"]
        if available:
            remaining_values = [entry.get("remaining") for entry in available]
            if any(rem is None or rem > 2 for rem in remaining_values):
                return "available"
            return "limited"
        if any(entry.get("status") == "booked" for entry in entries):
            return "booked"
        return "unavailable"

    def public_guide_month(
        self,
        guide_id: int,
        year: int,
        month: int,
        experience_ids: list[int] | None = None,
    ) -> list[dict]:
        """Month calendar for a guide's public profile.

        Uses the same guide availability service as the booking checks, so the
        profile calendar can never disagree with the dates a booking accepts.
        Only public-safe statuses are returned; slot counts, guest counts and
        booking details stay private.
        """
        guide_user_ids = self._guide_user_ids(guide_id)
        if not guide_user_ids:
            return []
        service = GuideAvailabilityService(self.db)
        by_date: dict[str, list[tuple[int | None, dict]]] = {}
        if not experience_ids:
            for entry in service.month_days(guide_user_ids, year, month):
                by_date.setdefault(entry["date"], []).append((None, entry))
        else:
            for exp_id in experience_ids:
                for entry in service.month_days(guide_user_ids, year, month, exp_id):
                    by_date.setdefault(entry["date"], []).append((exp_id, entry))

        days: list[dict] = []
        for day, scoped_entries in sorted(by_date.items()):
            entries = [entry for _, entry in scoped_entries]
            status = self._public_day_status(entries)
            if status in ("available", "limited"):
                # The day endpoint only returns open public offers. Keep the
                # month calendar in step: a date with no offers is not shown
                # as available, even if the guide opened it without prices.
                open_ids = [
                    exp_id
                    for exp_id, entry in scoped_entries
                    if exp_id is not None and entry.get("status") == "available"
                ]
                prices = (
                    service.open_offer_prices(guide_user_ids, as_date(day), open_ids)
                    if open_ids
                    else {}
                )
                if not prices:
                    status = (
                        "booked"
                        if any(entry.get("status") == "booked" for entry in entries)
                        else "unavailable"
                    )
            days.append({"date": day, "status": status})
        return days

    def public_guide_day_offers(
        self, guide_id: int, day: str, experience_ids: list[int]
    ) -> list[dict]:
        """Open public offers and their date prices for one profile date."""
        guide_user_ids = self._guide_user_ids(guide_id)
        if not guide_user_ids or not experience_ids:
            return []
        service = GuideAvailabilityService(self.db)
        day_date = as_date(day)
        # Only experiences with open spots on this date expose offers; booked,
        # closed or unopened dates return none, matching the month calendar.
        open_ids = [
            exp_id
            for exp_id in experience_ids
            if service.day_entry(guide_user_ids, day_date, exp_id).get("status")
            == "available"
        ]
        if not open_ids:
            return []
        prices = service.open_offer_prices(guide_user_ids, day_date, open_ids)
        return [
            {"experience_id": exp_id, "price_per_person": price}
            for exp_id, price in prices.items()
        ]

    def unavailable_dates(
        self,
        year: int,
        month: int,
        guide_id: int | None = None,
        experience_id: int | None = None,
        agency_id: int | None = None,
    ) -> list[str]:
        """Dates a traveller must not be able to pick in the given month.

        Availability is opt-in, so this is every date the guide (or agency) has
        not opened, plus opened dates that are now full.
        """
        entries = self._month_entries(year, month, guide_id, experience_id, agency_id)
        if entries is None:
            _, days_in_month = monthrange(year, month)
            return [
                f"{year:04d}-{month:02d}-{day:02d}"
                for day in range(1, days_in_month + 1)
            ]
        return [entry["date"] for entry in entries if entry["status"] != "available"]

    def _guide_listing_for(self, experience_id: int | None) -> GuideListing | None:
        """Return the published guide listing behind a public experience id.

        Traveller-facing ids are offset (``200000 + listing id``), so they are
        resolved through the same helper the request queue uses.
        """
        resolved = _resolve_experience(self.db, experience_id)
        if not resolved or resolved.get("source") != "guide_listing":
            return None
        return self.db.get(GuideListing, resolved["record_id"])

    @staticmethod
    def _listing_closed_reason(listing: GuideListing, booking_date: date) -> str | None:
        """Why the listing itself refuses this date, or ``None`` when open.

        Availability is opt-in per date, but a guide can also pause the whole
        listing or have a forced recharge break after a trip; neither clears
        the calendar, so every surface that offers (or accepts) this experience
        has to honour them too.
        """
        if (listing.availability_status or "open") != "open":
            return "This guide has paused bookings for this experience."
        reopen = listing.next_available_date
        if reopen is not None:
            reopen_day = reopen.date() if isinstance(reopen, datetime) else reopen
            if booking_date < reopen_day:
                return (
                    "This experience is not taking bookings until "
                    f"{reopen_day.isoformat()}."
                )
        return None

    def _ensure_listing_open(self, listing: GuideListing, booking_date: date) -> None:
        """Reject a booking the listing itself has switched off."""
        reason = self._listing_closed_reason(listing, booking_date)
        if reason:
            raise HTTPException(status_code=409, detail=reason)

    @staticmethod
    def _booking_nights(booking_in: BookingCreate) -> list[date]:
        """Every night the booking keeps the guide: check-in up to check-out.

        A one-day booking is a single night; a stay from the 26th to the 1st
        holds the 26th, 27th, 28th, 29th and 30th (the check-out day is not
        stayed in), and each of those nights has to be open.
        """
        return _nights(booking_in.date, booking_in.checkout)

    def _resolve_booking_accounts(
        self, booking_in: BookingCreate, user_id: int
    ) -> tuple[int | None, list[int]]:
        """Validate the agency/guide choice and return ``(agency_id, accounts)``.

        Shared by quote and create so both accept and refuse the same pairs.
        An agency booking is still fulfilled by a guide: the agency supplies
        the guide accounts, but the traveller chose the agency, so only guides
        that agency staffed on this experience may fulfil it.
        """
        agency_id = getattr(booking_in, "agency_id", None)
        agency_catalog_ids: list[int] = []
        agency_account_ids: list[int] = []
        if agency_id is not None:
            agency_catalog_ids, agency_account_ids = self._agency_context(
                int(agency_id), booking_in.experience_id
            )

        if booking_in.guide_id is not None:
            account_ids = self._guide_user_ids(booking_in.guide_id)
            if not account_ids:
                raise HTTPException(
                    status_code=422,
                    detail="That guide is not available for this experience.",
                )
            if agency_id is not None:
                if int(booking_in.guide_id) not in agency_catalog_ids:
                    raise HTTPException(
                        status_code=422,
                        detail="That guide is not part of this agency.",
                    )
                account_ids = [
                    account_id
                    for account_id in account_ids
                    if account_id in agency_account_ids
                ]
                if not account_ids:
                    raise HTTPException(
                        status_code=422,
                        detail="That guide is not part of this agency.",
                    )
        elif agency_id is not None:
            account_ids = list(agency_account_ids)
        else:
            owner = self._guide_listing_for(booking_in.experience_id)
            account_ids = (
                [int(owner.guide_user_id)]
                if owner is not None and owner.guide_user_id
                else []
            )
            if not account_ids:
                # Host experiences have no single owner account: the traveller
                # has to pick a guide or an agency, so the booking always lands
                # on the guide the traveller chose.
                raise HTTPException(
                    status_code=422,
                    detail="Select a guide or an agency before booking.",
                )
        # A guide cannot book themselves as the guide for an experience.
        if any(int(account_id) == int(user_id) for account_id in account_ids):
            raise HTTPException(
                status_code=400,
                detail="You cannot book yourself as the guide for an experience.",
            )
        return agency_id, account_ids

    def _stay_calendar(
        self,
        agency_id: int | None,
        account_ids: list[int],
        nights: list[date],
        experience_id: int,
    ) -> tuple[User | None, list[int], dict[date, dict]]:
        """Guide account, calendar scope and per-night entries for the stay.

        An agency booking follows the agency's own calendar, not the guide's;
        the guide account only fulfils it.  A guide profile can be linked to
        several login accounts, so the booking lands on the one that opened the
        whole stay.  One range read covers the whole stay.
        """
        if agency_id is not None:
            guide = None
            for account_id in account_ids:
                candidate = self.db.query(User).filter(User.id == account_id).first()
                if candidate is not None and candidate.is_active:
                    guide = candidate
                    break
            stay_days = AgencyAvailabilityService(self.db).calendar(
                int(agency_id), nights[0], nights[-1], experience_id
            )
            return (
                guide,
                account_ids,
                {as_date(entry["date"]): entry for entry in stay_days},
            )

        availability = GuideAvailabilityService(self.db)
        for account_id in account_ids:
            days = availability.calendar(
                account_id, nights[0], nights[-1], experience_id
            )
            if len(days) == len(nights) and all(
                entry["status"] == "available" for entry in days
            ):
                guide = self.db.query(User).filter(User.id == account_id).first()
                return (
                    guide,
                    [account_id],
                    {as_date(entry["date"]): entry for entry in days},
                )
        guide = self.db.query(User).filter(User.id == account_ids[0]).first()
        calendar_ids = [int(account_ids[0])]
        days = availability.calendar(calendar_ids, nights[0], nights[-1], experience_id)
        return guide, calendar_ids, {as_date(entry["date"]): entry for entry in days}

    def _refuse_closed_stay(
        self,
        booking_in: BookingCreate,
        agency_id: int | None,
        guide: User | None,
        nights: list[date],
        by_night: dict[date, dict],
    ) -> None:
        """Raise the refusal when any night of the stay is not available."""
        closed = [
            night
            for night in nights
            if by_night.get(night, {}).get("status") != "available"
        ]
        if not closed:
            return
        agency_booking = agency_id is not None
        logger.info(
            "booking_refused reason=not_open experience_id=%s %s=%s nights=%s",
            booking_in.experience_id,
            "agency" if agency_booking else "guide",
            agency_id if agency_booking else (guide.id if guide else None),
            [str(night) for night in closed],
        )
        first_closed = closed[0]
        extra = len(closed) - 1
        if agency_booking:
            detail = f"This agency is not available on {first_closed.isoformat()}"
        else:
            name = (guide.firstName if guide else None) or "This guide"
            detail = f"{name} is not available on {first_closed.isoformat()}"
        if extra:
            detail += f" (and {extra} more night{'s' if extra != 1 else ''})"
        if len(closed) == 1 and first_closed == booking_in.date:
            if by_night.get(first_closed, {}).get("status") == "booked":
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "That date is fully booked. Please pick another "
                        "available date."
                    ),
                )
            owner = "agency" if agency_booking else "guide"
            detail += (
                f". Please choose one of the dates the {owner} has marked as available."
            )
        raise HTTPException(status_code=409, detail=detail + ".")

    # In-memory quote store (process-local; quotes expire after 5 minutes).
    _quotes: dict[str, dict] = {}

    def quote_booking(self, user_id: int, booking_in: BookingCreate) -> dict:
        """Validate availability/price for a booking without writing it.

        Returns a short-lived ``quote_id`` plus the server-validated unit/total
        price, so the client can show a consistent breakdown and submit the
        reservation with ``quote_id`` instead of re-running availability checks.
        """
        import uuid

        agency_id, account_ids = self._resolve_booking_accounts(booking_in, user_id)
        nights = self._booking_nights(booking_in)
        if booking_in.date < today_local():
            raise HTTPException(status_code=422, detail="Past dates cannot be booked.")
        guide, _calendar_ids, by_night = self._stay_calendar(
            agency_id, account_ids, nights, booking_in.experience_id
        )
        if guide is None or not guide.is_active:
            raise HTTPException(
                status_code=409,
                detail="That guide is no longer taking bookings.",
            )
        self._refuse_closed_stay(booking_in, agency_id, guide, nights, by_night)

        listing = self._guide_listing_for(booking_in.experience_id)
        if listing is not None:
            self._ensure_listing_open(listing, booking_in.date)

        unit_price = float(booking_in.price or 0.0)
        if by_night.get(booking_in.date, {}).get("price_per_person") is not None:
            unit_price = float(by_night[booking_in.date]["price_per_person"])
        elif listing is not None:
            unit_price = float(listing.price or unit_price)

        guests = int(booking_in.guests or 1)
        total_price = unit_price * guests
        quote_id = str(uuid.uuid4())
        expires_at = (datetime.now(UTC) + timedelta(minutes=5)).isoformat()
        self._quotes[quote_id] = {
            "user_id": int(user_id),
            "experience_id": booking_in.experience_id,
            "guide_id": booking_in.guide_id,
            "date": booking_in.date.isoformat(),
            "checkout": (
                booking_in.checkout.isoformat() if booking_in.checkout else None
            ),
            "guests": guests,
            "unit_price": unit_price,
            "total_price": total_price,
            "expires_at": expires_at,
        }
        return {
            "quote_id": quote_id,
            "available": True,
            "unit_price": unit_price,
            "total_price": total_price,
            "currency": "EUR",
            "expires_at": expires_at,
        }

    def create_booking(self, user_id: int, booking_in: BookingCreate) -> Booking:
        # Idempotency: a retried request (double submit, 401 refresh retry,
        # timeout retry) carries the same client reference, so it returns the
        # booking that was created the first time instead of holding the same
        # slots twice.  This is checked before any validation so a retry of a
        # valid booking always succeeds.
        client_reference = booking_in.client_reference
        if client_reference:
            existing = (
                self.db.query(Booking)
                .filter(
                    Booking.user_id == int(user_id),
                    Booking.client_reference == client_reference,
                )
                .first()
            )
            if existing is not None:
                return existing

        # The experience has to exist: without this check any id (including one
        # the catalogue never had) could be attached to a real guide's calendar.
        resolved = _resolve_experience(self.db, booking_in.experience_id)
        if resolved is None:
            from app.api.v1.public import HOST_EXPERIENCE_ID_OFFSET

            if int(booking_in.experience_id) >= HOST_EXPERIENCE_ID_OFFSET:
                raise HTTPException(
                    status_code=422,
                    detail="That experience does not exist.",
                )
            # Fall back to a synthetic reference built from the client payload
            # so legacy catalogue-only experiences can still be booked.
            resolved = {
                "id": int(booking_in.experience_id),
                "title": booking_in.experience_title,
                "city": booking_in.city,
                "price": float(booking_in.price or 0.0),
                "source": "mock",
                "record_id": int(booking_in.experience_id),
                "is_active": True,
            }
        if not resolved.get("is_active", True):
            raise HTTPException(
                status_code=422,
                detail="That experience is no longer available for booking.",
            )

        # The guide the traveller picked, the owner of the experience, or an
        # agency's staffed guide.  Shared with quote_booking so both agree.
        agency_id, account_ids = self._resolve_booking_accounts(booking_in, user_id)

        booking_date = booking_in.date
        nights = self._booking_nights(booking_in)

        # Availability is opt-in: the guide (or agency) must have opened the date.
        if booking_date < today_local():
            raise HTTPException(status_code=422, detail="Past dates cannot be booked.")
        agency_booking = agency_id is not None
        availability_service = GuideAvailabilityService(self.db)
        guide, calendar_ids, by_night = self._stay_calendar(
            agency_id, account_ids, nights, booking_in.experience_id
        )
        if guide is None or not guide.is_active:
            raise HTTPException(
                status_code=409,
                detail="That guide is no longer taking bookings.",
            )
        # Lockup guard: a locked night cannot take a new booking unless the
        # Content Manager approved an override for this guide/experience.
        from app.services.lockup_service import booking_lockup_block

        locked_night = booking_lockup_block(
            self.db, account_ids, booking_in.experience_id, nights
        )
        if locked_night is not None:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"{locked_night.isoformat()} is inside the lockup period for "
                    "this experience and cannot be booked."
                ),
            )
        self._refuse_closed_stay(booking_in, agency_id, guide, nights, by_night)
        availability = by_night.get(
            booking_date, {"status": "unavailable", "price_per_person": None}
        )

        listing = self._guide_listing_for(booking_in.experience_id)
        guests = int(booking_in.guests or 0)
        # A paused listing, or one the guide scheduled to re-open later, closes
        # its dates even while the calendar still has them open; both switches
        # have to reach the booking path or they disagree.
        if listing is not None:
            self._ensure_listing_open(listing, booking_date)

        default_limit = int(listing.max_guests or 10) if listing else 10
        if agency_booking:
            held = AgencyAvailabilityService(self.db)._held_by_day(
                int(agency_id), nights[0], nights[-1], booking_in.experience_id
            )
        else:
            # Claim (and lock) every night before deciding, in one ascending order
            # so concurrent bookings queue here instead of reading stale guests.
            for night in nights:
                self._claim_day(guide.id, night, default_limit)
            self.db.flush()
            self.db.expire_all()
            # Slots belong to this date *and* this experience: the limit is the
            # guide's offer for the date (or the listing's own guest limit), never
            # the guide-day capacity row, which only aggregates guests and is
            # shared with every other experience.  Guests held across the stay are
            # read once, not per night.
            held = availability_service.held_by_day(
                calendar_ids, nights[0], nights[-1], booking_in.experience_id
            )
        for night in nights:
            entry = by_night.get(night, {})
            night_limit = int(entry.get("max_slots") or default_limit)
            booked_here = held.get(night, 0)
            if booked_here + guests > night_limit:
                remaining = max(night_limit - booked_here, 0)
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Only {remaining} slot{'s' if remaining != 1 else ''} left "
                        f"for {night.isoformat()}."
                    ),
                )

        # The locks are held until this transaction commits, so no other
        # booking can fit between the check above and these increments.
        if not agency_booking:
            for night in nights:
                row = self._day_row(guide.id, night)
                row.booked_capacity = int(row.booked_capacity or 0) + guests

        # Also keep the legacy listing counter in sync for any code paths that
        # still read GuideListing.booked_guests. Agency bookings keep their own
        # slots on the agency calendar and do not touch the guide's listing.
        if listing is not None and not agency_booking:
            listing.booked_guests = int(listing.booked_guests or 0) + guests
            # Honor recharge period: after the booking date, block availability
            # for the configured number of days so the guide has time to recover.
            if int(listing.recharge_days or 0) > 0:
                next_available = booking_date + timedelta(
                    days=int(listing.recharge_days or 0)
                )
                now_date = today_local()
                if next_available > now_date:
                    listing.next_available_date = datetime(
                        next_available.year,
                        next_available.month,
                        next_available.day,
                        tzinfo=UTC,
                    )

        # The price the guide set for the date is the price of the booking, so a
        # stale client copy can never under- or over-charge it.
        terms = booking_in.model_dump(exclude={"guide_id", "quote_id"})
        if availability.get("price_per_person") is not None:
            terms["price"] = float(availability["price_per_person"])
        # Honor a still-valid quote if the client supplied one.
        quote_id = getattr(booking_in, "quote_id", None)
        if quote_id and quote_id in getattr(BookingService, "_quotes", {}):
            q = BookingService._quotes.pop(quote_id, None)
            if (
                q
                and q.get("user_id") == int(user_id)
                and q.get("experience_id") == booking_in.experience_id
                and q.get("guests") == int(terms.get("guests") or 1)
            ):
                try:
                    if datetime.fromisoformat(q["expires_at"]) > datetime.now(UTC):
                        terms["price"] = float(q["unit_price"])
                        terms["total_price"] = float(q["total_price"])
                except (TypeError, ValueError):
                    pass
        # Money is computed server-side: the client's price (if any) is ignored
        # unless it was the only source, and the total is always unit * guests.
        terms["currency"] = "EUR"
        if "total_price" not in terms or terms.get("total_price") is None:
            terms["total_price"] = float(terms["price"]) * int(terms.get("guests") or 1)

        db_booking = Booking(user_id=user_id, guide_user_id=guide.id, **terms)
        self.db.add(db_booking)
        self.db.flush()
        self._log_event(db_booking.id, None, "upcoming", actor_id=user_id)
        try:
            self.db.commit()
        except IntegrityError:
            # A concurrent request won the race on the same client reference;
            # return its booking rather than failing.
            self.db.rollback()
            if client_reference:
                existing = (
                    self.db.query(Booking)
                    .filter(
                        Booking.user_id == int(user_id),
                        Booking.client_reference == client_reference,
                    )
                    .first()
                )
                if existing is not None:
                    return existing
            raise
        self.db.refresh(db_booking)
        invalidate_availability_cache()
        self.notify_booking_created(db_booking, guide)
        return db_booking

    def release_capacity(self, booking: Booking) -> None:
        """Return the slots a cancelled or declined booking held.

        Called only when a booking stops being active, so a trip the guide
        accepts and later completes keeps its slots.  Agency bookings count
        against the agency's own calendar, so they hold no guide capacity.
        """
        if booking.agency_id is not None:
            return
        listing = self._guide_listing_for(booking.experience_id)
        if listing is not None:
            listing.booked_guests = max(
                int(listing.booked_guests or 0) - int(booking.guests or 0), 0
            )

        booking_date = booking.date
        # The booking held every night of the stay, so every night gets them back.
        nights = _nights(booking_date, booking.checkout)
        for night in nights:
            row = (
                self.db.query(GuideDailyCapacity)
                .filter(
                    GuideDailyCapacity.guide_user_id == booking.guide_user_id,
                    GuideDailyCapacity.booking_date == _utc_midnight(night),
                    GuideDailyCapacity.is_active.is_(True),
                )
                .with_for_update()
                .first()
            )
            if row is not None:
                row.booked_capacity = max(
                    int(row.booked_capacity or 0) - int(booking.guests or 0), 0
                )

    def cancel_booking(
        self, user_id: int, booking_id: int, reason: str | None = None
    ) -> Booking | None:
        booking = (
            self.db.query(Booking)
            .filter(Booking.id == booking_id, Booking.user_id == user_id)
            .first()
        )
        if booking:
            if booking.status in (BookingStatus.upcoming, BookingStatus.accepted):
                self.release_capacity(booking)
            from_status = str(getattr(booking.status, "value", booking.status))
            booking.status = BookingStatus.cancelled  # type: ignore
            if reason:
                booking.cancellation_reason = reason
            self.db.flush()
            self._log_event(
                booking.id, from_status, "cancelled", actor_id=user_id, reason=reason
            )
            self.db.commit()
            self.db.refresh(booking)
            invalidate_availability_cache()
            self.notify_booking_cancelled(booking)
        return booking

    def decide_booking(
        self,
        guide_user_id: int,
        booking_id: int,
        status: str,
        reason: str | None = None,
    ) -> Booking:
        """Accept, decline or complete a booking assigned to this guide.

        Declining and cancelling release the day's slots, exactly like a
        traveller cancellation; accepting and completing keep them.
        """
        if status not in {"accepted", "rejected", "completed", "cancelled"}:
            raise HTTPException(
                status_code=422,
                detail="Status must be accepted, rejected, completed or cancelled",
            )
        booking = (
            self.db.query(Booking)
            .filter(Booking.id == booking_id, Booking.guide_user_id == guide_user_id)
            .first()
        )
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")

        if status in {"rejected", "cancelled"} and booking.status in (
            BookingStatus.upcoming,
            BookingStatus.accepted,
        ):
            self.release_capacity(booking)

        from_status = str(getattr(booking.status, "value", booking.status))
        booking.status = BookingStatus(status)  # type: ignore[assignment]
        if reason and status in {"rejected", "cancelled"}:
            booking.cancellation_reason = reason
        self.db.flush()
        self._log_event(
            booking.id, from_status, status, actor_id=guide_user_id, reason=reason
        )
        self.db.commit()
        invalidate_availability_cache()
        self.db.refresh(booking)
        # Notify the traveller so their bookings page reflects the decision.
        self.notify_booking_decision(booking, status)
        return booking

    def archive_booking(self, user_id: int, booking_id: int) -> Booking | None:
        booking = (
            self.db.query(Booking)
            .filter(Booking.id == booking_id, Booking.user_id == user_id)
            .first()
        )
        if booking:
            from_status = str(getattr(booking.status, "value", booking.status))
            booking.status = BookingStatus.archived  # type: ignore
            self.db.flush()
            self._log_event(booking.id, from_status, "archived", actor_id=user_id)
            self.db.commit()
            self.db.refresh(booking)
        return booking

    # ------------------------------------------------------------------
    # Booking notifications
    # ------------------------------------------------------------------

    @staticmethod
    def _display_name(user: User | None) -> str:
        if user is None:
            return "A traveller"
        name = f"{user.firstName or ''} {user.lastName or ''}".strip()
        return name or user.email

    @staticmethod
    def _booking_day(booking: Booking) -> str:
        return booking.date.strftime("%d %b %Y")

    def _queue_notification(
        self, user_id: int, notification_type: str, title: str, body: str, data: dict
    ) -> None:
        """Persist one notification; failures never break the booking itself."""
        import json

        from app.models.message import Notification

        self.db.add(
            Notification(
                user_id=user_id,
                type=notification_type,
                title=title,
                body=body,
                data=json.dumps(data),
                is_read=False,
            )
        )

    def notify_booking_created(
        self, booking: Booking, guide: User | None = None
    ) -> None:
        """Tell the guide a request arrived and confirm the request to the traveller."""
        try:
            traveler = self.db.get(User, booking.user_id)
            guide = guide or (
                self.db.get(User, booking.guide_user_id)
                if booking.guide_user_id
                else None
            )
            when = self._booking_day(booking)
            if guide is not None:
                self._queue_notification(
                    guide.id,
                    "booking_created",
                    "New booking request",
                    f"{self._display_name(traveler)} booked {booking.experience_title} "
                    f"on {when} for {booking.guests} guest(s).",
                    {
                        "booking_id": booking.id,
                        "date": when,
                        "experience_id": booking.experience_id,
                        "date_iso": str(booking.date)[:10],
                    },
                )
            self._queue_notification(
                booking.user_id,
                "booking_created",
                "Booking requested",
                f"Your booking for {booking.experience_title} on {when} is awaiting guide confirmation.",
                {"booking_id": booking.id, "guide_user_id": booking.guide_user_id},
            )
            self.db.commit()
        except Exception:  # noqa: BLE001 - best-effort notifications
            self.db.rollback()

    def notify_booking_decision(self, booking: Booking, status: str) -> None:
        """Tell the traveller when their guide accepts, declines or completes a trip."""
        try:
            verb = {
                "accepted": "accepted",
                "rejected": "declined",
                "completed": "marked as completed",
                "cancelled": "cancelled",
            }.get(status, "updated")
            self._queue_notification(
                booking.user_id,
                "booking_decision",
                f"Booking {verb}",
                f"Your guide {verb} the booking for {booking.experience_title} "
                f"on {self._booking_day(booking)}.",
                {"booking_id": booking.id, "status": status},
            )
            self.db.commit()
        except Exception:  # noqa: BLE001 - best-effort notifications
            self.db.rollback()

    def notify_booking_cancelled(self, booking: Booking) -> None:
        """Tell the guide a traveller released the date so they can re-open it."""
        try:
            if booking.guide_user_id:
                traveler = self.db.get(User, booking.user_id)
                self._queue_notification(
                    booking.guide_user_id,
                    "booking_cancelled",
                    "Booking cancelled",
                    f"{self._display_name(traveler)} cancelled {booking.experience_title} "
                    f"on {self._booking_day(booking)}. The date now has free capacity.",
                    {"booking_id": booking.id, "date_iso": str(booking.date)[:10]},
                )
                self.db.commit()
        except Exception:  # noqa: BLE001 - best-effort notifications
            self.db.rollback()
