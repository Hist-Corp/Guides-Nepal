import json, urllib.request

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
# can-review for exp 200013
r = urllib.request.urlopen(
    urllib.request.Request(
        "http://localhost:5175/api/v1/reviews/can-review?experience_id=200013",
        headers={"Authorization": f"Bearer {token}"},
    )
)
print("can-review:", r.status, r.read().decode())
data = json.dumps(
    {
        "experience_id": 200013,
        "rating": 5,
        "comment": "Excellent guide, highly recommended!",
        "booking_id": 39,
    }
).encode()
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
# verify live
r2 = urllib.request.urlopen(
    urllib.request.Request("http://localhost:5175/api/v1/reviews/?guide_id=18")
)
print("guide reviews live:", r2.status, r2.read().decode())
