# Guides Nepal

A modern, open-source platform for independent travelers and local guides in Nepal. Guides Nepal combines curated city experiences (Kathmandu, Pokhara, Lalitpur, Bhaktapur, Bharatpur) with a simple booking flow, user profiles, and an AI chat assistant to help visitors plan trips.

This repository contains a Vite + React frontend, an optional dashboard app, and a FastAPI backend.

---

## Quick links

- Live frontend (dev): http://localhost:5175
- Backend (dev): http://localhost:8000
- Dashboard (dev): http://localhost:5176

---

## Changelog

### v1.3.1 (unreleased)

**Auth — Host Login Fixed**

- Host login (`POST /api/v1/auth/login` with `role=host`) now succeeds for
  pre-seeded host accounts. `backend/seed_credentials.py` now seeds an
  approved `HostApplication` for `host@guides-nepal.com` so the login gate
  (which requires an approved application) passes.
- `backend/app/services/auth_service.py: _host_approval_ok()` now ensures the
  `host_applications` credential-lifecycle columns exist at login time via
  runtime `ALTER TABLE`, fixing `no such column: host_applications.credential_token_hash`
  on existing SQLite databases.

**Traveler Signup (SignupModal)**

- Added **Confirm Password** field to the traveler registration form with
  real-time validation — both password fields must match before signup is allowed.
- Removed the **Back** button from the traveler signup form step.
- Linked **Terms & Conditions** (`/terms`) and **Privacy Policy** (`/privacy`)
  to their respective pages in the traveler signup consent checkbox.
- Added show/hide **eye icon** toggle on both the password and confirm-password fields.

**Guide Registration Wizard**

- Linked **Terms & Conditions** (`/terms`) and **Privacy Policy** (`/privacy`)
  to their respective pages in the guide registration Basics step.
- Redesigned step indicators: numbered circles **1–2–3–4–5** with a straight
  connecting line behind them.
- Added a **Registration Progress** section below the step indicators showing
  percentage completion and an animated progress bar as the user advances through steps.

**Host Frontend Pages**

- New host pages on the public frontend (`http://localhost:5175`):
  - `/host/experiences` — create, edit, delete experiences
  - `/host/bookings` — accept/reject/complete traveler bookings
  - `/host/earnings` — total, pending, and monthly earnings
  - `/host/settings` — profile, region, password, 2FA
- Routing added under `frontend/src/App.tsx`; API service at
  `frontend/src/services/hostApi.ts`.

**Host Login Credentials**
- Email: `host@guides-nepal.com` · Password: `Host@2024` (set via `HOST_PASSWORD` env var)

After signing in as host, you land on `/host/dashboard`.

**Agency Accounts & Experiences**

The following agency (host) accounts are pre-seeded. Each agency signs in at
`http://localhost:5175` (Login modal → Agency tab) or via
`POST /api/v1/auth/login`, then lands on `/agency/dashboard`. Their listed
experiences appear under **My Experiences** at `/agency/experiences`.

| Agency | Email | Password | Experiences |
|--------|-------|----------|-------------|
| Himalayan Trails Collective | `himalayan-trails@guides-nepal.com` | `Agency@2024` | Kathmandu Heritage Temple Tour, Nagarkot Sunrise Hike |
| Pokhara Mountain Guides | `pokhara-mountain-guides@guides-nepal.com` | `Agency@2024` | Pokhara Lakeside Sunrise Walk, Annapurna Foothill Trek |
| Everest Summit Agency | `everest-summit-agency@guides-nepal.com` | `Agency@2024` | Everest Base Camp Expedition |
| Chitwan Jungle Agency | `chitwan-jungle-agency@guides-nepal.com` | `Agency@2024` | Chitwan Jungle Safari |
| Bhaktapur Culture Agency | `bhaktapur-culture-agency@guides-nepal.com` | `Agency@2024` | Bhaktapur Pottery & Culture Workshop |

Agencies are created with `backend/scripts/create_agencies.py` (idempotent) and
their experiences are stored in the `host_experiences` table, keyed by
`host_id`. The agency dashboard filters `GET /api/v1/host/experiences` to the
signed-in host, so each agency sees only its own experiences.

**Host Settings UI Improvements (`/host/settings`)**

- **Button redesign**: All action buttons (Save changes, Save preferences, Save payout settings, Change password) now use a professional blue (`#213448`) color scheme with hover state, shadow, and scale animation.
- **Section titles**: Updated section headers to use blue (`#213448`) text color for consistent branding.
- **Form field focus**: All input fields now use blue focus rings (`focus:ring-[#213448]`) instead of yellow for better visual consistency.
- **Form layout**: Submit buttons now have improved padding (`px-8 py-3`), larger text (`text-base`), and responsive layout (stacked on mobile, inline on desktop).

**QA & E2E Test Scripts**

- Added four QA npm scripts to root `package.json`:
  - `npm run qa:smoke` — runs Playwright smoke tests against the frontend project
  - `npm run qa:e2e` — runs the full Playwright E2E suite
  - `npm run qa:api` — runs the QA pytest API test suite
  - `npm run qa:api:debug` — runs the QA pytest API test suite with verbose output
- Updated E2E test specs:
  - `tests/e2e/specs/auth.spec.ts` — currency converter button locator now uses `title="Currency"` attribute
  - `tests/e2e/specs/dashboard.spec.ts` — admin login now reads `DASHBOARD_ADMIN_PASSWORD` env var with `Admin@12345` fallback
  - `tests/e2e/specs/home-buttons.spec.ts` — hero search test updated with HeroSection-specific styling comments
  - `tests/e2e/specs/navigation.spec.ts` — category heading link navigation test updated

### v1.3.0 (2026-10-08)

**Search & Discovery**
- Centralized search index (`frontend/src/utils/searchIndex.ts`) combining all 5 cities' experiences, guides, cities, and categories
- Word-by-word filtering with smart scoring (exact matches boosted, type-aware ranking)
- Enhanced Header search modal with rich suggestions: experience cards (image, rating, price, city, category, host), city cards, category cards, guide cards
- Search bar now visible on home page (previously hidden)
- Scrollable results with custom branded scrollbar, max height 420px

**Maila Dai AI Chat Widget**
- Floating bottom-left widget (mirrors Customer Support on right) with person/guide icon
- Full in-widget chat: streaming AI via `/api/v1/ai/chat/stream`, fallback to non-streaming
- Resizable (drag grip handle, 300-600px), minimizable, persistent message history
- Auto-hides when mobile booking sheet opens
- Removed `/chat` and "Bookings" from header; Maila Dai widget is primary chat entry

**UI Improvements**
- Cleaner header: removed Chat and Bookings links from desktop and mobile menus
- Support section in hamburger menu retains Help, Currency, Gift Cards, Become a Host, Consent, Privacy, Help
- Both floating widgets (Support + Maila Dai) lift above sticky booking bar on mobile

### v1.2.0 (2026-10-06)

## User Roles & Permissions

Guides Nepal has a comprehensive role-based access control (RBAC) system with **6 dashboard
consoles** (admin, content-manager, operation-manager, regional-head, customer-support, host), plus two
non-dashboard roles: `traveler` for the public site and `guide` for the public frontend.
Travelers and guides do not sign in to the dashboard.

The single source of truth for roles is `backend/app/core/roles.py`. Every API guard
resolves through `has_access()`, which implicitly authorizes `admin` for all guards and
requires every other role to be named explicitly.

`dashboard/src/utils/roles.ts` mirrors only the five console roles. `normalizeRole()`
deliberately returns `null` for `guide` and `traveler`, so those accounts are refused at
the dashboard sign-in screen instead of reaching an empty console.

### Role Hierarchy

```
Admin
    ├── Content Manager
    ├── Operational Manager
    ├── Regional Head (by region)
    ├── Customer Support
    └── Agency

Non-dashboard
    ├── Guide   (public frontend only)
    └── Traveler (public site only)
```

### Complete User Roles Table

| Role | Dashboard Access | Key Permissions |
|------|-----------------|-----------------|
| **Admin** | `/dashboard/admin/*` | Full system access, manage users, hosts, guides, content, host applications, support tickets, analytics, revenue reports, role hierarchy |
| **Content Manager** | `/dashboard/content-manager/*` | Create/edit pages, blog posts, guides content, media uploads, SEO settings |
| **Operational Manager** | `/dashboard/operations/*` | Operations oversight, cross-region monitoring, system health, staff coordination |
| **Regional Head** | `/dashboard/regional-head/*` | Manage host applications for assigned region, view regional information |
| **Customer Support** | `/dashboard/customer-support/*` | View and manage support tickets, respond to customer inquiries |
| **Agency** | `/dashboard/host/*` | Manage own tours, view bookings, track earnings, view performance metrics |
| **Guide** | *none — no dashboard console* | Public frontend only. Scoped API at `GET /api/v1/guide/me` (`require_role("guide")`) returns its own record and granted capabilities |
| **Traveler** | *none — no dashboard console* | Browse experiences, book tours, chat with guides, view profiles (default role) |

> **Note:** The former Super Admin role was removed. `guide` is a backend/API role with no
> dashboard console; admins still see guide accounts in **Administration** with their real
> role, and can assign or revoke the role. Admin is the top of the hierarchy and holds full
> system access.

### Pre-configured Seed Users

The system comes with the following pre-configured users for development and testing:

| Email | Role | Password | Region/Scope |
|-------|------|----------|--------------|
| `admin@guides-nepal.com` | Admin | `Admin@12345` | Full system |
| `content@guides-nepal.com` | Content Manager | `Content@2024` | Pages · Blog · Media · SEO |
| `operations@guides-nepal.com` | Operational Manager | `Operations@2024` | Operations · System oversight |
| `regional-1@guides-nepal.com` | Regional Head | `RegionalManager123!` | Koshi Province |
| `regional-2@guides-nepal.com` | Regional Head | `RegionalManager123!` | Madhesh Province |
| `regional-3@guides-nepal.com` | Regional Head | `RegionalManager123!` | Bagmati Province |
| `regional-4@guides-nepal.com` | Regional Head | `RegionalManager123!` | Gandaki Province |
| `regional-5@guides-nepal.com` | Regional Head | `RegionalManager123!` | Lumbini Province |
| `regional-6@guides-nepal.com` | Regional Head | `RegionalManager123!` | Karnali Province |
| `regional-7@guides-nepal.com` | Regional Head | `RegionalManager123!` | Sudurpashchim Province |
| `support@guides-nepal.com` | Customer Support | `Support@2024` | Tickets · FAQ |
| `host@guides-nepal.com` | Agency | `Host@2024` | Tours · Bookings · Earnings |
| `test@guides-nepal.com` | Guide | `Test@2024` | Public frontend · **cannot sign in to the dashboard** |
| `guide@guides-nepal.com` | Guide | `Guide@2024` | Catalog guide · **cannot sign in to the dashboard** |
| `traveler@guides-nepal.com` | Traveler | `Traveler@2024` | Public site only · **cannot sign in to the dashboard** |

The first six appear in the dashboard role dropdown and land on their console. The guide
and traveler accounts are seeded for public-frontend/API testing only.

Every catalog guide account is a seed account. See
[Seed Guide Accounts](#seed-guide-accounts-all-public-guides) for their emails,
regions, passwords and approving Regional Heads.

Run `python seed_credentials.py` from `backend/` to create or reset the staff/console
accounts, `python seed_traveler_guide.py` for the traveller test accounts, or
`python seed_frontend_guide_accounts.py` for every catalog guide seed account.
All are idempotent — they upsert by email, so they are safe to re-run.

> **⚠️ Security Notice:** These are development-only credentials. Always change default passwords before deploying to production. For security, these credentials are stored in `backend/.env` and should never be committed to version control.

### Regional Head & Guide Assignments

Each Regional Head manages guide applications for their assigned province. Every
catalog guide is linked to the Regional Head for the guide's province in the
generated credential table above (Bagmati → `regional-3@`, Gandaki →
`regional-4@`, Koshi → `regional-1@`; the other provinces currently have no
frontend-visible guides).

To review or approve a guide, sign in as that Regional Head at
`http://localhost:5176` and open **Guide Applications & Reviews**
(`/dashboard/regional-head/experiences`). Approval also activates the linked
login account, catalog profile, onboarding profile and host-guide assignment.

### Experience Guide Assignments

Each experience is assigned a minimum of **two guides** (one primary, one secondary) to ensure coverage and provide travelers with options. The 5 seeded experiences are distributed across the 8 guides:

| Experience | City | Primary Guide | Secondary Guide |
|------------|------|---------------|-----------------|
| Pokhara Lakeside Sunrise Walk | Pokhara | `guide@guides-nepal.com` | `guide2@guides-nepal.com` |
| Traditional Nepali Cooking Session | Lalitpur | `guide2@guides-nepal.com` | `guide3@guides-nepal.com` |
| Kathmandu Heritage Temple Tour | Kathmandu | `guide3@guides-nepal.com` | `guide4@guides-nepal.com` |
| Chitwan Jungle Safari Experience | Bharatpur | `guide4@guides-nepal.com` | `guide5@guides-nepal.com` |
| Bhaktapur Pottery & Culture Workshop | Bhaktapur | `guide5@guides-nepal.com` | `guide6@guides-nepal.com` |

These assignments are created via the `host_experience_guides` table linking `GuideListing` catalog profiles to `HostExperience` records. The primary guide is displayed first in the "Who you'll meet" section on the frontend.

### Traveller & Guide Test Credentials (public frontend)

Four traveller test accounts are seeded for the booking flow. Every guide in the
frontend catalog has a backend account in the generated table below; test the
booking flow end-to-end between any traveller and any guide.

> **Spelling note:** "Traveller" (British English) maps to the codebase role
> `traveler` (American English, see `backend/app/core/roles.py`).

| Role | Email (username) | Password | Where to sign in |
|------|------------------|----------|------------------|
| Traveller (`traveler`) | `traveler@guides-nepal.com` | `Traveler@2024` | Public frontend login (`http://localhost:5175`, Login modal → Traveller tab) or `POST /api/v1/auth/login` |
| Traveller (`traveler`) | `traveler2@guides-nepal.com` | `Traveler2@2024` | Public frontend login (`http://localhost:5175`, Login modal → Traveller tab) or `POST /api/v1/auth/login` |
| Traveller (`traveler`) | `traveler3@guides-nepal.com` | `Traveler3@2024` | Public frontend login (`http://localhost:5175`, Login modal → Traveller tab) or `POST /api/v1/auth/login` |
| Traveller (`traveler`) | `traveler4@guides-nepal.com` | `Traveler4@2024` | Public frontend login (`http://localhost:5175`, Login modal → Traveller tab) or `POST /api/v1/auth/login` |

<!-- GUIDE-ACCOUNT-CREDENTIALS:START -->
### Seed Guide Accounts (all public guides)

These seed accounts cover every guide currently visible in the frontend
catalog. The seed marks the already-published guides as approved by the
Regional Head for their province; use `--pending` to seed them into the
review queue instead.

```bash
cd backend
python seed_frontend_guide_accounts.py
# or, to test the Regional Head approval queue:
python seed_frontend_guide_accounts.py --pending
```

| Catalog ID | Guide | Region | Email (username) | Password | Approved by |
|-----------:|-------|--------|------------------|----------|-------------|
| 1 | Apicha | Bagmati Province | `guide@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 2 | Sujal | Bagmati Province | `sujal@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 3 | Priya | Bagmati Province | `priya@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 4 | Rohan | Bagmati Province | `guide6@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 39 | Kung | Bagmati Province | `kung@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 54 | Apicha | Bagmati Province | `apicha-54@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 57 | Jojo | Gandaki Province | `jojo@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 156 | Mingma | Gandaki Province | `guide7@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 178 | Ang | Gandaki Province | `ang@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 195 | Chef Jekky | Bagmati Province | `chef-jekky@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 198 | Dorje | Bagmati Province | `dorje@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 199 | Wasana | Bagmati Province | `wasana@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 203 | Pasang | Gandaki Province | `pasang@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 210 | Sammy | Bagmati Province | `sammy@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 267 | Tashi | Bagmati Province | `tashi@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 287 | Pema | Gandaki Province | `pema@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 321 | Nima | Bagmati Province | `nima@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 342 | Tenzin | Koshi Province | `tenzin@guides-nepal.com` | `Guide@2024` | regional-1@guides-nepal.com |
| 420 | Araya | Bagmati Province | `araya@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 445 | Lhakpa | Gandaki Province | `guide2@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 814 | Artty | Bagmati Province | `artty@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 933 | Zarut | Bagmati Province | `zarut@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 1001 | Sita | Bagmati Province | `sita-1001@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 1002 | Chef Sita | Bagmati Province | `chef-sita@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 1003 | Maya | Gandaki Province | `maya@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 1004 | Raju | Bagmati Province | `raju@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 1005 | Bikash | Gandaki Province | `bikash@guides-nepal.com` | `Guide@2024` | regional-4@guides-nepal.com |
| 1006 | Anita | Bagmati Province | `anita@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 1007 | Tuangtip | Bagmati Province | `tuangtip@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9001 | Krishna | Bagmati Province | `krishna@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9002 | Radha | Bagmati Province | `radha@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9003 | Prakash | Bagmati Province | `prakash@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9004 | Laxmi | Bagmati Province | `laxmi@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9005 | Ram | Bagmati Province | `ram@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9006 | Sita | Bagmati Province | `sita-9006@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9007 | Bishnu | Bagmati Province | `bishnu@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9008 | Kumar | Bagmati Province | `kumar@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9009 | Ramesh | Bagmati Province | `ramesh@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9010 | Pandit | Bagmati Province | `pandit@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9011 | Piyawee | Bagmati Province | `piyawee@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9012 | Nok | Bagmati Province | `nok@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9013 | Hnoi | Bagmati Province | `hnoi@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9014 | Natcha | Bagmati Province | `natcha@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9015 | Nakarin | Bagmati Province | `nakarin@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9016 | Agrindra | Bagmati Province | `agrindra@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |
| 9017 | Sudarat | Bagmati Province | `sudarat@guides-nepal.com` | `Guide@2024` | regional-3@guides-nepal.com |

Sign in at `http://localhost:5175` → **Log in** → **Guide** tab, or call
`POST /api/v1/auth/login`. A guide can only sign in while their linked
`guide_applications` row is `approved`.
<!-- GUIDE-ACCOUNT-CREDENTIALS:END -->

**Create / reset them:**

```bash
cd backend
python seed_traveler_guide.py
python seed_frontend_guide_accounts.py
```

`seed_frontend_guide_accounts.py` is idempotent and creates/updates one
approval-backed account for every guide in the frontend catalog. Pass
`--pending` to leave the new accounts in the Regional Head queue instead of
approving the already-published guides. Regenerate the account manifest and this
README table after editing the frontend catalog:

```bash
node scripts/export-frontend-guides.mjs
cd backend && python sync_guide_credentials_readme.py
```

**How to use them:**

1. Start the backend and frontend (`.\start-all.bat`, or `cd backend` +
   `uvicorn app.main:app --reload --port 8000` and `cd frontend` +
   `npm run dev -- --port 5175 --host`).
2. Open `http://localhost:5175`, click **Log in**, pick the **Traveller** or
   **Guide** tab, and sign in with the email + password above.
3. Or call the API directly:
   ```bash
   curl -X POST http://localhost:8000/api/v1/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"traveler@guides-nepal.com","password":"Traveler@2024"}'
   ```
4. Neither account can sign in to the staff dashboard (`http://localhost:5176`) —
   they have no console and are refused at sign-in by design; admins can still
   see them under **Administration**.

### Guide accounts connected to experiences (adventures / hikes / treks)

To connect the backend `guide` user accounts to real catalog guides and
experience listings (so a booking assigned to a guide shows the right host and
the guide can manage their own tours), run the guide catalog seed:

```bash
cd backend
python seed_guides_catalog.py
```

This is idempotent (safe to re-run) and creates/updates:

- **Guide catalog profiles** in the `guides` table — food tours, culture walks,
  art & lifestyle, adventure, high-altitude treks, mountain hikes, Everest
  region treks, and Newari cooking experiences across Kathmandu, Pokhara,
  Lukla and Bhaktapur.
- **Host-guide links** (`host_guides`) tying each `guide@` user account to its
  catalog profile.
- **Guide onboarding profiles** (`guide_profiles`, onboarding completed).
- **Guide-owned experience listings** (`guide_listings`) — e.g. Kathmandu
  Street Food Walk, Annapurna Sunrise Trek, Mardi Himal Short Trek, Everest
  Base Camp Expedition, Bhaktapur Newari Cooking.
- **Experience-guide links** (`host_experience_guides`) assigning each listing
  to its catalog guide.

The default mapping is a legacy sample set (the generated table above is the
authoritative credential list for guides visible on the frontend):

| Guide account | Catalog profile | Catalog id | User id | Sample listings |
|---------------|-----------------|------------|---------|-----------------|
| `guide@guides-nepal.com` | Apicha — Foodie & Local Expert | 1 | 6 | Kathmandu Street Food Walk |
| `guide2@guides-nepal.com` | Lhakpa — High-Altitude Trek Guide | 5 | 10 | Annapurna Sunrise Trek |
| `guide3@guides-nepal.com` | Dawa — Mountain Hike Specialist | 6 | 11 | Mardi Himal Short Trek |
| `guide4@guides-nepal.com` | Sujal — History & Culture Buff | 2 | 13 | Patan Heritage Walk |
| `guide5@guides-nepal.com` | Priya — Art & Lifestyle Host | 3 | 14 | Kathmandu Art Gallery Tour |
| `guide6@guides-nepal.com` | Rohan — Adventure Enthusiast | 4 | 15 | Kathmandu Adventure Day Hike |
| `guide7@guides-nepal.com` | Mingma — Everest Region Trek Lead | 7 | 16 | Everest Base Camp Expedition |
| `guide8@guides-nepal.com` | Sarita — Cultural Experience Host | 8 | 17 | Bhaktapur Newari Cooking |

After seeding, sign in as a guide at `http://localhost:5175` (Login modal → Guide
tab) and visit `/guide/dashboard` to see stats and `/guide/bookings` to manage
booking requests assigned to that guide.

**Catalog guide id → backend user id:** the frontend sends the catalog profile
id as `guide_id` in the booking request. The backend resolves it through
`host_guides` (catalog `guide_id` → `guide_user_id`), so the booking follows the
approval-backed account created by `seed_frontend_guide_accounts.py` rather than
assuming the catalog id is a user id.

### Guide Dashboard & Onboarding (public frontend)

Guides get their own **post-login dashboard on the public site** (not the staff
dashboard) after signing in with a `guide` account. Logging in as a guide
redirects to `/guide/dashboard`.

**Frontend routes** (all guarded — non-guide roles are redirected away):

| Route | Purpose |
|-------|---------|
| `/guide/onboarding` | 4-step onboarding wizard: expertise areas → cities/languages → profile + default max-guest capacity → review |
| `/guide/dashboard` | Post-login home: live stats, booking requests (accept/decline/complete), post real-time updates, capacity overview. Auto-refreshes every 30 s |
| `/guide/listings` | My Listings: edit/remove own listings and adjust capacity inline; Regional Manager assignments appear automatically as read-only cards (page refreshes every 30 s) |
| `/guide/listings/new` | Step-by-step listing wizard (create) |
| `/guide/listings/:id/edit` | Step-by-step listing wizard (edit) |
| `/guide/bookings` | Full booking request list |

**Real-time updates** — from the dashboard a guide posts updates of type
`availability`, `capacity`, `booking`, `schedule` or `announcement` (e.g. "4
spots left for the Oct 20 Annapurna sunrise trek"). Updates are stored per
guide + optional listing/area and appear in the dashboard feed; the booking
list and stats re-poll every 30 seconds so new bookings show up live.

**Backend API** (all under `require_role("guide")`, scoped to the signed-in user):

| Method & path | Purpose |
|---------------|---------|
| `GET /api/v1/guide/dashboard` | Aggregated stats + listings + recent updates |
| `GET/PUT /api/v1/guide/onboarding` | Load / save onboarding profile |
| `GET/POST /api/v1/guide/listings` | List owned **and assigned** experiences / create own listing |
| `PATCH/DELETE /api/v1/guide/listings/{id}` | Edit / delete a listing |
| `PATCH /api/v1/guide/listings/{id}/capacity` | Set `max_guests` or apply `booked_delta` |
| `GET/POST /api/v1/guide/status`, `DELETE /api/v1/guide/status/{id}` | Manage real-time updates |
| `PATCH /api/v1/guide/bookings/{id}` | Accept / reject / complete own bookings |

**Assigned experiences:** `GET /api/v1/guide/listings` merges rows from
`guide_listings` (owned, editable) with `host_experience_guides` (assigned by a
Regional Manager, read-only). The assigned half is resolved on every request, so
approving or withdrawing an assignment in the staff dashboard updates My Listings
without a separate sync job. Assigned rows carry `source: "assigned"`,
`public_slug`, `is_primary` and `managed_by`.

#### Booking assignment and access control

When a traveler confirms a booking, the request is assigned to the guide they selected
in the "Who you'll meet" picker and stored on `bookings.guide_user_id`. Access is
scoped so a booking is visible **only** to the traveler who made it and the guide it
is assigned to:

| Actor | Endpoint | Filter | Sees Traveller1→Guide1 booking? |
|-------|----------|--------|---------------------------------|
| Traveller1 (owner) | `GET /api/v1/bookings/` | `user_id == Traveller1.id` | ✅ Yes |
| Guide1 (assigned) | `GET /api/v1/guide/bookings` | `guide_user_id == Guide1.id` | ✅ Yes |
| Guide2 (other guide) | `GET /api/v1/guide/bookings` | `guide_user_id == Guide2.id` | ❌ No |
| Traveller2 (other traveler) | `GET /api/v1/bookings/` | `user_id == Traveller2.id` | ❌ No |

- **Traveler endpoints** (`GET/POST /api/v1/bookings/`, `POST /{id}/cancel`, `POST /{id}/archive`) require the `traveler` role and are filtered by `user_id` — a traveler sees only their own bookings and can only cancel/archive their own.
- **Guide endpoints** (`GET /api/v1/guide/bookings`, `PATCH /api/v1/guide/bookings/{id}`) require the `guide` role and are filtered by `guide_user_id` — a guide sees only bookings assigned to them and can only accept/reject/complete their own.
- **Admin** has full oversight via `GET /api/v1/admin/bookings` (all bookings).

#### Guide Portfolio View for Travelers

When a traveler books an experience, they can now view the professional portfolio of the specific guide assigned to their booking. This feature provides transparency and helps travelers make informed decisions.

**API Response Enhancement:**
The `GET /api/v1/bookings/` endpoint now includes a `guide_portfolio` field in each booking response containing:

| Field | Description |
|-------|-------------|
| `id` | Guide catalog profile ID |
| `name` | Guide's display name |
| `image` | Profile photo URL |
| `role` | Guide's specialty/role (e.g., "Foodie & Local Expert") |
| `rating` | Average rating (0-5) |
| `reviews` | Number of reviews |
| `bio` | Professional biography |
| `languages` | Languages spoken |
| `verified` | Verification status |
| `lives_in` | Current city |
| `cities` | Cities of expertise |
| `gallery` | Photo gallery URLs |
| `years_experience` | Years of guiding experience |
| `expertise_areas` | Areas of expertise (tour, trekking, specialized) |
| `listings_count` | Number of active experience listings |

**Example Response:**
```json
{
  "id": 1,
  "experience_id": 6,
  "experience_title": "Pokhara Lakeside Sunrise Walk",
  "city": "Pokhara",
  "date": "2026-11-15T10:00:00",
  "guests": 2,
  "price": 42.0,
  "status": "upcoming",
  "guide_user_id": 13,
  "guide_portfolio": {
    "id": 1,
    "name": "Apicha",
    "image": "https://images.unsplash.com/...",
    "role": "Foodie & Local Expert",
    "rating": 4.98,
    "reviews": 124,
    "bio": "Born and raised in Kathmandu...",
    "languages": ["English", "Nepali", "Hindi"],
    "verified": true,
    "lives_in": "Kathmandu",
    "cities": ["Kathmandu"],
    "gallery": ["https://images.unsplash.com/..."],
    "years_experience": "5+",
    "expertise_areas": ["tour", "specialized"],
    "listings_count": 2
  }
}
```

#### Shopping cart isolation

The shopping cart mirrors bookings from the client-side booking store. To prevent a
guide from seeing another guide's bookings (or a traveler's bookings from a previous
session) in their cart:

- The cart only mirrors bookings when a **traveler** is logged in. Guides manage
  their bookings on `/guide/bookings`, not in the cart.
- Logging out clears the client-side booking store, so bookings from one session
  never leak into the next user's cart on the same browser.

If the selected guide has no backend account, the booking falls back to the default bookable guide account (`guide@guides-nepal.com`).

#### Step-by-step: how a guide lists an experience (with capacity)

1. **Sign in** as the guide (`guide@guides-nepal.com` / `Guide@2024`) on
   `http://localhost:5175` → you land on `/guide/dashboard`.
2. **Onboarding (first run):** at `/guide/onboarding` pick expertise areas
   (trekking routes, travel tours, specialized activities), cities and
   languages, then profile + **default max guests (1–100)** → *Complete
   onboarding*.
3. **New listing:** dashboard → *New listing* (`/guide/listings/new`).
   - **Step 1 – type:** trekking route, travel tour, or specialized activity.
   - **Step 2 – name & place:** title, city, optional finer area (e.g. Annapurna Circuit).
   - **Steps 3–4 – details & capacity:** description, itinerary, meeting point,
     duration, difficulty, price, and **maximum guests (1–100)**.
   - **Step 5 – review & publish** (plus capacity rules on the final screen).
4. **Manage capacity later:** `/guide/listings` → enter a new value next to any
   listing → *Save capacity*. Raising is instant; lowering **below already-booked
   guests is rejected with `422`**. Server-side `booked_delta` adjusts the
   occupied count when travelers join or cancel (bounds 0…`max_guests`).
5. **Post real-time updates:** dashboard → *Post a live update* → choose type
   (`availability`, `capacity`, `booking`, `schedule`, `announcement`) and
   message → *Post update*. It appears in the feed immediately.

### Dashboard Routes by Role

All dashboard routes are served under `/dashboard` (for example the admin overview is at
`/dashboard/admin`). The paths below omit that prefix for readability. Every console is
wrapped in `<RequireAuth>` + `<RequireRole>`, so a role mismatch redirects to
`/dashboard/login` — and the API independently returns `403`.

There are exactly five consoles: admin, content-manager, regional-head, customer-support
and host. `guide` and `traveler` accounts have no console and are refused at sign-in.

#### Public (All Users)
- `/` - Home page
- `/explore` - Explore experiences
- `/search` - Search
- `/city/:cityId` - City pages (Kathmandu, Pokhara, Lalitpur, Bhaktapur, Bharatpur)
- `/guidesprofile/:slug` - Local guide profiles
- `/contact` - Contact page
- `/faq` - FAQ

#### Admin (`admin` role)
- `/admin` - Admin overview
- `/admin/platform` - Platform-wide overview
- `/admin/hosts` - Manage hosts
- `/admin/guides` - Manage guides
- `/admin/host-applications` - Review all host applications
- `/admin/support-tickets` - View all support tickets
- `/admin/hierarchy` - Role hierarchy
- `/admin/intelligence` - Platform intelligence
- `/admin/analytics` - Analytics dashboard
- `/admin/revenue` - Revenue reports
- `/admin/settings` - System settings
- `/admin/content` - Content management

#### Regional Head (`regional-head` role)
- `/regional-head` - Regional overview
- `/regional-head/applications` - Host applications for their region
- `/regional-head/region` - Regional information

#### Customer Support (`customer-support` role)
- `/customer-support` - Support overview
- `/customer-support/tickets` - Support tickets
- `/customer-support/faq` - FAQ management

#### Content Manager (`content-manager` role)
- `/content-manager` - Content overview
- `/content-manager/pages` - Manage pages
- `/content-manager/blog` - Blog management
- `/content-manager/guides-content` - Guides content
- `/content-manager/media` - Media library
- `/content-manager/seo` - SEO settings

#### Host (`host` role) — Host Frontend (`http://localhost:5175`)

- `/host/dashboard` - Host home: quick links to experiences, bookings, earnings, settings
- `/host/experiences` - Create, edit, and delete your experiences
- `/host/bookings` - Review, accept, reject, and complete traveler bookings
- `/host/earnings` - View total, pending, and monthly earnings
- `/host/settings` - Update profile, region, password, and 2FA
  - **Profile**: Update first name, last name, email, phone, and region
  - **Notifications**: Configure email and push notification preferences
  - **Payout settings**: Configure bank transfer, Wise, or PayPal payout details
  - **Security**: Change account password


### Role Assignment During Registration

Self-registration is allow-listed to `SELF_REGISTERABLE_ROLES` in `backend/app/core/roles.py`,
which is enforced server-side by a validator on the `UserCreate` schema:

- `traveler` - Public-site account (default)
- `host` - Tour host

Any other role — including `guide`, `admin`, `content-manager`, `regional-head` and
`customer-support` — is rejected with `422` by `POST /api/v1/auth/register`, because the
request body is client-controlled. Elevated roles are granted by an admin via
`PATCH /api/v1/admin/users/{id}` (which validates against `ADMIN_ASSIGNABLE_ROLES` and
refuses to mass-assign `hashed_password`), or by `backend/seed_credentials.py`.

After registration, hosts must be approved by an admin or regional head before they can log in.
Approval mints the `users` login row (`role=host`, `is_active=true`) and sets the linked
`HostApplication` to `approved`. Until approved, `POST /api/v1/auth/login` returns `403`
with "Your host account is not active yet..." — wrong password and not-yet-approved both
return the same generic refusal so account state is never leaked.

The pre-seeded host account (`host@guides-nepal.com`) is seeded with an approved
`HostApplication` by `seed_credentials.py`, so it can log in immediately.

## Key features

- Centralized search index with word-by-word filtering across all experiences, guides, cities, categories
- Enhanced Header search modal with rich suggestion cards (images, ratings, prices, categories)
- Floating Maila Dai AI chat widget (bottom-left): resizable, minimizable, streaming responses
- Floating Customer Support widget (bottom-right): ticket submission
- Experience browsing with consistent booking UI
- JWT + OAuth authentication (Google, Facebook)
- Booking management and host workflows
- User profiles with avatar/photo uploads and bookmarks
- AI chat assistant (Maila Dai) — streaming chat with local LLM (Ollama) or OpenAI fallback, Kathmandu-aware (weather, time, food, culture, adventure)
- Advanced search & discovery — filter by city, category, price range, sort by popularity/rating/price
- Host application wizard — 5-step multi-page form with document upload, auto-save to localStorage, business/individual/agency host types
- Host Center — resource hub for hosts (getting started, pricing, community, safety, support)
- Become a Host page — landing page with Guides Nepal Originals (ready-made experience templates)
- Guide workflow — guide bookings dashboard, become-a-guide application
- 5 Nepal cities — Kathmandu, Pokhara, Lalitpur, Bhaktapur, Bharatpur with dedicated experience pages
- Specialized experience categories — Cultural, Food Tours, Cooking Classes, Outdoor Activities, Wellness
- Role-based admin dashboard with 5 consoles (Admin, Content Manager, Regional Head, Customer Support, Host)
- Mobile-first responsive UI using Tailwind CSS

---

## Tech stack

- Frontend: React 18, TypeScript, Vite, Tailwind CSS
- Backend: Python, FastAPI, SQLAlchemy, Alembic
- Database: SQLite (development) / PostgreSQL (production)
- AI: Ollama (local) or OpenAI
- Deployment: Vercel (frontend), Render (backend)

---

## Quick start (local development)

Prerequisites:
- Node.js 18+ and npm 8+
- Python 3.9+
- SQLite 3+ (for development) or PostgreSQL 12+

### Starting All Services

The project includes launchers per OS (plus `npm run dev`, which works everywhere):

```bash
# Windows
.\start-all.bat
```

```bash
# macOS / Linux
./start-all.sh
```

```bash
# Or start individual services (Windows):
.\start-frontend.bat    # Frontend on port 5175
.\start-backend.bat     # Backend on port 8000
.\start-dashboard.bat   # Dashboard on port 5176
```

### Manual Startup

**Frontend:**
```bash
cd frontend
npm run dev -- --port 5175 --host
```

**Backend:**
```bash
cd backend
# Activate the venv (pick the line for your OS):
#   Windows (PowerShell):  .\.venv\Scripts\Activate.ps1
#   Windows (cmd):         .venv\Scripts\activate.bat
#   macOS / Linux (bash):  source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

**Dashboard:**
```bash
cd dashboard
npm run dev -- --port 5176 --host
```

### Access Points
- Frontend: http://localhost:5175
- Dashboard: http://localhost:5176
- Backend API: http://localhost:8000
- API Documentation: http://localhost:8000/api/v1/docs

### Default Credentials

After running `seed_credentials.py` you can sign in to any console with these
pre-seeded accounts:

**Dashboard Console Login (seed via `backend/seed_credentials.py`):**

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@guides-nepal.com` | `Admin@12345` |
| Content Manager | `content@guides-nepal.com` | `Content@2024` |
| Operational Manager | `operations@guides-nepal.com` | `Operations@2024` |
| Regional Head | `regional@guides-nepal.com` | `Regional@2024` |
| Customer Support | `support@guides-nepal.com` | `Support@2024` |
| Host | `host@guides-nepal.com` | `Host@2024` |
| Guide (no dashboard console) | `test@guides-nepal.com` | `Test@2024` |

**Regional Heads — one per province (seed via `backend/seed_regional_managers.py`):**

| Email | Region | Password |
|-------|--------|----------|
| `regional-1@guides-nepal.com` | Koshi Province | `RegionalManager123!` |
| `regional-2@guides-nepal.com` | Madhesh Province | `RegionalManager123!` |
| `regional-3@guides-nepal.com` | Bagmati Province | `RegionalManager123!` |
| `regional-4@guides-nepal.com` | Gandaki Province | `RegionalManager123!` |
| `regional-5@guides-nepal.com` | Lumbini Province | `RegionalManager123!` |
| `regional-6@guides-nepal.com` | Karnali Province | `RegionalManager123!` |
| `regional-7@guides-nepal.com` | Sudurpashchim Province | `RegionalManager123!` |

**Public Frontend Login (seed via `backend/seed_traveler_guide.py`):**

| Role | Email | Password |
|------|-------|----------|
| Traveller | `traveler@guides-nepal.com` | `Traveler@2024` |
| Traveller | `traveler2@guides-nepal.com` | `Traveler2@2024` |
| Traveller | `traveler3@guides-nepal.com` | `Traveler3@2024` |
| Traveller | `traveler4@guides-nepal.com` | `Traveler4@2024` |
| Guide | `anita@guides-nepal.com` | (see `data/guide_accounts.json`) |

Create/reset traveler and guide accounts with `cd backend` + `python seed_traveler_guide.py`.
Sign in at `http://localhost:5175` (Login modal → Traveller/Guide tab) or via
`POST /api/v1/auth/login` — see [Traveller & Guide Test Credentials](#traveller--guide-test-credentials-public-frontend).

See [Pre-configured Seed Users](#pre-configured-seed-users) for the full table. The
dashboard login screen has a role dropdown that pre-fills the six console accounts; the
seeded guide accounts are intentionally absent from that dropdown because guides have no
dashboard console.

---

## Environment variables

### Frontend (.env.local)

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_API_URL=http://localhost:8000/api/v1
```

### Backend (backend/.env)

```bash
# Environment
ENV=development
LOG_LEVEL=INFO

# Database
DATABASE_URL=sqlite:///./guides_nepal.db
# For production: DATABASE_URL=postgresql://user:password@localhost:5432/guides_nepal

# Server / CORS
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
BACKEND_CORS_ORIGINS=http://localhost:5175,http://localhost:5176

# Security
SECRET_KEY=your-secret-key-change-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
UPLOADS_DIR=./uploads

# Dev seeding (ignored unless ENV=development)
DEV_ALLOW_SEED=true
DEV_SEED_ADMIN_EMAIL=admin@guides-nepal.com
DEV_SEED_ADMIN_PASSWORD=Admin@12345

# OAuth (optional — endpoints return 500 until set)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:8000/api/v1/auth/oauth/google/callback
FACEBOOK_CLIENT_ID=
FACEBOOK_CLIENT_SECRET=
FACEBOOK_REDIRECT_URI=http://localhost:8000/api/v1/auth/oauth/facebook/callback
FRONTEND_OAUTH_REDIRECT=http://localhost:5175

# AI (optional)
AI_PROVIDER=auto
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2:latest
OPENAI_API_KEY=

# Supabase (for password reset)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
RESET_PASSWORD_REDIRECT_URL=http://localhost:5175/reset-password
```

> The OAuth and Supabase blocks are optional in development. Without OAuth credentials
> `GET /api/v1/auth/oauth/{google,facebook}/start` deliberately returns `500`; without
> Supabase, password reset by email is unavailable (local passwords still work).

Never commit secrets or .env files to the repository.

---

## Project layout

```
Guides Nepal/
├── frontend/              # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── components/    # Reusable UI components
│   │   ├── pages/         # Page components
│   │   │   ├── auth/          # Auth pages (login, reset password, OAuth callback)
│   │   │   ├── host/          # Host pages (BecomeHost, HostApplicationWizard)
│   │   │   ├── user/          # User pages (Profile, Favorites, Chat, Bookings, Settings)
│   │   │   ├── guide/         # Guide pages (GuideBookings, BecomeGuide)
│   │   │   ├── kathmandu/     # Kathmandu city & experiences
│   │   │   ├── pokhara/       # Pokhara city & experiences
│   │   │   ├── lalitpur/      # Lalitpur city & experiences
│   │   │   ├── bhaktapur/     # Bhaktapur city & experiences
│   │   │   ├── bharatpur/     # Bharatpur city & experiences
│   │   │   ├── cooking/       # Cooking experiences
│   │   │   ├── food/          # Food tours
│   │   │   └── ...            # Search, Explore, Experiences, Blog, etc.
│   │   ├── contexts/      # React contexts (Currency, Cart)
│   │   ├── services/      # API services
│   │   ├── hooks/         # Custom hooks
│   │   ├── utils/         # Utility functions (canonicalExperience, analytics)
│   │   ├── config/        # Config (api.ts)
│   │   ├── data/          # Static data files
│   │   └── styles/        # CSS styles
│   └── ...
├── dashboard/             # Admin dashboard (React + Vite)
│   ├── src/
│   │   ├── admin/         # Admin pages
│   │   ├── regionalhead/  # Regional head pages
│   │   ├── support/       # Support pages
│   │   ├── host/          # Host pages
│   │   ├── writer/        # Content writer pages
│   │   ├── auth/          # Authentication
│   │   ├── layouts/       # Layout components
│   │   ├── guards/        # Auth guards
│   │   └── ...
│   └── ...
├── backend/               # FastAPI backend
│   ├── app/
│   │   ├── api/v1/        # API endpoints (auth, admin, content, host, guide, ai, bookings, profile, operations, host-applications)
│   │   ├── models/        # SQLAlchemy models
│   │   ├── core/          # Config, database, security, roles (RBAC), dependencies
│   │   ├── schemas/       # Pydantic request/response models
│   │   ├── services/      # Business logic
│   │   └── ...
│   ├── tests/             # pytest suite (test_roles.py, test_rbac.py, ...)
│   ├── migrations/        # Alembic migrations
│   ├── seed_credentials.py  # Idempotent dev seed: one account per dashboard role
│   ├── seed_traveler_guide.py  # Idempotent seed for traveler + guide test accounts
│   ├── seed_host_dashboard.py  # Host dashboard seed data
│   └── ...
├── scripts/               # Utility scripts
├── docs/                  # Documentation
├── documents/             # PRD and technical architecture
├── start-all.bat          # Start all services (Windows)
├── start-frontend.bat     # Start frontend only
├── start-backend.bat      # Start backend only
├── start-dashboard.bat    # Start dashboard only
├── start-services.ps1     # Start services (PowerShell)
├── docker-compose.yml     # Local Docker stack
└── README.md              # This file
```

---

## Development notes

- Frontend: TypeScript strict mode, ESLint and Prettier configured
- Backend: Use Black, Ruff, and Mypy for formatting and type checks
- Run `npm test` for the full suite (frontend + backend + dashboard)
- Type checks: `npm run typecheck` · Lint: `npm run lint` · Format: `npm run format`

### Tests

| Command | Scope |
|---------|-------|
| `npm test` | Everything: frontend, backend, dashboard |
| `npm run test:frontend` | Public site (Vitest) |
| `npm run test:backend` | Backend (pytest, with coverage) |
| `npm run test:dashboard` | Dashboard (Vitest) |
| `npm run test:e2e` | Playwright end-to-end specs |

RBAC coverage lives in two backend suites worth knowing about:

- `backend/tests/test_roles.py` — the role hierarchy, `has_access()` guards, and the
  self-registerable / admin-assignable allow-lists.
- `backend/tests/test_rbac.py` — end-to-end checks that a public signup cannot mint a
  privileged role, and that `GET /api/v1/guide/me` is reachable by `guide` and `admin`
  only (the dashboard does not consume this endpoint).

### Key Frontend Features

- **Centralized Search Index** — `frontend/src/utils/searchIndex.ts`: unified index across 5 cities' experiences, guides, cities, categories; word-by-word filtering with smart scoring
- **Enhanced Search Modal** — `frontend/src/components/common/Header.tsx`: rich suggestion cards (experiences with images/ratings/prices, cities, categories, guides), scrollable results
- **Maila Dai Widget** — `frontend/src/components/common/MailaDaiWidget.tsx`: floating bottom-left chat, resizable (300-600px), minimizable, streaming AI via `/api/v1/ai/chat/stream`
- **Support Widget** — `frontend/src/components/common/SupportWidget.tsx`: floating bottom-right ticket submission
- **AI Chat (Maila Dai)** — `frontend/src/pages/MailaDaiChatPage.tsx` with streaming via `POST /api/v1/ai/chat/stream`, fallback to non-streaming `/api/v1/ai/chat`
- **Advanced Search** — `frontend/src/pages/SearchPage.tsx` with city/category/price filters, sort options, URL-synced query params
- **Host Application Wizard** — `frontend/src/pages/host/HostApplicationWizard.tsx`: 5-step form, auto-save to `localStorage`, file uploads (PDF/JPG/PNG, max 10MB), validation per step
- **Host Center** — `frontend/src/pages/HostCenterPage.tsx`: resource hub with 6 guide categories
- **Become a Host** — `frontend/src/pages/host/BecomeHostPage.tsx`: landing page with Originals templates, testimonials, FAQ accordion
- **User Dashboard** — `frontend/src/pages/user/*`: Profile, Favorites, Chat, Bookings, Account Settings
- **Guide Pages** — `frontend/src/pages/guide/*`: Guide Bookings, Become Guide

### AI Chat Providers
- **Ollama** (recommended for local, privacy-friendly usage)
  - Install and run: `brew install ollama && ollama serve && ollama pull llama3.2`
  - Model configured via `OLLAMA_MODEL` (default: `llama3.2:latest`)
- **OpenAI**: set `OPENAI_API_KEY` to enable
- **AI Provider**: set `AI_PROVIDER=auto` (default), `ollama`, or `openai`
- **Maila Dai** — the platform's AI assistant with Kathmandu-specific knowledge:
  - Live weather (via Open-Meteo)
  - Local time (UTC+5:45)
  - Food recommendations (Newari cuisine, momos, thukpa)
  - Culture & heritage walk suggestions
  - Adventure ideas (hikes, paragliding, viewpoints)
  - Streaming responses via `/api/v1/ai/chat/stream`

### API Endpoints
- Base: `/api/v1`
- Auth: `/api/v1/auth/*`
- Bookings: `/api/v1/bookings/*`
- Profile: `/api/v1/profile/*`
- AI: `/api/v1/ai/chat` (non-streaming) and `/api/v1/ai/chat/stream` (streaming)
- Admin: `/api/v1/admin/*`
- Content: `/api/v1/content/*`
- Operations: `/api/v1/operations/*`
- Host: `/api/v1/host/*`
- Guide: `/api/v1/guide/*`
- Host Applications: `/api/v1/host-applications/*`

---

## Database Schema (Users Table)

The users table includes the following fields:

| Field | Type | Description |
|-------|------|-------------|
| id | Integer | Primary key |
| email | String | Unique, indexed, required |
| firstName | String | Optional |
| lastName | String | Optional |
| hashed_password | String | Required, stored as hash |
| phone | String | Optional |
| role | String | Default: "traveler" - see [User Roles](#user-roles--permissions). Validated server-side against an allow-list; unknown values are rejected. |
| region | String | For regional heads (e.g., "Kathmandu Valley") |
| bio | String | User biography |
| avatar_url | String | Profile image URL |
| is_active | Boolean | Default: true |
| created_at | DateTime | Auto-generated |
| updated_at | DateTime | Auto-updated |

---

## Deployment

Full instructions live in [DEPLOYMENT.md](./DEPLOYMENT.md).

- **Frontend**: Vercel — root directory `frontend`, build command `npm run build`, output `dist`.
- **Dashboard**: Vercel (separate project) — root directory `dashboard`.
- **Backend**: Render blueprint (`render.yaml`, Dockerfile at `backend/Dockerfile`), health check `/health`.
- **Database**: Supabase PostgreSQL via `DATABASE_URL`.
- **Docker**: `docker-compose up -d` starts db + backend + frontend + dashboard locally.

---

## Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit changes with conventional commits
4. Push and open a Pull Request

Code quality: run `npm run typecheck` and `npm run lint`. Backend checks: `cd backend && ./scripts/run_checks.sh`.

---

## Security

The complete security guide and pre-deployment checklist live in [SECURITY.md](./SECURITY.md).

- Do not commit secrets or .env files
- Password hashing (bcrypt) for all user passwords
- JWT tokens with configurable expiration (default: 30 min access, 7 days refresh)
- Role allow-lists enforced server-side: self-registration is clamped to
  `traveler`/`host`, and admin role changes are validated (no mass assignment of
  `hashed_password`)
- Role checks live in the API layer (`require_role`), not just the dashboard UI
- Production hard-fails: default `SECRET_KEY`, non-HTTPS CORS origins, dev seeding
- Default credentials are for development only — change them in production!

## Documentation Map

- [DEPLOYMENT.md](./DEPLOYMENT.md) — Vercel/Render/Supabase/Docker deployment
- [SECURITY.md](./SECURITY.md) — security implementation and checklist
- [docs/](./docs/) — architecture, folder structure, development setup, API docs
- [dashboard/docs/](./dashboard/docs/) — dashboard roles, routing, permissions, UX
- [backend/docs/](./backend/docs/) — backend guides and API contract
- [documents/](./documents/) — PRD and technical architecture

---

## License

This project is licensed under MIT. See the LICENSE file for details.

---

**Last updated:** 2026-11-01  
**Version:** 1.3.1
