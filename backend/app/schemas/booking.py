from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, List
from datetime import date, datetime

from app.core.enums import BookingStatus


class GuidePortfolio(BaseModel):
    """Professional portfolio of a guide for traveler booking view."""

    id: int
    name: str
    image: str
    role: str
    rating: float
    reviews: int
    bio: str
    languages: List[str]
    verified: bool
    lives_in: Optional[str] = None
    cities: List[str]
    gallery: List[str]
    years_experience: Optional[str] = None
    expertise_areas: List[str]
    listings_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class BookingBase(BaseModel):
    experience_id: int
    experience_title: str
    city: str
    # Calendar day (``YYYY-MM-DD``): the check-in day of a stay.
    date: date
    # Check-out day for a multi-night stay; every night in the range must be
    # opened by the guide. Omitted (or equal to ``date``) for a single day.
    checkout: Optional[date] = None
    guests: int = Field(ge=1, le=50)
    price: float
    # Server-computed total for the stay (unit price * guests), in `currency`.
    total_price: Optional[float] = None
    currency: Optional[str] = "EUR"
    image: Optional[str] = None
    # Optional traveller-selected start time (HH:MM).
    start_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    # Optional traveller notes and a snapshot of their contact phone.
    notes: Optional[str] = None
    contact_phone: Optional[str] = None
    cancellation_reason: Optional[str] = None
    # Backend user id of the guide/host the traveler selected. When omitted the
    # booking falls back to the default bookable guide account.
    guide_id: Optional[int] = None
    # Host account id of the agency the traveller chose. The booking is still
    # fulfilled by that agency's own guide (resolved server-side).
    agency_id: Optional[int] = None
    # Idempotency key supplied by the client (e.g. the browser's UUID).  Two
    # requests with the same ``(user, client_reference)`` return the same
    # booking instead of creating a duplicate.
    client_reference: Optional[str] = Field(default=None, max_length=64)


class BookingCreate(BookingBase):
    # Optional quote id from POST /bookings/quote; when present and valid
    # the reservation uses its server-validated price instead of re-checking.
    quote_id: Optional[str] = None


class BookingUpdate(BaseModel):
    status: Optional[BookingStatus] = None


class BookingResponse(BookingBase):
    id: int
    user_id: int
    guide_user_id: Optional[int] = None
    agency_id: Optional[int] = None
    status: BookingStatus
    created_at: datetime
    # Guide portfolio for the traveler to view
    guide_portfolio: Optional[GuidePortfolio] = None

    model_config = ConfigDict(from_attributes=True, exclude_none=False)
