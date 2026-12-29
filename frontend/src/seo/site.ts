/**
 * Central site-wide SEO constants. Change the canonical origin in one place
 * (or set VITE_SITE_URL at build time) instead of editing every page.
 */
export const SITE_URL = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SITE_URL) ||
  'https://guides-nepal-iota.vercel.app'
).replace(/\/+$/, '');

export const SITE_NAME = 'Guides Nepal';

export const DEFAULT_TITLE = 'Guides Nepal | Local Guides & Authentic Experiences in Nepal';

export const DEFAULT_DESCRIPTION =
  'Book authentic tours, treks, food walks and cultural experiences across Kathmandu, Pokhara, Lalitpur, Bhaktapur and Bharatpur with local guides in Nepal.';

/** Real local photograph already shipped with the site (1200px+ wide). */
export const DEFAULT_OG_IMAGE_PATH =
  '/images/hikes/bhaktapur-heritage-walk/bhaktapur-heritage-walk-01.jpg';

export const DEFAULT_OG_IMAGE_ALT = 'Heritage street in Bhaktapur, Nepal';

export const LOGO_PATH = '/images/logo.png';

export const absoluteUrl = (path = '/'): string => {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
};

export const DEFAULT_OG_IMAGE = absoluteUrl(DEFAULT_OG_IMAGE_PATH);
export const LOGO_URL = absoluteUrl(LOGO_PATH);
