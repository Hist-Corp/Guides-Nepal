# Error handling and monitoring

This document describes the safeguards that keep the Operation Manager
dashboard modules (Dashboard, Analytics, Booking Map, Special Requests,
Payments, Guide Availability) loading after a deploy or under load.

## What caused the "Failed to load data" errors

The dashboard requests read rows from `bookings`, `guides` and related
tables. `Base.metadata.create_all()` creates new tables but never adds new
columns to tables that already exist. The live database was missing:

- `guides.trip_support`
- `bookings.payment_status`
- `bookings.payment_method`
- `bookings.paid_amount`
- `bookings.payment_reference`
- `bookings.paid_at`

Every query that selected those models failed with a PostgreSQL
"column does not exist" error and returned HTTP 500. The dashboard showed the
load error for each module.

The startup migration also failed on PostgreSQL because it used the SQLite
type `DATETIME` instead of `TIMESTAMP`. That one failure rolled back the whole
transaction, so the other additive columns were not added either.

## Error prevention architecture

1. **Additive schema sync on startup** (`backend/app/core/schema_sync.py`).
   After `create_all`, every model table is compared with the live database.
   Missing columns are added with `ALTER TABLE ... ADD COLUMN`. Each
   statement runs in its own transaction, so one failure cannot block the
   others. The sync never drops or changes existing data. It runs on every
   startup, so a deploy can never ship code that expects a column the
   database does not have.
2. **Portable migration SQL** (`backend/app/main.py`).
   Hand-written migrations use `TIMESTAMP` and `JSON`, which work on both
   SQLite and PostgreSQL. Each column is applied separately.
3. **Readiness probe** (`GET /health/ready`).
   Returns HTTP 200 when the database answers and the core tables exist.
   Returns HTTP 503 with `missing_tables` or `database: down` otherwise.
   The liveness probe `GET /health` stays fast and does not touch the database.
4. **Structured error logs with request ids**
   (`backend/app/core/middleware.py`, `backend/app/main.py`).
   Every response carries `X-Request-ID`. Unhandled errors log the request
   id, method, path and full traceback on the server, and return a safe JSON
   body with the same `request_id` in production. Slow requests over 1 second
   and 5xx responses are logged at `WARNING` level.
5. **Safe reads retry on the dashboard** (`dashboard/src/services/http.ts`).
   A `GET` that fails with a network error or 429/502/503/504 is retried once
   after 400 ms. Non-read requests are never retried automatically.
6. **Clear load errors and retry** (`dashboard/src/hooks/useFetch.ts`).
   The shared hook reads the API error detail and exposes `reload()`. It no
   longer hides the real cause behind a generic message.
7. **Form submission errors are not queued** (`frontend/src/services/publicApi.ts`).
   A 4xx validation error is shown to the traveller immediately. Only network
   failures and 5xx errors are saved to the offline queue for retry.

## Monitoring strategy

- **Uptime checks:** poll `GET /health` every minute and `GET /health/ready`
  every minute. Alert when `/health/ready` returns 503 for two checks in a row.
- **Log alerts:** alert on `ERROR |` lines and on `Unhandled exception` log
  lines from the API. Include `request_id` in the alert so support can match
  a traveller's report to the server log.
- **Latency alerts:** track `Duration:` in `RESPONSE` log lines. Warn when
  the p95 is above 1 second; alert when the p95 is above 3 seconds.
- **5xx rate:** alert when the 5xx rate for
  `/api/v1/operation-manager/*` is above 1% over 5 minutes.
- **Dashboard checks:** the Operation Manager pages show the API error detail
  and a Refresh/Apply action. During an incident, confirm `/health/ready`
  first, then check the backend log for the matching request id.
- **Release check:** after each backend deploy, confirm `Schema sync added`
  lines in the startup log (if any) and call `/health/ready` before sending
  traffic to the new instance.
