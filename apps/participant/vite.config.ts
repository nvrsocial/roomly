import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Shared with apps/studio/vite.config.ts: the participant dev server writes its real URL here,
// so Studio's "Participant site" button and QR links follow whatever port it got.
const urlFile = fileURLToPath(new URL('../../services/.data/participant-url.txt', import.meta.url));

function reportDevUrl(): Plugin {
  return {
    name: 'eventscape-report-dev-url',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const { port } = server.httpServer!.address() as AddressInfo;
        mkdirSync(dirname(urlFile), { recursive: true });
        writeFileSync(urlFile, `http://localhost:${port}`);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), reportDevUrl()],
  server: {
    port: 5173,
    // Listen on the Wi-Fi too, so a phone on the same network can open the site (Studio → Technician).
    host: true,
    proxy: {
      '/api': {
        target: process.env.API_TARGET || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
