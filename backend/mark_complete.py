from app.core.database import SessionLocal
from app.models.booking import Booking
from app.core.enums import BookingStatus

db = SessionLocal()
b = db.query(Booking).filter(Booking.id == 55).first()
print("before:", b.status)
b.status = BookingStatus.completed
db.commit()
db.refresh(b)
print("after:", b.status)
db.close()
