from sqlalchemy import (
    Column,
    Date,
    Integer,
    String,
    Float,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    Enum,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base
from app.core.enums import BookingStatus


class HostExperience(Base):
    __tablename__ = "host_experiences"

    id = Column(Integer, primary_key=True, index=True)
    host_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    slug = Column(String, nullable=False, index=True)
    city = Column(String, nullable=False)
    category = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    price = Column(Float, nullable=False)
    duration = Column(String, nullable=False)
    hero_image = Column(String, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class HostTour(Base):
    __tablename__ = "host_tours"

    id = Column(Integer, primary_key=True, index=True)
    host_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    city = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    itinerary = Column(Text, nullable=False)
    meeting_point = Column(String, nullable=False)
    duration = Column(String, nullable=False)
    difficulty = Column(String, nullable=False)
    max_guests = Column(Integer, nullable=False, default=10)
    price = Column(Float, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class HostBooking(Base):
    __tablename__ = "host_bookings"

    id = Column(Integer, primary_key=True, index=True)
    host_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    experience_id = Column(
        Integer, ForeignKey("host_experiences.id"), nullable=False, index=True
    )
    guest_name = Column(String, nullable=False)
    guest_email = Column(String, nullable=False)
    guest_phone = Column(String, nullable=True)
    date = Column(Date, nullable=False)
    guests = Column(Integer, nullable=False, default=1)
    total_price = Column(Float, nullable=False, default=0)
    notes = Column(Text, nullable=True)
    status = Column(String, nullable=False, default="upcoming", index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class Booking(Base):
    __tablename__ = "bookings"
    # A retried create (double submit, 401-refresh retry, timeout retry) carries
    # the same client reference, so it can return the first booking instead of
    # holding the same slots twice.
    __table_args__ = (
        UniqueConstraint(
            "user_id", "client_reference", name="uq_bookings_user_client_ref"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    guide_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    # Agency (host account) the traveller booked through, when they picked one
    # instead of an individual guide. The guide account above still fulfils it.
    agency_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    experience_id = Column(Integer, nullable=False)
    experience_title = Column(String, nullable=False)
    city = Column(String, nullable=False)
    # The booking's calendar day (the check-in day of a stay), stored as a plain
    # date so it compares and serialises exactly like the frontend's YYYY-MM-DD.
    date = Column(Date, nullable=False)
    # Check-out day of a multi-night stay; every night from ``date`` up to it is
    # held (and had to be opened by the guide). Null for a single-day booking.
    checkout = Column(Date, nullable=True)
    guests = Column(Integer, default=1)
    price = Column(Float, nullable=False)  # Per-person unit price (server-owned).
    # Server-computed total for the stay (unit_price * guests), in `currency`.
    total_price = Column(Float, nullable=True)
    currency = Column(String(3), nullable=False, default="EUR")
    # Client-supplied idempotency key (e.g. the browser's UUID for the booking).
    # ``NULL`` for bookings created without one; the unique constraint on
    # ``(user_id, client_reference)`` still allows multiple NULL rows.
    client_reference = Column(String(64), nullable=True, index=True)
    image = Column(String, nullable=True)
    # Optional traveller-selected start time (HH:MM) for the experience.
    start_time = Column(String(5), nullable=True)
    # Traveller-supplied notes and a snapshot of their contact phone at booking
    # time, so later profile changes do not rewrite booking history.
    notes = Column(Text, nullable=True)
    contact_phone = Column(String, nullable=True)
    # Reason supplied when a booking is cancelled or declined.
    cancellation_reason = Column(Text, nullable=True)
    status: Column[BookingStatus] = Column(
        Enum(BookingStatus), default=BookingStatus.upcoming
    )
    completed_at = Column(DateTime(timezone=True), nullable=True)
    # Payment state updated by Operation Manager payment events. Booking
    # creation does not require a payment; these columns start as unpaid/null
    # so existing payment flows keep working unchanged.
    payment_status = Column(String(24), nullable=False, default="unpaid")
    payment_method = Column(String(32), nullable=True)
    paid_amount = Column(Float, nullable=True)
    payment_reference = Column(String(120), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", foreign_keys=[user_id], backref="bookings")
    guide = relationship(
        "User", foreign_keys=[guide_user_id], backref="assigned_bookings"
    )
