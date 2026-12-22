from app.core.database import engine
from sqlalchemy import text

with engine.connect() as conn:
    for stmt in [
        "ALTER TABLE reviews ADD COLUMN title VARCHAR(200)",
        "ALTER TABLE reviews ADD COLUMN deleted_at DATETIME",
        "ALTER TABLE bookings ADD COLUMN completed_at DATETIME",
    ]:
        try:
            conn.execute(text(stmt))
            conn.commit()
            print("OK:", stmt)
        except Exception as e:
            print("SKIP:", stmt, "->", e)
    # create review_audit table
    try:
        conn.execute(text("""CREATE TABLE IF NOT EXISTS review_audit (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            review_id INTEGER,
            actor_id INTEGER,
            action VARCHAR(32) NOT NULL,
            ip_hash VARCHAR(128),
            ua_hash VARCHAR(128),
            notes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )"""))
        conn.commit()
        print("OK: review_audit table")
    except Exception as e:
        print("ERR review_audit:", e)
    print("--- reviews cols ---")
    for row in conn.execute(text("PRAGMA table_info(reviews)")):
        print(row)
    print("--- bookings cols ---")
    for row in conn.execute(text("PRAGMA table_info(bookings)")):
        print(row)
