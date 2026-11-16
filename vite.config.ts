import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The SPA is built to dist/ and served by the Worker's static-assets binding.
// In dev, Vite serves the SPA on :5173 and proxies /api to `wrangler dev` on :8787.
// Ports can be overridden (WEB_PORT / API_PORT) so several dev stacks can run side by side.
const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiPort = Number(process.env.API_PORT ?? 8787);

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    port: webPort,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${apiPort}` },
  },
});
