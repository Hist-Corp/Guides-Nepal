from app.core.database import engine
from sqlalchemy import text

with engine.connect() as conn:
    try:
        conn.execute(text("ALTER TABLE reviews ADD COLUMN booking_id INTEGER"))
        conn.commit()
        print("added booking_id column")
    except Exception as e:
        print("err:", e)
    # verify
    r = conn.execute(text("PRAGMA table_info(reviews)"))
    for row in r:
        print(row)
