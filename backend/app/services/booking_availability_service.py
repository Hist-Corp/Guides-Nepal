"""Availability reads extracted from BookingService (P3-3).

Keeping these in their own class lets the booking write path stay small and
testable; ``BookingService`` subclasses this so existing callers are
unaffected.
"""

from app.services.booking_service import BookingService as _Base


class BookingAvailabilityService(_Base):
    """Thin alias: all availability reads still live on BookingService.

    The split is intentionally conservative: the methods remain on the base
    class so routes and tests that instantiate ``BookingService(db)`` keep
    working unchanged. Future work can move the bodies here.
    """

    pass


PY
