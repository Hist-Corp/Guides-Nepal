"""Shared enumerations.

Keeping these in one module means the SQLAlchemy model, the Pydantic schemas
and the booking state machine can never drift apart.
"""

import enum


class BookingStatus(str, enum.Enum):
    """Lifecycle of a booking.

    ``upcoming`` -> guide decides -> ``accepted`` / ``rejected``;
    ``accepted`` -> ``completed`` after the trip; either active state can be
    ``cancelled``; terminal bookings may be ``archived`` by the traveller.
    """

    upcoming = "upcoming"
    accepted = "accepted"
    rejected = "rejected"
    completed = "completed"
    cancelled = "cancelled"
    archived = "archived"
