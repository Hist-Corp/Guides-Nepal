# Agency / Host Role

> Scope: what the **Agency/Host** role is for in Guides-Nepal, what it can do, and how it
> differs from the **Guide** role. Grounded in the current code: `backend/app/api/v1/host.py`,
> `host_guides.py`, `operations.py`, `backend/app/models/host_guide.py`,
> `backend/app/models/host_application.py`, and `frontend/src/pages/host/`.

---

## 1. Purpose

An **Agency** (called **Host** in the backend and database — `users.role = "host"`) is the
**business-side seller** on the platform. It represents a trekking agency, tour operator,
homestay, or an individual operator who runs a portfolio of trips and employs or contracts
the local people who actually deliver them.

The role exists to answer one question the marketplace alone cannot:

> A traveler wants a **business** to be accountable for a trip — its listings, its staff, its
> bookings and its money — not just one independent freelancer.

So the Agency/Host owns the **commercial layer**: experiences, tours, price, staffing,
booking records, earnings and payouts. It does **not** replace the guide; it *hires and
publishes* guides. The traveler-facing promise stays "you will meet a real local guide", while
the contract-and-cashflow side sits with the agency.

In short:

- **Agency/Host** = *who sells and is accountable* (the shopfront + back office).
- **Guide** = *who delivers the experience on the ground* (the person the traveler meets).

Both can be operated by the same human in small setups, but the platform models them as
different roles with different powers.

---

## 2. How someone becomes an Agency/Host

Hosts are **vetted, not self-served**. A `users` row with `role = "host"` is never created by
public signup.

1. **Application** — `POST /api/v1/operations/host-applications`
   (`HostApplicationWizard`, routes `/agency-application`, `/become-agency`).
   Captures owner details, agency type (`individual` / `agency` / collective), city/region,
   experience description and identity documents. Stored in `host_applications`
   with `status = "pending"`.
2. **Review** — an Admin or a Regional Head for the application's region approves or rejects
   via `PATCH /api/v1/operations/host-applications/{id}` (`review_host_application`, region-scoped
   in `operations.py`). `reviewed_by`, `review_note`, `reviewed_at` form the audit trail.
3. **Provisioning** — only on approval does `_provision_host_user()` mint the `users` row with
   `role = "host"`, `is_active = True`, and link it back via `host_applications.user_id`.
   A rejected application creates no account.
4. **Sign-in** — the host then uses the agency console at `/agency/*`.

Rejecting or never approving an application leaves the applicant with **no** host powers —
`current_host()` requires an active `role == "host"` account and returns `403` otherwise.

---

## 3. What the Agency/Host can do

All host endpoints are under `/api/v1/host` and are guarded by `current_host`, which scopes
every query to the signed-in host's own `host_id`. There is **no** cross-agency visibility.

| Area | Capability | Endpoints |
| --- | --- | --- |
| Experiences | Create / list / edit / delete own `host_experiences` | `GET/POST /host/experiences`, `PATCH/DELETE /host/experiences/{id}` |
| Tours | Manage own `host_tours` | `GET/POST /host/tours`, `PATCH/DELETE /host/tours/{id}` |
| Guides | Create full guide accounts, list, suspend, reactivate **own** guides | `GET/POST /host/guides`, `POST /host/guides/{id}/suspend`, `.../reactivate` |
| Staffing | Assign / unassign an owned guide to an owned experience (one primary) | `GET/POST /host/guides/experiences/{eid}/guides`, `DELETE .../{gid}` |
| Bookings | Record, list, accept/reject bookings for own experiences | `GET/POST /host/bookings`, `PATCH /host/bookings/{id}` |
| Earnings | Read earnings summary and request payouts | `GET /host/earnings`, `GET /host/earnings/summary`, `GET/POST /host/payouts` |

### Guide creation is the defining host power

`HostGuideService.create_guide()` writes four rows atomically:

1. `users` — a real login account with `role = "guide"`.
2. `guides` — the public catalog profile (`verified = false`, `rating = 0`).
3. `guide_applications` — `status = "pending"` verification record.
4. `host_guides` — the ownership link (`status = "active"`, `host_id` = creator).

Guards: globally unique email (`409`), unique per host (`409`), password policy (`422`).
The agency owns the guide it created; it can suspend that guide's login and profile, and it
can assign the guide only to **its own** experiences (foreign ids return `404`).

### Being chosen by a traveller ("Who you'll meet")

Every experience page shows the agencies that staff that experience next to the
individual guides, with a Guide / Agency switch:

| Piece | Where |
| --- | --- |
| `GET /api/v1/agencies?experience_id=` | Public agency cards: name, city, live review rating, guide count and the guides it would assign |
| `GET /api/v1/agencies/{id}/availability` | Whether any of that agency's guides can take the whole stay |
| `POST /api/v1/bookings/` with `agency_id` | Booking is resolved to one of the agency's guide accounts and the agency id is stored on the booking |

An agency appears only when it has `host_experience_guides` rows for the
experience, so an agency with nothing staffed is never offered.

### Booking is a parallel, simpler system

`host_bookings` is deliberately **not** wired into the guide availability calendar:

- no `guide_availability_dates`, no `guide_daily_capacity`, no per-night row lock;
- a soft ceiling only: 10 guests per experience/date, `409` when exceeded;
- `total_price = price × guests`, computed by the server;
- statuses limited to `accepted` / `rejected` on decision;
- `POST /host/bookings` returns `404` for an `experience_id` the host does not own.

This is the agency's own reservation book, not the traveler marketplace flow.

### Earnings

`GET /host/earnings` aggregates the host's own bookings and experiences; `POST /host/payouts`
records a payout request. Guides have no payout endpoint of their own — money settles at the
agency level.

---

## 4. What the Agency/Host explicitly cannot do

- **No platform administration** — cannot approve other applications, manage users, change
  settings, or see other hosts' data (`current_host` + `host_id` filters everywhere).
- **No cross-agency staffing** — cannot assign a guide owned by another host.
- **No self-verification** — created guides start `verified = false`; only Admin verifies.
- **No guide-side operations for a guide account** — a host cannot open dates, accept
  marketplace bookings or complete trips *as* a guide from the console, unless that human
  also signs into a separate `role = "guide"` account.
- **No traveler marketplace inventory mixing** — host experiences use `100000 + id` public ids,
  guide listings use `200000 + id`; the agency console does not edit `guide_listings`.

---

## 5. Difference between Agency/Host and Guide

| Dimension | Agency / Host (`role = "host"`) | Guide (`role = "guide"`) |
| --- | --- | --- |
| **Who it represents** | The business / operator | One person delivering the trip |
| **Why it exists** | Sell, staff and account for a portfolio of trips | Be booked and lead the experience |
| **How it is created** | Vetted application → Admin/Regional Head approval → account minted | Self-registration (`BecomeGuidePage`) **or** created by a host; verification separate |
| **Console** | `/agency/dashboard`, `/agency/experiences`, `/agency/bookings`, `/agency/earnings`, `/agency/settings` | `/guide/*` dashboard, availability, bookings |
| **Inventory** | `host_experiences` + `host_tours` | `guide_listings` |
| **Who it can add** | Creates and manages **guide accounts** (`host_guides`) | Nobody — may only manage its own profile/listings |
| **Staffing** | Assigns owned guides to owned experiences (`host_experience_guides`) | Cannot assign anyone |
| **Availability** | Not modeled; host bookings are manual records | Opt-in per-date calendar with slots and price (`guide_availability_dates`) |
| **Booking system** | `host_bookings` (accept/reject, fixed 10-guest/day ceiling, no calendar) | `bookings` with per-night capacity locks, accept/decline/complete, cancel releases slots |
| **Money** | Earnings summary + payout requests | Sees earnings attributed to assigned trips; no payout API |
| **Public surface** | Agency experiences surfaced publicly with their assigned primary guide | Public guide profile (`/guidesprofile/:slug`), reviews, ratings |
| **Reviews** | Not reviewed directly — travelers review the guide/trip experience | Reviewed per completed booking (booking-gated) |
| **Verification** | Application documents reviewed before the account exists | `guides.verified` flag controlled by Admin |

### The one-line rule

> **The Host/Agency is accountable for the business; the Guide is accountable for the trip.**
> The host *creates and publishes* guides and own experiences; the guide *appears in* the
> marketplace, opens dates and fulfills bookings.

### They meet in the middle

- `host_guides(host_id, guide_user_id, guide_id, ...)` — ownership of a guide account.
- `host_experience_guides(host_id, experience_id, guide_id, is_primary)` — staffing an
  experience; `is_primary = true` is the guide shown on the public experience page.
- Public experience reads (`public.py`) resolve the experience to its assigned guide, so a
  traveler sees an agency listing **with a real guide attached**.

---

## 6. Lifecycle summary

```mermaid
flowchart LR
    A[Applicant] -->|application| B[pending host_application]
    B -->|Admin / Regional Head approves| C[users.role=host]
    B -->|rejected| D[No account]
    C --> E[Own experiences & tours]
    C --> F[Create / suspend / reactivate owned guides]
    C --> G[Assign guides to own experiences]
    C --> H[Host bookings + earnings/payouts]
    F --> I[Guide signs in separately, role=guide]
    I --> J[Opens dates, receives marketplace bookings]
```

---

## 7. Invariants to preserve when changing this role

1. A host account exists **only** after approval; no public signup path may create one.
2. Every host query is scoped by the authenticated `host_id`; never trust a client-supplied id.
3. A host may manage only guides it owns and assign them only to experiences it owns.
4. Host-created guides get a real `role = "guide"` login, but never automatic verification.
5. `host_bookings` must not silently start using the guide availability/capacity engine without
   an explicit design change; the two booking systems are intentionally separate.
6. The public experience still must resolve to an assigned guide, or the listing is not
   surfaced as bookable.

---

## 8. File map

| Concern | File |
| --- | --- |
| Host auth guard + experiences/tours/bookings/earnings | `backend/app/api/v1/host.py` |
| Host-managed guide creation + assignment | `backend/app/api/v1/host_guides.py` |
| Guide creation transaction, ownership checks | `backend/app/services/host_guide_service.py` |
| Host application submission/review, account provisioning | `backend/app/api/v1/operations.py` |
| Ownership + assignment tables | `backend/app/models/host_guide.py` |
| Application model | `backend/app/models/host_application.py` |
| Host experiences / tours / bookings models | `backend/app/models/booking.py` |
| Agency console pages | `frontend/src/pages/host/*` |
| Agency console API client | `frontend/src/services/hostApi.ts` |
| Host guide management SOP | `docs/SOP_HOST_GUIDE_MANAGEMENT.md` |
| Booking flows (marketplace vs host) | `flow.md` §10 |
