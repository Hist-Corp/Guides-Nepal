# Booking Logic & Flow — Guides-Nepal

This document describes how a booking is created, validated, priced, confirmed, cancelled and
released across the FastAPI backend and the React frontend. It covers the marketplace
(traveller/guide) booking system, the guide availability calendar, and the separate host/agency
booking system.

---

## 1. TL;DR

- **Availability is opt-in.** Every date is closed until a guide opens it from the dashboard
  calendar. There is no “free unless booked” default.
- **Availability is scoped per guide account, per date, and optionally per experience.**
- A booking holds **every night** from check-in up to (but not including) check-out.
- The server is the authority: it re-checks the guide, the dates, the listing state, the slots and
  the price before writing the reservation.
- Capacity is enforced with a per-guide/per-date `guide_daily_capacity` row that is locked with a
  no-op `UPDATE` (row lock on Postgres, write lock on SQLite) so concurrent bookings cannot
  oversell.
- **No payment gateway is integrated.** `price` is recorded per person; the UI multiplies it by
  guests. There is no Stripe/Razorpay/Khalti/eSewa call anywhere in the repo.
- Booking statuses: `upcoming → accepted → completed`, plus `rejected`, `cancelled`, `archived`.
  Cancel/decline releases slots; accept/complete keeps them.

---

## 2. Actors & Concepts

| Concept | Meaning |
| --- | --- |
| **Traveller** | A `users` row with the traveller role. Books experiences. |
| **Guide** | A `users` row with the guide role. Opens dates, receives booking requests, accepts/declines/completes. |
| **Catalog guide** | A display-only `guides` profile. Linked to one or more guide login accounts through `host_guides`. |
| **Experience** | Either a `guide_listings` row (owned by a guide account) or a `host_experiences` row (owned by a host), exposed publicly with offset ids. |
| **Availability date** | A `guide_availability_dates` row. Exists only when a guide explicitly opened the date. |
| **Daily capacity** | A `guide_daily_capacity` row per guide/date that tracks `max_capacity` and `booked_capacity`. |
| **Booking** | A `bookings` row tying a traveller, a guide account, an experience and a date range. |

### Public experience IDs

`backend/app/api/v1/public.py`:

- Host experience: `100000 + host_experiences.id`
- Guide listing: `200000 + guide_listings.id`
- Mock catalogue: matched from the in-memory `MOCK_EXPERIENCES` list last.

`resolve_experience_reference(db, experience_id)` maps a public id back to
`{source, record_id, title, city, price, is_active}`.

> Important: the `guide_id` sent by the frontend is the **catalog guide profile id** (the `guides`
> table), not the `users.id`. The backend resolves it to one or more guide login accounts through
> `host_guides`.

---

## 3. Data Model

### `bookings` — `backend/app/models/booking.py`

| Column | Notes |
| --- | --- |
| `id` | Primary key |
| `user_id` | Traveller (FK `users.id`) |
| `guide_user_id` | Guide account (FK `users.id`), nullable |
| `experience_id` | Public experience id (not an FK) |
| `experience_title`, `city`, `image` | Denormalised display data |
| `date` | Check-in day (`Date`, no time) |
| `checkout` | Check-out day for a stay; `NULL` for a single day |
| `guests` | Number of guests |
| `price` | **Per-person** price, as written by the server |
| `status` | `upcoming / accepted / rejected / completed / cancelled / archived` |
| `created_at`, `updated_at` | Timestamps |

### `guide_availability_dates` — `backend/app/models/guide_availability.py`

One row per `(guide_user_id, date)` that the guide opened. **No row means unavailable.**

| Column | Notes |
| --- | --- |
| `guide_user_id`, `date` | Unique together |
| `status` | Only `"available"` rows are written today |
| `experience_ids` | Scope string (see below) |
| `offers` | JSON `{"<experience id>": {"slots": n, "price": p}}`; `"*"` is the date default |

`experience_ids` encoding:

- `NULL` / empty → open for **every** experience.
- `"200001,200002"` → open only for those experience ids.
- `"!200001"` → open for every experience **except** those (exclusion mode).

`offers`:

- `"*"` → default offer for whole-date openings.
- `"<id>"` → per-experience override merged over `"*"`.

### `guide_daily_capacity` — `backend/app/models/guide_daily_capacity.py`

| Column | Notes |
| --- | --- |
| `guide_user_id`, `booking_date` | Unique together; `booking_date` is midnight UTC of the day |
| `max_capacity` | Sum of the guide’s opened slots for that day |
| `booked_capacity` | Guests held that day |
| `is_active` | Soft flag |
| `reset_at` | Last daily reset timestamp |

### `guide_listings` — `backend/app/models/guide_listing.py`

Capacity-related fields used by booking:

- `max_guests` — listing guest limit (fallback capacity)
- `booked_guests` — legacy counter kept in sync
- `availability_status` — `open | closed | paused`
- `next_available_date` — forced recharge reopen date
- `recharge_days` — cooldown days applied after a booking

### Host system (separate)

`host_bookings` (`HostBooking`) stores host-created bookings with `guest_name`, `guest_email`,
`guest_phone`, `total_price`, `notes`, `status`. It does **not** use the guide availability
calendar or `guide_daily_capacity`.

---

## 4. Availability Model

`backend/app/services/guide_availability_service.py` is the single source of truth.

### Derived day states

| State | Condition |
| --- | --- |
| `available` | A date row exists and `remaining` is `NULL` or `> 0` |
| `booked` | No remaining capacity, or active bookings exist on a date that was never opened |
| `unavailable` | No date row and no bookings — the default |

### Counting

- `capacity` = the guide’s opened slots for the date (from `offers`), else the stored
  `guide_daily_capacity.max_capacity`, else `NULL`.
- `remaining = max(capacity - held_by_day, 0)`, or `NULL` when capacity is unknown.
- `held_by_day` counts **every night** of every booking with status `upcoming`, `accepted` or
  `completed`.
- `booked_guests(...)` counts held guests for one date and (optionally) one experience.
- `day_capacity(...)` sums the guide’s offers across experiences; this becomes the
  `guide_daily_capacity.max_capacity` row value.

### Multi-night stays

```python
_nights(check_in, checkout):
    if checkout is None or checkout <= check_in: return [check_in]
    return [check_in, check_in+1, ..., checkout-1]
```

So a stay from the 26th to the 1st holds the 26th–30th; the check-out day is not stayed in.

---

## 5. End-to-End Traveller Flow (Experience-first)

Main page: `frontend/src/pages/ExperiencePage.tsx` (city pages reuse the same pattern).

```mermaid
sequenceDiagram
    participant T as Traveller
    participant UI as ExperiencePage
    participant AV as Availability API
    participant ST as bookingStore
    participant BK as Booking API
    participant DB as Database

    T->>UI: Open experience page
    UI->>AV: GET /bookings/availability/month + month-detail
    AV-->>UI: disabled dates + spots left
    T->>UI: Pick date, guests, guide
    UI->>AV: GET /bookings/availability?date&guide_id&experience_id
    AV-->>UI: available / booked / unavailable
    T->>UI: Click "Book Now"
    UI->>UI: If signed out → login prompt
    UI->>UI: Open confirm popup / mobile sheet
    T->>UI: Confirm
    UI->>ST: addBooking(...)
    ST->>AV: GET /bookings/availability/guides (re-check)
    AV-->>ST: available guide ids
    ST->>BK: POST /bookings/
    BK->>DB: Validate, lock nights, check slots, write booking
    DB-->>BK: Booking row
    BK-->>ST: { id, status, ... }
    ST-->>UI: Saved booking
    UI->>AV: Refresh availability + listing capacity
    UI-->>T: Confirmation with server reference
```

### 5.1 Date selection

`BookingCalendar` (`frontend/src/components/common/BookingCalendar.tsx`):

- Range mode (check-in / check-out) for hourly/standard experiences.
- Single-date mode for predefined multi-day trips (`isPredefinedTrip()` in
  `frontend/src/utils/experienceBooking.ts` — matches durations like `"9 days"`).
- Dates before today, after `maxDate`, or in `disabledDates` are disabled.
- Shows `N left` / `Full` from `availability[date]`.
- Typed `DD/MM/YYYY` input is supported.

`useGuideAvailability` (`frontend/src/hooks/useGuideAvailability.ts`):

- Calls `GET /bookings/availability/month` (unavailable dates) and
  `GET /bookings/availability/month-detail` (per-date counts and price).
- Caches per month **and** per `guideId:experienceId` scope.
- `refresh(bookedDate)` drops only that month and re-reads it after a booking.

### 5.2 Guide selection (“Who you’ll meet”)

- `useGuidesAvailableOnDate` calls
  `GET /bookings/availability/guides?date&experience_id&checkout&guide_ids=...`.
- Only guides whose linked account opened **every night** for that experience are shown.
- `getAvailableGuides()` additionally hides the viewer’s own guide card and guides with no
  slots left, then sorts by rating/reviews. A booking does not hide a guide who still has slots.
- If the check fails, the UI keeps the previously known list rather than assuming availability.

### 5.3 Price

```ts
const datePrice = availability[selectedDate]?.pricePerPerson ?? null;
const unitPrice = datePrice ?? selectedGuide?.price ?? experience?.price ?? 0;
```

The date’s guide-set price wins. The server enforces this again: if the date has a
`price_per_person`, `create_booking` overwrites the client-supplied `price` with it.

### 5.4 Confirmation

Desktop (`ExperiencePage.tsx`):

1. `handleBooking()` — requires auth and a date.
2. Pre-check `GET /bookings/availability?date&guide_id&experience_id`. If `available === false`,
   show an inline error and stop.
3. Open the confirm popup.

Mobile (`MobileBookingSheet.tsx`):

1. Bottom sheet holds calendar, guests, start time and guide.
2. `handleSheetConfirm()` performs the same availability pre-check.
3. Calls the same `persistBooking()` path.

`persistBooking()`:

1. Sets `bookedGuideId` so the guide stays selected after being marked reserved.
2. Calls `addBooking({ id: localUuid, ... }, { onRefused })`.
3. On success: marks booked, stores `confirmedDate`, refreshes listing capacity and the booked
   month’s availability.
4. On refusal: shows the message inline and refreshes availability.

### 5.5 `bookingStore.addBooking` — `frontend/src/store/bookingStore.ts`

1. If no access token → return `null` (user is signed out).
2. If a `guideId` and check-in are present, re-check
   `GET /bookings/availability/guides`. If the guide is no longer in the returned set, refuse
   locally and return `null`.
3. `POST /api/v1/bookings/` with the bearer token.
4. On `401`, refresh the token once and retry the same request.
5. On non-OK, show `error.detail` (or a generic message) and return `null`.
6. On success, replace the local placeholder id with the server id, append to the persisted
   `bookings` list (`localStorage` key `booking-storage`), and return it.

The store keeps the traveller UI responsive and mirrors the booking locally; the backend remains
the source of truth.

### 5.6 After success

- `BookingsPage` (`/bookings`) reads the local persisted store, splits into **Upcoming**
  (`status === 'upcoming'`) and **Archived** (everything else), and offers **Cancel booking**
  (`POST /bookings/{id}/cancel`).
- A cart line can be built with `buildBookingCartItem()` (`frontend/src/utils/bookingCart.ts`),
  derived from the booking id so it never duplicates.

---

## 6. Date-first Flow (“Book by date”)

Page: `frontend/src/pages/user/FindGuidePage.tsx` → `/find-guide`.

```mermaid
flowchart LR
    A[1. Pick a date] --> B[2. GET /bookings/available-guides?date]
    B --> C[3. Choose guide + listing]
    C --> D[4. GET /bookings/availability/daily re-check]
    D --> E[5. Confirm → addBooking → POST /bookings/]
    E --> F[6. Confirmation with server id]
```

Step details:

1. The traveller picks a date (must be today or later).
2. `GET /api/v1/bookings/available-guides?date=YYYY-MM-DD` returns guides who:
   - opened that date,
   - still have room,
   - have an active, `open` listing for that date,
   - are not the signed-in user,
   - are not inside a recharge window.
   Each card includes `spots_left` (or `null` when no capacity row exists yet) and the bookable
   listings.
3. The traveller chooses a guide and one of their listings.
4. `GET /bookings/availability/daily?date&guide_id` re-checks the exact day. If unavailable, the
   selection is cleared with an inline error.
5. `addBooking()` runs the same store path as the experience-first flow (guide re-check + POST).
6. The confirmation shows the server-assigned booking id.

---

## 7. Backend: `POST /api/v1/bookings/` — Create Booking

Route: `backend/app/api/v1/bookings.py` → `BookingService.create_booking()`
(`backend/app/services/booking_service.py`).

### 7.1 Request body

```json
{
  "experience_id": 200001,
  "experience_title": "Annapurna Base Camp Trek",
  "city": "Pokhara",
  "date": "2026-12-05",
  "checkout": "2026-12-10",
  "guests": 2,
  "price": 120.0,
  "image": "/images/...",
  "guide_id": 42
}
```

`guide_id` is the **catalog** guide id. `checkout` is optional; omit it for a single day.

### 7.2 Validation order

1. **Self-hosted experience** (route, before any mutation):
   `prevent_self_hosted_booking()` rejects a guide booking their own `guide_listing` or
   `host_experience` → `400`.
2. **Resolve the guide account(s)**:
   - If `guide_id` is given, `_guide_user_ids()` follows `host_guides` links to active guide
     accounts. None → `422 "That guide is not available for this experience."`
   - If omitted, the owner of the listing is used. No owner → `422 "Select a guide for this
     experience before booking."`
3. **Self-as-guide** — if the current user is one of the resolved accounts → `400`.
4. **Past date** — `date < today (UTC)` → `422 "Past dates cannot be booked."`
5. **Pick the account that opened the whole stay**:
   - For each linked account, read `calendar(account, first_night, last_night, experience_id)`.
   - The first account with every night `available` is used.
   - If none, the first account is used and the next check produces the error.
6. **Every night must be open** for this experience:
   - Any closed night → `409`.
   - If the only closed night is the check-in date and it is full → `409 "That date is fully
     booked. Please pick another available date."`
7. **Listing state** — `_ensure_listing_open()` rejects:
   - `availability_status != "open"` → `409 "This guide has paused bookings for this
     experience."`
   - `next_available_date` in the future → `409 "This experience is not taking bookings until
     ..."`
8. **Claim and lock every night** (ascending order) with `_claim_day()`:
   - A no-op `UPDATE` is the first statement, so SQLite takes its write lock and Postgres locks
     the row.
   - If the row does not exist, it is created with `max_capacity` from the guide’s offers
     (`day_capacity`) and `booked_capacity` seeded from existing `upcoming`/`accepted` bookings.
   - A concurrent insert race is absorbed with `IntegrityError`.
9. **Per-night, per-experience slot check**:
   - `night_limit = entry.max_slots or listing.max_guests or 10`
   - `booked_here = booked_guests(calendar_ids, night, experience_id)`
   - `booked_here + guests > night_limit` → `409 "Only N slots left for YYYY-MM-DD."`
10. **Increment capacity** for every night:
    - `guide_daily_capacity.booked_capacity += guests`
    - `guide_listings.booked_guests += guests` (legacy sync)
    - If `recharge_days > 0`, set `next_available_date = booking_date + recharge_days` (only if in
      the future).
11. **Server-side price**: if the check-in date has `price_per_person`, overwrite the request’s
    `price`.
12. **Insert** the `Booking` with `status = upcoming`, commit, refresh.
13. **Notify** (best effort):
    - Guide: “New booking request”
    - Traveller: “Booking requested … awaiting guide confirmation”

### 7.3 Error codes

| Code | When |
| --- | --- |
| `400` | Booking your own hosted experience; booking yourself as the guide |
| `401` | Missing/expired token (frontend refreshes once) |
| `409` | Date not opened, fully booked, not enough slots, listing paused, recharge window, guide inactive |
| `422` | Unknown guide, no guide selected, past date, invalid date format |
| `503` | Default booking guide unavailable (availability reads only) |

### 7.4 Concurrency guarantee

The no-op `UPDATE` in `_claim_day()` is the serialization point:

- Postgres: takes a row lock on `guide_daily_capacity`.
- SQLite: takes the database write lock (SQLite ignores `SELECT ... FOR UPDATE`, which is why a
  write is used).
- Locks are held until the transaction commits, so no other booking can fit between the slot
  check and the capacity increments.

---

## 8. Booking Status Lifecycle

```mermaid
stateDiagram-v2
    [*] --> upcoming: create booking
    upcoming --> accepted: guide accepts
    upcoming --> rejected: guide declines (releases slots)
    upcoming --> cancelled: traveller cancels (releases slots)
    accepted --> completed: guide marks completed (keeps slots)
    accepted --> cancelled: traveller cancels (releases slots)
    accepted --> rejected: guide declines (releases slots)
    upcoming --> archived: traveller archives (no release)
    accepted --> archived: traveller archives (no release)
    cancelled --> archived: traveller archives
    completed --> archived: traveller archives
```

Notes:

- `release_capacity()` runs only when a booking stops being active:
  - traveller cancel (`cancel_booking`)
  - guide reject/cancel (`decide_booking`)
- Accept and complete keep the slots.
- `archive_booking()` only changes the status; it does **not** release capacity.
- `decide_booking()` validates the status value but does not enforce a strict transition graph —
  any of `accepted / rejected / completed / cancelled` can be set by the assigned guide.
- The frontend `bookingStore.archiveBooking()` is local-only; the backend has
  `POST /bookings/{id}/archive`, but the bookings page does not call it.

---

## 9. Guide Side

### 9.1 Opening / closing dates

Page: `frontend/src/pages/guide/GuideAvailabilityPage.tsx`
Routes: `/guide/availability` and `/guide/availability/:experienceId`

- The calendar is scoped to one listing experience at a time.
- The guide sets **slots** and **price per person**, then clicks dates to stage opens/closes
  (shift-click stages a range).
- Nothing is saved until **Confirm**, which sends opens and closes separately:
  - `PUT /api/v1/guide/availability` with `status: "available"` (requires price > 0)
  - `PUT /api/v1/guide/availability` with `status: "unavailable"`
- The month is reloaded afterwards.

Backend `GuideAvailabilityService.set_dates()` rules:

- `status` must be `available` or `unavailable` → `422`.
- Dates must be ISO and not in the past → `422`.
- At most 366 dates per request → `422`.
- Opening with `max_slots` below the guests already booked → `409`.
- Price cannot be negative → `422`.
- Closing a date that still holds an `upcoming`/`accepted` booking → `409`. Multi-night stays
  block every night they cover. With `experience_id`, only that experience’s bookings block it.
- Opening writes a `guide_availability_dates` row (or adds the experience to its scope).
- Closing removes the experience from the scope; when the last experience is removed, the row is
  deleted.
- Whole-date close (`experience_id` omitted) deletes the row.

### 9.2 Reading the calendar

`GET /api/v1/guide/availability?start&end&experience_id`

Returns every day in the range with `status`, `bookings`, `guests`, `remaining`, `capacity`,
`max_slots`, `price_per_person`.

### 9.3 Incoming bookings

- `GET /api/v1/guide/bookings` — bookings assigned to the signed-in guide, joined with traveller
  name/email/phone.
- `PATCH /api/v1/guide/bookings/{id}` — `{"status": "accepted" | "rejected" | "completed" |
  "cancelled"}`.
- `GET /api/v1/guide/dashboard` — stats, listings, availability summary, recent status updates.

---

## 10. Host / Agency Booking Flow (separate)

Pages: `frontend/src/pages/host/HostBookingsPage.tsx`, `frontend/src/services/hostApi.ts`.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/host/bookings` | Host’s bookings, joined with experience title |
| `POST /api/v1/host/bookings` | Host creates a booking for their own experience; `total_price = price × guests` |
| `PATCH /api/v1/host/bookings/{id}` | Accept or reject (`accepted` / `rejected`) |

This flow:

- writes `host_bookings`, not `bookings`;
- has no availability calendar, no per-night capacity, and no guide assignment;
- is used by hosts/agencies managing their own experiences.

---

## 11. API Reference (booking-related)

### Traveller / shared

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/bookings/availability` | Yes | Is this guide free on this date? |
| `GET` | `/api/v1/bookings/availability/month` | Yes | Dates the traveller cannot pick |
| `GET` | `/api/v1/bookings/availability/month-detail` | Yes | Per-date remaining / capacity / price |
| `GET` | `/api/v1/bookings/availability/daily` | Yes | Remaining slots for one date |
| `GET` | `/api/v1/bookings/availability/guides` | Traveller/Guide | Catalog guides open for every night |
| `GET` | `/api/v1/bookings/available-guides` | Traveller/Guide | Date-first guide cards |
| `POST` | `/api/v1/bookings/capacity/reset` | Admin | Manual daily capacity reset |
| `GET` | `/api/v1/bookings/` | Traveller/Guide | Bookings authored by the user |
| `POST` | `/api/v1/bookings/` | Traveller/Guide | Create booking |
| `POST` | `/api/v1/bookings/{id}/cancel` | Traveller/Guide | Cancel + release slots |
| `POST` | `/api/v1/bookings/{id}/archive` | Traveller/Guide | Archive |

### Guide

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/guide/availability` | Read calendar |
| `PUT` | `/api/v1/guide/availability` | Open/close dates |
| `GET` | `/api/v1/guide/bookings` | Assigned bookings |
| `PATCH` | `/api/v1/guide/bookings/{id}` | Accept/reject/complete/cancel |
| `GET` | `/api/v1/guide/dashboard` | Dashboard aggregate |

### Host

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/host/bookings` | Host bookings |
| `POST` | `/api/v1/host/bookings` | Create host booking |
| `PATCH` | `/api/v1/host/bookings/{id}` | Accept/reject |

---

## 12. Business Rules / Invariants

1. **Opt-in availability** — a fresh guide account is fully closed.
2. **Every night must be open** for the booked experience; one opened check-in day cannot hold a
   whole week.
3. **No overselling** — the day row lock plus the per-experience slot check prevent concurrent
   overbooking.
4. **Server-side price** — the guide’s date price overrides the client’s price.
5. **No self-booking** — a guide cannot book their own experience or themselves as the guide.
6. **Past dates are immutable** — cannot be booked or opened/closed.
7. **Closing a booked date is refused** — active `upcoming`/`accepted` bookings block it.
8. **Slots cannot drop below current bookings** — opening with a lower `max_slots` is refused.
9. **Cancel/decline releases slots** across every night of the stay; accept/complete keep them.
10. **Recharge** — a booking can set `next_available_date`, which closes the listing until that
    date even if the calendar still has dates open.
11. **Notifications are best effort** — a failure never rolls back a committed booking.

---

## 13. Notifications

`BookingService` writes `notifications` rows (`app.models.message.Notification`):

| Event | Recipient | Type |
| --- | --- | --- |
| Booking created | Guide | `booking_created` |
| Booking created | Traveller | `booking_created` (“awaiting guide confirmation”) |
| Guide decision | Traveller | `booking_decision` |
| Traveller cancel | Guide | `booking_cancelled` |

Each write is wrapped in `try/except`; failures roll back only the notification transaction.

---

## 14. Daily Capacity Reset

`backend/app/main.py` starts a daemon thread that sleeps until the next midnight UTC, then calls
`BookingService.reset_daily_capacity()`:

- Only rows with `booking_date <= today` are considered.
- A row is skipped when that guide/day still has an `upcoming`/`accepted` booking.
- Otherwise `booked_capacity` is zeroed and `reset_at` is set.
- Future rows keep their advance bookings.
- Admin can trigger it manually via `POST /api/v1/bookings/capacity/reset`.

On startup, the app also seeds a `guide_daily_capacity` row for **today** for every active guide
listing that lacks one.

---

## 15. Gotchas / Known Quirks

These are worth knowing before changing the booking code:

1. **Two id spaces.** `BookingCreate.guide_id` is the catalog guide id; `Booking.guide_user_id`
   is the login account id. The response always sets `guide_id: None`, so a client cannot recover
   the catalog id from `GET /bookings`.
2. **Local-first bookings page.** `BookingsPage` reads only the persisted Zustand store
   (`localStorage`), not `GET /bookings`. Bookings made on another device/browser will not appear
   until the store is hydrated from the API.
3. **Stale schema comment.** `BookingCreate.guide_id` says “falls back to the default bookable
   guide account”, but `create_booking` actually uses the listing owner or returns `422`.
4. **`get_booking_guide()` fallback** (default `guide@guides-nepal.com`) is still used by
   availability reads when no `guide_id` is supplied, but not by `create_booking`.
5. **Archive does not release capacity.** `archive_booking` only flips the status.
6. **`decide_booking` has no strict transition guard.** A guide can set any allowed status.
7. **Held-guest statuses differ slightly.** Capacity seeding in `_claim_day` counts
   `upcoming`/`accepted`; `booked_guests()` counts `upcoming`/`accepted`/`completed`.
8. **The daily reset is legacy.** The opt-in calendar is now the primary availability mechanism;
   the reset mainly clears old aggregate counters.
9. **No payment step.** `price` is per person and recorded, but no gateway, invoice or payout
   integration runs during booking.
10. **Host bookings are a parallel system.** Do not assume a `HostBooking` participates in
    `guide_daily_capacity` or the guide calendar.

---

## 16. File Map

| Concern | File |
| --- | --- |
| Booking routes | `backend/app/api/v1/bookings.py` |
| Booking business logic | `backend/app/services/booking_service.py` |
| Availability logic | `backend/app/services/guide_availability_service.py` |
| Booking model | `backend/app/models/booking.py` |
| Availability model | `backend/app/models/guide_availability.py` |
| Daily capacity model | `backend/app/models/guide_daily_capacity.py` |
| Listing model | `backend/app/models/guide_listing.py` |
| Booking schemas | `backend/app/schemas/booking.py` |
| Availability schema | `backend/app/schemas/guide_availability.py` |
| Guide routes | `backend/app/api/v1/guide.py` |
| Host routes | `backend/app/api/v1/host.py` |
| Public experience id resolution | `backend/app/api/v1/public.py` |
| App startup + daily reset | `backend/app/main.py` |
| Traveller booking store | `frontend/src/store/bookingStore.ts` |
| Experience page flow | `frontend/src/pages/ExperiencePage.tsx` |
| Date-first flow | `frontend/src/pages/user/FindGuidePage.tsx` |
| Traveller bookings page | `frontend/src/pages/user/BookingsPage.tsx` |
| Guide bookings page | `frontend/src/pages/guide/GuideBookingsPage.tsx` |
| Guide availability page | `frontend/src/pages/guide/GuideAvailabilityPage.tsx` |
| Calendar component | `frontend/src/components/common/BookingCalendar.tsx` |
| Mobile booking sheet | `frontend/src/components/common/MobileBookingSheet.tsx` |
| Availability hooks/helpers | `frontend/src/hooks/useGuideAvailability.ts`, `frontend/src/utils/guides.ts` |
| Cart line mapping | `frontend/src/utils/bookingCart.ts` |
| Host booking API client | `frontend/src/services/hostApi.ts` |
