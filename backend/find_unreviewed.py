import json, urllib.request

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
rows = json.loads(
    urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/bookings/",
            headers={"Authorization": f"Bearer {token}"},
        )
    ).read()
)
completed = [r for r in rows if r["status"] == "completed"]
print(
    "completed:",
    [(r["id"], r["experience_id"], r["experience_title"]) for r in completed],
)
# existing reviews
revs = json.loads(
    urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/reviews/me",
            headers={"Authorization": f"Bearer {token}"},
        )
    ).read()
)
print("reviewed exps:", [r["experience_id"] for r in revs])
unreviewed = [
    r for r in completed if r["experience_id"] not in [x["experience_id"] for x in revs]
]
print("unreviewed completed:", [(r["id"], r["experience_id"]) for r in unreviewed])
