# Guides Nepal — Keyword & Search Intent Mapping

Date: 2026-12-28

No paid keyword-volume tool was available in this environment, so demand is estimated from the live offering and common travel search patterns. Validate with Google Search Console, Google Keyword Planner and Bing Webmaster Tools before creating new pages.

Rules used:
- One primary intent per URL.
- Existing canonical page owns the intent; no duplicate doorway pages.
- Only map terms that the page genuinely serves.

## 1. Page → primary intent map

| Page / pattern | Primary intent | Primary keyword | Secondary terms | Notes |
| --- | --- | --- | --- | --- |
| `/` | Brand + discover Nepal experiences | local guides in Nepal | Nepal tours, Nepal experiences, guided tours Nepal | Brand home; do not turn into a long article |
| `/explore` | Browse experiences | Nepal tours and activities | things to do in Nepal, book Nepal experiences | Transactional browse |
| `/destinations` | Choose a destination | places to visit in Nepal | Nepal destinations, cities in Nepal | Links to city hubs |
| `/trek-hiking` | Trek/hike research | Nepal trekking routes | Nepal hiking, Everest Base Camp trek, Annapurna Base Camp trek | Commercial + informational |
| `/food-tours` | Book food experience | Nepal food tours | Kathmandu food tour, Newari food tour | Commercial |
| `/cultural-tours` | Book culture experience | Nepal cultural tours | Kathmandu heritage walk, Nepal culture tour | Commercial |
| `/outdoor-activities` | Book adventure activity | outdoor activities in Nepal | hiking, cycling, paragliding in Nepal | Commercial |
| `/cooking-classes` | Book cooking class | Nepal cooking classes | Nepali cooking class, momo making class | Commercial |
| `/most-popular` | Browse top picks | most popular experiences in Nepal | best Nepal tours | Discovery |
| `/most-delicious` | Food discovery | Nepal food experiences | Nepali street food tour | Discovery |
| `/city/kathmandu` | Destination guide + services | Kathmandu local guides | things to do in Kathmandu, Kathmandu tours | Destination hub |
| `/city/kathmandu/experiences` | Book Kathmandu activity | Kathmandu experiences | Kathmandu tours, Kathmandu walking tour | Commercial listing |
| `/city/pokhara` | Destination guide + services | Pokhara local guides | things to do in Pokhara | Destination hub |
| `/city/pokhara/experiences` | Book Pokhara activity | Pokhara experiences | Pokhara tours, Pokhara hiking | Commercial listing |
| `/city/lalitpur` | Destination guide + services | Patan local guides | Lalitpur tours, Patan heritage walk | Destination hub |
| `/city/bhaktapur` | Destination guide + services | Bhaktapur local guides | Bhaktapur heritage walk, Bhaktapur pottery class | Destination hub |
| `/city/bharatpur` | Destination guide + services | Chitwan local guides | Bharatpur tours, Chitwan safari | Destination hub |
| `/city/:city/experience/:slug` | Book one experience | Long-tail experience name (e.g. "Bhaktapur Heritage Walk") | city + activity modifiers | One product intent |
| `/trek/:slug`, `/hike/:slug` | Research/book one route | Route name (e.g. "Everest Base Camp Trek") | duration, season, difficulty | Route detail |
| `/guidesprofile/:slug` | Verify a guide | Guide name + local guide Nepal | guide profile, guide languages | Trust page |
| `/listings` | Browse local guide offers | local guide experiences Nepal | guide listings | Commercial |
| `/blog` | Travel research hub | Nepal travel guide | Nepal travel tips | Informational hub |
| `/blog/:slug` | Answer one question | Post-level long-tail | supporting entities | Informational |
| `/about` | Brand trust | about Guides Nepal | who is Guides Nepal | Trust |
| `/contact` | Contact / enquiry | contact Guides Nepal | Nepal tour enquiry | Conversion |
| `/faq` | Answer objections | Guides Nepal FAQ | Nepal tour booking questions | AEO support |
| `/how-it-works` | Explain booking process | how Guides Nepal works | how to book Nepal tour | Support |
| `/become-agency`, `/agency-application` | Supplier acquisition | become a tour agency partner Nepal | list tours Nepal | B2B |
| `/guide-registration` | Guide acquisition | become a local guide in Nepal | Nepal guide registration | B2B |
| `/search` | Internal search | — | — | `noindex, follow` |

## 2. Intent clusters and content ownership

- **Destination / things to do**: owned by `/city/:city` and `/city/:city/experiences`. Do not create separate "best things to do in X" pages without unique first-hand value.
- **Trekking**: owned by `/trek-hiking` and `/trek/:slug`. Future trek preparation articles should link up to the route page, not compete for "Everest Base Camp Trek" booking intent.
- **Food & culture**: owned by `/food-tours`, `/cultural-tours`, `/cooking-classes` and specific experience pages.
- **Trip planning / costs / best time / packing**: currently **not covered** by dedicated pages. These are good future informational content opportunities (see `SEO_CONTENT_ROADMAP.md`), not new booking pages.
- **Nepali-language terms**: real search includes queries mixing English and Nepali (e.g. "Nepal tour guide", "Kathmandu ghumne thau" for places to visit). Use natural English now; add Nepali-language pages only if the business can maintain accurate Nepali content.

## 3. Cannibalization guardrails

1. `/destinations` is the city index; city hubs own the city query. Do not add a second "cities in Nepal" page.
2. `/explore` and `/listings` both browse inventory but target different queries (all experiences vs local-guide listings). Keep titles distinct.
3. `/trek-hiking` targets the category; `/trek/:slug` targets the exact route. Route pages should not repeat "Nepal trekking routes" as their primary title.
4. FAQ answers should stay on `/faq`; do not copy them verbatim into multiple landing pages.
