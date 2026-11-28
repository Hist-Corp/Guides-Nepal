"""Business-time helpers.

Bookings are calendar-day events in Nepal, but the server may run anywhere.
Comparing "today" against UTC flips the day at 05:45 Nepal time, which wrongly
rejects same-day bookings made between midnight and 05:45 local.  Every
booking/availability path therefore uses :func:`today_local`.

Nepal has observed a fixed +05:45 offset (no DST) since 1986, so a fixed
offset avoids depending on an IANA tz database being installed on the host
(Windows images often do not ship one).
"""

from datetime import date, datetime, timedelta, timezone

NEPAL_TZ = timezone(timedelta(hours=5, minutes=45), name="Asia/Kathmandu")


def today_local() -> date:
    """The current calendar date in the business timezone (Nepal)."""
    return datetime.now(NEPAL_TZ).date()


def now_local() -> datetime:
    """The current timezone-aware instant in the business timezone."""
    return datetime.now(NEPAL_TZ)
