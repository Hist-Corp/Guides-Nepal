import { kathmanduRichData } from '../data/kathmanduRichData';
import { pokharaRichData } from '../data/pokharaRichData';
import { lalitpurRichData } from '../data/lalitpurRichData';
import { bhaktapurRichData } from '../data/bhaktapurRichData';
import { bharatpurRichData } from '../data/bharatpurRichData';

export interface SitemapRoute {
  path: string;
  changefreq?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority?: number;
  lastmod?: string;
}

const kindPath = (city: string, slug: string): string => {
  if (slug.endsWith('-trek')) return `/trek/${slug}`;
  if (slug.endsWith('-hike')) return `/hike/${slug}`;
  return `/city/${city}/experience/${slug}`;
};

const cityCatalogs = [
  { city: 'kathmandu', name: 'Kathmandu', experiences: kathmanduRichData },
  { city: 'pokhara', name: 'Pokhara', experiences: pokharaRichData },
  { city: 'lalitpur', name: 'Lalitpur', experiences: lalitpurRichData },
  { city: 'bhaktapur', name: 'Bhaktapur', experiences: bhaktapurRichData },
  { city: 'bharatpur', name: 'Bharatpur', experiences: bharatpurRichData },
];

const staticPages: SitemapRoute[] = [
  { path: '/', changefreq: 'weekly', priority: 1.0 },
  { path: '/explore', changefreq: 'daily', priority: 0.9 },
  { path: '/destinations', changefreq: 'weekly', priority: 0.9 },
  { path: '/most-popular', changefreq: 'weekly', priority: 0.8 },
  { path: '/most-delicious', changefreq: 'weekly', priority: 0.8 },
  { path: '/real-good-travel', changefreq: 'monthly', priority: 0.7 },
  { path: '/food-tours', changefreq: 'weekly', priority: 0.8 },
  { path: '/cultural-tours', changefreq: 'weekly', priority: 0.8 },
  { path: '/outdoor-activities', changefreq: 'weekly', priority: 0.8 },
  { path: '/trek-hiking', changefreq: 'weekly', priority: 0.8 },
  { path: '/night-tour', changefreq: 'weekly', priority: 0.7 },
  { path: '/bike-tour', changefreq: 'weekly', priority: 0.7 },
  { path: '/cooking-classes', changefreq: 'weekly', priority: 0.8 },
  { path: '/cooking-classes/experiences', changefreq: 'weekly', priority: 0.7 },
  { path: '/listings', changefreq: 'daily', priority: 0.8 },
  { path: '/blog', changefreq: 'daily', priority: 0.8 },
  { path: '/about', changefreq: 'monthly', priority: 0.6 },
  { path: '/contact', changefreq: 'monthly', priority: 0.6 },
  { path: '/how-it-works', changefreq: 'monthly', priority: 0.7 },
  { path: '/faq', changefreq: 'monthly', priority: 0.6 },
  { path: '/help', changefreq: 'monthly', priority: 0.5 },
  { path: '/sustainability', changefreq: 'monthly', priority: 0.5 },
  { path: '/press', changefreq: 'monthly', priority: 0.4 },
  { path: '/jobs', changefreq: 'monthly', priority: 0.4 },
  { path: '/community', changefreq: 'monthly', priority: 0.5 },
  { path: '/hosting', changefreq: 'monthly', priority: 0.5 },
  { path: '/agency-center', changefreq: 'monthly', priority: 0.6 },
  { path: '/become-agency', changefreq: 'monthly', priority: 0.6 },
  { path: '/agency-application', changefreq: 'monthly', priority: 0.5 },
  { path: '/guide-registration', changefreq: 'monthly', priority: 0.6 },
  { path: '/gift-cards', changefreq: 'monthly', priority: 0.5 },
  { path: '/special-booking-request', changefreq: 'monthly', priority: 0.5 },
  { path: '/impact-report-2024', changefreq: 'yearly', priority: 0.4 },
  { path: '/terms', changefreq: 'yearly', priority: 0.3 },
  { path: '/privacy', changefreq: 'yearly', priority: 0.3 },
  { path: '/consent', changefreq: 'yearly', priority: 0.2 },
];

const blogPosts: SitemapRoute[] = [
  {
    path: '/blog/complete-nepal-travel-guide',
    changefreq: 'monthly',
    priority: 0.7,
    lastmod: '2026-12-29',
  },
  {
    path: '/blog/best-places-to-visit-in-nepal',
    changefreq: 'monthly',
    priority: 0.7,
    lastmod: '2026-12-29',
  },
  {
    path: '/blog/best-time-to-visit-nepal',
    changefreq: 'monthly',
    priority: 0.7,
    lastmod: '2026-12-29',
  },
  {
    path: '/blog/why-hire-local-guide-in-nepal',
    changefreq: 'monthly',
    priority: 0.7,
    lastmod: '2026-12-29',
  },
  ...[...new Set([
    'hidden-gems-kathmandu',
    'foodie-guide-newari-cuisine',
    'pokhara-beyond-tourist-trail',
    'sustainable-travel-nepal-guide',
    'bhaktapur-walking-living-history',
    'how-to-become-local-guide-nepal',
    'bardiya-national-park',
  ])].map((slug) => ({ path: `/blog/${slug}`, changefreq: 'monthly' as const, priority: 0.6 })),
];

/**
 * Every public, canonical, indexable route. Dashboard, account and auth pages
 * are intentionally excluded so they never appear in a sitemap.
 */
export function getSitemapRoutes(): SitemapRoute[] {
  const seen = new Set<string>();
  const routes: SitemapRoute[] = [];

  const push = (route: SitemapRoute) => {
    if (seen.has(route.path)) return;
    seen.add(route.path);
    routes.push(route);
  };

  staticPages.forEach(push);
  blogPosts.forEach(push);

  for (const catalog of cityCatalogs) {
    push({ path: `/city/${catalog.city}`, changefreq: 'weekly', priority: 0.8 });
    push({ path: `/city/${catalog.city}/experiences`, changefreq: 'weekly', priority: 0.8 });
    for (const experience of catalog.experiences) {
      push({
        path: kindPath(catalog.city, experience.slug),
        changefreq: 'monthly',
        priority: 0.7,
      });
    }
  }

  return routes;
}

export const PUBLIC_CITY_NAMES = Object.fromEntries(
  cityCatalogs.map((catalog) => [catalog.city, catalog.name]),
);
