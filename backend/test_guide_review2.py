import json, urllib.request

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
# can-review for exp 103
r = urllib.request.urlopen(
    urllib.request.Request(
        "http://localhost:5175/api/v1/reviews/can-review?experience_id=103",
        headers={"Authorization": f"Bearer {token}"},
    )
)
print("can-review:", r.status, r.read().decode())
# create review
data = json.dumps(
    {
        "experience_id": 103,
        "rating": 4,
        "comment": "Great guide, wonderful trek!",
        "booking_id": 54,
    }
).encode()
req2 = urllib.request.Request(
    "http://localhost:5175/api/v1/reviews/",
    data=data,
    headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
)
resp = urllib.request.urlopen(req2)
print("create:", resp.status, resp.read().decode())
# list by guide
r3 = urllib.request.urlopen(
    urllib.request.Request("http://localhost:5175/api/v1/reviews/?guide_id=31")
)
print("guide reviews:", r3.status, r3.read().decode())
