import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In dev the dashboard runs on its own server and proxies API calls to the
// orchestrator. In production the orchestrator serves the built dashboard, so
// the same /api paths resolve against the same origin.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.DASHBOARD_PORT) || 5173,
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
