// Real photos for AI-generated content.
// The model cannot know working image URLs (it used to invent Unsplash ids or fall back to
// grey placehold.co boxes). Instead it writes a search query — src="photo:green frog on a leaf" or
// url('photo:...') — and we resolve each query to a real, openly licensed photo.
// Sources (no API key needed): Openverse, then Wikimedia Commons.

import { aiFetch } from './llm';
const cache = new Map<string, string>();
const STOPWORDS = new Set(['the', 'and', 'with', 'for', 'from', 'into', 'over', 'under', 'near', 'photo', 'image', 'picture', 'of', 'at', 'on', 'in', 'a', 'an']);
const PHOTO_RE = /photo:([^"')<>]+)/gi;

interface Found {
  url: string;
  width?: number;
  height?: number;
}

async function searchOpenverse(query: string): Promise<Found[]> {
  const params = new URLSearchParams({ q: query, page_size: '8', mature: 'false' });
  const res = await aiFetch(`https://api.openverse.org/v1/images/?${params}`);
  if (!res.ok) throw new Error(`openverse ${res.status}`);
  const json = await res.json();
  return (json.results ?? []).map((r: any) => ({ url: r.url, width: r.width, height: r.height }));
}

async function searchWikimedia(query: string): Promise<Found[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: '6',
    prop: 'imageinfo',
    iiprop: 'url|size',
    iiurlwidth: '1600',
    format: 'json',
    origin: '*',
  });
  const res = await aiFetch(`https://commons.wikimedia.org/w/api.php?${params}`);
  if (!res.ok) throw new Error(`wikimedia ${res.status}`);
  const json = await res.json();
  return Object.values(json.query?.pages ?? {}).map((p: any) => ({
    url: p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url,
    width: p.imageinfo?.[0]?.thumbwidth,
    height: p.imageinfo?.[0]?.thumbheight,
  }));
}

/** Checks that the browser can actually load the image (hotlink blocks, dead links...). */
function canLoad(url: string, timeoutMs = 6000): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(false), timeoutMs);
    img.onload = () => (clearTimeout(t), resolve(img.naturalWidth > 0));
    img.onerror = () => (clearTimeout(t), resolve(false));
    img.src = url;
  });
}

/** Prefers reasonably large, landscape-ish photos; keeps the source order otherwise. */
function rank(list: Found[]): Found[] {
  const score = (f: Found) => {
    if (!f.url || /\.(svg|gif)(\?|$)/i.test(f.url)) return -1;
    const w = f.width ?? 0;
    const ratio = f.height ? w / f.height : 1.4;
    return (w >= 800 ? 2 : w >= 500 ? 1 : 0) + (ratio >= 1 && ratio <= 2 ? 1 : 0);
  };
  return list.filter((f) => score(f) >= 0).sort((a, b) => score(b) - score(a));
}

/** Soft dark gradient: reads as a deliberate backdrop, not as a missing image. */
const NEUTRAL =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b2f36"/><stop offset="1" stop-color="#14161a"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/></svg>`,
  );

function placeholder(query: string): string {
  return `https://placehold.co/1200x800/e5e7eb/6b7280?text=${encodeURIComponent(query.slice(0, 40))}`;
}

/**
 * Asks the vision model whether a photo really shows the query. Search engines match titles and
 * tags, not pixels, so "frog" can return frog-shaped candy; the vision check filters that out.
 */
export type PhotoVerifier = (url: string, query: string) => Promise<boolean>;

/** Finds a real photo for a short English description. Never throws. */
export async function findPhoto(query: string, verify?: PhotoVerifier): Promise<string> {
  const q = query.trim().toLowerCase();
  const cached = cache.get(q);
  if (cached) return cached;

  // Openverse matches titles/tags, so long descriptive queries often return nothing:
  // try the full query, then its 3 and 2 most meaningful words, on each source.
  const words = q.split(/\s+/).filter((w) => w.length > 2 && !STOPWORDS.has(w));
  const variants = [...new Set([q, words.slice(0, 3).join(' '), words.slice(0, 2).join(' ')])].filter(Boolean);
  const attempts = variants.flatMap((v) => [
    () => searchOpenverse(v),
    () => searchWikimedia(v),
  ]);

  let firstLoadable: string | undefined;
  for (const search of attempts) {
    try {
      const candidates = rank(await search()).slice(0, 4);
      if (!candidates.length) continue;
      // load + verify the candidates in parallel, then take the best-ranked one that passed
      const checks = await Promise.all(
        candidates.map(async (c) => {
          if (!(await canLoad(c.url))) return { url: c.url, loads: false, matches: false };
          const matches = verify ? await verify(c.url, q).catch(() => false) : true;
          return { url: c.url, loads: true, matches };
        }),
      );
      firstLoadable ??= checks.find((c) => c.loads)?.url;
      const best = checks.find((c) => c.matches);
      if (best) {
        cache.set(q, best.url);
        return best.url;
      }
    } catch {
      // try the next source
    }
  }
  // Nothing passed the vision check. A random unverified photo can be badly off-topic
  // (e.g. prison bars for a conference hero), so with a verifier use a neutral backdrop instead.
  if (verify) return NEUTRAL;
  return firstLoadable ?? placeholder(q);
}

/** Replaces every photo:<query> reference in the text with a real photo URL. */
export async function resolvePhotos(text: string, verify?: PhotoVerifier): Promise<string> {
  const queries = [...new Set([...text.matchAll(PHOTO_RE)].map((m) => m[1].trim()))];
  if (!queries.length) return text;
  const urls = await Promise.all(queries.map((q) => findPhoto(q, verify)));
  const map = new Map(queries.map((q, i) => [q, urls[i]]));
  return text.replace(PHOTO_RE, (m, q: string) => map.get(q.trim()) ?? m);
}

export function hasPhotoQueries(text: string): boolean {
  return /photo:/i.test(text);
}
