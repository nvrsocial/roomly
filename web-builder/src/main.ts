import grapesjs, { type Component } from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import presetWebpage from 'grapesjs-preset-webpage';
import blocksBasic from 'grapesjs-blocks-basic';
import pluginExport from 'grapesjs-plugin-export';
// Text-based CSS parser: the default one goes through the browser CSSOM, which drops shorthand
// properties that use var() (e.g. `background: var(--c-primary)` silently disappears).
import parserPostCss from 'grapesjs-parser-postcss';
import { createPage, loadPage, updatePage, type PageData } from './api';
import { describeReference, editHtml, type PagePart, type Progress } from './ai';
import { buildSite } from './pipeline';
import { factsForEdit, verifyEdit } from './verify';
import { buildHtmlDocument, downloadHtml } from './export';
import { addRoomlyBlocks, STARTER_PAGE } from './blocks';
import './style.css';

// ---------- routes: /builder/new — new project, /builder/{id} — edit ----------
const match = location.pathname.match(/^\/builder\/([^/]+)/);
let pageId: string | null = match && match[1] !== 'new' ? decodeURIComponent(match[1]) : null;
if (!match) history.replaceState(null, '', '/builder/new');

// ---------- DOM ----------
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $('wb-status');
const overlay = $('wb-overlay');
const overlayText = $('wb-overlay-text');
const overlayTimer = $('wb-overlay-timer');

function setStatus(text: string, isError = false) {
  statusEl.textContent = text;
  statusEl.title = text;
  statusEl.classList.toggle('error', isError);
  overlayText.textContent = text; // the overlay mirrors progress while busy
  if (isError) showToast(text);
}

let toastTimer: number | undefined;
function showToast(text: string) {
  document.querySelector('.wb-toast')?.remove();
  const el = document.createElement('div');
  el.className = 'wb-toast';
  el.textContent = text;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 7000);
}

const busyButtons = ['wb-ai-btn', 'wb-build-btn', 'wb-export', 'wb-save'].map((id) => $<HTMLButtonElement>(id));
let tick: number | undefined;
/** withOverlay: show a blocking progress overlay with a timer (AI calls take 10–30 s). */
function setBusy(busy: boolean, withOverlay = false) {
  busyButtons.forEach((b) => (b.disabled = busy));
  document.body.classList.toggle('wb-busy', busy);
  clearInterval(tick);
  overlay.hidden = !(busy && withOverlay);
  if (busy && withOverlay) {
    const t0 = Date.now();
    overlayTimer.textContent = '0s';
    tick = window.setInterval(() => (overlayTimer.textContent = `${Math.round((Date.now() - t0) / 1000)}s`), 1000);
  }
}

// ---------- editor ----------
const editor = grapesjs.init({
  container: '#gjs',
  height: 'calc(100vh - var(--bar-h))',
  fromElement: false,
  storageManager: false, // persistence is handled by api.ts
  // selection / hover outlines inside the canvas iframe in the brand color
  canvasCss: `
    .gjs-selected { outline: 2px solid #e20074 !important; outline-offset: -2px; }
    .gjs-hovered { outline: 1px dashed rgba(226,0,116,.6) !important; outline-offset: -1px; }
    .gjs-dashed *[data-gjs-highlightable] { outline-color: rgba(226,0,116,.25); }`,
  assetManager: { upload: false, embedAsBase64: true }, // uploaded photos are embedded into the page
  plugins: [parserPostCss, blocksBasic, presetWebpage, pluginExport],
});
addRoomlyBlocks(editor);
if (import.meta.env.DEV) Object.assign(window as any, { editor, buildHtmlDocument }); // debugging in the console

function snapshot(): PageData {
  return { projectData: editor.getProjectData(), html: editor.getHtml(), css: editor.getCss() ?? '' };
}

async function init() {
  if (!pageId) {
    editor.setComponents(STARTER_PAGE);
    // base page font (also exported as body {...})
    editor.getWrapper()?.setStyle({ margin: '0', 'font-family': 'Inter, system-ui, -apple-system, Segoe UI, sans-serif' });
    setStatus('New project');
    return;
  }
  try {
    setStatus('Loading…');
    const data = await loadPage(pageId);
    if (data.projectData) editor.loadProjectData(data.projectData as any);
    else editor.setComponents(`${data.html}<style>${data.css}</style>`);
    setStatus('Loaded');
  } catch (e) {
    setStatus(`Project not found: ${(e as Error).message}`, true);
  }
}

// ---------- saving ----------
async function save() {
  setBusy(true);
  setStatus('Saving…');
  try {
    const data = snapshot();
    if (!pageId) {
      const { id, offline } = await createPage(data);
      pageId = id;
      history.replaceState(null, '', `/builder/${encodeURIComponent(id)}`); // from now on this is an edit
      setStatus(offline ? 'Saved locally (backend unavailable)' : 'Created');
    } else {
      const { offline } = await updatePage(pageId, data);
      setStatus(offline ? 'Saved locally (backend unavailable)' : 'Saved');
    }
  } catch (e) {
    setStatus((e as Error).message, true);
  } finally {
    setBusy(false);
  }
}
$('wb-save').addEventListener('click', save);
$('wb-export').addEventListener('click', () => {
  const { name, bytes } = downloadHtml(editor);
  setStatus(`Exported ${name} (${Math.max(1, Math.round(bytes / 1024))} KB)`);
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    save();
  }
});

// ---------- AI: edit the selected block or the whole page ----------
const promptInput = $<HTMLInputElement>('wb-prompt');

// ---------- screenshots attached to the prompt (Ctrl+V into the field, several allowed) ----------
// They are visual references for Edit and Build site: glm describes each one, deepseek gets the descriptions.
const MAX_SHOTS = 5;
const shotsBox = $('wb-shots');
interface Shot {
  blob: Blob;
  thumb: string; // object URL for the chip
  note: Promise<string>; // glm description, started right after pasting
}
let shots: Shot[] = [];

function renderShots() {
  shotsBox.replaceChildren(
    ...shots.map((s, i) => {
      const chip = document.createElement('span');
      chip.className = 'wb-shot-chip';
      chip.title = `Screenshot ${i + 1} — visual reference for Edit / Build site`;
      const img = document.createElement('img');
      img.src = s.thumb;
      img.alt = `Attached screenshot ${i + 1}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove screenshot ${i + 1}`);
      remove.addEventListener('click', () => removeShot(s));
      chip.append(img, remove);
      return chip;
    }),
  );
  shotsBox.hidden = !shots.length;
}

function addShot(blob: Blob) {
  if (shots.length >= MAX_SHOTS) {
    showToast(`Up to ${MAX_SHOTS} screenshots — remove one first`);
    return;
  }
  const note = downscale(blob, 1600).then(describeReference);
  note.catch(() => undefined); // errors are reported when the note is used
  shots.push({ blob, thumb: URL.createObjectURL(blob), note });
  renderShots();
}

function removeShot(shot: Shot) {
  URL.revokeObjectURL(shot.thumb);
  shots = shots.filter((s) => s !== shot);
  renderShots();
}

function clearShots() {
  shots.forEach((s) => URL.revokeObjectURL(s.thumb));
  shots = [];
  renderShots();
}

promptInput.addEventListener('paste', (e) => {
  const files = Array.from(e.clipboardData?.items ?? [])
    .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
    .map((it) => it.getAsFile())
    .filter((f): f is File => !!f);
  if (!files.length) return; // plain text pastes into the field as usual
  e.preventDefault();
  files.forEach(addShot);
  setStatus(`${shots.length} screenshot${shots.length > 1 ? 's' : ''} attached as reference`);
});

/** glm descriptions of all attached screenshots, numbered; '' when nothing is attached. */
async function referenceNote(): Promise<string> {
  if (!shots.length) return '';
  setStatus(`Reading ${shots.length} attached screenshot${shots.length > 1 ? 's' : ''} (glm)…`);
  const notes = await Promise.all(shots.map((s) => s.note.catch(() => '')));
  const ok = notes.map((n, i) => (n ? `Screenshot ${i + 1}:\n${n}` : '')).filter(Boolean);
  if (!ok.length) throw new Error('could not read the attached screenshots');
  return ok.join('\n\n');
}

// ---------- AI: build a whole new site (research -> plan -> sections -> photos -> visual review) ----------
$('wb-build-btn').addEventListener('click', async () => {
  const prompt = promptInput.value.trim() || (shots.length ? 'a landing page that looks like the attached screenshots' : '');
  if (!prompt) {
    showToast('Describe the site first, e.g. "landing page for Slush 2026 in Helsinki"');
    return promptInput.focus();
  }
  setBusy(true, true);
  editor.select(undefined);
  const stream = startPageStream();
  try {
    const reference = await referenceNote();
    const result = await buildSite(
      prompt,
      (s) => setStatus(s),
      (draft) => {
        useCanvasFonts(draft.fontsUrl);
        stream.preview(draft); // show each draft while review rounds continue
      },
      reference,
    );
    clearShots();
    useCanvasFonts(result.fontsUrl);
    stream.finish(result);
    promptInput.value = '';
    setStatus(result.score ? `Site built · design review ${result.score}/10` : 'Site built');
  } catch (err) {
    stream.abort();
    setStatus(`AI: ${(err as Error).message}`, true);
  } finally {
    setBusy(false);
  }
});

/** Loads the plan's Google Fonts into the canvas iframe. */
function useCanvasFonts(url: string) {
  const doc = editor.Canvas.getDocument();
  if (!doc || doc.querySelector(`link[href="${url}"]`)) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  doc.head.appendChild(link);
}

$('wb-ai').addEventListener('submit', async (e) => {
  e.preventDefault();
  const prompt = promptInput.value.trim() || (shots.length ? 'make it look like the attached screenshots' : '');
  if (!prompt) {
    showToast('Type what the AI should do first, e.g. "make the hero background blue"');
    return promptInput.focus();
  }

  const selected = editor.getSelected();
  const isBlock = !!selected && selected !== editor.getWrapper();
  setBusy(true, true);
  setStatus(isBlock ? 'AI is editing the selected block…' : 'AI is generating the page…');
  try {
    // 1) real facts from the web, only if the request needs them (deepseek decides, tools on)
    setStatus('Checking whether web facts are needed…');
    const pageText = editor.Canvas.getDocument()?.body.innerText ?? '';
    const facts = await factsForEdit(prompt, pageText, (s) => setStatus(s));
    const reference = await referenceNote();
    let request = facts
      ? `${prompt}\n\nFacts found on the web (use these, do not invent other facts):\n${facts}`
      : prompt;
    if (reference) {
      request += `\n\nThe user attached screenshot(s) as visual reference (described by a vision model, numbered). Follow them where the request refers to them:\n${reference}`;
    }

    let verdictNote = '';
    if (isBlock) {
      // a block is replaced only once at the end; progress is shown in the overlay
      const part = { html: selected!.toHTML(), css: editor.getCss({ component: selected! }) ?? '' };
      const images = renderedImages(selected!);
      const onProgress = (p: Progress) =>
        setStatus(
          p.phase === 'images'
            ? 'Analyzing images (glm)…'
            : p.phase === 'photos'
              ? 'Finding photos…'
              : p.phase === 'thinking'
                ? 'AI is thinking…'
                : `AI is writing the block… ${p.chars} chars`,
        );
      // 2) minimal edit, 3) glm looks at before/after and may send it back once
      const { result, note } = await editWithCheck(prompt, request, part, true, onProgress, images);
      verdictNote = note;
      const added = replaceComponent(selected!, result);
      if (added) editor.select(added);
    } else {
      const stream = startPageStream();
      try {
        const part = { html: editor.getHtml(), css: editor.getCss({ avoidProtected: true }) ?? '' };
        const { result, note } = await editWithCheck(
          prompt, request, part, false, stream.onProgress, renderedImages(editor.getWrapper()!),
        );
        verdictNote = note;
        stream.finish(result);
      } catch (err) {
        stream.abort();
        throw err;
      }
    }
    promptInput.value = '';
    clearShots();
    setStatus(verdictNote || 'Done');
  } catch (err) {
    setStatus(`AI: ${(err as Error).message}`, true);
  } finally {
    setBusy(false);
  }
});

/**
 * Runs the minimal edit, then lets glm compare before/after screenshots against the request.
 * If glm says the request was not fulfilled (or something broke), the edit is retried once with
 * glm's notes. `request` may include web facts; `prompt` is what the user asked (used for the check).
 */
async function editWithCheck(
  prompt: string,
  request: string,
  part: PagePart,
  isBlock: boolean,
  onProgress: (p: Progress) => void,
  images: string[],
): Promise<{ result: PagePart; note: string }> {
  let result = await editHtml(request, part, isBlock, onProgress, images);

  const pageCss = editor.getCss({ avoidProtected: true }) ?? '';
  const fonts = [...(editor.Canvas.getDocument()?.querySelectorAll<HTMLLinkElement>('link[href*="fonts.googleapis"]') ?? [])].map((l) => l.href);
  try {
    setStatus('Checking the result (glm looks at screenshots)…');
    const v1 = await verifyEdit(prompt, part, result, pageCss, fonts);
    if (v1.done) return { result, note: 'Done · checked by glm' };

    setStatus(`glm: not quite — retrying (${v1.problems[0] ?? 'request not visible'})`.slice(0, 120));
    const retry = `${request}\n\nYour previous attempt was checked on screenshots and was NOT good enough:\n${v1.problems
      .map((p) => `- ${p}`)
      .join('\n')}\nFix exactly these problems while applying the request.`;
    result = await editHtml(retry, part, isBlock, onProgress, images);
    setStatus('Re-checking the result (glm)…');
    const v2 = await verifyEdit(prompt, part, result, pageCss, fonts);
    return { result, note: v2.done ? 'Done · fixed after glm review' : `Done, but glm still sees: ${v2.problems[0] ?? 'issues'}` };
  } catch {
    return { result, note: 'Done (visual check unavailable)' }; // the check is a bonus, never a blocker
  }
}

/**
 * Upserts CSS rules: a rule with an existing selector replaces that rule's style,
 * new selectors are added. Rules the model did not return stay untouched.
 */
function applyCss(css: string) {
  if (css.trim()) editor.Css.addRules(css);
}

/**
 * Swaps a component for the model's edited version at the same position, keeping ids.
 * GrapesJS only frees an id (and drops its #id rules) on a full remove; a temporary remove
 * makes the new copy get renamed (#abc -> #abc-2) and lose all styles. So: remember the CSS,
 * remove fully, add the new markup (ids are free again), restore the CSS, then apply the changes.
 */
function replaceComponent(component: Component, part: PagePart): Component | undefined {
  const parent = component.parent();
  if (!parent) return undefined;
  const at = component.index();
  const originalCss = editor.getCss({ component, avoidProtected: true }) ?? '';
  component.remove();
  const added = parent.components().add(part.html, { at });
  applyCss(originalCss);
  applyCss(part.css);
  return Array.isArray(added) ? added[0] : added;
}

/**
 * All images as actually rendered in the canvas: <img> sources and CSS background images
 * of the element, its descendants and its ancestors. GrapesJS moves inline styles into CSS rules,
 * so background photos are not in toHTML() — reading the rendered DOM is the reliable way.
 */
function renderedImages(component: Component): string[] {
  const el = component.getEl();
  if (!el) return [];
  const win = el.ownerDocument.defaultView;
  const urls = new Set<string>();
  const collect = (node: Element) => {
    if (node instanceof (win as any).HTMLImageElement && (node as HTMLImageElement).currentSrc) {
      urls.add((node as HTMLImageElement).currentSrc);
    }
    const bg = win?.getComputedStyle(node).backgroundImage ?? '';
    for (const m of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)) urls.add(m[1]);
  };
  for (let a: Element | null = el; a && a !== el.ownerDocument.body; a = a.parentElement) collect(a);
  el.querySelectorAll('*').forEach(collect);
  return [...urls];
}

/**
 * Renders a page into the canvas while the model is still writing it.
 * Partial renders are throttled and kept out of the undo history:
 * after finish() a single Ctrl+Z returns to the page as it was before the AI call.
 */
function startPageStream() {
  const um = editor.UndoManager;
  const before = editor.getComponents().toJSON();
  // setComponents() removes the old components together with their #id rules, so the page CSS
  // is remembered and re-applied after every swap (ids in the new markup are the same).
  const beforeCss = editor.getCss({ avoidProtected: true }) ?? '';
  const setPage = (content: string | object[], css = '') => {
    editor.setComponents(content as any);
    applyCss(beforeCss);
    applyCss(css);
  };
  let lastRender = 0;
  let pending: string | null = null;
  let timer: number | undefined;
  let compact = false;

  const render = () => {
    timer = undefined;
    if (pending == null) return;
    lastRender = Date.now();
    um.stop();
    setPage(pending);
    um.start();
    pending = null;
  };

  return {
    onProgress(p: Progress) {
      if (p.phase === 'images') return setStatus('Analyzing images (glm)…');
      if (p.phase === 'photos') return setStatus('Finding photos…');
      if (p.phase === 'thinking') return setStatus('AI is thinking…');
      setStatus(`AI is writing the page… ${p.chars} chars`);
      if (!compact) {
        compact = true;
        overlay.classList.add('wb-overlay--compact'); // let the user watch the page appear
      }
      if (!p.partialHtml) return;
      // models usually write a big <style> first: keep the old page until it is closed
      // and there is some markup after it, otherwise the canvas would go blank
      if (/<style[^>]*>(?![\s\S]*<\/style>)/i.test(p.partialHtml)) return;
      if (!/<(?!style|\/style)[a-z]/i.test(p.partialHtml.replace(/<style[\s\S]*?<\/style>/gi, ''))) return;
      // only markup is previewed; CSS rules are applied once in finish() (so abort() can fully revert)
      pending = p.partialHtml.replace(/<style[\s\S]*?<\/style>/gi, '');
      const wait = Math.max(0, 600 - (Date.now() - lastRender));
      if (timer === undefined) timer = window.setTimeout(render, wait);
    },
    /** Shows an intermediate full result (outside the undo history). */
    preview(part: PagePart) {
      clearTimeout(timer);
      pending = null;
      um.stop();
      setPage(part.html, part.css);
      um.start();
      if (!compact) {
        compact = true;
        overlay.classList.add('wb-overlay--compact');
      }
    },
    finish(result: PagePart) {
      clearTimeout(timer);
      um.stop();
      setPage(before); // restore the original silently…
      um.start();
      setPage(result.html, result.css); // …so the final result is one undo step
      overlay.classList.remove('wb-overlay--compact');
    },
    abort() {
      clearTimeout(timer);
      um.stop();
      setPage(before);
      um.start();
      overlay.classList.remove('wb-overlay--compact');
    },
  };
}

/** Downscales an image to maxSide px and returns a JPEG data URL — fewer tokens, faster request. */
function downscale(file: File | Blob, maxSide: number, mime = 'image/jpeg'): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * k);
      canvas.height = Math.round(img.height * k);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL(mime, 0.85));
    };
    img.onerror = () => reject(new Error('could not read the image'));
    img.src = url;
  });
}

// ---------- paste images from the clipboard (Ctrl+V) ----------
// - an image is selected      -> its picture is replaced
// - another element selected  -> the image is inserted right after it
// - nothing selected          -> the image is added at the end of the page
// Text pastes are left alone, and so are pastes into the prompt field.

function clipboardImage(e: ClipboardEvent): File | null {
  for (const item of Array.from(e.clipboardData?.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}

async function onPaste(e: ClipboardEvent) {
  const target = e.target as HTMLElement | null;
  if (target?.closest?.('input, textarea')) return; // e.g. the AI prompt field
  const file = clipboardImage(e);
  if (!file) return; // plain text: let the editor handle it
  e.preventDefault();
  e.stopPropagation();

  try {
    // keep PNG (transparency, screenshots), shrink everything to max 1920px to keep the page light
    const src = await downscale(file, 1920, file.type === 'image/png' ? 'image/png' : 'image/jpeg');
    editor.AssetManager.add({ src, name: `pasted-${Date.now()}` }); // reusable from the image picker

    const selected = editor.getSelected();
    let image: Component | undefined;
    if (selected?.is('image')) {
      selected.set('src', src);
      image = selected;
    } else {
      const def = { type: 'image', src, attributes: { alt: 'Pasted image' }, style: { 'max-width': '100%', display: 'block' } };
      const parent = selected && selected !== editor.getWrapper() ? selected.parent() : editor.getWrapper();
      const at = selected && selected !== editor.getWrapper() ? selected.index() + 1 : undefined;
      const added = parent!.components().add(def, at === undefined ? {} : { at });
      image = Array.isArray(added) ? added[0] : added;
    }
    if (image) {
      editor.select(image);
      image.getEl()?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    setStatus('Image pasted');
  } catch (err) {
    setStatus(`Paste failed: ${(err as Error).message}`, true);
  }
}

// paste events inside the canvas iframe do not reach the main document, so listen in both
document.addEventListener('paste', onPaste);
editor.on('load', () => editor.Canvas.getDocument()?.addEventListener('paste', onPaste, true));

init();
