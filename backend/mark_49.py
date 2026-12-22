from app.core.database import SessionLocal
from app.models.booking import Booking, BookingStatus
from datetime import datetime, timezone

db = SessionLocal()
b = db.query(Booking).filter(Booking.id == 49).first()
print("before:", b.id, b.status, b.experience_id)
b.status = BookingStatus.completed
b.completed_at = datetime.now(timezone.utc)
db.commit()
db.refresh(b)
print("after:", b.status, b.completed_at)
db.close()
