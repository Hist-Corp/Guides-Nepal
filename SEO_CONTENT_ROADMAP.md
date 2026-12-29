# Guides Nepal — SEO Content Roadmap

Date: 2026-12-28

These are proposed opportunities, **not published articles**. Publish only after the business confirms facts and adds first-hand local detail. Every draft needs an owner/reviewer and real sources.

## Priority 1 — High commercial / AEO value

### 1. Best Time to Visit Nepal: Month-by-Month Travel Guide
- **Intent**: Informational, trip planning
- **Primary keyword**: best time to visit Nepal
- **Secondary topics**: weather, seasons, trekking windows, festivals
- **Proposed URL**: `/blog/best-time-to-visit-nepal`
- **Audience**: First-time international visitors
- **Unique value**: Local guide observations per region (Kathmandu Valley, Pokhara, high treks) and which listed experiences run best in each season
- **Internal links**: `/destinations`, `/trek-hiking`, relevant `/city/*` and `/trek/*` pages
- **Sources to verify**: Department of Hydrology and Meteorology / Tourism Board seasonal guidance; guide input
- **Conversion opportunity**: Link to season-appropriate experiences and `/contact`

### 2. How Much Does a Trip to Nepal Cost?
- **Intent**: Informational, high volume, early funnel
- **Primary keyword**: Nepal trip cost
- **Secondary topics**: daily budget, trek permits, food, transport, guide costs
- **Proposed URL**: `/blog/nepal-trip-cost-guide`
- **Audience**: Budget and mid-range travellers
- **Unique value**: Transparent ranges taken from real listed experience prices on the site, separated from estimates
- **Internal links**: `/explore`, `/food-tours`, `/trek-hiking`, `/contact`
- **Sources to verify**: Current permit fees (TIMS, national park entries), transport prices; mark estimates clearly
- **Conversion opportunity**: "Browse experiences by budget" CTA

### 3. Do You Need a Guide for Trekking in Nepal?
- **Intent**: Informational / decision
- **Primary keyword**: do I need a guide for trekking in Nepal
- **Secondary topics**: rules, safety, solo trekking, permits, hiring local guides
- **Proposed URL**: `/blog/do-you-need-guide-trekking-nepal`
- **Audience**: Independent travellers comparing options
- **Unique value**: Plain explanation of current rules and what a local guide handles, with links to real guide profiles
- **Internal links**: `/trek-hiking`, `/listings`, `/faq`, `/how-it-works`
- **Sources to verify**: Nepal Tourism Board / Nepal Mountaineering Association current rules
- **Conversion opportunity**: "Find a local guide" CTA

### 4. Nepal Trekking Packing List
- **Intent**: Informational, pre-trip
- **Primary keyword**: Nepal trekking packing list
- **Secondary topics**: layers, footwear, altitude, teahouse essentials, season differences
- **Proposed URL**: `/blog/nepal-trekking-packing-list`
- **Audience**: Trekkers preparing for Everest/Annapurna routes
- **Unique value**: Guide-recommended list with season-specific notes, downloadable checklist
- **Internal links**: `/trek-hiking`, `/trek/everest-base-camp-trek`, `/trek/annapurna-base-camp-trek`
- **Sources to verify**: Guide recommendations; no fabricated gear claims
- **Conversion opportunity**: Link to relevant treks and enquiry form

### 5. First-Time Nepal Itinerary: 7 and 10 Days
- **Intent**: Planning / itinerary
- **Primary keyword**: Nepal itinerary 7 days
- **Secondary topics**: Kathmandu, Pokhara, Bhaktapur, Chitwan combinations
- **Proposed URL**: `/blog/nepal-itinerary-7-days`
- **Audience**: First-time visitors with limited time
- **Unique value**: Routes built only from real listed experiences and real travel times
- **Internal links**: city hubs, experiences, `/destinations`, `/special-booking-request`
- **Sources to verify**: Travel times, opening days, experience durations from data
- **Conversion opportunity**: "Request this itinerary" form

## Priority 2 — City and experience support content

### 6. Kathmandu Street Food Guide: What to Eat and Where
- **Intent**: Informational + food tour intent
- **Primary keyword**: Kathmandu street food guide
- **Proposed URL**: `/blog/kathmandu-street-food-guide`
- **Unique value**: Local guide picks aligned with the street food tour stops
- **Internal links**: `/city/kathmandu/experience/10-tastings-kathmandu-street-food`, `/most-delicious`, `/food-tours`
- **Conversion opportunity**: Book the food tour

### 7. Bhaktapur vs Patan: Which Heritage City Should You Visit?
- **Intent**: Comparison
- **Primary keyword**: Bhaktapur vs Patan
- **Proposed URL**: `/blog/bhaktapur-vs-patan`
- **Unique value**: Honest differences by time, crowd, crafts and walking routes
- **Internal links**: `/city/bhaktapur`, `/city/lalitpur`, both experience listings
- **Conversion opportunity**: Book a heritage walk

### 8. Chitwan National Park Safari Guide
- **Intent**: Informational + safari booking
- **Primary keyword**: Chitwan National Park safari
- **Proposed URL**: `/blog/chitwan-safari-guide`
- **Unique value**: What to expect on jeep, canoe and village tours; responsible wildlife viewing
- **Internal links**: `/city/bharatpur`, `/city/bharatpur/experience/chitwan-jungle-safari`, `/outdoor-activities`
- **Sources to verify**: Park rules, current fees, wildlife facts from official park sources
- **Conversion opportunity**: Book safari/village experiences

### 9. Nepali Food Guide: 12 Dishes to Try
- **Intent**: Informational / cultural
- **Primary keyword**: Nepali food guide
- **Proposed URL**: `/blog/nepali-food-guide`
- **Unique value**: Dishes linked to real food tours and cooking classes
- **Internal links**: `/food-tours`, `/cooking-classes`, `/most-delicious`
- **Conversion opportunity**: Cooking class CTA

### 10. How to Choose a Reliable Local Guide in Nepal
- **Intent**: Trust / commercial research
- **Primary keyword**: how to find a reliable local guide in Nepal
- **Proposed URL**: `/blog/how-to-choose-local-guide-nepal`
- **Unique value**: Questions to ask, what verification on Guides Nepal means, red flags
- **Internal links**: `/listings`, `/how-it-works`, `/faq`, guide profiles
- **Conversion opportunity**: Browse verified local guides

## Priority 3 — Future expansion (only with verified content)

- Everest Base Camp Trek cost and itinerary breakdown.
- Annapurna Base Camp vs Poon Hill: which trek is right for you?
- Day hikes near Kathmandu Valley.
- Nepal festival calendar for travellers.
- Guide earnings and onboarding explainer for prospective guides (use real policy data only).

## Publishing rules

- Add a named human author and reviewer where content is published.
- Do not invent prices, permit fees, statistics or reviews; cite official sources for rules/fees.
- Add each new published URL to `src/seo/sitemapRoutes.ts` (or make blog posts data-driven) so it enters the sitemap automatically on build.
- Add Article/BlogPosting metadata only with real date, author and image values.
