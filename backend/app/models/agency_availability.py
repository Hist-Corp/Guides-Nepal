"""Per-day availability calendar for agencies (host accounts).

Separate from the guide calendar: an agency opens dates for itself, and a
guide opening a date never opens it for the agency.  Like guides, a row exists
only for a date the agency has opened; the absence of a row means closed.
"""

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.sql import func

from app.core.database import Base


class AgencyAvailabilityDate(Base):
    __tablename__ = "agency_availability_dates"

    id = Column(Integer, primary_key=True, index=True)
    agency_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    status = Column(String(16), nullable=False, default="available")
    # Same scope format as guide availability: public experience ids this date
    # is open for, comma separated; null/empty means every experience.
    experience_ids = Column(String(255), nullable=True)
    # Offers JSON keyed by experience id ("*" = date default), like guides.
    offers = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint("agency_id", "date", name="uq_agency_availability_date"),
        Index("ix_agency_availability_agency_date", "agency_id", "date"),
    )
