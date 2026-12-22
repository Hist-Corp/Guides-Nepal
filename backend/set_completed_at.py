from app.core.database import SessionLocal
from app.models.booking import Booking, BookingStatus
from datetime import datetime, timezone

db = SessionLocal()
rows = db.query(Booking).filter(Booking.status == BookingStatus.completed).all()
for b in rows:
    if b.completed_at is None:
        b.completed_at = datetime.now(timezone.utc)
db.commit()
print("updated", len(rows))
db.close()
