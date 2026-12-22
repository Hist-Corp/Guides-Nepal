import json, urllib.request, urllib.error, sqlite3

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
# delete review 4
reqd = urllib.request.Request(
    "http://localhost:5175/api/v1/reviews/4",
    method="DELETE",
    headers={"Authorization": f"Bearer {token}"},
)
try:
    r = urllib.request.urlopen(reqd)
    print("delete:", r.status)
except urllib.error.HTTPError as e:
    print("delete:", e.code, e.read().decode())
# list should exclude it
revs = json.loads(
    urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/reviews/?experience_id=200012"
        )
    ).read()
)
print("list after delete:", revs)
conn = sqlite3.connect("guides_nepal.db")
print(
    "deleted_at:",
    conn.execute("SELECT deleted_at, status FROM reviews WHERE id=4").fetchone(),
)
print(
    "audit:",
    conn.execute("SELECT action FROM review_audit WHERE review_id=4").fetchall(),
)
