import { fileURLToPath } from 'node:url';
import { defineConfig, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Absolute path to `src` so `@/...` imports stay readable across features.
const srcDir = fileURLToPath(new URL('./src', import.meta.url));
const apiProxyTarget = process.env.API_PROXY_TARGET || 'http://localhost:5000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': srcDir },
  },
  build: {
    // Largest route chunk sits well under 200 kB gzipped; the raw size is
    // dominated by react + framer-motion, which every interactive page shares.
    chunkSizeWarningLimit: 700,
  },
  server: {
    port: 5173,
    fs: {
      allow: [
        searchForWorkspaceRoot(srcDir),
        ...['planEditing.js', 'pptx/pptxLayoutEngine.js', 'pptx/pptxHelpers.js', 'pptx/pptxTheme.js']
          .map((file) => fileURLToPath(new URL(`../server/src/services/presentation/${file}`, import.meta.url))),
      ],
    },
    // Same-origin in development: cookies work without CORS configuration.
    proxy: {
      '/api': { target: apiProxyTarget, changeOrigin: true },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: apiProxyTarget, changeOrigin: true },
    },
  },
});
