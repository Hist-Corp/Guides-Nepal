# Guides Nepal — SEO Validation Checklist

Date: 2026-12-28
Environment: local Windows machine, Vite production build + `vite preview` on `127.0.0.1`.

Results reflect what was actually run in this environment. External tools were not available.

## 1. Build and type checks

| Check | Command | Result |
| --- | --- | --- |
| TypeScript check | `npm run check` (`tsc -b --noEmit`) | PASS (exit 0) |
| Production build | `npm run build` (`tsc -b && vite build`) | PASS (exit 0) |
| Build output | `dist/index.html`, `dist/assets/*`, `dist/robots.txt`, `dist/llms.txt`, `dist/sitemap.xml` present | PASS |
| Chunk size warning | Bundle 4.48 MB raw / 1.01 MB gzip; build warned chunk > 3000 kB | WARN — documented, not fixed |

Build notes (non-blocking): Vite warns about extension-less imports in `vite.config.ts` with the future native config loader, `vite-tsconfig-paths` plugin is redundant in future Vite, and `vitest.config.ts` uses `__dirname`. None affect the current build.

## 2. Static file serving (production preview)

Started `npm run preview -- --host 127.0.0.1 --port 4176` and requested:

| URL | HTTP status | Notes |
| --- | --- | --- |
| `/` | 200 | Title, canonical, `og:title` present in HTML |
| `/robots.txt` | 200 | Served from `dist/robots.txt` |
| `/sitemap.xml` | 200 | 101 `<loc>` entries |
| `/llms.txt` | 200 | Served from `dist/llms.txt` |
| `/about` | 200 | SPA fallback served `index.html` |

## 3. Sitemap validation

Parsed `dist/sitemap.xml` with Python XML parser:

- Valid XML: PASS
- URL count: 101
- Unique URLs: 101
- All URLs use `https://guides-nepal-iota.vercel.app/`: PASS
- No private/noindex/demo URLs (`/agency/dashboard`, `/guide/dashboard`, `/experience/seo/`, `/search`): PASS (0 found)
- Includes static pages, 7 blog posts, 5 city hubs, 5 city experience listings, catalog experiences, treks and hikes.
- `lastmod` uses build date except hardcoded blog dates where present.

## 4. robots.txt validation

Checked served content and policy:

- Correct sitemap URL present: PASS
- Private paths disallowed (`/agency/`, `/guide/`, `/host/`, `/account`, `/bookings`, `/chat`, `/auth/`, `/experience/seo/`, `/regional/` etc.): PASS
- Does not block CSS, JS, images or `/_assets` (Vite files live under `/assets`): PASS
- AI search crawlers explicitly allowed (OAI-SearchBot, ChatGPT-User, PerplexityBot, Googlebot, Bingbot, DuckDuckBot): PASS
- Training-only crawlers disallowed with comments (GPTBot, Google-Extended, CCBot, ClaudeBot, Applebot-Extended): PASS

## 5. index.html metadata and JSON-LD

- Single title, description, canonical, robots, OG and Twitter tags present in built HTML: PASS
- Canonical and OG URLs use current domain: PASS
- Local Organization + WebSite JSON-LD parsed as valid JSON: PASS (types `Organization`, `WebSite`)
- No fake address, phone, rating or review values in JSON-LD: PASS

## 6. Per-route metadata verification

Ran a temporary Vitest check against `getSeoMeta()` for every route returned by `getSitemapRoutes()`:

- 101/101 sitemap routes have a title (≤75 chars): PASS
- 101/101 have a unique title: PASS
- 101/101 have a description (50–185 chars): PASS
- 101/101 have a unique description: PASS
- 101/101 canonical path equals the sitemap path: PASS
- 101/101 allow indexing (`index, follow...`): PASS
- All schema arrays serialize to JSON: PASS
- Private/demo/search/nonexistent routes return `noindex`: PASS (`/agency/dashboard`, `/guide/dashboard`, `/account`, `/search`, `/experience/seo/amsterdam`, unknown path)
- Temporary test file removed after verification.

## 7. Structured data coverage (implemented)

- `Organization`, `WebSite` — global
- `WebPage` — all routes
- `BreadcrumbList` — non-home routes
- `AboutPage`, `ContactPage`, `FAQPage` (matches visible Q&A), `Blog`
- `TouristDestination` — city hubs
- `TouristAttraction` (+ `Offer` only when real price exists) — experiences/treks/hikes
- `BlogPosting` — static blog posts
- `ProfilePage` + `Person` — known guide profiles

Validated structurally via JSON serialization and index.html parse. Did not run Google Rich Results Test (requires deployed public URL/external access).

## 8. Conversion / accessibility changes

Checked by code review and typecheck (not browser-interaction tested):

- Contact form labels now use `htmlFor`/`id`, fields have `name`/`autoComplete`/`required` as appropriate.
- Status message uses `role="status"` + `aria-live="polite"`.
- `trackEvent('contact_form_submit', ...)` fires only through consent-aware analytics helper.
- FAQ `<details open>` answers present in DOM and still collapsible.

## 9. Not run / not verified

| Item | Reason |
| --- | --- |
| Lighthouse / PageSpeed Insights | No external tool or live production access in this environment |
| Google Rich Results Test / Schema Markup Validator | Requires public deployment |
| Browser-rendered head inspection on every route (JS execution) | Only HTML shell + registry logic verified locally; runtime DOM update not clicked through |
| Mobile visual/responsive review | No visual browser testing performed |
| Contact form end-to-end submission | Backend not started; existing flow unchanged |
| Google Search Console / Bing verification and sitemap submission | Requires owner account access |
| Social share preview debuggers | Requires public URL |
| Broken link crawl | Not run; existing route table and registry reviewed |
| Console errors in browser | Not run |

## 10. Recommended post-deploy checks

1. Deploy to Vercel and open `https://guides-nepal-iota.vercel.app/robots.txt`, `/sitemap.xml`, `/llms.txt`.
2. View page source on 3–4 routes and confirm JS-updated title/canonical/JSON-LD in rendered DOM (use browser devtools or Rich Results Test).
3. Run PageSpeed Insights on mobile and desktop for `/` and one city hub.
4. Submit sitemap in Google Search Console and Bing Webmaster Tools.
5. Test contact form submission and confirm `contact_form_submit` event with consent accepted.
6. Confirm the business information items listed in `SEO_AUDIT.md`.
