import json, urllib.request, urllib.error

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
eid = 200012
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
        "title": "Nice!",
        "rating": 4,
        "comment": "Good trip",
        "booking_id": 49,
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
# audit
import sqlite3

conn = sqlite3.connect("guides_nepal.db")
print("audit rows:", conn.execute("SELECT COUNT(*) FROM review_audit").fetchone())
print(
    "latest:",
    conn.execute("SELECT * FROM review_audit ORDER BY id DESC LIMIT 1").fetchone(),
)
# list reviews for guide
rev = json.loads(
    urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/reviews/?experience_id=200012"
        )
    ).read()
)
print("list:", rev)
