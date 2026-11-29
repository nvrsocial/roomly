// Studio → Technician → App source: read-only access to the participant app's code.
// Dev server only (a production build has no such endpoints).
//   GET /__source/tree          → { roots: [{ path, files: [{ path, size }] }] }
//   GET /__source/file?path=…   → the file as text
//   GET /__source/zip           → every listed file in one .zip (stored, no compression)
// Only the folders in ROOTS are served. Secrets and build output are never listed or read.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

/** Folders the Technician can read, relative to the repo root. */
const ROOTS = [
  'apps/participant/src',
  'apps/participant/index.html',
  'apps/participant/vite.config.ts',
  'apps/participant/package.json',
  'packages/types/src',
  'packages/i18n/src',
  'packages/ui/src',
  'packages/blocks/src',
  'packages/api-client/src',
  'services/dev-api/src',
];

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.data', '.git', '.vite']);
const SKIP_FILE = /^\.env|\.(pem|key|p12|pfx)$|secret|credential/i;
const TEXT_FILE = /\.(tsx?|jsx?|mjs|cjs|css|html|json|md|svg|txt)$/i;
const MAX_FILE = 1_000_000;

function listFiles(repoRoot: string, rel: string): { path: string; size: number }[] {
  const abs = join(repoRoot, rel);
  let st;
  try {
    st = statSync(abs);
  } catch {
    return [];
  }
  if (st.isFile()) return SKIP_FILE.test(rel.split('/').pop()!) || !TEXT_FILE.test(rel) ? [] : [{ path: rel, size: st.size }];
  const out: { path: string; size: number }[] = [];
  for (const entry of readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
    out.push(...listFiles(repoRoot, `${rel}/${entry.name}`));
  }
  return out;
}

/** Resolves a requested path and refuses anything outside ROOTS or on the skip lists. */
function safePath(repoRoot: string, rel: string): string | null {
  const abs = resolve(repoRoot, rel);
  const normal = relative(repoRoot, abs).split(sep).join('/');
  if (normal.startsWith('..')) return null;
  const allowed = ROOTS.some((r) => normal === r || normal.startsWith(`${r}/`));
  if (!allowed) return null;
  const parts = normal.split('/');
  if (parts.some((p) => SKIP_DIRS.has(p)) || SKIP_FILE.test(parts[parts.length - 1]) || !TEXT_FILE.test(normal)) return null;
  return abs;
}

// ---- a tiny .zip writer (method 0 = stored), enough for a few hundred source files ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(files: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const crc = crc32(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(f.data.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, f.data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(f.data.length, 20);
    central.writeUInt32LE(f.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + f.data.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

export function appSource(repoRoot: string): Plugin {
  return {
    name: 'roomly-app-source',
    configureServer(server) {
      server.middlewares.use('/__source', (req, res) => {
        const url = new URL(req.url || '/', 'http://x');
        res.setHeader('Cache-Control', 'no-store');
        if (url.pathname === '/tree') {
          const roots = ROOTS.map((r) => ({ path: r, files: listFiles(repoRoot, r) })).filter((r) => r.files.length);
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ roots }));
        }
        if (url.pathname === '/file') {
          const abs = safePath(repoRoot, url.searchParams.get('path') || '');
          if (!abs) {
            res.statusCode = 403;
            return res.end('Not allowed');
          }
          try {
            if (statSync(abs).size > MAX_FILE) {
              res.statusCode = 413;
              return res.end('File too large to show');
            }
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            return res.end(readFileSync(abs));
          } catch {
            res.statusCode = 404;
            return res.end('Not found');
          }
        }
        if (url.pathname === '/zip') {
          const files = ROOTS.flatMap((r) => listFiles(repoRoot, r))
            .filter((f) => f.size <= MAX_FILE)
            .map((f) => ({ name: `roomly-participant/${f.path}`, data: readFileSync(join(repoRoot, f.path)) }));
          res.setHeader('Content-Type', 'application/zip');
          res.setHeader('Content-Disposition', 'attachment; filename="roomly-participant-source.zip"');
          return res.end(makeZip(files));
        }
        res.statusCode = 404;
        res.end('Not found');
      });
    },
  };
}
