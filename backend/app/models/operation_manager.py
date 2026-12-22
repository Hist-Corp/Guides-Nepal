"""Operation Manager domain models.

- ``SpecialBookingRequest``: custom trip requests submitted from the public
  frontend and triaged/assigned to guides by the Operation Manager.
- ``PaymentEvent``: traveller payment notifications (Khalti, eSewa, bank
  transfer, card) recorded by the Operation Manager.  A successful event is
  redirected to the suitable guide and recorded on the booking.
"""

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.sql import func

from app.core.database import Base

SPECIAL_REQUEST_STATUSES = frozenset(
    {"pending", "assigned", "completed", "cancelled", "rejected"}
)

PAYMENT_METHODS = ("khalti", "esewa", "bank_transfer", "card")
PAYMENT_STATUSES = ("pending", "success", "failed", "refunded")


class SpecialBookingRequest(Base):
    """A custom booking request that needs a guide assigned by operations."""

    __tablename__ = "special_booking_requests"

    id = Column(Integer, primary_key=True, index=True)
    # Set when the submission came from a signed-in traveller.
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    traveler_name = Column(String, nullable=False)
    traveler_email = Column(String, nullable=False, index=True)
    traveler_phone = Column(String, nullable=True)
    experience_id = Column(Integer, nullable=True, index=True)
    experience_title = Column(String, nullable=True)
    city = Column(String, nullable=True, index=True)
    region = Column(String, nullable=True, index=True)
    preferred_date = Column(Date, nullable=True, index=True)
    guests = Column(Integer, nullable=False, default=1)
    budget = Column(Float, nullable=True)
    currency = Column(String(3), nullable=False, default="EUR")
    message = Column(Text, nullable=True)
    status = Column(String, nullable=False, default="pending", index=True)

    assigned_guide_user_id = Column(
        Integer, ForeignKey("users.id"), nullable=True, index=True
    )
    assigned_at = Column(DateTime(timezone=True), nullable=True)
    assigned_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    assignment_note = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class PaymentEvent(Base):
    """One received payment event and its redirect to the fulfilling guide."""

    __tablename__ = "payment_events"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False, index=True)
    external_reference = Column(String(120), nullable=True, unique=True, index=True)
    method = Column(String(32), nullable=False, index=True)
    status = Column(String(24), nullable=False, default="pending", index=True)
    amount = Column(Float, nullable=False, default=0.0)
    currency = Column(String(3), nullable=False, default="EUR")

    traveler_user_id = Column(
        Integer, ForeignKey("users.id"), nullable=True, index=True
    )
    guide_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    redirected_at = Column(DateTime(timezone=True), nullable=True)
    redirect_message = Column(Text, nullable=True)

    payload = Column(Text, nullable=True)
    processed_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
