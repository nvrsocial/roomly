// The Site Builder editor: GrapesJS + the Web Builder AI flow, without any UI of its own.
// Ported from web-builder/src/main.ts. The React view (SiteBuilderView.tsx) owns the buttons,
// status line and overlay and talks to this module through SiteEditorUi.
//
// AI flow per request:
//   1. glm describes the screenshots pasted into the prompt (visual references)
//   2. deepseek reads a short map of the tab and answers with OPERATIONS (ops.ts: move, swap, text,
//      style, attr, insert, replace…); the editor applies them, so the page is not rewritten
//   3. only if it asks: web facts (web_search/read_url), then it plans again
//   4. only for new markup (insert/replace): glm compares before/after screenshots, one re-plan
//   Fallback when deepseek answers "rewrite" (a redesign): the old flow, the block / whole tab is
//   written again as HTML and checked by glm.

import grapesjs, { type Component, type Editor } from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import blocksBasic from 'grapesjs-blocks-basic';
// Text-based CSS parser: the default one goes through the browser CSSOM, which drops shorthand
// properties that use var() (e.g. `background: var(--c-primary)` silently disappears).
import parserPostCss from 'grapesjs-parser-postcss';
import { describeReference, editHtml, type PagePart, type Progress } from './ai';
import { factsForEdit, verifyEdit } from './verify';
import { isStopped, setRunSignal, StoppedError } from './llm';
import { applyOps, needsVisualCheck, pageMap, planOps, resolveOpPhotos, type ApplyReport, type Op, type PageMap, type Plan } from './ops';
import { mountSlot, unmountSlot } from './slotPreview';
import { SLOT_NAMES, slotHtml } from './standardPage';
// the participant app's own styles, so its live screens look the same in the canvas
import themeCss from '@eventscape/ui/src/theme.css?raw';
import participantCss from '../../../participant/src/participant.css?raw';

export interface SitePageData {
  html: string;
  css: string;
  fonts: string[];
}

export interface SiteEditorUi {
  setStatus(text: string, isError?: boolean): void;
  /** withOverlay: a blocking progress overlay over the phone (AI calls take 10–60 s) */
  setBusy(busy: boolean, withOverlay?: boolean): void;
  /** compact overlay: the page is being written into the phone, let the user watch it */
  setOverlayCompact(compact: boolean): void;
  onShotsChange(thumbs: string[]): void;
  /** whether the page differs from what is published (or from the standard, when nothing is) */
  onDirty(dirty: boolean): void;
  /** the selected element (null when nothing, or the page itself, is selected); slot = a live app screen */
  onSelect(selection: { name: string; slot: boolean } | null): void;
  /** the page's top-level sections changed (added, removed, moved, renamed or selected) */
  onSectionsChange(sections: PageSection[]): void;
}

/** One top-level part of the page, as a manager sees it in Page layers. */
export interface PageSection {
  id: string;
  name: string;
  /** filled with live data by the app (announcements, a live app screen) */
  live: boolean;
  /** event phases it is shown in; empty = always */
  phases: string[];
  /** it, or something inside it, is selected */
  selected: boolean;
}

export interface SiteEditorContainers {
  canvas: HTMLElement;
  blocks: HTMLElement;
  styles: HTMLElement;
}

const MAX_SHOTS = 5;

interface Shot {
  blob: Blob;
  thumb: string; // object URL for the chip
  note: Promise<string>; // glm description, started right after pasting
}

// Small wireframe icons (24x24) for the block cards.
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

/** Ready-made Roomly pieces, in the standard page's classes (see standardPage.ts). */
function addRoomlyBlocks(editor: Editor) {
  const bm = editor.BlockManager;
  const category = 'Roomly';
  const blocks: Array<[string, string, string, string]> = [
    [
      'roomly-card',
      'Card',
      `<section class="rp-card" data-roomly-phases="before during after"><h3 class="rp-h">New section</h3><p class="rp-text">Write something useful for participants.</p></section>`,
      svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 10h10M7 14h6"/>'),
    ],
    [
      'roomly-ask',
      'Ask AI button',
      `<section class="rp-card rp-card-accent" data-roomly-name="Ask AI" data-roomly-phases="before during after"><div class="rp-row"><div><div class="rp-strong">Questions?</div><p class="rp-text">The event assistant answers from live event data.</p></div><a class="rp-btn" href="#ask" data-roomly-tab="ask">Ask AI →</a></div></section>`,
      svg('<path d="M12 3l1.8 4.6L18.5 9.4l-4.7 1.8L12 16l-1.8-4.8L5.5 9.4l4.7-1.8L12 3z"/>'),
    ],
    [
      'roomly-agenda-link',
      'Agenda button',
      `<a class="rp-btn" href="#agenda" data-roomly-tab="agenda">Open the agenda →</a>`,
      svg('<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9h18M8 2.5v4M16 2.5v4"/>'),
    ],
  ];
  for (const [id, label, content, media] of blocks) bm.add(id, { label, media, category, content });

  // Live app parts: filled by the app, so they keep working on any tab page
  const live = 'Live app parts';
  const icons: Record<string, string> = {
    agenda: svg('<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9h18M7 13h2M11 13h6M7 16.5h2M11 16.5h6"/>'),
    materials: svg('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
    meals: svg('<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2"/>'),
    ask: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'),
  };
  bm.add('roomly-announcements', {
    label: 'Announcements',
    category: live,
    media: svg('<path d="M4 10v4h3l5 4V6L7 10H4z"/><path d="M16 9a4 4 0 0 1 0 6"/>'),
    content: `<section class="rp-anns" data-roomly-name="Announcements" data-roomly-live="announcements" data-roomly-phases="before during after"><div class="rp-ann" data-roomly-item><div class="rp-ann-meta">● Live Announcement · <span data-roomly-field="author">Organizers</span></div><div class="rp-ann-text" data-roomly-field="message">Announcements from Live Control appear here.</div></div></section>`,
  });
  for (const slot of Object.keys(SLOT_NAMES) as Array<keyof typeof SLOT_NAMES>) {
    bm.add(`roomly-slot-${slot}`, { label: SLOT_NAMES[slot], category: live, media: icons[slot], content: slotHtml(slot) });
  }
}

/**
 * A live app screen (data-roomly-slot). It is saved as an empty element; in the canvas the app's real
 * screen is shown inside it (slotPreview.tsx). Children the AI may write into it are dropped.
 */
function addSlotType(editor: Editor) {
  const hosts = new WeakMap<object, HTMLElement>();
  editor.DomComponents.addType('roomly-slot', {
    isComponent: (el: HTMLElement) => (el?.getAttribute?.('data-roomly-slot') ? { type: 'roomly-slot' } : undefined),
    model: {
      defaults: { droppable: false, editable: false, name: 'Live part' },
      init(this: Component) {
        this.components().reset();
      },
    },
    view: {
      onRender(this: any) {
        const old = hosts.get(this);
        if (old) unmountSlot(old);
        const host = this.el.ownerDocument.createElement('div');
        host.className = 'roomly-slot-preview';
        this.el.appendChild(host);
        hosts.set(this, host);
        mountSlot(this.el.getAttribute('data-roomly-slot') ?? '', host);
      },
      removed(this: any) {
        const host = hosts.get(this);
        if (host) unmountSlot(host);
        hosts.delete(this);
      },
    },
  });
}

// ---------- the look of a live app screen: --dt-* variables set on the slot ----------
export type SlotCorners = 'small' | 'medium' | 'round';
export type SlotCards = 'shadow' | 'flat';
export interface SlotLook {
  accent: string;
  corners: SlotCorners;
  cards: SlotCards;
}
const DEFAULT_ACCENT = '#e20074';
const RADII: Record<SlotCorners, [string, string, string]> = {
  small: ['4px', '6px', '8px'],
  medium: ['8px', '12px', '14px'],
  round: ['12px', '18px', '22px'],
};
const DEFAULT_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 24px -12px rgba(0, 0, 0, 0.16)';

/** Mixes a #rrggbb color with white: amount 0 = white, 1 = the color. */
function tint(hex: string, amount: number): string {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return hex;
  const mix = (c: string) => Math.round(255 - (255 - parseInt(c, 16)) * amount).toString(16).padStart(2, '0');
  return `#${mix(m[1])}${mix(m[2])}${mix(m[3])}`;
}

function lookToStyle(look: SlotLook): Record<string, string> {
  const [sm, md, lg] = RADII[look.corners];
  return {
    '--dt-magenta': look.accent,
    '--dt-magenta-hover': look.accent,
    '--dt-magenta-light': look.accent,
    '--dt-magenta-soft': tint(look.accent, 0.12),
    '--dt-magenta-border': tint(look.accent, 0.38),
    '--dt-radius-sm': sm,
    '--dt-radius-md': md,
    '--dt-radius-lg': lg,
    '--dt-shadow': look.cards === 'flat' ? 'none' : DEFAULT_SHADOW,
  };
}

function styleToLook(style: Record<string, unknown>): SlotLook {
  const accent = String(style['--dt-magenta'] || DEFAULT_ACCENT);
  const lg = String(style['--dt-radius-lg'] || '14px');
  const corners = (Object.keys(RADII) as SlotCorners[]).find((k) => RADII[k][2] === lg) ?? 'medium';
  return { accent, corners, cards: style['--dt-shadow'] === 'none' ? 'flat' : 'shadow' };
}

/** For the AI's screenshot check: an empty slot would look like a hole, so it gets a labelled box. */
function withSlotPlaceholders(part: PagePart): PagePart {
  const html = part.html.replace(
    /<(\w+)([^>]*\sdata-roomly-slot="([\w-]+)"[^>]*)>\s*<\/\1>/g,
    (_m, tag: string, attrs: string, name: string) =>
      `<${tag}${attrs}><div style="padding:48px 16px;border:2px dashed #57b386;border-radius:12px;color:#0a7a4a;text-align:center;font:600 14px sans-serif">Live ${name} screen (filled by the app)</div></${tag}>`,
  );
  return { ...part, html };
}

export function createSiteEditor(els: SiteEditorContainers, ui: SiteEditorUi, initial: SitePageData) {
  let fonts = [...initial.fonts];
  let loadedSignature = '';
  let loadedDirty = false;
  let destroyed = false; // late GrapesJS events after destroy() must not touch the editor

  const editor = grapesjs.init({
    container: els.canvas,
    height: '100%',
    width: 'auto',
    fromElement: false,
    storageManager: false, // saving goes through the dev-api (Publish)
    panels: { defaults: [] }, // no GrapesJS toolbar: Studio has its own buttons
    blockManager: { appendTo: els.blocks },
    selectorManager: { componentFirst: true },
    styleManager: { appendTo: els.styles },
    deviceManager: { devices: [{ id: 'phone', name: 'Phone', width: '' }] },
    canvas: { styles: fonts },
    // the participant app's styles (for the live screens), then selection / hover outlines in the brand color
    canvasCss: `${themeCss}
      ${participantCss}
      body { margin: 0; background: #f4f4f4; font-family: var(--dt-font-sans); color: var(--dt-text); }
      body .rp-page { min-height: 100vh; } /* fill the phone screen in the editor (beats the page's own 100%) */
      /* editor only: a 30px strip on top of each live part holds the LIVE badge and the block toolbar,
         so they do not cover the screen inside (the participant site has no strip) */
      [data-roomly-slot] { position: relative; min-height: 48px; padding-top: 30px !important; }
      [data-roomly-slot] .roomly-slot-preview { pointer-events: none; }
      /* Ask AI fills the screen like in the app, so its input sits at the bottom */
      .rp-page-ask { display: flex; flex-direction: column; }
      [data-roomly-slot="ask"] > .roomly-slot-preview { flex: 1; display: flex; flex-direction: column; }
      /* in the app the chat input sticks 59px up, above the tab bar; here the tab bar is outside the canvas */
      [data-roomly-slot="ask"] > .roomly-slot-preview form { bottom: 0 !important; }
      /* centred: the block's name badge sits on the left and its toolbar on the right of the strip */
      [data-roomly-slot]::after { content: 'LIVE'; position: absolute; top: 7px; left: 50%; transform: translateX(-50%); z-index: 5; padding: 2px 8px; border-radius: 999px;
        background: #0a7a4a; color: #fff; font: 800 10px/1.4 Figtree, sans-serif; letter-spacing: .04em; pointer-events: none; }
      html { scrollbar-width: none; }
      .gjs-selected { outline: 2px solid #e20074 !important; outline-offset: -2px; }
      .gjs-hovered { outline: 1px dashed rgba(226,0,116,.6) !important; outline-offset: -1px; }
      .gjs-dashed *[data-gjs-highlightable] { outline-color: rgba(226,0,116,.25); }`,
    assetManager: { upload: false, embedAsBase64: true }, // uploaded photos are embedded into the page
    plugins: [parserPostCss, blocksBasic],
    pluginsOpts: {
      [blocksBasic as unknown as string]: { blocks: ['text', 'image', 'link', 'column1', 'column2'], flexGrid: true },
    },
  });
  addSlotType(editor);
  addRoomlyBlocks(editor);
  Object.assign(window as any, { siteEditor: editor }); // debugging in the console

  editor.on('update', () => {
    if (destroyed) return;
    // GrapesJS also reports updates a moment after a load: only real differences count
    ui.onDirty(loadedDirty || signature() !== loadedSignature);
  });
  editor.on('component:selected component:deselected', () => {
    if (destroyed) return;
    const sel = editor.getSelected();
    if (!sel || sel === editor.getWrapper() || sel === pageRoot()) return ui.onSelect(null);
    const section = selectedSection();
    // a whole section: its name; something inside one: "Text in Hero"
    const name = !section || section === sel ? displayName(sel) : `${elementKind(sel)} in ${displayName(section)}`;
    ui.onSelect({ name, slot: sel.is('roomly-slot') });
  });

  // ---------- Page layers: the page's sections with readable names (not the HTML tree) ----------
  function sectionList(): Component[] {
    return pageRoot().components().models as Component[];
  }

  /** The top-level section that contains the selected element. */
  function selectedSection(): Component | undefined {
    const root = pageRoot();
    for (let c: Component | undefined = editor.getSelected(); c; c = c.parent()) {
      if (c.parent() === root) return c;
    }
    return undefined;
  }

  let sectionsFrame = 0;
  function emitSections() {
    cancelAnimationFrame(sectionsFrame);
    sectionsFrame = requestAnimationFrame(() => {
      if (destroyed) return;
      const current = selectedSection();
      ui.onSectionsChange(
        sectionList().map((c) => {
          const attrs = c.getAttributes();
          const phases = String(attrs['data-roomly-phases'] ?? '').split(/\s+/).filter(Boolean);
          return {
            id: c.ccid,
            name: displayName(c),
            live: attrs['data-roomly-live'] === 'announcements' || c.is('roomly-slot') || c.find('[data-roomly-slot]').length > 0,
            phases: phases.length >= 3 ? [] : phases,
            selected: c === current,
          };
        }),
      );
    });
  }
  editor.on('load component:add component:remove component:update component:selected component:deselected', emitSections);

  function findSection(id: string) {
    return sectionList().find((c) => c.ccid === id);
  }

  function selectSection(id: string) {
    const c = findSection(id);
    if (!c) return;
    editor.select(c);
    // scroll only the phone's canvas (scrollIntoView would also scroll the Studio page)
    const el = c.getEl();
    const win = el?.ownerDocument.defaultView;
    if (el && win) win.scrollTo({ top: el.getBoundingClientRect().top + win.scrollY - 12, behavior: 'smooth' });
  }

  /** Look of the selected live app screen, or null when the selection is not one. */
  function getSlotLook(): SlotLook | null {
    const sel = editor.getSelected();
    return sel?.is('roomly-slot') ? styleToLook(sel.getStyle()) : null;
  }

  /** Changes the look of the selected live app screen (its --dt-* variables). */
  function setSlotLook(patch: Partial<SlotLook>): SlotLook | null {
    const sel = editor.getSelected();
    if (!sel?.is('roomly-slot')) return null;
    const look = { ...styleToLook(sel.getStyle()), ...patch };
    sel.addStyle(lookToStyle(look));
    return look;
  }

  /** Moves a section to position `to` in the page (one undo step). */
  function moveSection(id: string, to: number) {
    const c = findSection(id);
    const root = pageRoot();
    if (!c || to < 0 || to >= sectionList().length || c.index() === to) return;
    c.remove({ temporary: true });
    root.components().add(c, { at: to });
    editor.select(c);
    emitSections();
  }

  /**
   * Replaces the whole page (no undo back to the previous page). `dirty`: the page itself is already
   * unpublished work (a kept draft), so it stays "unpublished" even without new changes.
   */
  function load(page: SitePageData, dirty = false) {
    fonts = [...page.fonts];
    editor.select(undefined);
    editor.setStyle(page.css); // replaces ALL rules: nothing from the previously open tab stays
    editor.setComponents(page.html);
    useCanvasFonts(fonts);
    editor.UndoManager.clear();
    loadedSignature = signature();
    loadedDirty = dirty;
  }

  /** The page as it would be saved; compared with the loaded one to know whether anything changed. */
  function signature() {
    return `${editor.getHtml()}\n${editor.getCss({ avoidProtected: true }) ?? ''}`;
  }

  function getPage(): SitePageData {
    const html = editor
      .getHtml()
      .replace(/^\s*<body[^>]*>/i, '')
      .replace(/<\/body>\s*$/i, '')
      .trim();
    return { html, css: editor.getCss({ avoidProtected: true }) ?? '', fonts };
  }

  /** Loads Google Fonts into the canvas iframe. */
  function useCanvasFonts(urls: string[]) {
    const doc = editor.Canvas.getDocument();
    if (!doc) return;
    for (const url of urls) {
      if (doc.querySelector(`link[href="${url}"]`)) continue;
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      doc.head.appendChild(link);
    }
  }
  editor.on('load', () => {
    useCanvasFonts(fonts);
    editor.Canvas.getDocument()?.addEventListener('paste', onPaste, true);
  });

  // ---------- screenshots attached to the prompt (Ctrl+V into the field, several allowed) ----------
  let shots: Shot[] = [];
  const emitShots = () => ui.onShotsChange(shots.map((s) => s.thumb));

  function addShot(blob: Blob) {
    if (shots.length >= MAX_SHOTS) {
      ui.setStatus(`Up to ${MAX_SHOTS} screenshots — remove one first`, true);
      return;
    }
    const note = downscale(blob, 1600).then(describeReference);
    note.catch(() => undefined); // errors are reported when the note is used
    shots.push({ blob, thumb: URL.createObjectURL(blob), note });
    emitShots();
    ui.setStatus(`${shots.length} screenshot${shots.length > 1 ? 's' : ''} attached as reference`);
  }

  function removeShot(index: number) {
    const shot = shots[index];
    if (!shot) return;
    URL.revokeObjectURL(shot.thumb);
    shots = shots.filter((s) => s !== shot);
    emitShots();
  }

  function clearShots() {
    shots.forEach((s) => URL.revokeObjectURL(s.thumb));
    shots = [];
    emitShots();
  }

  /** glm descriptions of all attached screenshots, numbered; '' when nothing is attached. */
  async function referenceNote(): Promise<string> {
    if (!shots.length) return '';
    ui.setStatus(`Reading ${shots.length} attached screenshot${shots.length > 1 ? 's' : ''} (glm)…`);
    const notes = await Promise.all(shots.map((s) => s.note.catch(() => '')));
    const ok = notes.map((n, i) => (n ? `Screenshot ${i + 1}:\n${n}` : '')).filter(Boolean);
    if (!ok.length) throw new Error('could not read the attached screenshots');
    return ok.join('\n\n');
  }

  // ---------- AI: edit the selected block or the whole page ----------
  /** The AI run in progress; stopPrompt() aborts it. */
  let run: AbortController | null = null;

  /**
   * Stop: aborts every request of the run (model, web tools, screenshots, photos) and the page goes
   * back to how it was before the run. A block is only replaced at the very end, and the streamed
   * whole-tab preview is reverted by stream.abort(), so nothing of the run stays.
   */
  function stopPrompt() {
    run?.abort();
  }

  /** Returns true when the page was changed. */
  async function runPrompt(rawPrompt: string): Promise<boolean> {
    const prompt = rawPrompt.trim() || (shots.length ? 'make it look like the attached screenshots' : '');
    if (!prompt) {
      ui.setStatus('Type what the AI should do first, e.g. "make the hero background dark blue"', true);
      return false;
    }

    const selected = editor.getSelected();
    const isBlock = !!selected && selected !== editor.getWrapper();
    const ctrl = new AbortController();
    run = ctrl;
    setRunSignal(ctrl.signal);
    // every step races against Stop, so the run ends at once even if a request ignores the signal
    const stopped = new Promise<never>((_, reject) => ctrl.signal.addEventListener('abort', () => reject(new StoppedError())));
    stopped.catch(() => undefined);
    const step = <T,>(p: Promise<T>) => Promise.race([p, stopped]);
    ui.setBusy(true, true);
    ui.setStatus(isBlock ? 'AI is editing the selected block…' : 'AI is editing the page…');
    try {
      const reference = await step(referenceNote());
      let request = prompt;
      if (reference) {
        request += `\n\nThe user attached screenshot(s) as visual reference (described by a vision model, numbered). Follow them where the request refers to them:\n${reference}`;
      }

      // 1) deepseek plans OPERATIONS on a short map of the tab (move, swap, text, style, insert…)
      ui.setStatus('AI is planning the change…');
      const selectedId = isBlock ? selected!.getId() : undefined;
      const currentCss = () => editor.getCss({ avoidProtected: true }) ?? '';
      const map = pageMap(pageRoot(), selectedId);
      let plan = await step(planOps(request, map.text, currentCss()));

      // 2) real facts from the web, only when the planner asks for them
      if (plan.needFacts) {
        ui.setStatus('Looking up facts on the web…');
        const pageText = editor.Canvas.getDocument()?.body.innerText ?? '';
        const facts = await step(factsForEdit(prompt, pageText, (s) => !ctrl.signal.aborted && ui.setStatus(s)));
        if (facts) request += `\n\nFacts found on the web (use these, do not invent other facts):\n${facts}`;
        ui.setStatus('AI is planning the change…');
        plan = await step(planOps(request, map.text, currentCss(), false));
      }

      if (!plan.rewrite) {
        if (!plan.ops.length) {
          ui.setStatus(plan.note ? `AI: ${plan.note}` : 'AI found nothing to change. Try naming the part, e.g. "swap Wi-Fi and Parking".', true);
          return false;
        }
        // 3) the editor applies them; glm looks only at new markup (insert / replace)
        const note = await step(applyPlan(prompt, request, plan, map, selectedId, step, ctrl));
        clearShots();
        ui.setStatus(note);
        return true;
      }

      // Fallback for redesigns: the model writes the block / the whole tab again
      let verdictNote = '';
      if (isBlock) {
        // a block is replaced only once at the end; progress is shown in the overlay
        const part = { html: selected!.toHTML(), css: editor.getCss({ component: selected! }) ?? '' };
        const images = renderedImages(selected!);
        const onProgress = (p: Progress) =>
          !ctrl.signal.aborted &&
          ui.setStatus(
            p.phase === 'images'
              ? 'Analyzing images (glm)…'
              : p.phase === 'photos'
                ? 'Finding photos…'
                : p.phase === 'thinking'
                  ? 'AI is thinking…'
                  : `AI is writing the block… ${p.chars} chars`,
          );
        // 2) minimal edit, 3) glm looks at before/after and may send it back once
        const { result, note } = await step(editWithCheck(prompt, request, part, true, onProgress, images));
        if (ctrl.signal.aborted) throw new StoppedError();
        verdictNote = note;
        const added = replaceComponent(selected!, result);
        if (added) editor.select(added);
      } else {
        const stream = startPageStream();
        try {
          const part = { html: editor.getHtml(), css: editor.getCss({ avoidProtected: true }) ?? '' };
          const onProgress = (p: Progress) => {
            if (!ctrl.signal.aborted) stream.onProgress(p); // no preview render after Stop
          };
          const { result, note } = await step(editWithCheck(prompt, request, part, false, onProgress, renderedImages(editor.getWrapper()!)));
          if (ctrl.signal.aborted) throw new StoppedError();
          verdictNote = note;
          stream.finish(result);
        } catch (err) {
          stream.abort();
          throw err;
        }
      }
      clearShots();
      ui.setStatus(verdictNote || 'Done');
      return true;
    } catch (err) {
      if (ctrl.signal.aborted || isStopped(err)) ui.setStatus('Stopped. Nothing was changed.');
      else ui.setStatus(`AI: ${(err as Error).message}`, true);
      return false;
    } finally {
      run = null;
      setRunSignal(undefined);
      ui.setBusy(false);
    }
  }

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
    const fontLinks = [...(editor.Canvas.getDocument()?.querySelectorAll<HTMLLinkElement>('link[href*="fonts.googleapis"]') ?? [])].map((l) => l.href);
    try {
      ui.setStatus('Checking the result (glm looks at screenshots)…');
      const v1 = await verifyEdit(prompt, withSlotPlaceholders(part), withSlotPlaceholders(result), pageCss, fontLinks);
      if (v1.done) return { result, note: 'Done · checked by glm' };

      ui.setStatus(`glm: not quite — retrying (${v1.problems[0] ?? 'request not visible'})`.slice(0, 120));
      const retry = `${request}\n\nYour previous attempt was checked on screenshots and was NOT good enough:\n${v1.problems
        .map((p) => `- ${p}`)
        .join('\n')}\nFix exactly these problems while applying the request.`;
      result = await editHtml(retry, part, isBlock, onProgress, images);
      ui.setStatus('Re-checking the result (glm)…');
      const v2 = await verifyEdit(prompt, withSlotPlaceholders(part), withSlotPlaceholders(result), pageCss, fontLinks);
      return { result, note: v2.done ? 'Done · fixed after glm review' : `Done, but glm still sees: ${v2.problems[0] ?? 'issues'}` };
    } catch (e) {
      if (isStopped(e)) throw e;
      return { result, note: 'Done (visual check unavailable)' }; // the check is a bonus, never a blocker
    }
  }

  // ---------- AI operations (ops.ts): the usual path ----------

  /** The page as components + CSS, to go back to it or to set it again as one undo step. */
  function capturePage() {
    // a deep copy: toJSON() keeps live child collections (see startPageStream)
    return { json: JSON.parse(JSON.stringify(editor.getComponents())), css: editor.getCss({ avoidProtected: true }) ?? '' };
  }
  type PageCapture = ReturnType<typeof capturePage>;

  function restorePage(p: PageCapture) {
    editor.setComponents(p.json);
    applyCss(p.css); // setComponents() drops the #id rules of removed components
  }

  const silently = (fn: () => void) => editor.UndoManager.skip(fn);

  function fontLinks() {
    return [...(editor.Canvas.getDocument()?.querySelectorAll<HTMLLinkElement>('link[href*="fonts.googleapis"]') ?? [])].map((l) => l.href);
  }

  /**
   * Applies the planned operations, untracked; new markup (insert / replace) is checked by glm and
   * re-planned once if it missed. At the end the page is set again from a capture so the whole
   * request is ONE undo step. Stop or an error puts the page back as it was.
   */
  async function applyPlan(
    prompt: string,
    request: string,
    plan: Plan,
    map: PageMap,
    selectedId: string | undefined,
    step: <T>(p: Promise<T>) => Promise<T>,
    ctrl: AbortController,
  ): Promise<string> {
    const before = capturePage();
    const beforeHtml = currentHtml();
    const apply = (ops: Op[], m: PageMap) => {
      let report: ApplyReport = { applied: 0, skipped: [] };
      silently(() => {
        report = applyOps(ops, { editor, byId: m.byId, root: pageRoot(), replace: replaceComponent });
      });
      return report;
    };
    try {
      let ops = plan.ops;
      if (ops.some((o) => JSON.stringify(o).includes('photo:'))) {
        ui.setStatus('Finding photos…');
        ops = await step(resolveOpPhotos(ops));
      }
      let report = apply(ops, map);
      if (!report.applied) throw new Error(`nothing could be applied (${report.skipped[0] ?? 'no operations'})`);
      let note = plan.note || 'Done';

      if (needsVisualCheck(ops)) {
        try {
          ui.setStatus('Checking the new part (glm looks at screenshots)…');
          const v = await step(
            verifyEdit(
              prompt,
              withSlotPlaceholders({ html: beforeHtml, css: before.css }),
              withSlotPlaceholders({ html: currentHtml(), css: editor.getCss({ avoidProtected: true }) ?? '' }),
              '',
              fontLinks(),
            ),
          );
          if (v.done) note += ' · checked by glm';
          else {
            // back to the start and one more plan with glm's notes
            ui.setStatus(`glm: not quite — retrying (${v.problems[0] ?? 'request not visible'})`.slice(0, 120));
            silently(() => restorePage(before));
            const fresh = pageMap(pageRoot(), selectedId);
            const retry = `${request}\n\nYour previous operations were checked on screenshots and were NOT good enough:\n${v.problems
              .map((p) => `- ${p}`)
              .join('\n')}\nFix exactly these problems.`;
            const plan2 = await step(planOps(retry, fresh.text, editor.getCss({ avoidProtected: true }) ?? '', false));
            let ops2 = plan2.ops;
            if (ops2.some((o) => JSON.stringify(o).includes('photo:'))) ops2 = await step(resolveOpPhotos(ops2));
            report = apply(ops2, fresh);
            if (!report.applied) throw new Error(`the retry could not be applied (${report.skipped[0] ?? 'no operations'})`);
            note = `${plan2.note || plan.note || 'Done'} · fixed after glm review`;
          }
        } catch (e) {
          if (isStopped(e)) throw e;
          if (/could not be applied/.test((e as Error).message)) throw e;
          note += ' (visual check unavailable)';
        }
      }
      if (ctrl.signal.aborted) throw new StoppedError();

      // one undo step: back to `before` silently, then set the result tracked
      const after = capturePage();
      silently(() => restorePage(before));
      restorePage(after);
      const again = selectedId ? editor.getWrapper()?.find(`#${selectedId}`)[0] : undefined;
      if (again) editor.select(again);
      if (report.skipped.length) note += ` · skipped ${report.skipped.length}: ${report.skipped[0]}`;
      return note;
    } catch (e) {
      silently(() => restorePage(before));
      throw e;
    }
  }

  function currentHtml() {
    return editor.getHtml().replace(/^\s*<body[^>]*>/i, '').replace(/<\/body>\s*$/i, '').trim();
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
   * of the element, its descendants and its ancestors.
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
    // a deep copy: toJSON() keeps live child collections, which setComponents() empties,
    // so reverting to it (Stop, or an AI error) used to leave a blank page
    const before = JSON.parse(JSON.stringify(editor.getComponents()));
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
        if (p.phase === 'images') return ui.setStatus('Analyzing images (glm)…');
        if (p.phase === 'photos') return ui.setStatus('Finding photos…');
        if (p.phase === 'thinking') return ui.setStatus('AI is thinking…');
        ui.setStatus(`AI is writing the page… ${p.chars} chars`);
        if (!compact) {
          compact = true;
          ui.setOverlayCompact(true); // let the user watch the page appear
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
      finish(result: PagePart) {
        clearTimeout(timer);
        um.stop();
        setPage(before); // restore the original silently…
        um.start();
        setPage(result.html, result.css); // …so the final result is one undo step
        ui.setOverlayCompact(false);
      },
      abort() {
        clearTimeout(timer);
        um.stop();
        setPage(before);
        um.start();
        ui.setOverlayCompact(false);
      },
    };
  }

  // ---------- paste images from the clipboard (Ctrl+V) ----------
  // - an image is selected      -> its picture is replaced
  // - another element selected  -> the image is inserted right after it
  // - nothing selected          -> the image is added at the end of the page
  // Text pastes are left alone, and so are pastes into input fields (the prompt handles its own).
  async function onPaste(e: ClipboardEvent) {
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('input, textarea')) return;
    const file = clipboardImage(e);
    if (!file) return; // plain text: let the editor handle it
    e.preventDefault();
    e.stopPropagation();
    try {
      // keep PNG (transparency, screenshots), shrink everything to max 1920px to keep the page light
      const src = await downscale(file, 1920, file.type === 'image/png' ? 'image/png' : 'image/jpeg');
      editor.AssetManager.add({ src, name: `pasted-${Date.now()}` });
      const selected = editor.getSelected();
      let image: Component | undefined;
      if (selected?.is('image')) {
        selected.set('src', src);
        image = selected;
      } else {
        const def = { type: 'image', src, attributes: { alt: 'Pasted image' }, style: { 'max-width': '100%', display: 'block', 'border-radius': '12px' } };
        const inPage = selected && selected !== editor.getWrapper();
        const parent = inPage ? selected!.parent() : pageRoot();
        const added = parent!.components().add(def, inPage ? { at: selected!.index() + 1 } : {});
        image = Array.isArray(added) ? added[0] : added;
      }
      if (image) {
        editor.select(image);
        image.getEl()?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      ui.setStatus('Image pasted');
    } catch (err) {
      ui.setStatus(`Paste failed: ${(err as Error).message}`, true);
    }
  }
  /** The .rp-page element (everything lives inside it), or the wrapper if the AI removed it. */
  function pageRoot(): Component {
    const wrapper = editor.getWrapper()!;
    return wrapper.components().find((c: Component) => c.getClasses().includes('rp-page')) ?? wrapper;
  }
  // paste events inside the canvas iframe do not reach the main document: listened to in 'load' above
  document.addEventListener('paste', onPaste);

  load(initial);

  return {
    editor,
    load,
    getPage,
    runPrompt,
    stopPrompt,
    addShot,
    removeShot,
    /** after Publish: the current page is the new "unchanged" state */
    markPublished() {
      loadedSignature = signature();
      loadedDirty = false;
    },
    selectSection,
    moveSection,
    getSlotLook,
    setSlotLook,
    undo: () => editor.UndoManager.undo(),
    redo: () => editor.UndoManager.redo(),
    destroy() {
      destroyed = true;
      cancelAnimationFrame(sectionsFrame);
      document.removeEventListener('paste', onPaste);
      clearShots();
      editor.destroy();
    },
  };
}

export type SiteEditor = ReturnType<typeof createSiteEditor>;

/**
 * A name a manager understands: data-roomly-name (set by the standard page and the Roomly blocks),
 * else the heading inside it, else the start of its text, else "Image" / the element type.
 */
function displayName(c: Component): string {
  const own = c.getAttributes()['data-roomly-name'];
  if (own) return String(own);
  const el = c.getEl();
  const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').replace(/^[\d\W]+(?=\p{L})/u, '').trim();
  const heading = clean(el?.querySelector?.('h1, h2, h3, h4')?.textContent);
  if (heading) return heading.length > 32 ? `${heading.slice(0, 31)}…` : heading;
  if (c.is('image')) return 'Image';
  const text = clean(el?.textContent);
  if (text) return text.length > 28 ? `${text.slice(0, 27)}…` : text;
  const type = c.getName();
  return type === 'Div' || type === 'Section' ? 'Section' : type;
}

/** What kind of element it is, in plain words. */
function elementKind(c: Component): string {
  if (c.is('image')) return 'Image';
  if (c.is('link')) return 'Link';
  const tag = String(c.get('tagName') ?? '').toLowerCase();
  if (/^h[1-6]$/.test(tag)) return 'Heading';
  if (tag === 'button' || c.getClasses().includes('rp-btn')) return 'Button';
  if (tag === 'input') return 'Input field';
  if (c.is('text') || tag === 'p' || tag === 'span') return 'Text';
  return 'Box';
}

function clipboardImage(e: ClipboardEvent): File | null {
  for (const item of Array.from(e.clipboardData?.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}

/** Downscales an image to maxSide px and returns a data URL — fewer tokens, faster request. */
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
