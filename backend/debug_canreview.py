from app.core.database import SessionLocal
from app.models.booking import Booking, BookingStatus
from app.models.review import Review
from app.models.user import User
from app.core.dependencies import get_current_user

db = SessionLocal()
user = db.query(User).filter(User.email == "traveler@guides-nepal.com").first()
print("user", user.id)
try:
    booking = (
        db.query(Booking)
        .filter(
            Booking.user_id == user.id,
            Booking.experience_id == 200012,
            Booking.status == BookingStatus.completed,
        )
        .first()
    )
    print(
        "booking",
        booking.id if booking else None,
        booking.completed_at if booking else None,
    )
    from datetime import datetime, timezone

    if (
        booking
        and booking.completed_at is not None
        and booking.completed_at > datetime.now(timezone.utc)
    ):
        print("completed_at in future")
except Exception as e:
    import traceback

    traceback.print_exc()
db.close()
