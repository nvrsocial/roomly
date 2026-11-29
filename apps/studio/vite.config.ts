import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { aiTools } from './server/aiTools';
import { appSource } from './server/appSource';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

// Written by apps/participant/vite.config.ts when the participant dev server starts.
const urlFile = fileURLToPath(new URL('../../services/.data/participant-url.txt', import.meta.url));

function readParticipantUrl(): string {
  try {
    return readFileSync(urlFile, 'utf8').trim();
  } catch {
    return ''; // participant not started yet
  }
}

/** True when something on this laptop accepts connections on the port. */
function portIsOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host: '127.0.0.1', port });
    const done = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(400, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/**
 * The participant port that is really running. The file can be stale: another dev server
 * (e.g. a preview on :5175) overwrites it and then stops, and QR codes pointed at a dead port.
 * So: the recorded port if it answers, else the usual ports, else the recorded one anyway.
 */
async function liveParticipantPort(): Promise<number> {
  const recorded = Number(readParticipantUrl().match(/:(\d+)/)?.[1]) || 0;
  const candidates = [...new Set([recorded, 5173, 5175].filter(Boolean))];
  for (const port of candidates) {
    if (await portIsOpen(port)) return port;
  }
  return recorded || 5173;
}

// Adapters a phone can never reach (VirtualBox, VMware, Hyper-V, WSL, Bluetooth…).
const VIRTUAL_ADAPTER = /virtual|vbox|vmware|hyper-v|vethernet|wsl|docker|bluetooth|loopback/i;
const WIFI_ADAPTER = /wi-?fi|wlan|wireless/i;

/** This laptop's IPv4 addresses on local networks, the most likely Wi-Fi one first. */
function lanAddresses() {
  const found: { name: string; address: string }[] = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family !== 'IPv4' || item.internal) continue;
      if (VIRTUAL_ADAPTER.test(name) || item.address.startsWith('169.254.') || item.address.startsWith('192.168.56.')) continue;
      found.push({ name, address: item.address });
    }
  }
  const score = (a: { name: string; address: string }) =>
    // Windows Mobile Hotspot always hands out 192.168.137.x; it beats a venue Wi-Fi that may isolate devices.
    (a.address.startsWith('192.168.137.') ? 0 : WIFI_ADAPTER.test(a.name) ? 1 : 2);
  return found.sort((a, b) => score(a) - score(b));
}

/**
 * GET /__participant-url → the participant app's current dev URL (empty if it never started).
 * GET /__network → { participantPort, studioPort, addresses } for the Technician "Open on a phone" card.
 */
function serveParticipantUrl(): Plugin {
  return {
    name: 'eventscape-participant-url',
    configureServer(server) {
      server.middlewares.use('/__participant-url', async (_req, res) => {
        res.setHeader('Content-Type', 'text/plain');
        res.setHeader('Cache-Control', 'no-store');
        res.end(readParticipantUrl() ? `http://localhost:${await liveParticipantPort()}` : '');
      });
      server.middlewares.use('/__network', async (_req, res) => {
        const participantPort = await liveParticipantPort();
        const studioPort = Number(server.config.server.port) || 5174;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ participantPort, studioPort, addresses: lanAddresses() }));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Site Builder AI: the key comes from the repo-root .env and is added here on the server side,
  // so it never reaches the browser. Web Builder names (AI_*) and dev-api names (LLM_*) both work.
  const env = loadEnv(mode, repoRoot, '');
  const aiBase = (env.AI_BASE_URL || env.LLM_BASE_URL || '').replace(/\/$/, '');
  const aiKey = env.AI_API_KEY || env.LLM_API_KEY || '';
  if (!aiBase || !aiKey) console.warn('[studio] AI_BASE_URL / AI_API_KEY (or LLM_*) not set in .env — Site Builder AI will not work');

  return {
    // aiTools: /tools/search, /tools/read, /tools/screenshot for the Site Builder AI (see server/aiTools.ts)
    // appSource: /__source/* read-only participant code for Technician → App source (see server/appSource.ts)
    plugins: [react(), serveParticipantUrl(), aiTools(), appSource(repoRoot)],
    server: {
      port: 5174,
      // Listen on the Wi-Fi too, so a phone on the same network can open Studio.
      host: true,
      proxy: {
        '/api': {
          target: process.env.API_TARGET || 'http://localhost:8080',
          changeOrigin: true,
        },
        '/ai': {
          target: aiBase || 'http://localhost',
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/ai/, ''),
          headers: { Authorization: `Bearer ${aiKey}` },
        },
      },
    },
  };
});
