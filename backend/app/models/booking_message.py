"""Messages an agency sends to the guest about one of its bookings."""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.sql import func
from app.core.database import Base


class BookingMessage(Base):
    __tablename__ = "booking_messages"

    id = Column(Integer, primary_key=True, index=True)
    # Host bookings and marketplace bookings have separate id sequences and
    # can share an id, so the source is stored with the booking id.
    booking_id = Column(Integer, nullable=False, index=True)
    source = Column(String(16), nullable=False, index=True)
    sender_role = Column(String(16), nullable=False, default="host")
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    body = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
