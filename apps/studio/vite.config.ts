import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Written by apps/participant/vite.config.ts when the participant dev server starts.
const urlFile = fileURLToPath(new URL('../../services/.data/participant-url.txt', import.meta.url));

/** GET /__participant-url → the participant app's current dev URL (empty if it never started). */
function serveParticipantUrl(): Plugin {
  return {
    name: 'eventscape-participant-url',
    configureServer(server) {
      server.middlewares.use('/__participant-url', (_req, res) => {
        let url = '';
        try {
          url = readFileSync(urlFile, 'utf8').trim();
        } catch {
          /* participant not started yet */
        }
        res.setHeader('Content-Type', 'text/plain');
        res.setHeader('Cache-Control', 'no-store');
        res.end(url);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serveParticipantUrl()],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: process.env.API_TARGET || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
