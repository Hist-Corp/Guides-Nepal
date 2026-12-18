"""Request schemas for Operation Manager endpoints."""

from datetime import date
from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class SpecialBookingRequestCreate(BaseModel):
    """Public special booking request submitted from the frontend."""

    traveler_name: str = Field(min_length=2, max_length=120)
    traveler_email: EmailStr
    traveler_phone: Optional[str] = Field(default=None, max_length=40)
    experience_id: Optional[int] = Field(default=None, ge=1)
    experience_title: Optional[str] = Field(default=None, max_length=200)
    city: Optional[str] = Field(default=None, max_length=120)
    region: Optional[str] = Field(default=None, max_length=120)
    preferred_date: Optional[date] = None
    guests: int = Field(default=1, ge=1, le=50)
    budget: Optional[float] = Field(default=None, ge=0)
    currency: Optional[str] = Field(default="EUR", max_length=3)
    message: Optional[str] = Field(default=None, max_length=2000)


class SpecialBookingAssignment(BaseModel):
    """Assign (or auto-assign) one request to an available guide."""

    guide_id: Optional[int] = Field(default=None, ge=1)
    note: Optional[str] = Field(default=None, max_length=1000)


class SpecialBookingStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = Field(default=None, max_length=1000)


class PaymentEventCreate(BaseModel):
    """Payment notification received for a traveller booking."""

    booking_id: int = Field(ge=1)
    method: str = Field(min_length=3, max_length=32)
    status: str = Field(default="success", max_length=24)
    amount: Optional[float] = Field(default=None, ge=0)
    currency: Optional[str] = Field(default=None, max_length=3)
    reference: Optional[str] = Field(default=None, max_length=120)
    payload: Optional[dict] = None


class PaymentEventUpdate(BaseModel):
    status: str = Field(max_length=24)
