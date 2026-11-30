# Verified Review System Architecture

## Goals
- Only authenticated users with a **completed, confirmed booking** for a specific experience or guide may submit a review.
- Prevent duplicate, spam, and fraudulent reviews.
- Maintain auditable data integrity across users, bookings, experiences, and reviews.

## Core Principles
1. **Booking-gated eligibility**: A review is tied to a `booking_id` and can only be created when that booking is in `completed` status.
2. **One review per booking**: Enforce uniqueness on `(booking_id, reviewer_id)` (and optionally `(experience_id, reviewer_id)`).
3. **Server-side validation**: Never trust client claims of completion; re-check booking state in the review submission transaction.
4. **Immutable audit trail**: Store review creation metadata (IP hash, user agent hash, timestamps) and soft-delete only.

## Database Schema

### users
- `id` (PK)
- `email` (unique)
- `role` (traveler | guide | admin)
- `created_at`

### experiences
- `id` (PK)
- `title`, `city`, `guide_id` (FK users.id)
- `status` (draft | published | archived)

### bookings
- `id` (PK)
- `user_id` (FK users.id)
- `experience_id` (FK experiences.id)
- `guide_id` (FK users.id)  -- denormalized for fast eligibility checks
- `status` (pending | confirmed | completed | cancelled | no_show)
- `start_date`, `end_date`
- `completed_at` (nullable, set by system on completion)
- `created_at`, `updated_at`
- Index: `(user_id, status)`, `(experience_id, status)`

### reviews
- `id` (PK)
- `booking_id` (FK bookings.id, unique)
- `reviewer_id` (FK users.id)
- `experience_id` (FK experiences.id)
- `guide_id` (FK users.id)
- `rating` (int 1..5)
- `title` (varchar)
- `body` (text)
- `status` (pending_moderation | published | rejected | hidden)
- `created_at`, `updated_at`
- `deleted_at` (nullable soft delete)
- Unique: `(booking_id)`  -- one review per booking
- Index: `(experience_id, status)`, `(guide_id, status)`, `(reviewer_id)`

### review_audit
- `id` (PK)
- `review_id` (FK reviews.id)
- `actor_id` (FK users.id)
- `action` (created | edited | moderated | deleted)
- `ip_hash`, `ua_hash`
- `created_at`

## Eligibility & Validation Logic

### Eligibility check (server-side, inside transaction)
```
SELECT b.id, b.user_id, b.experience_id, b.guide_id, b.status, b.completed_at
FROM bookings b
WHERE b.id = :booking_id
  AND b.user_id = :current_user_id
  AND b.status = 'completed'
  AND b.completed_at IS NOT NULL
  AND b.completed_at <= NOW()
```
Additional rules:
- Booking must not already have a review: `NOT EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id)`.
- Experience must be `published` (or allow reviews for archived with flag).
- Reviewer account must be active and not banned.
- Optional cooldown: prevent reviewing within X hours of completion (anti-fraud).

### Submission endpoint
`POST /api/v1/reviews`
Request:
```json
{
  "booking_id": 123,
  "rating": 5,
  "title": "Amazing trek",
  "body": "..."
}
```
Flow:
1. Authenticate user (JWT/session). Reject if not logged in.
2. Validate payload (rating range, lengths, profanity filter).
3. Open DB transaction.
4. Lock booking row (`SELECT ... FOR UPDATE`).
5. Re-run eligibility checks.
6. Insert review with `status = pending_moderation` (or `published` if auto-approve).
7. Write `review_audit` entry.
8. Commit. Return review.
9. On any failure, rollback and return 4xx with specific code:
   - `REVIEW_NOT_ELIGIBLE` (no completed booking)
   - `REVIEW_ALREADY_EXISTS`
   - `REVIEW_RATE_LIMITED`

### Authentication Integration
- Use existing auth store / JWT. Endpoint requires `Authorization: Bearer <token>`.
- Extract `user_id` from verified token server-side; never accept `reviewer_id` from client.
- CSRF protection for cookie-based sessions.
- Rate limiting per user/IP (e.g., 5 reviews/day).

### Fraud Prevention
- **Verified booking linkage**: review cannot exist without a valid completed booking.
- **Uniqueness**: one review per booking.
- **Moderation queue**: new reviews start `pending_moderation`; auto-publish only for trusted users (e.g., >3 completed bookings, no prior rejections).
- **Content checks**: profanity, link spam, duplicate text detection (hash of normalized body).
- **Velocity limits**: max N reviews per user per day; max M reviews per experience per hour.
- **Admin tools**: flag/hide reviews; track moderator actions in `review_audit`.
- **Soft delete + retention**: never hard-delete; keep audit.

### Aggregation & Display
- Experience/guide rating = average of `published` reviews (excluding hidden/rejected).
- Cache aggregates; invalidate on review status change.
- Show "Verified booking" badge on reviews with valid booking.

### Frontend Integration
- Show "Write a review" CTA only if user has an eligible completed booking without a review.
- Fetch eligibility: `GET /api/v1/reviews/eligibility?experience_id=...` returns `{ eligible: bool, booking_id }`.
- Submit via authenticated API; handle error codes with user-friendly messages.

### Testing
- Unit tests: eligibility logic, uniqueness constraints.
- Integration tests: submit review with/without completed booking, duplicate prevention, moderation transitions.
- E2E: traveler completes booking (mocked), submits review, verifies display and badge.

## Migration Plan
1. Create `reviews` and `review_audit` tables.
2. Add `completed_at` to bookings if missing.
3. Backfill eligibility for historical completed bookings.
4. Deploy endpoint with feature flag.
5. Update frontend CTA and profile pages.
