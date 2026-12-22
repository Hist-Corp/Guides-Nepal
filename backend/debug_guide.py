from app.core.database import SessionLocal
from app.models.user import User

db = SessionLocal()
# find users 18 and 31
for uid in (18, 31, 6):
    u = db.query(User).filter(User.id == uid).first()
    print(
        uid,
        u.email if u else None,
        u.firstName if u else None,
        u.lastName if u else None,
    )
db.close()
