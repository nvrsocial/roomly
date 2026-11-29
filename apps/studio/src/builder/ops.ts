// AI edits as OPERATIONS instead of rewritten HTML.
// The model gets a short map of the open tab (one line per element, with ids) and answers with a
// list of operations: move, swap, remove, duplicate, text, style, attr, insert, replace.
// The editor applies them through GrapesJS, so the rest of the page never passes through the model:
// a swap of two sections is one tiny answer instead of the whole tab written again.
// HTML is written only for NEW content (insert / replace). A full rewrite of the tab is still
// available as a fallback (the model answers {"rewrite": true}) for redesigns.

import type { Component, Editor } from 'grapesjs';
import { chatJson, MODELS } from './llm';
import { hasPhotoQueries, resolvePhotos } from './photos';
import { photoMatches, type PagePart } from './ai';

export type Where = 'before' | 'after' | 'inside-start' | 'inside-end';

export type Op =
  | { op: 'move'; id: string; target: string; where: Where }
  | { op: 'swap'; a: string; b: string }
  | { op: 'remove'; id: string }
  | { op: 'duplicate'; id: string }
  | { op: 'text'; id: string; text: string }
  | { op: 'style'; id?: string; selector?: string; style: Record<string, string> }
  | { op: 'attr'; id: string; name: string; value: string | null }
  | { op: 'insert'; target: string; where: Where; html: string; css?: string }
  | { op: 'replace'; id: string; html: string; css?: string };

export interface Plan {
  ops: Op[];
  /** the request needs the whole tab written again (redesign): use the old HTML rewrite */
  rewrite?: boolean;
  /** the request needs real-world facts from the web first */
  needFacts?: boolean;
  /** one short sentence for the status line */
  note?: string;
}

// ---------- the page map the model reads ----------

/** Tags whose content is treated as text: their inline children are not listed separately. */
const INLINE = new Set(['b', 'strong', 'i', 'em', 'u', 'small', 'span', 'br', 'a', 'sup', 'sub', 'mark', 'code']);
const MAX_LINES = 400;

function tagOf(c: Component): string {
  return String(c.get('tagName') ?? 'div').toLowerCase();
}

function isTextNode(c: Component): boolean {
  return c.get('type') === 'textnode';
}

/** Only text (and inline formatting) inside: the `text` operation can replace its content. */
function isTextLeaf(c: Component): boolean {
  const kids = c.components().models as Component[];
  if (!kids.length) return !!c.getEl()?.textContent?.trim();
  return kids.every((k) => isTextNode(k) || (INLINE.has(tagOf(k)) && isTextLeaf(k)));
}

const short = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export interface PageMap {
  text: string;
  byId: Map<string, Component>;
}

/**
 * One line per element, indented by depth:
 *   #a9x1 <section.rp-card> name="Wi-Fi" phases="before during" text: "Wi-Fi SSID: DT-Guest"
 * Live app screens are listed without children; text leaves show their text.
 */
export function pageMap(root: Component, selectedId?: string): PageMap {
  const byId = new Map<string, Component>();
  const lines: string[] = [];
  const walk = (c: Component, depth: number) => {
    for (const child of c.components().models as Component[]) {
      if (isTextNode(child)) continue;
      if (lines.length >= MAX_LINES) {
        if (lines[lines.length - 1] !== '…') lines.push('…');
        return;
      }
      const id = child.getId();
      byId.set(id, child);
      const attrs = child.getAttributes();
      const classes = child.getClasses().filter((x: string) => !x.startsWith('gjs-'));
      const parts = [`#${id}`, `<${tagOf(child)}${classes.length ? `.${classes.join('.')}` : ''}>`];
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'id' || k === 'class' || k === 'style') continue;
        if (k === 'src') parts.push(`src="${String(v).startsWith('data:') ? '[uploaded image]' : short(String(v), 80)}"`);
        else if (k.startsWith('data-roomly-') || ['href', 'alt', 'name', 'type', 'placeholder'].includes(k)) {
          parts.push(`${k.replace('data-roomly-', '')}="${short(String(v), 60)}"`);
        }
      }
      const slot = child.is('roomly-slot');
      const leaf = !slot && isTextLeaf(child);
      if (slot) parts.push('[LIVE APP SCREEN, filled by the app]');
      else if (leaf) parts.push(`text: "${short(child.getEl()?.textContent ?? '', 90)}"`);
      if (id === selectedId) parts.push('◀ SELECTED');
      lines.push(`${'  '.repeat(depth)}${parts.join(' ')}`);
      if (!slot && !leaf) walk(child, depth + 1);
    }
  };
  walk(root, 0);
  return { text: lines.join('\n') || '(empty page)', byId };
}

// ---------- asking the model ----------

const OPS_RULES = `You edit ONE tab (screen) of a mobile event web app in a visual editor, shown about 360px wide on a phone.
You do NOT rewrite the page. You answer with a short list of OPERATIONS that the editor applies.
Everything you do not touch stays exactly as it is.

INPUT
- PAGE MAP: one line per element, indented by nesting. "#id" is the handle you use in operations.
  "text:" = the element only holds text. "◀ SELECTED" = the element the user selected:
  words like "this", "it", "here", "the selected" refer to it.
- CSS of the page (selectors are mostly ids like #a9x1 and classes like .rp-card).

OPERATIONS (JSON objects)
- {"op":"move","id":"X","target":"Y","where":"before"|"after"|"inside-start"|"inside-end"}  move X next to / into Y
- {"op":"swap","a":"X","b":"Y"}                         swap the places of X and Y
- {"op":"remove","id":"X"}
- {"op":"duplicate","id":"X"}                           a copy right after X
- {"op":"text","id":"X","text":"New text"}              only for elements marked text:
- {"op":"style","id":"X","style":{"color":"#e20074","padding":"20px"}}    CSS of one element ("" removes a property)
- {"op":"style","selector":".rp-card","style":{"border-radius":"20px"}}  CSS of a class rule (all elements with it)
- {"op":"attr","id":"X","name":"href","value":"https://..."}             (null removes the attribute)
- {"op":"insert","target":"Y","where":"after","html":"<section class=\\"rp-card\\">...</section>","css":"..."}  NEW content only
- {"op":"replace","id":"X","html":"...","css":"..."}    rebuild one element when the smaller operations cannot do it

RULES
1. Use the fewest, smallest operations. Prefer move/swap/text/style/attr over insert/replace.
   Never use replace just to move, restyle or retext something.
2. Only use ids that exist in the PAGE MAP. Never change id attributes or data-roomly-* attributes.
3. Do not reword, translate or restyle anything the request does not ask for.
4. New HTML (insert/replace): no <script>, no JavaScript, no <html>/<head>/<body>; English texts unless asked;
   readable on a phone (no fixed widths wider than the screen, no tiny text); reuse the page's classes
   (rp-card, rp-h, rp-text, rp-btn …) so it matches. In css use ids or new classes of your NEW elements only.
   Images: you do not know real image URLs, never invent one; write src="photo:short English search query"
   with a matching alt (background: url('photo:...')). Real photos are filled in automatically.
5. Elements with data-roomly-* are wired live by the app. [LIVE APP SCREEN] elements are rendered by the app:
   never write content inside them; you may move them, and restyle the screen inside with CSS custom
   properties on their id: --dt-magenta (accent), --dt-magenta-light (accent text), --dt-magenta-soft,
   --dt-magenta-border, --dt-bg-card (cards), --dt-bg-input, --dt-border, --dt-text, --dt-text-secondary,
   --dt-text-muted, --dt-radius-sm/-md/-lg (corners), --dt-shadow ("none" = flat), --dt-font-sans.
6. If the request needs real-world facts you were not given (names, dates, addresses, prices, a real
   organisation), answer {"needFacts":true,"ops":[]} and nothing else.
7. Only if the request is a redesign of the whole tab (new layout/look of most of the page, "make it look like
   the screenshot", a new page from scratch) answer {"rewrite":true,"ops":[]}.
8. If the request cannot be done or the target does not exist, answer {"ops":[],"note":"why, in one sentence"}.

OUTPUT: ONLY a JSON object, no markdown:
{"ops":[...],"note":"what you changed, one short sentence in English"}

EXAMPLE
Map: #s1 <section.rp-card> name="Wi-Fi"  /  #s2 <section.rp-card> name="Parking"  /  #t1 <h3.rp-h> text: "Parking"
Request: "swap wifi and parking and make the parking title magenta"
Answer: {"ops":[{"op":"swap","a":"s1","b":"s2"},{"op":"style","id":"t1","style":{"color":"#e20074"}}],"note":"Swapped Wi-Fi and Parking, Parking title is magenta."}`;

const MAX_CSS = 8000;

export async function planOps(request: string, map: string, css: string, allowFacts = true): Promise<Plan> {
  // uploaded photos are base64: never send them to the text model
  const slimCss = css.replace(/data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/gi, 'uploaded-image');
  const plan = await chatJson<Plan>(
    MODELS.text,
    [
      { role: 'system', content: OPS_RULES },
      {
        role: 'user',
        content: [
          `PAGE MAP:\n${map}`,
          `CSS:\n${slimCss.length > MAX_CSS ? `${slimCss.slice(0, MAX_CSS)}\n/* … more rules not shown */` : slimCss || '(none)'}`,
          allowFacts ? '' : 'Web facts were already looked up (see the request). Do not answer needFacts.',
          `REQUEST: ${request}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
      },
    ],
    { effort: 'low', temperature: 0.1 },
  );
  return {
    ops: Array.isArray(plan.ops) ? plan.ops.filter((o) => o && typeof o === 'object' && typeof o.op === 'string') : [],
    rewrite: plan.rewrite === true,
    needFacts: allowFacts && plan.needFacts === true,
    note: typeof plan.note === 'string' ? plan.note : undefined,
  };
}

/** Turns photo:<query> references in the operations into real photos. */
export async function resolveOpPhotos(ops: Op[]): Promise<Op[]> {
  const json = JSON.stringify(ops);
  if (!hasPhotoQueries(json)) return ops;
  return JSON.parse(await resolvePhotos(json, photoMatches)) as Op[];
}

/** insert/replace write new markup: worth a look by glm. The others are predictable. */
export function needsVisualCheck(ops: Op[]): boolean {
  return ops.some((o) => o.op === 'insert' || o.op === 'replace');
}

// ---------- applying ----------

export interface ApplyEnv {
  editor: Editor;
  byId: Map<string, Component>;
  /** the tab's root element (.rp-page): never moved or removed */
  root: Component;
  /** swaps a component for new markup, keeping its CSS (siteEditor's replaceComponent) */
  replace(c: Component, part: PagePart): Component | undefined;
}

export interface ApplyReport {
  applied: number;
  skipped: string[];
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** No scripts or inline event handlers in model-written markup. */
function safeHtml(html: string): string {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<\/?(html|head|body)[^>]*>/gi, '');
}

function contains(a: Component, b: Component): boolean {
  for (let p: Component | undefined = b; p; p = p.parent()) if (p === a) return true;
  return false;
}

/** Puts `c` (already detached, or new markup) at `where` relative to `target`. */
function place(c: Component | string, target: Component, where: Where): Component | undefined {
  let added: Component | Component[];
  if (where === 'inside-start' || where === 'inside-end') {
    added = target.components().add(c as any, where === 'inside-start' ? { at: 0 } : {});
  } else {
    const parent = target.parent();
    if (!parent) return undefined;
    added = parent.components().add(c as any, { at: target.index() + (where === 'after' ? 1 : 0) });
  }
  return Array.isArray(added) ? added[0] : added;
}

/** Applies the operations in order. Bad ones are skipped (with a reason), never half-applied. */
export function applyOps(ops: Op[], env: ApplyEnv): ApplyReport {
  const { editor, byId, root } = env;
  const report: ApplyReport = { applied: 0, skipped: [] };
  const get = (id: unknown) => byId.get(String(id ?? '').replace(/^#/, ''));
  const movable = (c?: Component) => !!c && c !== root && contains(root, c) && c !== editor.getWrapper();
  const where = (w: unknown): Where => (['before', 'after', 'inside-start', 'inside-end'].includes(String(w)) ? (w as Where) : 'after');
  const skip = (o: Op, why: string) => report.skipped.push(`${o.op}: ${why}`);

  for (const o of ops) {
    try {
      switch (o.op) {
        case 'move': {
          const c = get(o.id);
          const t = get(o.target);
          if (!movable(c) || !t || c === t) { skip(o, 'unknown element'); break; }
          const w = where(o.where);
          if (contains(c!, t)) { skip(o, 'cannot move an element into itself'); break; }
          if (w.startsWith('inside') && t.is('roomly-slot')) { skip(o, 'a live screen has no children'); break; }
          if (!w.startsWith('inside') && t === root) { skip(o, 'target is the page itself'); break; }
          c!.remove({ temporary: true });
          place(c!, t, w);
          break;
        }
        case 'swap': {
          const a = get(o.a);
          const b = get(o.b);
          if (!movable(a) || !movable(b) || a === b) { skip(o, 'unknown element'); break; }
          if (contains(a!, b!) || contains(b!, a!)) { skip(o, 'one element is inside the other'); break; }
          // a marker keeps a's place while a moves to b and b moves to where a was
          const marker = place({ tagName: 'span' } as any, a!, 'before')!;
          a!.remove({ temporary: true });
          place(a!, b!, 'before');
          b!.remove({ temporary: true });
          place(b!, marker, 'before');
          marker.remove();
          break;
        }
        case 'remove': {
          const c = get(o.id);
          if (!movable(c)) { skip(o, 'unknown element'); break; }
          c!.remove();
          break;
        }
        case 'duplicate': {
          const c = get(o.id);
          if (!movable(c)) { skip(o, 'unknown element'); break; }
          place(c!.clone(), c!, 'after');
          break;
        }
        case 'text': {
          const c = get(o.id);
          if (!c || typeof o.text !== 'string') { skip(o, 'unknown element'); break; }
          if (!isTextLeaf(c)) { skip(o, 'element holds more than text'); break; }
          c.components().reset();
          c.components(escapeHtml(o.text));
          break;
        }
        case 'style': {
          const style = Object.fromEntries(
            Object.entries(o.style ?? {}).map(([k, v]) => [k.trim(), String(v ?? '').replace(/;+\s*$/, '').trim()]),
          );
          if (!Object.keys(style).length) { skip(o, 'no properties'); break; }
          if (o.id) {
            const c = get(o.id);
            if (!c) { skip(o, 'unknown element'); break; }
            const next = { ...c.getStyle(), ...style } as Record<string, string>;
            for (const k of Object.keys(next)) if (next[k] === '') delete next[k];
            c.setStyle(next);
          } else if (o.selector && !/[{}@<]/.test(o.selector)) {
            const rule = editor.Css.getRule(o.selector);
            const next = { ...(rule?.getStyle() ?? {}), ...style } as Record<string, string>;
            for (const k of Object.keys(next)) if (next[k] === '') delete next[k];
            editor.Css.setRule(o.selector, next);
          } else {
            skip(o, 'no element or selector');
          }
          break;
        }
        case 'attr': {
          const c = get(o.id);
          const name = String(o.name ?? '').trim().toLowerCase();
          if (!c) { skip(o, 'unknown element'); break; }
          if (!name || name === 'id' || name === 'style' || name === 'class' || name.startsWith('on') || name.startsWith('data-roomly-')) {
            skip(o, `attribute ${name || '?'} is protected`);
            break;
          }
          if (o.value == null) {
            c.removeAttributes(name);
            break;
          }
          const value = String(o.value);
          if (/^\s*javascript:/i.test(value)) { skip(o, 'javascript links are not allowed'); break; }
          if (name === 'src' && c.is('image')) c.set('src', value);
          else c.addAttributes({ [name]: value });
          break;
        }
        case 'insert': {
          const t = get(o.target) ?? root;
          const w = t === root ? 'inside-end' : where(o.where);
          if (w.startsWith('inside') && t.is('roomly-slot')) { skip(o, 'a live screen has no children'); break; }
          const html = safeHtml(o.html);
          if (!/<[a-z]/i.test(html)) { skip(o, 'no markup'); break; }
          place(html, t, w);
          if (o.css?.trim()) editor.Css.addRules(o.css);
          break;
        }
        case 'replace': {
          const c = get(o.id);
          const html = safeHtml(o.html);
          if (!movable(c) || !/<[a-z]/i.test(html)) { skip(o, 'unknown element or no markup'); break; }
          env.replace(c!, { html, css: o.css ?? '' });
          break;
        }
        default:
          skip(o, 'unknown operation');
          continue;
      }
    } catch (e) {
      skip(o, (e as Error).message);
    }
  }
  report.applied = ops.length - report.skipped.length;
  return report;
}
