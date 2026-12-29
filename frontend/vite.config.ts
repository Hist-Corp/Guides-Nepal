import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

// https://vite.dev/config/
// BACKEND_URL is env-overridable so Docker Compose can point the dev proxy at
// the backend service name (http://backend:8000) instead of localhost.
// Local dev keeps working with zero config. We pin 127.0.0.1 (not localhost)
// so the proxy does not resolve to IPv6 ::1, which the backend does not listen
// on, and would otherwise hang every proxied request.
const backendTarget = process.env.VITE_BACKEND_URL ?? 'http://127.0.0.1:8000';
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
  plugins: [react(), tsconfigPaths()],
});
