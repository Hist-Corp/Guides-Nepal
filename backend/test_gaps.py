import json, urllib.request, urllib.error

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler2@guides-nepal.com", "password": "Traveler2@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
# find a completed booking for traveler2? Let's just test can-review for an experience they haven't reviewed
# Use experience with completed booking among traveler2's bookings? Hard. Instead test create with title using traveler (exp 103 already reviewed).
# Test title field: create review for a new completed booking. Check traveler bookings
req2 = urllib.request.Request(
    "http://localhost:5175/api/v1/bookings/",
    headers={"Authorization": f"Bearer {token}"},
)
rows = json.loads(urllib.request.urlopen(req2).read())
completed = [r for r in rows if r["status"] == "completed"]
print("completed bookings:", [(r["id"], r["experience_id"]) for r in completed[:5]])
if completed:
    b = completed[0]
    eid = b["experience_id"]
    # can-review
    cr = urllib.request.urlopen(
        urllib.request.Request(
            f"http://localhost:5175/api/v1/reviews/can-review?experience_id={eid}",
            headers={"Authorization": f"Bearer {token}"},
        )
    )
    print("can-review:", cr.status, cr.read().decode())
    data = json.dumps(
        {
            "experience_id": eid,
            "title": "Amazing!",
            "rating": 5,
            "comment": "Loved it",
            "booking_id": b["id"],
        }
    ).encode()
    try:
        resp = urllib.request.urlopen(
            urllib.request.Request(
                "http://localhost:5175/api/v1/reviews/",
                data=data,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {token}",
                },
            )
        )
        print("create:", resp.status, resp.read().decode())
    except urllib.error.HTTPError as e:
        print("create:", e.code, e.read().decode())
# audit table
import sqlite3

conn = sqlite3.connect("guides_nepal.db")
print("audit rows:", conn.execute("SELECT COUNT(*) FROM review_audit").fetchone())
print(
    "latest audit:",
    conn.execute("SELECT * FROM review_audit ORDER BY id DESC LIMIT 1").fetchone(),
)
