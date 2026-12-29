import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getSitemapRoutes } from './src/seo/sitemapRoutes';

// https://vite.dev/config/
// BACKEND_URL is env-overridable so Docker Compose can point the dev proxy at
// the backend service name (http://backend:8000) instead of localhost.
// Local dev keeps working with zero config. We pin 127.0.0.1 (not localhost)
// so the proxy does not resolve to IPv6 ::1, which the backend does not listen
// on, and would otherwise hang every proxied request.
const backendTarget = process.env.VITE_BACKEND_URL ?? 'http://127.0.0.1:8000';
const siteUrl = (process.env.VITE_SITE_URL ?? 'https://guides-nepal-iota.vercel.app').replace(
  /\/+$/,
  '',
);

const escapeXml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Generates dist/sitemap.xml from the route registry on every production build. */
function sitemapPlugin() {
  return {
    name: 'guides-nepal-sitemap',
    apply: 'build' as const,
    closeBundle() {
      const lastmod = new Date().toISOString().slice(0, 10);
      const urls = getSitemapRoutes()
        .map((route) => {
          const loc = `${siteUrl}${route.path === '/' ? '/' : route.path}`;
          return [
            '  <url>',
            `    <loc>${escapeXml(loc)}</loc>`,
            `    <lastmod>${route.lastmod ?? lastmod}</lastmod>`,
            route.changefreq ? `    <changefreq>${route.changefreq}</changefreq>` : null,
            route.priority !== undefined
              ? `    <priority>${route.priority.toFixed(1)}</priority>`
              : null,
            '  </url>',
          ]
            .filter(Boolean)
            .join('\n');
        })
        .join('\n');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
      writeFileSync(fileURLToPath(new URL('./dist/sitemap.xml', import.meta.url)), xml);
    },
  };
}

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  build: {
    sourcemap: 'hidden',
    chunkSizeWarningLimit: 3000,
  },
  server: {
    port: 5175,
    strictPort: true,
    host: '127.0.0.1',
    proxy: {
      '/api/v1': {
        target: backendTarget,
        changeOrigin: true,
      },
      // Uploaded guide documents are referenced as /uploads/... by the profile
      // pages; without this they fall through to the SPA index.html.
      '/uploads': {
        target: backendTarget,
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), tsconfigPaths(), sitemapPlugin()],
});
