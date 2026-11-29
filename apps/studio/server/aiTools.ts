// Copied from web-builder/server/tools.ts for Studio → Site Builder.
// Dev-server tools for the AI pipeline (run in Node inside the Vite dev server):
//   GET  /tools/search?q=...        -> [{ title, url, snippet }]      web search (DuckDuckGo HTML)
//   GET  /tools/read?url=...        -> { url, title, text }           page text, trimmed
//   POST /tools/screenshot          -> { desktop, mobile }            JPEG data URLs of rendered HTML
// The models cannot reach the internet themselves; they call these as function tools and the
// browser forwards the calls here (no CORS limits, real browser for screenshots).

import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { chromium, type Browser } from 'playwright-core';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

// ---------- helpers ----------
const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

// ---------- search ----------
export async function webSearch(query: string, limit = 6) {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
  });
  if (!res.ok) throw new Error(`search failed: ${res.status}`);
  const html = await res.text();
  const results: Array<{ title: string; url: string; snippet: string }> = [];
  const blocks = html.split(/class="[^"]*\bresult__body\b[^"]*"/).slice(1);
  for (const b of blocks) {
    const a = b.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/) ??
      b.match(/href="([^"]+)"[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    let url = a[1];
    const uddg = url.match(/[?&]uddg=([^&]+)/); // DDG wraps links in a redirect
    if (uddg) url = decodeURIComponent(uddg[1]);
    if (url.startsWith('//')) url = `https:${url}`;
    if (/duckduckgo\.com\/y\.js/.test(url)) continue; // ads
    const snippet = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '';
    results.push({ title: decode(a[2]), url, snippet: decode(snippet) });
    if (results.length >= limit) break;
  }
  return results;
}

// ---------- read url ----------
export async function readUrl(url: string, maxChars = 6000) {
  if (!/^https?:\/\//i.test(url)) throw new Error('only http(s) urls');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text|html|json|xml/.test(type)) throw new Error(`unsupported content type: ${type}`);
    const raw = await res.text();
    const title = decode(raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const text = decode(
      raw
        .replace(/<(script|style|noscript|svg|nav|footer|iframe)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<\/(p|div|h[1-6]|li|section|article|br|tr)>/gi, '\n'),
    ).slice(0, maxChars);
    return { url: res.url, title, text };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- screenshots (headless Edge/Chrome already installed on the machine) ----------
let browserPromise: Promise<Browser> | null = null;
function getBrowser() {
  browserPromise ??= chromium
    .launch({ channel: 'msedge', headless: true })
    .catch(() => chromium.launch({ channel: 'chrome', headless: true }));
  return browserPromise;
}

async function shot(html: string, css: string, width: number, height: number, maxHeight: number) {
  const browser = await getBrowser();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
       <style>body{margin:0}${css}</style></head><body>${html}</body></html>`,
      { waitUntil: 'load', timeout: 20000 },
    ).catch(() => undefined); // slow images: screenshot what we have
    await page.waitForTimeout(300);
    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    const buf = await page.screenshot({
      type: 'jpeg',
      quality: 70,
      clip: { x: 0, y: 0, width, height: Math.min(full, maxHeight) },
    });
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } finally {
    await page.close();
  }
}

export async function screenshot(html: string, css: string) {
  const [desktop, mobile] = await Promise.all([
    shot(html, css, 1280, 800, 4200),
    shot(html, css, 390, 844, 5200),
  ]);
  return { desktop, mobile };
}

// ---------- vite plugin ----------
export function aiTools(): Plugin {
  return {
    name: 'roomly-ai-tools',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/tools/')) return next();
        const url = new URL(req.url, 'http://localhost');
        try {
          if (url.pathname === '/tools/search') {
            return send(res, 200, await webSearch(url.searchParams.get('q') ?? ''));
          }
          if (url.pathname === '/tools/read') {
            return send(res, 200, await readUrl(url.searchParams.get('url') ?? ''));
          }
          if (url.pathname === '/tools/screenshot' && req.method === 'POST') {
            const { html, css } = await readBody(req);
            return send(res, 200, await screenshot(html ?? '', css ?? ''));
          }
          return send(res, 404, { error: 'unknown tool' });
        } catch (e) {
          return send(res, 502, { error: (e as Error).message });
        }
      });
    },
  };
}
