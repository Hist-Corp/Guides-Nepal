from app.core.database import SessionLocal
from app.models.review import Review
from sqlalchemy.orm import joinedload

db = SessionLocal()
try:
    q = db.query(Review).options(joinedload(Review.user))
    rows = q.order_by(Review.created_at.desc()).all()
    print("ok", len(rows))
    for r in rows:
        print(r.id, r.user_id, r.experience_id, r.rating)
except Exception as e:
    import traceback

    traceback.print_exc()
db.close()
