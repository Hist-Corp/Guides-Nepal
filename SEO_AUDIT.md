# Guides Nepal — SEO / AEO / GEO Audit

Date: 2026-12-28
Scope: `frontend/` (public website). The `dashboard/` app is a private admin/agency console and is intentionally `noindex`.

Target production URL from the brief: `https://guides-nepal-iota.vercel.app/`

---

## 1. Executive summary

The public website is a **React 19 + Vite 8 single-page application** (client-side rendering). It has a strong content base (city catalogs, experiences, guides, blog posts, trek routes), but search foundations were largely missing:

- No per-page title, description, canonical or Open Graph updates on most routes.
- `index.html` used the old domain (`guides-nepal-nine.vercel.app`), not the current one.
- `robots.txt` and `sitemap.xml` referenced the old domain and the sitemap listed redirected/legacy URLs.
- No structured data (JSON-LD) existed.
- No `llms.txt` or explicit AI crawler policy.
- FAQ answers were only rendered in the DOM after clicking, so answer engines could not see them.
- A demo/test experience page (`/experience/seo/:slug`) had English "Amsterdam" content on a Nepal site.
- The main JS bundle is ~4.48 MB raw (~1 MB gzip), which slows mobile loading and can delay rendering of metadata.
- Some public pages contain unverified marketing claims (see "Missing / unverified business information").

What was changed in this pass is listed in `SEO_IMPLEMENTATION_REPORT.md`.

---

## 2. Framework and architecture audit

| Item | Finding |
| --- | --- |
| Framework | React 19.3, TypeScript, Vite 8.4 (not Next.js — no server rendering) |
| Routing | `react-router-dom` v7, `BrowserRouter` in `src/App.tsx` |
| Rendering | Client-side only. `vercel.json` rewrites all paths to `/index.html` |
| Metadata | Only 4 pages used `useSeoMeta` (home, about, contact, special booking). No canonical, OG or JSON-LD updates |
| Sitemap | Static `public/sitemap.xml` with 9 URLs, old domain, included redirects (`/host-application`, `/become-host`, `/become-guide`, `/guide-application`) |
| robots.txt | Static, old domain, no AI crawler rules, missing several private paths |
| Structured data | None |
| Canonical URLs | Only static one in `index.html` pointing to old domain |
| Images | Mostly real Nepal photos (local `/images/hikes/**` and verified Unsplash/Wikimedia). Hero collage had generic alt text and lazy-loaded even on first paint |
| Internal links | Header, footer and cards already link strongly; footer lacked trekking/food/cultural links |
| Forms | Contact form works via `/contact` backend request; labels were not associated with inputs |
| Analytics | GA4/GTM loaded only after cookies analytics consent (`src/components/common/Analytics.tsx`); `trackEvent` helper exists |
| Accessibility | Skip link exists, H1s exist on inspected pages, but contact form labels were missing `htmlFor`/`id` |
| Broken/legacy routes | Client-side `<Navigate>` redirects for old host URLs; `/experience/seo/:slug` contains demo content |

---

## 3. Public route inventory and page audit

Legend — **Title before**: "dynamic/none" = no route-level title (only static index.html title or CMS hook). All routes are now handled by `src/seo/routeMeta.ts` unless noted.

### 3.1 Core public pages

| URL | Purpose / intent | Main issue found | Fix applied |
| --- | --- | --- | --- |
| `/` | Home; brand + discover experiences | No description meta, no canonical to new domain, no schema, old OG tags | Unique title/desc, canonical, OG/Twitter, Organization + WebSite JSON-LD in `index.html`, WebPage schema |
| `/explore` | Browse all experiences | No route metadata | Metadata + breadcrumbs schema |
| `/destinations` | City discovery | No metadata; hardcoded guide/experience counts and ratings are unverified | Metadata applied; unverified stats flagged below |
| `/search` | Internal search results | Potentially thin/duplicate | `noindex, follow` + title/description |
| `/listings` | Guide listed experiences | No metadata | Metadata |
| `/blog` | Content hub | No metadata | Metadata + Blog schema type |
| `/blog/:slug` | Blog posts (7 static slugs + CMS posts) | No article metadata/schema | Dynamic title/desc/OG + `BlogPosting` schema from real post data |
| `/about` | Trust / brand story | Only CMS title hook; unverified "500+ guides / 1000+ experiences / 50k+ travellers / founded 2020" claims | Metadata + `AboutPage`; claims flagged for confirmation |
| `/contact` | Leads / support | Only CMS title hook; missing form label associations | Metadata + `ContactPage`; form labels/required/status tracking added |
| `/faq` | Answer support | Answers hidden from DOM until click | Answers now in `<details open>` (visible in DOM) + `FAQPage` schema matching visible Q&A |
| `/how-it-works`, `/help`, `/sustainability`, `/press`, `/jobs`, `/community`, `/hosting`, `/agency-center`, `/gift-cards`, `/special-booking-request`, `/impact-report-2024`, `/terms`, `/privacy`, `/consent` | Trust / info / conversion pages | No route metadata | Unique metadata + breadcrumbs schema |
| `/become-agency`, `/agency-application`, `/guide-registration` | Supply-side acquisition | No metadata; old sitemap URLs redirected | Metadata; new canonical URLs in sitemap |

### 3.2 Category and activity pages

`/most-popular`, `/most-delicious`, `/real-good-travel`, `/food-tours`, `/cultural-tours`, `/outdoor-activities`, `/trek-hiking`, `/night-tour`, `/bike-tour`, `/cooking-classes`, `/cooking-classes/experiences`

- All lacked route-level metadata and schema. Now have unique titles, descriptions and breadcrumbs.

### 3.3 City and experience pages

| Pattern | Pages | Issue before | Fix |
| --- | --- | --- | --- |
| `/city/:city` | kathmandu, pokhara, lalitpur, bhaktapur, bharatpur | No metadata; no destination schema | Dynamic metadata + `TouristDestination` schema |
| `/city/:city/experiences` | 5 city listings | No metadata | Dynamic metadata + breadcrumbs |
| `/city/:city/experience/:slug` | ~50 catalog experiences | No metadata/schema; duplicate legacy route `/experience/:id` | Dynamic title/description/OG from real catalog data + `TouristAttraction` schema + `Offer` only when a real price exists |
| `/trek/:slug`, `/hike/:slug` | Trek/hike routes | No metadata/schema | Dynamic metadata from route data + `TouristAttraction` schema |
| `/experience/seo/:slug` | Demo SEO experience (includes "Amsterdam" content) | Unrelated/demo content can be indexed | Kept working, marked `noindex, follow` and disallowed in robots.txt |
| `/experience/:id` | Legacy experience resolver | Client redirects to canonical for known items | Falls back to metadata; redirects preserve canonical target |

### 3.4 Guide profile pages

| Pattern | Issue before | Fix |
| --- | --- | --- |
| `/guidesprofile/:slug` | No metadata/schema | Dynamic title/desc/OG, `ProfilePage` + `Person` from existing catalog data; no fabricated ratings in schema |
| `/guidesprofile/:slug/gallery` | No metadata | Dynamic metadata |
| `/guides/:id` | Numeric duplicate URL | Canonical points to `/guidesprofile/:slug` when the guide exists in the catalog |
| `/local/:id`, `/local/:id/gallery` | Legacy redirects | Client redirect retained |

### 3.5 Private / app routes (must not be indexed)

`/agency/dashboard`, `/agency/experiences`, `/agency/guides`, `/agency/bookings`, `/agency/earnings`, `/agency/settings`, `/agency/availability`, `/guide/dashboard`, `/guide/listings`, `/guide/proposals`, `/guide/bookings`, `/guide/availability`, `/guide/change-requests`, `/regional/*`, `/account`, `/profile`, `/bookings`, `/favorites`, `/chat`, `/messages`, `/maila-dai`, `/auth/callback`, `/reset-password`, `/host/*`

- Before: only partially blocked in `robots.txt`; no `noindex` meta.
- After: blocked in `robots.txt` and given `noindex, nofollow` by `RouteSeo` (no canonical emitted).

---

## 4. Issues by priority

### Critical
1. Production domain mismatch (`guides-nepal-nine.vercel.app` vs brief's `guides-nepal-iota.vercel.app`) in `index.html`, `robots.txt`, `sitemap.xml`.
2. No unique route-level metadata, canonical or OG tags on almost all pages.
3. No structured data anywhere.
4. Sitemap omitted almost all public pages and included redirected URLs.
5. FAQ answers not present in rendered HTML until interaction.
6. Client-only rendering: non-JS social crawlers and some bots only see the static HTML shell until JS runs. (Partially mitigated with rich static defaults in `index.html`.)

### High
1. Demo `/experience/seo/*` page with Amsterdam content could be indexed.
2. Private routes only partially blocked.
3. No AI answer-engine policy or `llms.txt`.
4. Contact form inputs lacked programmatic labels.
5. Large JS bundle (~1 MB gzip) hurts LCP/INP on mobile.
6. Unverified business claims on About/Destinations (see questions below).

### Medium
1. Footer lacked links to key money pages (trekking, food tours, cultural tours).
2. Hero images were lazy-loaded even above the fold and had generic alt text.
3. No GA `contact_form_submit` event.
4. No visual breadcrumb trail (schema breadcrumbs exist).

### Low
1. Static blog post dates are hardcoded in data; CMS updates are not reflected in sitemap lastmod.
2. No image width/height on all remote images (CLS risk elsewhere).
3. No server-side rendering / prerender step (requires hosting/runtime decision).

---

## 5. Missing or unverified business information (needs owner confirmation)

These were found in the codebase and were **not invented by this work**. Confirm or correct them before relying on them in search/AI results:

1. **Canonical domain**: brief says `guides-nepal-iota.vercel.app`; code and old config use `guides-nepal-nine.vercel.app`. A custom domain is recommended.
2. **Support email**: contact page shows `support@guides-nepal.com`. Is it live and monitored?
3. **Phone number**: contact page shows `+977-1-1234567` — looks like a placeholder. Do not publish it in structured data until confirmed.
4. **Office address**: contact page shows `Thamel, Kathmandu, Nepal`. Is this a real registered/operating address? No `LocalBusiness`/`PostalAddress` schema was added because this is unconfirmed.
5. **About page stats**: "500+ Guides", "1000+ Experiences", "50k+ Travelers", "Founded in 2020" — are these accurate? If not, replace them.
6. **Destinations page stats**: guide/experience counts and ratings (4.9, 4.8, etc.) appear to be static mock values. Do not add `aggregateRating` schema unless real review data exists.
7. **FAQ claims**: guide earnings "80–90%", "basic insurance provided", "48-hour payout" — confirm they match actual policy.
8. **Social profiles**: official Facebook/Instagram/X/LinkedIn URLs for `sameAs` in Organization schema.
9. **Google Business Profile**: confirm eligibility and verification status.
10. **Analytics IDs**: `VITE_GA_MEASUREMENT_ID` / `VITE_GTM_ID` must be set in the deployment environment.

---

## 6. Recommended implementation plan (completed vs pending)

Completed in this pass:
- Shared SEO manager + route metadata registry + canonical/robots/OG/Twitter.
- JSON-LD: Organization, WebSite, WebPage, About/Contact/FAQ Page, BreadcrumbList, TouristDestination, TouristAttraction, BlogPosting, ProfilePage/Person.
- Build-time sitemap generation from route registry (101 URLs) + corrected robots.txt + llms.txt.
- FAQ answers in DOM; contact form accessibility + conversion event tracking.
- Hero LCP loading and alt text; footer internal links.

Pending / external:
- Move to SSR/SSG or add prerendering if the business wants route metadata in the raw HTML for all crawlers (biggest remaining technical limit).
- Reduce main JS bundle (route-level code splitting / lazy loading pages).
- Confirm business info above, then add real `sameAs`, address/phone and `LocalBusiness`/`TravelAgency` schema if eligible.
- Verify domain in Google Search Console and Bing Webmaster Tools; submit sitemap.
- Run Lighthouse/PageSpeed against production.
