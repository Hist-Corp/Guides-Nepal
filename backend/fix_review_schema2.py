from app.core.database import engine
from sqlalchemy import text

with engine.connect() as conn:
    for col, ddl in [("guide_id", "INTEGER"), ("status", "VARCHAR(32)")]:
        try:
            conn.execute(text(f"ALTER TABLE reviews ADD COLUMN {col} {ddl}"))
            conn.commit()
            print(f"added {col}")
        except Exception as e:
            print(f"{col}: {e}")
    r = conn.execute(text("PRAGMA table_info(reviews)"))
    for row in r:
        print(row)
