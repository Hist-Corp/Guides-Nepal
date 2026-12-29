#!/usr/bin/env python3
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


class HostExperienceCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    city: str = Field(min_length=2, max_length=80)
    category: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=30, max_length=5000)
    price: float = Field(gt=0)
    duration: str = Field(min_length=1, max_length=80)
    hero_image: str | None = None


class HostExperienceResponse(HostExperienceCreate):
    id: int
    slug: str
    host_id: int
    is_active: bool
    status: Literal["draft", "listed", "archived"] = "draft"
    # Host accounts explicitly linked to this experience: the owner plus any
    # agency with a host_experience_guides participation row.
    participant_host_ids: list[int] = Field(default_factory=list)
    is_participant: bool = True
    bookings_count: int = 0
    rating: float = 0.0
    review_count: int = 0
    created_at: datetime | None = None
    updated_at: datetime | None = None


class HostTourCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    city: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=30, max_length=5000)
    itinerary: str = Field(min_length=10, max_length=5000)
    meeting_point: str = Field(min_length=2, max_length=300)
    duration: str = Field(min_length=1, max_length=80)
    difficulty: str = Field(min_length=2, max_length=40)
    max_guests: int = Field(ge=1, le=100)
    price: float = Field(gt=0)


class HostTourResponse(HostTourCreate):
    id: int
    is_active: bool


class HostBookingCreate(BaseModel):
    experience_id: int
    guest_name: str = Field(min_length=2, max_length=120)
    guest_email: str
    guest_phone: str | None = None
    date: date
    guests: int = Field(ge=1, le=50)
    notes: str | None = Field(default=None, max_length=2000)


class HostBookingResponse(BaseModel):
    id: int
    experience_id: int
    experience_title: str
    experience_city: str | None = None
    guest_id: int | None = None
    guest_name: str
    guest_email: str
    guest_phone: str | None
    date: date
    guests: int
    total_price: float
    notes: str | None
    status: Literal["upcoming", "accepted", "rejected", "completed", "cancelled"]
    # "host" rows come from host_bookings; "marketplace" rows are traveller
    # bookings taken through this agency. The ids can collide, so the source
    # tells the two records apart.
    source: Literal["host", "marketplace"] = "host"
    created_at: datetime | None = None
    updated_at: datetime | None = None
    timeline: list[dict] = Field(default_factory=list)

    class Config:
        from_attributes = True


class HostEarningsSummary(BaseModel):
    total_earnings: float
    pending_earnings: float
    completed_bookings: int
    upcoming_bookings: int
    revenue_this_month: float


class EarningsSummaryDetail(BaseModel):
    total_earnings: float
    this_period: float
    best_day: dict
    avg_per_booking: float
    by_experience: list


class Payout(BaseModel):
    id: str
    date: str
    amount: float
    status: Literal["completed", "processing", "scheduled", "failed"]
    items: int
    method: str

    class Config:
        from_attributes = True


class PayoutRequest(BaseModel):
    amount: float


class NotificationSettings(BaseModel):
    email_bookings: bool = True
    email_messages: bool = True
    email_reviews: bool = True
    email_payouts: bool = True
    email_marketing: bool = False
    push_bookings: bool = True
    push_messages: bool = True
    push_reviews: bool = False


class PayoutSettings(BaseModel):
    method: Literal["bank_transfer", "wise", "paypal"] = "bank_transfer"
    auto_payout: bool = True
    min_payout_amount: float = 50
    payout_schedule: Literal["weekly", "biweekly", "monthly"] = "weekly"
    bank_account: dict | None = None
    wise_account: dict | None = None
    paypal_account: dict | None = None


class ExperiencePublishResponse(BaseModel):
    id: int
    is_active: bool
    status: str
