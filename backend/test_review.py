import json, urllib.request, urllib.error

# login
data = json.dumps(
    {"email": "traveler@guides-nepal.com", "password": "Traveler@2024"}
).encode()
req = urllib.request.Request(
    "http://localhost:5175/api/v1/auth/login",
    data=data,
    headers={"Content-Type": "application/json"},
)
resp = urllib.request.urlopen(req)
login = json.loads(resp.read())
token = login["access_token"]
print("login ok")
# can-review
req2 = urllib.request.Request(
    "http://localhost:5175/api/v1/reviews/can-review?experience_id=2",
    headers={"Authorization": f"Bearer {token}"},
)
try:
    resp2 = urllib.request.urlopen(req2)
    print("can-review", resp2.status, resp2.read().decode())
except urllib.error.HTTPError as e:
    print("can-review", e.code, e.read().decode())
# list reviews
req3 = urllib.request.Request("http://localhost:5175/api/v1/reviews/?experience_id=2")
resp3 = urllib.request.urlopen(req3)
print("list", resp3.status, resp3.read().decode()[:500])
# create review
data4 = json.dumps(
    {
        "experience_id": 2,
        "rating": 5,
        "comment": "Great hidden gems tour!",
        "booking_id": 55,
    }
).encode()
req4 = urllib.request.Request(
    "http://localhost:5175/api/v1/reviews/",
    data=data4,
    headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
)
try:
    resp4 = urllib.request.urlopen(req4)
    print("create", resp4.status, resp4.read().decode())
except urllib.error.HTTPError as e:
    print("create", e.code, e.read().decode())
