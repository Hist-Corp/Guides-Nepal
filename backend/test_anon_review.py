import json, urllib.request, urllib.error

data = json.dumps({"experience_id": 2, "rating": 5, "comment": "anon"}).encode()
try:
    r = urllib.request.urlopen(
        urllib.request.Request(
            "http://localhost:5175/api/v1/reviews/",
            data=data,
            headers={"Content-Type": "application/json"},
        )
    )
    print("anon review:", r.status, r.read().decode())
except urllib.error.HTTPError as e:
    print("anon review:", e.code, e.read().decode())
