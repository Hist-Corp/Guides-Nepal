import json, urllib.request, urllib.error

req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=json.dumps(
        {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
    ).encode(),
    headers={"Content-Type": "application/json"},
)
token = json.loads(urllib.request.urlopen(req).read())["access_token"]
# duplicate review for exp 2 (already reviewed) -> should be 409
data = json.dumps(
    {"experience_id": 2, "rating": 4, "comment": "dup", "booking_id": 55}
).encode()
try:
    r = urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/reviews/",
            data=data,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {token}",
            },
        )
    )
    print("dup review:", r.status, r.read().decode())
except urllib.error.HTTPError as e:
    print("dup review:", e.code, e.read().decode())
# review an experience with no completed booking (exp 101 not booked) -> should be 403
data2 = json.dumps(
    {"experience_id": 101, "rating": 5, "comment": "no booking"}
).encode()
try:
    r2 = urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/reviews/",
            data=data2,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {token}",
            },
        )
    )
    print("no-booking review:", r2.status, r2.read().decode())
except urllib.error.HTTPError as e:
    print("no-booking review:", e.code, e.read().decode())
# can-review for exp 2 (already reviewed) -> false
r3 = urllib.request.urlopen(
    urllib.request.Request(
        "http://localhost:5175/api/v1/reviews/can-review?experience_id=2",
        headers={"Authorization": f"Bearer {token}"},
    )
)
print("can-review exp2:", r3.status, r3.read().decode())
