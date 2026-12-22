import json, urllib.request

req = urllib.request.Request("http://localhost:5175/api/v1/reviews/?experience_id=2")
resp = urllib.request.urlopen(req)
print(resp.status, resp.read().decode()[:500])
