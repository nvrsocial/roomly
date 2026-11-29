// AI via an OpenAI-compatible API. Requests go to /ai/* — the Studio Vite proxy
// injects the base URL and Authorization from the repo-root .env (key never in the browser).
// Ported from web-builder/src/ai.ts; the edit rules add the Roomly Home page specifics (rules 11-12).

import { hasPhotoQueries, resolvePhotos } from './photos';
import { aiFetch, chat, MODELS, type Effort, type Message } from './llm';

const EDIT_MODEL = MODELS.text;
const VISION_MODEL = MODELS.vision;

/** Streaming progress: 'thinking' while the reasoning model reasons, then 'writing' with the partial HTML. */
export type Progress =
  | { phase: 'images' } // glm is analyzing the photos
  | { phase: 'photos' } // looking up real photos for photo:<query> references
  | { phase: 'thinking' }
  | { phase: 'writing'; partialHtml: string; chars: number };

/** Same as chat(), but with stream: true (SSE) — reports progress as tokens arrive. */
export async function chatStream(
  model: string,
  messages: Message[],
  onProgress?: (p: Progress) => void,
  effort?: Effort,
): Promise<string> {
  const extra: Record<string, unknown> = {};
  if (effort) {
    extra.chat_template_kwargs = { thinking: effort !== 'off' };
    if (effort !== 'off') extra.reasoning_effort = effort === 'max' ? 'high' : effort;
  }
  const res = await aiFetch('/ai/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // low temperature: an edit copies most of the page character for character
    body: JSON.stringify({ model, messages, temperature: 0.2, stream: true, ...extra }),
  });
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => '');
    throw new Error(`${res.status} ${body.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let thinkingReported = false;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? ''; // keep an incomplete line for the next chunk
    for (const line of lines) {
      const data = line.trim();
      if (!data.startsWith('data:')) continue;
      const payload = data.slice(5).trim();
      if (payload === '[DONE]') continue;
      let delta: { content?: string; reasoning_content?: string } | undefined;
      try {
        delta = JSON.parse(payload)?.choices?.[0]?.delta;
      } catch {
        continue;
      }
      if (delta?.reasoning_content && !thinkingReported) {
        thinkingReported = true;
        onProgress?.({ phase: 'thinking' });
      }
      if (delta?.content) {
        content += delta.content;
        onProgress?.({ phase: 'writing', partialHtml: partialHtml(content), chars: content.length });
      }
    }
  }
  if (!content.trim()) throw new Error('empty model response');
  return content;
}

/** Lenient cleanup for an unfinished response: drops fences/think blocks and a half-written trailing tag. */
function partialHtml(raw: string): string {
  let s = raw.replace(/<think>[\s\S]*?(<\/think>|$)/gi, '');
  s = s.replace(/^[\s\S]*?```(?:html)?\s*/i, (m) => (m.includes('```') ? '' : m)); // opening fence
  s = s.replace(/```[\s\S]*$/, ''); // closing fence and anything after it
  s = s.replace(/^\s*<!doctype[^>]*>/i, '').replace(/<\/?(html|head|body)[^>]*>/gi, '');
  const lastOpen = s.lastIndexOf('<');
  if (lastOpen > s.lastIndexOf('>')) s = s.slice(0, lastOpen); // cut "<div sty…"
  return s.trim();
}

const HTML_RULES = `You are a front-end developer building event landing pages (hackathons, conferences).
Response rules:
- Return ONLY HTML code, no explanations and no markdown fences.
- No <html>, <head>, <body>, no <script>, no JavaScript.
- Styles: inline style attributes or a single <style> at the top. Modern, responsive design (flex/grid).
- Images: you do not know any real image URLs, so never invent them (no Unsplash ids, no placehold.co).
  Write a short English search query instead: <img src="photo:green frog on a leaf" alt="Green frog on a leaf">
  or for backgrounds background-image:url('photo:conference audience dark hall'). Real photos are filled in later.
- Write all page texts in English unless the user explicitly asks for another language.
- You cannot see images. Rely only on the image descriptions provided; never invent what a photo shows.`;

function cleanHtml(raw: string): string {
  let s = raw.trim();
  // strip <think>...</think> blocks from reasoning models and ```html ... ``` fences
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = s.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  s = s.replace(/^<!doctype[^>]*>/i, '').replace(/<\/?(html|head|body)[^>]*>/gi, '').trim();
  if (!/<[a-z]/i.test(s)) throw new Error('model did not return HTML');
  return s;
}

// ---------- images: every image is analyzed by glm, deepseek only gets text ----------

const MAX_IMAGES = 6;
const imageNotes = new Map<string, string>(); // src -> description (cache: each image is analyzed once)

/** All image sources in the HTML: <img src> and CSS url(...) backgrounds. */
function findImageSources(html: string): string[] {
  const srcs = new Set<string>();
  for (const m of html.matchAll(/<img[^>]*?\ssrc=["']([^"']+)["']/gi)) srcs.add(m[1]);
  for (const m of html.matchAll(/url\(\s*(?:&quot;|["'])?([^"')&]+?)(?:&quot;|["'])?\s*\)/gi)) srcs.add(m[1]);
  return [...srcs].filter((s) => /^(https?:|data:image\/)/i.test(s));
}

/** Describes one image with the vision model. */
export async function describeImage(src: string): Promise<string> {
  const cached = imageNotes.get(src);
  if (cached) return cached;
  const note = await chat(VISION_MODEL, [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Describe this image for a web designer in 2-3 sentences: what it shows, mood,
dominant colors (hex), whether text placed on top of it should be light or dark, and any text visible in it.`,
        },
        { type: 'image_url', image_url: { url: src } },
      ],
    },
  ]);
  imageNotes.set(src, note.trim());
  return note.trim();
}

/** Analyzes the images in the HTML (+ extra sources, e.g. parent backgrounds) with glm, in parallel. */
async function analyzeImages(html: string, extra: string[] = []): Promise<string> {
  const srcs = [...new Set([...extra, ...findImageSources(html)])].slice(0, MAX_IMAGES);
  if (!srcs.length) return '';
  const notes = await Promise.all(srcs.map((s) => describeImage(s).catch(() => null)));
  return srcs
    .map((s, i) => (notes[i] ? `- ${s.startsWith('data:') ? `[uploaded image ${i + 1}]` : s}: ${notes[i]}` : null))
    .filter(Boolean)
    .join('\n');
}

/**
 * Replaces data: URLs (uploaded photos, base64) with short placeholders so the text model
 * does not receive megabytes of base64; restore() puts them back into the model output.
 * One stash is shared by HTML and CSS so placeholders are unique across both.
 */
function createStash() {
  const urls: string[] = [];
  const slim = (s: string) =>
    s.replace(/data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/gi, (u) => {
      urls.push(u);
      return `wb-img-${urls.length - 1}.png`;
    });
  const restore = (s: string) => s.replace(/wb-img-(\d+)\.png/g, (m, i) => urls[Number(i)] ?? m);
  return { slim, restore };
}

/** What the editor sends and what it gets back: markup plus the CSS rules that style it. */
export interface PagePart {
  html: string;
  css: string;
}

/** Splits a model answer into the <style> contents and the remaining markup. */
function splitHtmlCss(s: string): PagePart {
  let css = '';
  const html = s
    .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, c: string) => {
      css += `${c.trim()}\n`;
      return '';
    })
    .trim();
  return { html, css: css.replace(/\/\*[\s\S]*?\*\//g, '').trim() };
}

const EDIT_RULES = `You are a careful editor of an EXISTING web page that was built in a visual editor.
Your job is to apply the user's request with the SMALLEST possible change. You are not a designer here:
you do not redesign, modernize, tidy up or "improve" anything on your own.

INPUT
- HTML of the part being edited. Elements carry id attributes (e.g. id="i3kd").
- The CSS that styles it. Most selectors are ids (#i3kd); there may be @media rules.
- Optional descriptions of the images (you cannot see images yourself).

HARD RULES — everything not covered by the request must stay EXACTLY as it is
1. Change only what the request explicitly asks for. Keep every other text, element, attribute,
   link, image URL, class, id and CSS property identical, character for character. Keep the element
   order too, unless the request asks to move, swap or reorder elements: then reorder exactly those.
2. Never rename, remove or regenerate existing id attributes. Never change existing CSS selectors.
3. Do not reword, translate, shorten or "polish" texts you were not asked to change.
4. Do not add sections, elements, icons, animations, shadows or effects you were not asked for.
5. Style requests (color, size, spacing, background, font, alignment, radius...) → change CSS only
   and return the HTML unchanged.
6. Content requests (change a text, add or remove an element) → change only the affected elements;
   add CSS only for elements you created. New elements must not reuse existing ids.
7. If the request is ambiguous, choose the most conservative interpretation (the smaller change).
8. If the request targets something that does not exist here, make no changes.
9. Existing images: rely only on the provided descriptions; never invent what a photo shows. Keep their
   URLs unless the request is about replacing an image.
   New or replacement images: you do not know any real image URLs, so NEVER invent one (no Unsplash ids,
   no placehold.co grey boxes). Write a short English search query with the "photo:" prefix instead and
   a matching alt text — it is replaced by a real photo automatically:
     <img src="photo:green frog on a leaf" alt="Green frog on a leaf">
     background-image:url('photo:night city skyline');
10. Keep the result valid: no <script>, no JavaScript, no <html>/<head>/<body>.
11. This page is ONE TAB (screen) of a mobile event app, shown about 360px wide on a phone.
    You only ever see and edit this one tab; the app's other tabs are separate pages.
    Keep it readable on a phone: no fixed widths wider than the screen, no tiny text.
12. Elements with data-roomly-* attributes are filled or wired live by the app (announcements,
    event status, links to app tabs, the feedback form). Never remove them or change their
    data-roomly-* attributes or the input names inside them, unless the request asks to delete
    that part. You may restyle them and change their visible labels.
13. An element with data-roomly-slot="agenda" (or materials, meals, ask, settings) is a LIVE APP SCREEN:
    the app renders its content (it is empty in the HTML you get). Never write content inside it and never
    remove it unless asked. You may move it, wrap it, give it margin/padding/background, and change the look
    of the screen inside by setting CSS custom properties on its selector:
      --dt-magenta (accent), --dt-magenta-light (accent text), --dt-magenta-soft (accent tint),
      --dt-magenta-border, --dt-bg-card (cards), --dt-bg-input (inner boxes), --dt-border (lines),
      --dt-text, --dt-text-secondary, --dt-text-muted, --dt-radius-sm/-md/-lg (corners),
      --dt-shadow (card shadow, "none" for flat), --dt-font-sans (font).
    Example "teal accent, flat cards": #slotid{--dt-magenta:#0d8f86;--dt-magenta-light:#0d8f86;--dt-shadow:none;}

OUTPUT FORMAT — exactly this, nothing before or after it, no markdown fences, no explanations
<style>
(ONLY the CSS rules you changed or added. Write each changed rule in full — all of its properties,
including the unchanged ones — using the same selector as in the input. Leave empty if no CSS changed.)
</style>
(the complete HTML you received, with your minimal edits applied)

EXAMPLE
Request: "make the button red"
Input HTML: <div id="a1"><h2 id="a2">Join us</h2><a id="a3" href="#r">Register</a></div>
Input CSS: #a2{font-size:32px;color:#111;} #a3{padding:12px 24px;background:#2563eb;color:#fff;}
Correct output:
<style>
#a3{padding:12px 24px;background:#dc2626;color:#fff;}
</style>
<div id="a1"><h2 id="a2">Join us</h2><a id="a3" href="#r">Register</a></div>`;

const IMAGES_INTRO = 'Images in and around it (analyzed by a vision model, keep them unless asked otherwise):';

/**
 * Edits the selected block (isBlock) or the whole page with minimal changes.
 * Returns only the CSS rules that changed plus the edited HTML; an empty page is generated from scratch.
 */
export async function editHtml(
  prompt: string,
  part: PagePart,
  isBlock: boolean,
  onProgress?: (p: Progress) => void,
  /** images around the block that are not in its HTML (e.g. a parent's background photo) */
  contextImages: string[] = [],
): Promise<PagePart> {
  const stash = createStash();
  const html = stash.slim(part.html);
  const css = stash.slim(part.css);
  const isEmpty = !part.html.trim();

  if (contextImages.length || findImageSources(part.html + part.css).length) onProgress?.({ phase: 'images' });
  const imageInfo = await analyzeImages(part.html + part.css, contextImages);

  const messages: Message[] = isEmpty
    ? [
        { role: 'system', content: HTML_RULES },
        { role: 'user', content: `Create a one-page landing page for this request: "${prompt}".` },
      ]
    : [
        { role: 'system', content: EDIT_RULES },
        {
          role: 'user',
          content: [
            `Request: "${prompt}"`,
            isBlock
              ? 'You are editing ONE selected block of the page. Return that block as a single root element with the same root id.'
              : 'You are editing the WHOLE page. Return all of its elements (in the same order unless the request reorders them).',
            `HTML:\n${html}`,
            `CSS:\n${css || '(none)'}`,
            imageInfo ? `${IMAGES_INTRO}\n${imageInfo}` : '',
            `Now apply ONLY this change: "${prompt}". Leave everything else untouched.`,
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ];

  const out = await chatStream(
    EDIT_MODEL,
    messages,
    onProgress &&
      ((p) => onProgress(p.phase === 'writing' ? { ...p, partialHtml: stash.restore(p.partialHtml) } : p)),
    'low', // explicit: the gateway default may think long before copying the page
  );
  const result = splitHtmlCss(stash.restore(cleanHtml(out)));
  if (!result.html) throw new Error('model returned no HTML');
  return finalizePhotos(result, part.html + part.css, onProgress);
}

/**
 * Safety net + lookup: new placehold.co / Unsplash URLs the model still invented become photo:<alt>
 * queries, then every photo:<query> is resolved to a real photo. URLs that were already in the
 * input are left alone.
 */
async function finalizePhotos(result: PagePart, input: string, onProgress?: (p: Progress) => void): Promise<PagePart> {
  const invented = /^https?:\/\/(placehold\.co|via\.placeholder\.com|images\.unsplash\.com|source\.unsplash\.com)\//i;
  const html = result.html.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
    const alt = tag.match(/\salt=["']([^"']+)["']/i)?.[1];
    if (!src || !alt || !invented.test(src) || input.includes(src)) return tag;
    return tag.replace(src, `photo:${alt.replace(/["'()<>]/g, '')}`);
  });
  const fixed = { html, css: result.css };
  if (!hasPhotoQueries(fixed.html + fixed.css)) return fixed;
  onProgress?.({ phase: 'photos' });
  const [h, c] = await Promise.all([
    resolvePhotos(fixed.html, photoMatches),
    resolvePhotos(fixed.css, photoMatches),
  ]);
  return { html: h, css: c };
}

/** glm checks that a found photo is a real photograph of what was asked for. */
/**
 * A screenshot the user pasted into the prompt field, described by glm so deepseek can use it
 * as a visual reference (deepseek cannot see images).
 */
export async function describeReference(imageDataUrl: string): Promise<string> {
  const text = await chat(VISION_MODEL, [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `The user attached this screenshot as a visual reference for a web page.
Describe it for a front-end developer: sections/elements from top to bottom, layout (columns, grids, alignment),
colors (hex), typography (style, weight, relative sizes), backgrounds, buttons, spacing and overall mood,
and all visible texts verbatim. Be concrete. Do not write code.`,
        },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    },
  ]);
  return text.trim();
}

export async function photoMatches(url: string, query: string): Promise<boolean> {
  const answer = await chat(VISION_MODEL, [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Is this image a real photograph that clearly shows: "${query}"?
Answer "no" for drawings, toys, food or objects shaped like it, logos, text-heavy images or anything else.
Reply with exactly one word: yes or no.`,
        },
        { type: 'image_url', image_url: { url } },
      ],
    },
  ]);
  return /^\W*yes\b/i.test(answer.trim());
}
