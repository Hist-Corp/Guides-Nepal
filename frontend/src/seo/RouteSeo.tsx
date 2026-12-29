import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getSeoMeta } from './routeMeta';
import { SITE_NAME, absoluteUrl } from './site';

const setMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
};

const setLinkTag = (rel: string, href: string) => {
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
};

/**
 * Updates the document head on every route change: unique title/description,
 * canonical URL, robots directive, Open Graph/Twitter tags and JSON-LD.
 * Runs after navigation, so client-side renders and crawlers that execute JS
 * see the same metadata as the initial HTML shell.
 */
export default function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = getSeoMeta(pathname);
    const canonicalPath = meta.canonicalPath ?? pathname;
    const canonicalUrl = absoluteUrl(canonicalPath === '/' ? '/' : canonicalPath);

    document.title = meta.title;
    setMetaTag('name', 'description', meta.description);
    setMetaTag('name', 'robots', meta.robots);
    setMetaTag('property', 'og:site_name', SITE_NAME);
    setMetaTag('property', 'og:title', meta.title);
    setMetaTag('property', 'og:description', meta.description);
    setMetaTag('property', 'og:type', meta.ogType);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:image', meta.image);
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', meta.title);
    setMetaTag('name', 'twitter:description', meta.description);
    setMetaTag('name', 'twitter:image', meta.image);
    if (meta.imageAlt) {
      setMetaTag('property', 'og:image:alt', meta.imageAlt);
      setMetaTag('name', 'twitter:image:alt', meta.imageAlt);
    } else {
      document.head
        .querySelectorAll('meta[property="og:image:alt"], meta[name="twitter:image:alt"]')
        .forEach((tag) => tag.remove());
    }

    if (meta.canonicalPath && meta.robots.startsWith('index')) {
      setLinkTag('canonical', canonicalUrl);
    } else {
      // No canonical for noindex/private pages so they never compete with public URLs.
      document.head.querySelector('link[rel="canonical"]')?.remove();
    }

    const scriptId = 'route-jsonld';
    document.getElementById(scriptId)?.remove();
    if (meta.jsonLd.length > 0) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': meta.jsonLd,
      });
      document.head.appendChild(script);
    }
  }, [pathname]);

  return null;
}
