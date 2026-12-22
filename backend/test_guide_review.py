import json, urllib.request

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
# get booking 54
req2 = urllib.request.Request(
    "http://localhost:5175/api/v1/bookings/",
    headers={"Authorization": f"Bearer {token}"},
)
rows = json.loads(urllib.request.urlopen(req2).read())
for r in rows:
    if r["id"] in (54, 39):
        print(
            r["id"],
            r["experience_id"],
            r["experience_title"],
            r["guide_user_id"],
            r["status"],
        )
