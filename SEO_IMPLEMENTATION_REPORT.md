# Guides Nepal — SEO / AEO / GEO Implementation Report

Date: 2026-12-28
Target: public website in `frontend/` (React 19 + Vite 8 SPA)

---

## 1. Problems discovered

1. Old domain used in `index.html`, `robots.txt`, `sitemap.xml` (`guides-nepal-nine.vercel.app`) versus current `guides-nepal-iota.vercel.app`.
2. Almost no route-level titles/descriptions/canonicals; only 4 CMS hooks existed.
3. No Open Graph/Twitter updates after JS navigation.
4. No JSON-LD structured data.
5. Static sitemap had 9 URLs, included redirects, excluded city/experience/blog pages.
6. `robots.txt` missed several private paths and had no AI crawler policy.
7. FAQ answers were hidden in DOM until clicked.
8. Demo `/experience/seo/:slug` contains non-Nepal demo content and was indexable.
9. Contact form inputs lacked `for`/`id` pairing and required attributes.
10. Hero collage images were lazy-loaded above the fold with generic alt text.
11. Main JS bundle is ~4.48 MB raw (~1 MB gzip).
12. Several unverified business claims exist in content (flagged in `SEO_AUDIT.md`).

---

## 2. Changes implemented

### Technical SEO foundation
- **New shared SEO manager**: `src/seo/RouteSeo.tsx` mounted inside the router. On every route change it sets:
  - unique title,
  - meta description,
  - canonical URL (indexable pages only),
  - robots directive (`index, follow, max-image-preview:large` or `noindex`),
  - Open Graph tags (title, description, type, url, image, site_name),
  - Twitter card tags,
  - JSON-LD graph (also cleans up old route schema).
- **Route metadata registry**: `src/seo/routeMeta.ts`
  - Handles home, all static pages, categories, city hubs, city experiences, trek/hike routes, blog posts, guide profiles, aliases, 404 and private routes.
  - Dynamic titles/descriptions for ~50 existing catalog experiences, city pages, trek routes, blog posts and catalog guide profiles using existing real data.
  - Private app areas (`/agency/*`, `/guide/*`, `/host/*`, `/regional/*`, account, auth, search helper, chat, etc.) are `noindex, nofollow`.
  - `/search` is `noindex, follow`.
  - `/experience/seo/*` is `noindex, follow`.
  - `/guides/:id` canonicalises to `/guidesprofile/:slug` when a catalog guide matches.
  - `/agency` canonicalises to `/become-agency`; `/careers` canonicalises to `/jobs`.
- **Site constants**: `src/seo/site.ts` with one configurable origin (`VITE_SITE_URL`, default `https://guides-nepal-iota.vercel.app`), default OG image and logo URLs.

### Sitemap & robots
- **Build-generated sitemap**: Vite plugin in `vite.config.ts` writes `dist/sitemap.xml` from `src/seo/sitemapRoutes.ts` on every production build. Generated 101 canonical public URLs (static pages + blog + 5 city hubs + 5 city listing pages + catalog experience/trek/hike detail URLs). Redirects and private routes excluded.
- Updated `public/sitemap.xml` fallback to the same current domain (full generated version is copied in on build/preview).
- **New `public/robots.txt`**:
  - Allows public site and assets.
  - Disallows dashboard, API, account, booking, chat, auth, regional and authenticated agency/guide/host paths.
  - Explicit allow rules for Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, PerplexityBot, DuckDuckBot.
  - Explicit disallow for training-only crawlers (GPTBot, Google-Extended, CCBot, ClaudeBot, Applebot-Extended) with comments explaining how to change.
  - Correct sitemap URL.
- **New `public/llms.txt`**: accurate overview of brand, services, main pages, destination pages and citation notes. Documented as supplementary, not a ranking guarantee.

### Index HTML / metadata defaults
- Rewrote `frontend/index.html`:
  - Correct title, description, robots, canonical and new-domain OG/Twitter tags.
  - Real OG image from existing local Nepal photo.
  - Preconnect hints for image/API hosts.
  - Static JSON-LD `Organization` + `WebSite` graph with `@id` links and SearchAction (no fabricated address, phone, ratings or reviews).
  - Added `<noscript>` summary text and `<h1>` for non-JS fallback.
- Updated `useSeoMeta` CMS hook so dashboard-managed SEO entries also update OG/Twitter fields, and when no CMS entry exists it no longer overwrites the route-specific title.

### Structured data (JSON-LD)
Per-route graph emitted by `RouteSeo` (plus base graph in `index.html`):
- `Organization`, `WebSite` (base)
- `WebPage` on every page
- `BreadcrumbList` on non-home pages
- `AboutPage`, `ContactPage`, `FAQPage` (FAQ schema uses the same visible Q&A), `Blog`
- `TouristDestination` on city hubs
- `TouristAttraction` on experience/trek/hike detail pages, with `Offer` only when the catalog has a real price
- `BlogPosting` on static blog detail pages using actual title/excerpt/author/date data
- `ProfilePage` + `Person` on known guide profiles using real catalog name/role/languages
- No fake `aggregateRating` or review markup.

### AEO content structure
- `FaqPage.tsx`: answers are now rendered in the DOM using `<details open>` (still collapsible), with question headings (`h3`), so answer engines can read them. FAQ schema matches visible text.
- Route-specific descriptions summarise what each page offers.
- Added breadcrumb structured data and descriptive page headings already present on pages.

### Conversion optimization / accessibility
- `ContactPage.tsx`:
  - Added `htmlFor`/`id` label association for all fields, `name` and `autoComplete` attributes, `required` on name/email/message.
  - Added `role="status" aria-live="polite"` to confirmation text.
  - Added `trackEvent('contact_form_submit', ...)` call (fires only with analytics consent via existing consent-aware helper).

### Image / performance improvements
- `SafeImage.tsx`: adds `decoding="async"` default.
- `HeroSection.tsx`: the two above-the-fold primary hero collage images (desktop first column + mobile first column) now load with `loading="eager"` and `fetchPriority="high"`; alt text describes city/Nepal scenes instead of generic labels.
- Footer now links to `/trek-hiking`, `/food-tours` and `/cultural-tours` for stronger internal linking to core money pages.

---

## 3. Files created

- `frontend/src/seo/site.ts`
- `frontend/src/seo/routeMeta.ts`
- `frontend/src/seo/RouteSeo.tsx`
- `frontend/src/seo/sitemapRoutes.ts`
- `frontend/public/llms.txt`
- `SEO_AUDIT.md`
- `SEO_KEYWORD_MAPPING.md`
- `SEO_CONTENT_ROADMAP.md`
- `SEO_IMPLEMENTATION_REPORT.md`
- `SEO_VALIDATION_CHECKLIST.md`

## 4. Files modified

- `frontend/src/App.tsx` — mounts `RouteSeo`
- `frontend/src/hooks/useCms.ts` — CMS SEO hook syncs OG/Twitter and preserves route title
- `frontend/src/pages/FaqPage.tsx` — visible DOM Q&A + exported FAQ data
- `frontend/src/pages/ContactPage.tsx` — accessible form + conversion tracking
- `frontend/src/components/common/SafeImage.tsx` — async decoding
- `frontend/src/components/home/HeroSection.tsx` — LCP image loading + better alt text
- `frontend/src/components/common/Footer.tsx` — added internal links
- `frontend/index.html` — corrected metadata + base JSON-LD
- `frontend/public/robots.txt` — full crawler rules + correct domain
- `frontend/public/sitemap.xml` — rebuilt current-domain sitemap (full generated version from build)
- `frontend/vite.config.ts` — build-time sitemap generation plugin

---

## 5. Validation summary

- Frontend TypeScript check: passed.
- Production build (`npm run build`): passed.
- Build generated `dist/sitemap.xml` with 101 URLs.
- Static checks performed; details in `SEO_VALIDATION_CHECKLIST.md`.
- Not verified in this environment: live Lighthouse/PageSpeed scores, Google Search Console/Bing indexing, real social share previews, browser-rendered route metadata for every route.

---

## 6. Remaining issues and limits

1. **Client-side rendering limitation**: route-specific metadata is applied by JavaScript. Google and modern AI crawlers generally execute JS, but some crawlers and social unfurlers only read the initial HTML. For full parity, move to SSR/SSG or add a prerendering step at deploy time. This is the single most important remaining technical improvement.
2. **Bundle size**: initial JS ~4.48 MB raw (~1 MB gzip). Route-level lazy loading and removing unused heavy dependencies would improve LCP/INP. Not done here because it touches many route imports and risked breaking navigation.
3. **Unverified content**: About/Destinations stats, FAQ policy percentages, phone/address placeholders need owner confirmation. No schema was added for unverified phone/address/ratings.
4. **No real-time lastmod per page**: sitemap uses build date for all URLs except static data dates; CMS blog updates need rebuild or server generation.
5. **Visual breadcrumb trail**: schema breadcrumbs exist, but no visible breadcrumb component was added to avoid layout changes.

---

## 7. External configuration required

1. Set `VITE_SITE_URL` in deployment environment if the final domain differs from `https://guides-nepal-iota.vercel.app`.
2. Set `VITE_GA_MEASUREMENT_ID` and/or `VITE_GTM_ID` for GA/GTM; confirm consent banner settings.
3. Verify domain in Google Search Console and Bing Webmaster Tools; submit `https://<domain>/sitemap.xml`.
4. Confirm canonical hostname / HTTPS redirect and preferred domain (`www` vs apex) on Vercel.
5. Optionally add custom domain and update `VITE_SITE_URL`, DNS and Vercel domain settings together.
6. Provide verified business details (email, phone, address, social URLs) before expanding Organization/LocalBusiness/TravelAgency schema.

## 8. Recommended next steps

1. Confirm answers to the business-information questions in `SEO_AUDIT.md`.
2. Move to pre-rendering/SSR for route HTML.
3. Reduce JS bundle via lazy routes and dependency audit.
4. Publish Priority 1 content from `SEO_CONTENT_ROADMAP.md` only after factual verification.
5. Re-run Lighthouse on production and fix the largest LCP/CLS findings.
6. Monitor Search Console for coverage and rich-result errors after deployment.
