# Lockup Period — Technical Specification & Workflow

Status: Implemented  
Scope: Content Manager (Content Writer) dashboard, guide availability calendar, booking path  
Related code:

- `backend/app/models/experience_lockup.py`
- `backend/app/schemas/lockup.py`
- `backend/app/services/lockup_service.py`
- `backend/app/api/v1/lockups.py`
- `backend/app/services/guide_availability_service.py`
- `backend/app/services/booking_service.py`
- `dashboard/src/writer/LockupPeriods.tsx`
- `frontend/src/pages/guide/GuideAvailabilityPage.tsx`

## 1. Concept and data model

A **lockup period** is a mandatory buffer configured per individual experience.
It prevents a guide from opening booking availability for any date that falls
inside the locked window. The lockup belongs to the experience, not to a guide,
so every guide who offers that experience is subject to the same rule.

### Locked window

Given `lockup_days = N` and an experience period start date `S`:

| Rule configuration | Locked window (inclusive) |
| --- | --- |
| `experience_start_date = S` is set | `S - N days` through `S - 1 day` |
| `experience_start_date` is empty | Rolling: `today` through `today + N - 1 days` |
| `lockup_days = 0` or `is_active = false` | No locked window |

The locked window is recomputed on every read using the local business date, so
a rolling lockup moves forward automatically.

### Tables

`experience_lockups` (one row per public experience id):

| Column | Type | Notes |
| --- | --- | --- |
| `id` | integer PK | |
| `experience_id` | integer, unique | Public id (`100000 + host_experience.id`, `200000 + listing.id`, or catalogue id) |
| `experience_title` | string, nullable | Snapshot for the review queue and audit |
| `lockup_days` | integer | 0–365; 0 disables the rule |
| `experience_start_date` | date, nullable | Start of the experience period |
| `is_active` | boolean | Soft on/off switch |
| `created_by_user_id`, `updated_by_user_id` | integer FK users | Audit |
| `created_at`, `updated_at` | timestamp | |

`lockup_exception_requests` (one row per guide request):

| Column | Type | Notes |
| --- | --- | --- |
| `id` | integer PK | |
| `lockup_id` | integer FK `experience_lockups.id` | Rule the request targets |
| `experience_id` | integer | Denormalised for fast queue filters |
| `guide_user_id` | integer FK users | Requester; every guide route is scoped to this id |
| `interval_start`, `interval_end` | date | Requested interval (inclusive) |
| `reason` | text | Formal reason; required, at least 10 characters |
| `status` | string | `pending` → `approved` / `rejected` / `cancelled` |
| `approved_start`, `approved_end` | date, nullable | Exact interval the manager opened (manual override) |
| `decided_by_user_id`, `decided_by_role`, `decided_at`, `decision_notes` | | Decision audit; a note is mandatory for a rejection |

Tables are created by `Base.metadata.create_all` at startup. No existing table
is changed.

## 2. Dashboard UI/UX — Content Writer / Content Manager

New page: **Content Manager → Lockup Periods**
(`/dashboard/content-manager/lockups`, also available to Admin at
`/dashboard/admin/lockups`). Code: `dashboard/src/writer/LockupPeriods.tsx`.

### 2.1 Lockup rules tab

- Table of every database experience (guide listings and host experiences)
  showing: title, public id, city, source, `lockup_days`, start date, computed
  locked window, and status (`Active` / `Off`).
- **Set lockup / Edit** opens a modal with:
  - Lockup duration in days (integer, 0–365).
  - Optional experience period start date.
  - Active checkbox.
  - Helper text explaining the fixed and rolling window formulas.
- **Save** calls `PUT /api/v1/lockups/experiences/{id}` and shows the
  enforcement summary: how many open dates were closed, how many stayed open
  because of active bookings, and how many stayed open because of approved
  overrides.
- **Turn off** calls `DELETE /api/v1/lockups/experiences/{id}`. It sets
  `is_active = false` so request history stays intact.
- Info card explains the locked window rule and that confirmed bookings are
  never touched.

### 2.2 Exception requests tab

- Status filter: Pending (default), Approved, Rejected, Cancelled, All.
- Each request card shows experience, guide name/email, submission time,
  requested interval, the formal reason, and a status badge.
- Pending requests expose:
  - Decision note textarea (required to deny).
  - Optional override start/end date inputs. Empty means "open the exact
    requested interval"; filled means a manual narrow/adjusted interval inside
    the locked window.
  - **Approve & open** and **Deny** buttons.
- Approved requests show the opened interval and expose **Revoke override**
  with an optional note.
- Every action reloads the queue and reports the result count (dates opened,
  closed, or kept for bookings).

## 3. Frontend logic — guide availability calendar

Code: `frontend/src/pages/guide/GuideAvailabilityPage.tsx`,
`frontend/src/services/guideDashboardApi.ts`.

- `GET /api/v1/guide/availability?experience_id=...` returns the normal days
  plus `lockup` (rule + current window) and a `locked: true/false` flag on each
  day. `locked` already subtracts the guide's approved overrides.
- Locked days render in a rose style with a lock icon and "Locked · Click to
  request". They are never staged for opening.
- `toggle()` refuses locked days and opens the exception request modal
  pre-filled with that date. Shift-click range selection and the bulk actions
  ("Open all remaining", "Open weekends", "Open weekdays") skip locked days.
- Closing a date remains allowed; the existing active-booking guard still
  applies.
- The legend shows a separate "Locked by lockup" count.
- A lockup banner above the calendar shows the duration and window, a
  **Request exception** button, and the guide's own requests for the selected
  experience (interval, status, reason, manager note, opened interval, cancel
  action for pending requests).

Client-side validation is a convenience only. Every rule is enforced again on
the server.

## 4. Exception workflow

### 4.1 Submission (guide)

`POST /api/v1/lockups/guide/requests`

```json
{
  "experience_id": 200001,
  "interval_start": "2026-12-10",
  "interval_end": "2026-12-12",
  "reason": "Local festival requires this week to stay open."
}
```

Server validation:

1. The experience has an active lockup with `lockup_days > 0`.
2. `interval_end >= interval_start`, range ≤ 366 days, start is today or later.
3. The whole interval falls inside the current locked window.
4. The reason is mandatory: trimmed length ≥ 10 characters.
5. No other `pending` request from the same guide for the same experience
   overlaps the interval (409).

The request is stored as `pending`. Nothing changes on the calendar yet.

Guides can read their own requests (`GET /api/v1/lockups/guide/requests`) and
cancel a pending one (`POST /api/v1/lockups/guide/requests/{id}/cancel`).

### 4.2 Review queue (Content Manager)

`GET /api/v1/lockups/requests?status=pending` returns the queue with guide
name/email and experience title. Only `content-manager` (and `admin`
implicitly) can read it.

### 4.3 Decision (Content Manager)

`POST /api/v1/lockups/requests/{id}/decision`

```json
{
  "action": "approve",
  "notes": "Approved for the festival only.",
  "override_start": "2026-12-10",
  "override_end": "2026-12-11"
}
```

- Only a `pending` request can be decided; a second decision returns 409.
- `action` is `approve` or `deny`/`reject`.
- Deny requires a non-empty note (422 otherwise) and changes only status and
  audit fields.
- Approve opens dates on the **requesting guide's calendar only**, for the
  requested interval or the manager's manual override interval.
- The override interval must be today or later, ≤ 366 days, and inside the
  current locked window (or inside the requested interval if the lockup was
  switched off meanwhile).
- Status changes to `approved`, `approved_start`/`approved_end` record the
  exact opened interval, and the decision audit fields are stored.
- The availability write and the status change commit in one transaction. If
  the availability write fails, the whole decision rolls back.

### 4.4 Revocation (Content Manager)

`POST /api/v1/lockups/requests/{id}/revoke`

- Only `approved` requests can be revoked.
- Each future date in the approved interval is checked against active bookings.
  Free dates are closed; dates with an active booking stay open and are
  reported in `kept_for_bookings`.
- Status becomes `cancelled`, the note is stored, and the guide sees the
  outcome in their request list.

## 5. Managerial controls and system integrity

### 5.1 Authorization

| Capability | content-manager | guide | other roles |
| --- | --- | --- | --- |
| List experiences with rules | yes | no | no |
| Create / update / turn off lockup | yes | no | no |
| Read review queue | yes | no | no |
| Approve / deny / revoke | yes | no | no |
| Read active lockups | no | yes | no |
| Submit / list / cancel own request | no | yes (own only) | no |

`admin` passes every guard implicitly through `has_access`. Every guide route
filters by the authenticated user id, so ownership cannot be forged.

### 5.2 Backend enforcement rules

1. **Availability open guard** — `GuideAvailabilityService.set_dates` calls
   `blocked_opening_dates()` before writing. Opening a locked date returns 409
   with the blocked dates unless an approved override covers that guide and
   experience.
2. **Shared (whole-date) openings** — a shared row opens every experience, so
   any active lockup covering one of the dates blocks the shared opening with a
   message to open the specific experience instead (or request an exception).
3. **Booking guard** — `BookingService.create_booking` refuses a new booking
   on any locked night (409) unless an approved override exists for the guide
   account(s) and experience. Multi-night stays check every night.
4. **Applying a lockup clears unsafe availability** — on upsert,
   `enforce_window()` scans open rows in the new window for that experience:
   - row has an approved override for that guide/date → keep;
   - row is held by an active booking (`upcoming` or `accepted`, covering the
     night) → keep, so confirmed trips are never disrupted;
   - otherwise remove that experience from the row scope (delete the row if it
     becomes empty).
5. **Calendar truth** — `GuideAvailabilityService.calendar` adds the `locked`
   flag from the same rule and override data, so the guide UI and the API
   guard can never disagree.
6. **Cancellations** — closing dates remains governed by the existing rule:
   a date holding an active booking cannot be closed (409). Revoking an
   override therefore closes only the free dates; booked dates stay open.
7. **Cache consistency** — every rule change, override decision, revocation,
   and availability write invalidates the process-local availability cache.

### 5.3 State machine

```
                 ┌──────────── approve ────────────► approved ── revoke ──► cancelled
pending ─────────┤                                      │
                 └──────────── deny ───────────────► rejected

pending ──── guide cancels ─────────────────────────► cancelled
```

- `pending`: no calendar effect.
- `approved`: dates opened for requester only; `approved_start/end` set.
- `rejected`: no calendar effect; decision note required.
- `cancelled`: pending was withdrawn, or approved override was revoked
  (free dates closed, booked dates kept open).

### 5.4 API reference

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/lockups/experiences` | content-manager | List experiences with rules/windows |
| PUT | `/api/v1/lockups/experiences/{experience_id}` | content-manager | Create/update rule; returns enforcement summary |
| DELETE | `/api/v1/lockups/experiences/{experience_id}` | content-manager | Turn rule off |
| GET | `/api/v1/lockups/guide/lockups` | guide | Active lockups |
| GET | `/api/v1/lockups/guide/requests` | guide | Own requests |
| POST | `/api/v1/lockups/guide/requests` | guide | Submit request with formal reason |
| POST | `/api/v1/lockups/guide/requests/{id}/cancel` | guide | Withdraw pending request |
| GET | `/api/v1/lockups/requests?status=` | content-manager | Review queue |
| POST | `/api/v1/lockups/requests/{id}/decision` | content-manager | Approve (with optional override interval) or deny |
| POST | `/api/v1/lockups/requests/{id}/revoke` | content-manager | Revoke an approved override |

### 5.5 Tests

`backend/tests/test_lockup_periods.py` covers rule setup and RBAC, window
calculation (fixed and rolling), availability open guard, shared-opening
guard, calendar flags, application over existing bookings, request submission
and formal-reason validation, interval/window validation, duplicate requests,
manager queue and decisions, narrowed overrides, booking guard, and revocation
that preserves booked dates.
