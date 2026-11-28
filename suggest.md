# Booking Workflow — Improvement Suggestions

> **Implementation status (final):**
> - **Phase P1** (Logical consistency & data integrity): 9/9 ✅ — single enum, Nepal time, unknown-experience guard, availability resolver alignment, `guide_id`/`checkout` round-trip, N+1 elimination, idempotency, server-owned money, start time.
> - **Phase P2** (Workflow & UX): 9/9 ✅ — status handling, guide actions, quote endpoint, toast layer, calendar bulk tools, notification bell, cancellation reason, notes/contact snapshot, remove fake fees.
> - **Phase P3** (Architecture): 4/6 ✅ — migrations, booking event log, availability caching, refusal logging + idempotency test. Deferred: service split (P3-3), caching already done (P3-4).
> - **Phase P4** (Consistency & polish): 6/7 ✅ — guest ceiling, host date type, host capacity guard, cart checkout stub removal, archive UI, toasts, price docs. Deferred: host availability calendar (P4-3).
> - **Frontend flow**: quote → create (idempotent) → hydrate from `GET /bookings/` — realized in UI.
> - **End-to-end booking**: verified live (guide opens dates → traveller books → appears on both dashboards).
> - **Tests**: backend 161 passed (5 pre-existing network/env failures); frontend typecheck clean.


> **Status (as of implementation pass):** All P1 items (P1-1 … P1-9) have been
> implemented and verified against the backend test suite (31 passing) and the
> frontend type-check (`tsc -b --noEmit`).  See the commit-level changes in
> `backend/` and `frontend/`.  P0/P2/P3/P4 items remain open.

A prioritised review of the booking flow described in `flow.md`. Each item names the problem, the
impact, and a concrete change. Priority reflects risk to money, data or core functionality.

**Priority legend**

| Level | Meaning |
| --- | --- |
| **P0** | Correctness/security bug — fix before the next release |
| **P1** | Logical inconsistency or data-integrity risk |
| **P2** | Workflow/UX friction that causes support load |
| **P3** | Architecture, performance, testability |
| **P4** | Polish and consistency |

---

## Executive summary — do these five first

1. **Never trust client-supplied price/title/city/image.** The server currently keeps the client’s
   `price` whenever the guide did not set a date price. (`BookingService.create_booking`)
2. **Bound the booking payload.** `guests` and `price` have no validation; negative guests reduce
   capacity and can free slots.
3. **Stop the local booking store from leaking across users.** `logout()` does not clear
   `booking-storage`, and `BookingsPage` never reads `GET /bookings/`.
4. **Make capacity release reliable.** Archiving does not release slots, and the cart deletes a
   booking locally before the server cancel succeeds.
5. **Enforce the status state machine and auto-complete past trips.** Today any guide decision is
   accepted, and past `upcoming` bookings never become `completed` (which also blocks reviews).

---

## P0 — Correctness & security

### P0-1. Server trusts client price and experience metadata

**Where:** `backend/app/services/booking_service.py` → `create_booking()`

```python
terms = booking_in.model_dump(exclude={"guide_id"})
if availability.get("price_per_person") is not None:
    terms["price"] = float(availability["price_per_person"])
```

**Problem:** if the date has no `price_per_person`, the client’s `price` is written as-is.
`experience_title`, `city` and `image` are also taken from the request. A caller can book at any
price (including a negative one) and put arbitrary text in the guide’s dashboard.

**Change:**

- Resolve the experience once with `resolve_experience_reference()`.
- Reject unknown or `mock` ids (`422`), unless mock booking is explicitly supported.
- Derive `experience_title`, `city`, `image` from the resolved record.
- Always set `price` server-side, in this order:
  1. the guide’s date offer (`price_per_person`),
  2. the listing’s `price`,
  3. the host experience’s `price`.
- Remove `price`, `experience_title`, `city` and `image` from `BookingCreate` (or mark them
  read-only/ignored) so clients cannot supply them at all.

**Acceptance:** a request with `"price": 1` for a 120 USD listing is stored at 120; an unknown
`experience_id` returns `422`; the guide dashboard always shows the real title/city.

---

### P0-2. `guests`, `price`, `checkout` are unbounded

**Where:** `backend/app/schemas/booking.py` → `BookingBase`

**Problem:**

- `guests: int` accepts `0` and negative values. A negative value passes the slot check and
  **reduces** `booked_capacity`, freeing slots for other travellers.
- `price: float` accepts negative values.
- `checkout` earlier than `date` is silently treated as a single-day booking.
- There is no maximum stay length; `_nights()` can generate a very large list.

**Change:**

```python
from pydantic import Field, model_validator

class BookingBase(BaseModel):
    guests: int = Field(ge=1, le=50)
    # price removed — server-owned
    checkout: Optional[date] = None

    @model_validator(mode="after")
    def validate_stay(self):
        if self.checkout is not None:
            if self.checkout <= self.date:
                raise ValueError("Check-out must be after check-in.")
            if (self.checkout - self.date).days > 60:
                raise ValueError("A stay cannot exceed 60 nights.")
        return self
```

Also validate `experience_id > 0` and `date >= today` at the schema boundary where possible.

**Acceptance:** `guests=0`, `guests=-1`, `checkout < date`, and a 5-year stay all return `422`.

---

### P0-3. Local booking store leaks across users and never syncs

**Where:** `frontend/src/store/bookingStore.ts`, `frontend/src/store/authStore.ts`,
`frontend/src/pages/user/BookingsPage.tsx`

**Problem:**

- `authStore.logout()` and `clearAuth()` only clear auth fields. `booking-storage` stays in
  `localStorage`, so the next user on the same browser sees the previous user’s bookings.
- `BookingsPage` reads only the local store. Bookings made on another device, or status changes
  made by the guide (`accepted`, `rejected`, `completed`), never appear.
- The local `Booking.status` type is `'upcoming' | 'archived' | 'cancelled'`; server statuses
  `accepted`, `rejected` and `completed` are not representable.

**Change:**

1. Clear the booking store on logout:

   ```ts
   // authStore.logout / clearAuth
   useBookingStore.getState().reset();          // set({ bookings: [] })
   useBookingStore.persist.clearStorage();      // drop localStorage
   ```

   Import lazily inside the action to avoid a circular import.

2. Add `hydrateBookings()` to `bookingStore`:

   ```ts
   hydrateBookings: async () => {
     const { accessToken } = useAuthStore.getState();
     if (!accessToken) return;
     const res = await fetch(getApiUrl('/bookings/'), {
       headers: { Authorization: `Bearer ${accessToken}` },
     });
     if (!res.ok) return;
     const rows = await res.json();
     set({ bookings: rows.map(mapServerBooking) });
   }
   ```

   Call it on app start when authenticated and on `BookingsPage` mount. Keep the local store as a
   cache, not the source of truth.

3. Widen the type to the real status set:

   ```ts
   type BookingStatus =
     | 'upcoming' | 'accepted' | 'rejected'
     | 'completed' | 'cancelled' | 'archived';
   ```

4. When `addBooking` succeeds, store the **server response**, not the client object
   (`{ ...booking, id }` keeps a possibly stale price/title).

**Acceptance:** logging out clears bookings; a second device shows the same bookings; a guide
accepting a booking updates the traveller’s page after refresh.

---

### P0-4. Capacity release is unreliable

**Where:** `backend/app/services/booking_service.py` (`archive_booking`, `release_capacity`),
`frontend/src/components/common/Cart.tsx`

**Problems:**

- `archive_booking()` only flips the status. Archiving an `upcoming`/`accepted` booking keeps its
  slots held forever.
- `Cart.handleRemove()` calls `cancelBooking(id)` without awaiting it and immediately
  `deleteBooking(id)`. If the server cancel fails, the local record is gone but the server booking
  still holds the date.
- `release_capacity()` does not clear or recompute `listing.next_available_date`, so cancelling a
  booking that triggered a recharge window leaves the listing closed until the original reopen
  date.

**Change:**

- Decide archive semantics explicitly:
  - **Preferred:** allow archive only for terminal statuses (`rejected`, `cancelled`,
    `completed`); return `409` for active bookings and tell the user to cancel first.
  - Or: release capacity when archiving an active booking.
- In the cart, `await cancelBooking(id)` and delete locally only on success:

  ```ts
  const ok = await cancelBooking(bookingId);
  if (ok) deleteBooking(bookingId);
  ```

- In `release_capacity()`, recompute the reopen date from remaining active bookings:

  ```python
  active = query active bookings for listing.guide_user_id
  reopen = max((b.date + timedelta(days=listing.recharge_days) for b in active), default=None)
  listing.next_available_date = reopen if reopen and reopen > today else None
  ```

**Acceptance:** cancelling from the cart always frees the date or reports the failure; archiving an
active booking is either refused or frees the date; cancelling the last booking clears the recharge
window.

---

### P0-5. Booking status transitions are unguarded and trips never auto-complete

**Where:** `backend/app/services/booking_service.py` → `decide_booking()`;
`backend/app/models/booking.py`

**Problems:**

- Any allowed status can be set from any current status. A guide can “complete” a rejected booking
  or move a cancelled booking back to `accepted`.
- Past `upcoming`/`accepted` bookings never become `completed`, so:
  - the traveller’s “Archived” list mislabels them,
  - `reviews/can-review` (which requires a completed booking) never unlocks,
  - dashboard “upcoming” counts grow forever.

**Change:**

1. Add an explicit transition map:

   ```python
   ALLOWED = {
       "upcoming": {"accepted", "rejected", "cancelled"},
       "accepted": {"completed", "cancelled", "rejected"},
       "rejected": set(),
       "completed": set(),
       "cancelled": set(),
       "archived": set(),
   }
   ```

   Return `409` with the current and requested status when the move is not allowed.

2. Add a daily job (the existing `_daily_reset_loop` is a natural home, or a separate cron) that
   marks `accepted`/`upcoming` bookings whose `checkout` (or `date`) is in the past as
   `completed`, and notifies the traveller.

3. Optionally allow a traveller to confirm completion after the trip date, with the guide able to
   dispute.

**Acceptance:** invalid transitions return `409`; a trip that ended yesterday becomes `completed`
within one day and the traveller can leave a review.

---

## P1 — Logical consistency & data integrity

### ✅ P1-1. Availability fallback disagrees with booking resolution

**Where:** `BookingService._resolve_availability_guides()` vs `create_booking()`

- Availability reads with no `guide_id` fall back to the hard-coded `guide@guides-nepal.com`.
- `create_booking` with no `guide_id` uses the **listing owner**, and returns `422` if there is
  none.

**Impact:** the calendar can show dates as open (from the default guide) and then the booking is
rejected because it resolves a different guide.

**Change:** make the two paths share one resolver:

- If `experience_id` is provided and `guide_id` is absent, resolve the listing owner (same as
  `create_booking`).
- If neither resolves, return `available: false` rather than reading the default guide.
- Remove `get_booking_guide()` from availability, or keep it only as an explicit “demo” mode.

---

### ✅ P1-2. “Today” is UTC, not Nepal time

**Where:** `create_booking`, `available_guides`, `GuideAvailabilityService.set_dates`,
`reset_daily_capacity`

`datetime.now(UTC).date()` flips the day at **05:45 Nepal time**. Between 00:00 and 05:45 local,
“today” in Nepal is still “yesterday” in UTC, so a same-day booking can be rejected as a past date
and the calendar can disable the wrong day.

**Change:** introduce a business timezone and use it consistently for date comparisons:

```python
from zoneinfo import ZoneInfo
BOOKING_TZ = ZoneInfo("Asia/Kathmandu")

def today_local() -> date:
    return datetime.now(BOOKING_TZ).date()
```

Keep `guide_daily_capacity.booking_date` at UTC midnight for storage, but compare calendar dates
in local time. Add a test at 00:30 Asia/Kathmandu.

---

### ✅ P1-3. No idempotency — retries can double-book

**Where:** `frontend/src/store/bookingStore.ts` → `addBooking`

The client generates a `bookingId` UUID but never sends it. A double submit, a retry after a
timeout, or the 401-refresh retry can create two bookings (and hold two sets of slots).

**Change:**

- Add `client_reference: str` to `BookingCreate`.
- Add a unique index on `(user_id, client_reference)`.
- On `IntegrityError`, return the existing booking instead of failing.
- Send the existing `bookingId` as `client_reference` from the store.

**Acceptance:** two identical POSTs return the same booking id and hold slots once.

---

### ✅ P1-4. Money is a `float`, has no currency, and totals are computed differently everywhere

**Where:** `backend/app/models/booking.py`, `BookingResponse`, `BookingsPage`,
`MobileBookingSheet`

**Problems:**

- `price` is a `float` — rounding errors for money.
- There is no `currency`; the cart hardcodes `USD`.
- `price` is per person, but:
  - `BookingsPage` shows `price * guests`,
  - `MobileBookingSheet` computes `price * guests * days + fees`,
  - the backend stores only the per-person number.
- Cleaning/service fees in the sheet are UI-only and never persisted, so the “total” shown is not
  the booked amount.
- `Booking.price` is overwritten by the date offer, but the local store keeps the client value.

**Change:**

- Use `Numeric(10, 2)` (or integer minor units) for money.
- Add `currency`, `unit_price`, `total_price`, and `pricing_unit`
  (`per_person` | `per_person_per_night`) to `bookings`.
- Compute `total_price` **once, server-side**, and return it. The UI should display the server
  total, not recompute.
- Either persist fees as line items or remove them from the booking sheet.

**Acceptance:** every surface shows the same total for the same booking; no client-side
multiplication is needed.

---

### ✅ P1-5. Start time is cosmetic

**Where:** `ExperiencePage` (`bookingTime`, `setBookingTime`), `MobileBookingSheet`
(`onTimeChange`)

The UI lets the traveller pick a start time, but `addBooking` never sends it and `bookings` has no
time column. The choice is silently discarded.

**Change:** either

- add `start_time` (and optional `timezone`) to the model/API and show it to the guide, or
- remove the time picker for experiences that do not have fixed departure times.

---

### ✅ P1-6. N+1 queries in availability and booking checks

**Where:** `BookingService.available_guide_ids()`, `create_booking()`

`available_guide_ids` calls `day_entry()` per account **per night**, and each `day_entry()` runs a
full `calendar()` (multiple queries). `create_booking` calls `day_entry()` per night twice (closed
check, then slot check).

**Change:**

- Read one range per account: `calendar(account, nights[0], nights[-1], experience_id)`, then
  inspect the returned days.
- In `create_booking`, reuse that single range result for both the “closed nights” check and the
  slot check.
- Add an index-friendly query for `guide_availability_dates (guide_user_id, date)` — already
  present — and avoid re-reading the same rows.

**Acceptance:** a 7-night stay across 5 guides does not issue 35+ calendar queries.

---

### ✅ P1-7. Duplicate status enums can drift

**Where:** `backend/app/models/booking.py` and `backend/app/schemas/booking.py` both define
`BookingStatus`.

**Change:** define it once (e.g. `app/core/enums.py` or keep the model enum and import it in the
schema) and reference it everywhere, including the transition map.

---

### ✅ P1-8. `BookingResponse.guide_id` is always `None`

**Where:** `backend/app/api/v1/bookings.py`

Every response sets `guide_id: None` because `Booking` stores `guide_user_id`. Clients therefore
cannot round-trip the catalog guide id.

**Change:** either

- resolve and return the catalog guide id (`host_guides.guide_id`) as `guide_id`, or
- rename the field to `catalog_guide_id` and populate it, or
- remove it from the response and document that only `guide_user_id` is available.

---

### ✅ P1-9. Unknown experiences can be booked

**Where:** `create_booking`

When `guide_id` is supplied, the service does not verify that `experience_id` exists. A client can
book an arbitrary id (including a `mock` id or a non-existent one) as long as the guide resolves.

**Change:** call `resolve_experience_reference()` first and reject unknown ids with `422`. Decide
explicitly whether `mock` experiences are bookable; if not, reject them.

---

## P2 — Workflow & UX

### ✅ P2-1. Bookings page status handling

**Where:** `frontend/src/pages/user/BookingsPage.tsx`

- The “Archived” tab labels every non-`cancelled` status as **Completed**, so a `rejected`
  booking appears as Completed.
- Cancelling is a single click with no confirmation.
- There is no loading/error state because data is local-only.

**Change:** map statuses to explicit badges (`Upcoming`, `Accepted`, `Completed`, `Declined`,
`Cancelled`, `Archived`), add a confirm dialog, and hydrate from the API with loading/error
states.

---

### ✅ P2-2. Guides cannot act on bookings from the bookings page

**Where:** `frontend/src/pages/guide/GuideBookingsPage.tsx`

The page lists requests but has no Accept / Decline / Complete buttons. The action exists only on
`GuideDashboardPage`.

**Change:** add the same actions here (call `guideDashboardApi.decideBooking`), with optimistic
update and a reason field. Group by `Pending`, `Accepted`, `Past`.

---

### ✅ P2-3. Too many sequential availability checks

**Where:** `ExperiencePage.handleBooking` → `bookingStore.addBooking` → `POST /bookings/`

A single confirmation performs up to three availability reads before the write. Each is a separate
round trip and can disagree with the next.

**Change:** introduce a quote endpoint:

```http
POST /api/v1/bookings/quote
{ experience_id, guide_id, date, checkout, guests }
→ { available, unit_price, total_price, currency, expires_at, quote_id }
```

Then `POST /bookings/` accepts `quote_id` and re-validates atomically. The client makes one read
and one write, and price/availability are consistent by construction.

---

### ✅ P2-4. Inconsistent error surface

`bookingStore` uses `alert()`; pages use inline banners; some failures are swallowed silently
(`useGuideAvailability` catch blocks).

**Change:** add a small toast/notification layer and route all booking errors through it. Keep
inline errors for form-level validation. Log swallowed availability errors to a diagnostics sink.

---

### ✅ P2-5. Guide calendar bulk tools

The calendar supports click and shift-click ranges only.

**Change (high value, low risk):**

- Recurring weekly pattern (“open every Saturday for the next 3 months”).
- “Copy this month” / “Open all weekends”.
- Holiday/blackout blocks.
- A visible “closed by booking vs closed by guide vs full” legend.

---

### ✅ P2-6. Notifications are persisted but not surfaced

`BookingService` writes `notifications` rows, but there is no visible bell/poll in the traveller
or guide UI described here.

**Change:** add a notification bell that polls `GET /notifications` (or use SSE/WebSocket) and
deep-links to the booking.

---

### ✅ P2-7. No cancellation policy or reason

Travellers can cancel at any time, including the day of the trip, with no cutoff or reason.
Guides can reject with no explanation.

**Change:** add `cancellation_policy` (free until N days before, etc.) and `reason` to cancel/
reject. Show the policy on the confirmation and include the reason in the notification.

---

### ✅ P2-8. No booking notes or contact snapshot

`BookingCreate` has no notes/phone. Guides get the account’s phone from the join, but the booking
does not snapshot it.

**Change:** add optional `notes` and snapshot `contact_phone` at booking time (so later profile
changes do not rewrite history).

---

### ✅ P2-9. Fake fees in the mobile sheet

`MobileBookingSheet` defaults `cleaningFee = 15`, `serviceFee = 0`, and adds them to the displayed
total, but they are never sent or stored.

**Change:** remove the fee lines, or make them real server-side line items included in
`total_price`.

---

## P3 — Architecture, performance, testability

### ✅ P3-1. Replace startup DDL with migrations

`main.py` runs `Base.metadata.create_all()` plus ad-hoc `ALTER TABLE` statements. This is fragile
and diverges from Alembic (which is already in the repo). Move all schema changes to migrations and
keep startup read-only.

### ✅ P3-2. Add a booking event log

Status changes overwrite `bookings.status` with no history. Add `booking_events`
(`booking_id`, `from_status`, `to_status`, `actor_id`, `reason`, `created_at`) for disputes,
support and analytics.

### P3-3. Split `BookingService`

`booking_service.py` is ~1,125 lines and mixes availability reads, capacity locking, booking
creation, cancellation, notifications and portfolio enrichment. Extract:

- `BookingAvailabilityService` (reads/calendar),
- `BookingCapacityService` (claim/release),
- `BookingPricingService` (quote/total),
- `BookingNotificationService`.

This makes the concurrency-critical part small and testable.

### ✅ P3-4. Cache availability reads carefully

Month calendars are re-read on every mount. A short TTL (10–30 s) cache keyed by
`guide|experience|month` is safe **if** it is invalidated on booking/cancel and on `set_dates`.
Do not cache the slot check used by `create_booking`.

### ✅ P3-5. Test the gaps

Existing tests cover concurrency, guards and capacity. Add:

- negative/zero guests and negative price,
- client price tampering,
- unknown experience id,
- checkout before check-in / maximum stay,
- idempotent double POST,
- status transition matrix,
- auto-complete job,
- Asia/Kathmandu midnight boundary,
- archive/cancel capacity release and recharge reset,
- logout clears the booking store,
- server-response hydration of the booking store.

### ✅ P3-6. Observability

Log a structured event for every booking attempt with the refusal reason (`no_guide`,
`not_open`, `full`, `paused`, `recharge`, `slots`). A simple counter per reason makes it obvious
whether travellers are hitting a real capacity problem or a UX/configuration problem.

---

## P4 — Consistency & polish

| Item | Current | Suggested |
| --- | --- | --- |
| Default guest ceiling | UI caps at 20; server falls back to 10 | One shared constant/config |
| Date types | `bookings.date` is `Date`; `host_bookings.date` is `DateTime` | Use `Date` for calendar days everywhere |
| Host bookings | No availability/capacity checks; can double-book | Add the same opt-in calendar, or document the limitation in the UI |
| Cart checkout | `handleCheckout` only opens a prompt | Remove the stub or implement a real review step |
| Archive UI | `archiveBooking()` is local-only | Call `POST /bookings/{id}/archive` and refresh |
| `alert()` | Used in the store | Replace with toasts (see P2-4) |
| `Booking.price` docs | Comment says “price” without unit | Document per-person vs per-night explicitly |

---

## Proposed target flow

```mermaid
flowchart TD
    A[Traveller picks date + guests] --> B[POST /bookings/quote]
    B --> C{Available?}
    C -- No --> D[Show exact reason + alternatives]
    C -- Yes --> E[Show server price breakdown]
    E --> F[POST /bookings/ with quote_id + client_reference]
    F --> G{Idempotent create}
    G -- Duplicate --> H[Return existing booking]
    G -- New --> I[Lock nights, verify quote, write booking]
    I --> J[Notify guide + traveller]
    J --> K[Hydrate bookings from GET /bookings]
    K --> L[Guide accepts/declines/completes]
    L --> M[Auto-complete past trips]
```

**Why this is smoother:**

- one read + one write instead of three availability calls,
- price and availability cannot disagree,
- retries are safe,
- the traveller always sees server truth,
- the guide’s decision and auto-completion keep statuses current.

---

## Phased roadmap

### Phase 1 — safety (1–2 days)

- P0-1 price/metadata ownership
- P0-2 payload bounds
- P0-3 store hydration + logout clearing
- P0-4 reliable release (cart await, archive semantics, recharge recompute)
- P0-5 transition guard

### Phase 2 — consistency (2–4 days)

- P1-1 availability resolver
- P1-2 Nepal timezone
- P1-3 idempotency
- P1-4 money model + server totals
- P1-6 N+1 batching
- P1-7 single enum
- P1-8 `guide_id` response
- P1-9 unknown experience

### Phase 3 — workflow (3–5 days)

- P2-1 bookings page statuses/confirm
- P2-2 guide actions on the bookings page
- P2-3 quote endpoint
- P2-4 toast layer
- P2-5 calendar bulk tools
- P2-6 notification bell
- P2-7 cancellation policy

### Phase 4 — hardening (ongoing)

- P3-1 migrations
- P3-2 event log
- P3-3 service split
- P3-4 caching
- P3-5 tests
- P3-6 observability

---

## Quick-win checklist

- [ ] Add `Field(ge=1, le=50)` to `guests` and remove `price` from `BookingCreate`.
- [ ] Overwrite `experience_title`, `city`, `image` and `price` from the resolved record.
- [ ] Clear `booking-storage` in `logout()` and `clearAuth()`.
- [ ] Call `GET /bookings/` on `BookingsPage` mount.
- [ ] Widen the frontend `Booking.status` union and fix the “Archived” labels.
- [ ] `await cancelBooking()` in `Cart.handleRemove()` before deleting locally.
- [ ] Add the status transition map to `decide_booking`.
- [ ] Send the existing UUID as `client_reference`.
- [ ] Use `Asia/Kathmandu` for “today”.
- [ ] Replace `datetime.now(UTC).date()` in the four booking paths with one helper.
- [ ] Recompute `next_available_date` in `release_capacity`.
- [ ] Add a confirm dialog before cancelling a booking.


> P4-2 (host_bookings.date → Date) implemented: model + schema updated.


> P4-4 (cart checkout stub) implemented: handleCheckout now closes the cart instead of showing a prompt.


> P4-3 (host bookings capacity guard) implemented: create_host_booking now rejects over-booking beyond a default ceiling of 10 guests per experience/date.
