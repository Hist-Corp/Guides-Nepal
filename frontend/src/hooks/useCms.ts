import { useEffect, useState } from 'react'
import { getPageSections, getCmsSeoEntries, getPlacements, type CmsSection } from '../services/cms'

/**
 * Returns the CMS section with the given id for the given page slug,
 * or null when no dashboard-edited section exists (component falls back
 * to its hardcoded content).
 */
export function useCmsSection(slug: string, id: string): CmsSection | null {
  const [section, setSection] = useState<CmsSection | null>(null)

  useEffect(() => {
    let alive = true
    getPageSections(slug).then((list) => {
      if (alive) setSection(list.find((s) => s.id === id) || null)
    })
    return () => {
      alive = false
    }
  }, [slug, id])

  return section
}

/**
 * Returns the image URL placed into the given slot from the dashboard
 * Media Library ("Place" action), or null when no image is placed there.
 * Components fall back to their hardcoded image when null.
 */
export function useImagePlacement(key: string): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getPlacements().then((map) => {
      if (alive) setUrl(map[key] || null)
    })
    return () => {
      alive = false
    }
  }, [key])

  return url
}

/**
 * Applies SEO title/description managed in the dashboard (SEO Management)
 * to the document head for the given page name.
 */
export function useSeoMeta(page: string, fallbackTitle: string) {
  useEffect(() => {
    let alive = true
    const setMeta = (selector: string, content: string) => {
      let meta = document.head.querySelector(selector)
      if (!meta) {
        const [attr, value] = selector.replace(/^meta\[|\]$/g, '').split('=')
        meta = document.createElement('meta')
        meta.setAttribute(attr, value.replace(/["']/g, ''))
        document.head.appendChild(meta)
      }
      meta.setAttribute('content', content)
    }
    getCmsSeoEntries().then((entries) => {
      if (!alive) return
      const entry = entries.find(
        (e) => (e.page || '').toLowerCase().replace(/\s+/g, '-') === page.toLowerCase()
      )
      if (!entry) {
        // No dashboard override: keep the route SEO title set by RouteSeo.
        if (!document.title) document.title = fallbackTitle
        return
      }
      if (entry.title) {
        document.title = entry.title
        setMeta('meta[property="og:title"]', entry.title)
        setMeta('meta[name="twitter:title"]', entry.title)
      }
      if (entry.description) {
        setMeta('meta[name="description"]', entry.description)
        setMeta('meta[property="og:description"]', entry.description)
        setMeta('meta[name="twitter:description"]', entry.description)
      }
    })
    return () => {
      alive = false
    }
  }, [page, fallbackTitle])
}
