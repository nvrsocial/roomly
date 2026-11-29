// Technician-only pages (the Admin never sees them):
//   SiteCodeView   – HTML and CSS of every participant tab, edited as code, Publish / Reset per tab
//   EventDataView  – everything the dev-api stores about the event, one JSON section at a time
//   AppSourceView  – the participant app's source code, read only (Studio dev server, server/appSource.ts)
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SITE_TABS, type EventSnapshot, type SiteTab } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { Badge, Button, PageHead, Segmented } from '@eventscape/ui';
import { buildStandardPage, STANDARD_FONTS } from './builder/standardPage';

const TAB_LABELS: Record<SiteTab, string> = {
  home: 'Home',
  agenda: 'Agenda',
  materials: 'Materials',
  meals: 'Coupons',
  ask: 'Ask AI',
  settings: 'Settings',
};

/** The server answers errors as {"error": "..."}; show only the message. */
function errorText(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  try {
    return JSON.parse(raw).error || raw;
  } catch {
    return raw;
  }
}

function copy(text: string) {
  void navigator.clipboard?.writeText(text);
}

function downloadText(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Short status line under an editor: green when fine, red when not. */
function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <span className={`es-tc-status ${ok ? 'ok' : 'bad'}`}>{children}</span>;
}

// ---------------------------------------------------------------------------------------------
// 1. Site code
// ---------------------------------------------------------------------------------------------

type Draft = { html: string; css: string };

/** Live parts of a page: data-roomly-slot="agenda" → "slot agenda", data-roomly-live="phase" → "phase". */
function liveParts(html: string): string[] {
  const found = [...html.matchAll(/data-roomly-(slot|live|form|tab)="([^"]+)"/g)].map((m) =>
    m[1] === 'live' ? m[2] : `${m[1]} ${m[2]}`
  );
  return [...new Set(found)];
}

// Site Builder saves a page as one long line. These two put it on readable lines; running them
// again on their own output changes nothing, so "dirty" can compare formatted text.

const BLOCK_TAGS = new Set([
  'html', 'head', 'body', 'div', 'section', 'header', 'footer', 'main', 'nav', 'article', 'aside', 'form', 'fieldset',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'figure', 'figcaption', 'blockquote',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'details', 'summary', 'style', 'script', 'link', 'meta', 'hr', 'br',
]);
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** New lines and indents only around block tags; text and inline tags stay exactly as they are. */
export function formatHtml(html: string): string {
  // <pre>, <textarea>, <script> and <style> keep their inside untouched.
  const kept: string[] = [];
  const src = html.replace(/<(pre|textarea|script|style)\b[\s\S]*?<\/\1>/gi, (m) => `\u0000${kept.push(m) - 1}\u0000`);
  const tokens = src.split(/(<[^>]+>)/).filter((t) => t !== '');
  const out: string[] = [];
  let line = '';
  let depth = 0;
  const flush = () => {
    if (line.trim()) out.push('  '.repeat(Math.max(depth, 0)) + line.trim());
    line = '';
  };
  for (const tok of tokens) {
    const m = tok.match(/^<\s*(\/)?\s*([a-zA-Z][\w-]*)/);
    const name = m?.[2].toLowerCase() ?? '';
    if (!m || !BLOCK_TAGS.has(name)) {
      line += /^\s+$/.test(tok) && !line ? '' : tok;
      continue;
    }
    flush();
    if (m[1]) {
      depth -= 1;
      out.push('  '.repeat(Math.max(depth, 0)) + tok);
    } else {
      out.push('  '.repeat(Math.max(depth, 0)) + tok);
      if (!VOID_TAGS.has(name) && !tok.endsWith('/>')) depth += 1;
    }
  }
  flush();
  // An element with only short text inside goes back on one line: <h2>Wi-Fi</h2>.
  const joined: string[] = [];
  for (let i = 0; i < out.length; i++) {
    const open = out[i].trim();
    const text = out[i + 1]?.trim();
    const close = out[i + 2]?.trim();
    const tag = open.match(/^<([a-zA-Z][\w-]*)/)?.[1];
    // An empty element stays empty (live slots are filled by the app): <div data-roomly-slot="agenda"></div>
    if (tag && text === `</${tag}>`) {
      joined.push(out[i] + text);
      i += 1;
    } else if (tag && close === `</${tag}>` && text && !text.startsWith('<') && (open + text + close).length < 110) {
      joined.push(out[i].replace(open, open + text + close));
      i += 2;
    } else {
      joined.push(out[i]);
    }
  }
  return joined.join('\n').replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)]);
}

/** One declaration per line, rules separated by a blank line, @media contents indented. */
export function formatCss(css: string): string {
  let out = '';
  let depth = 0;
  let paren = 0;
  let quote = '';
  let atLineStart = true;
  const indent = () => '  '.repeat(Math.max(depth, 0));
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      out += c;
      if (c === quote && css[i - 1] !== '\\') quote = '';
      continue;
    }
    if (c === '"' || c === "'") {
      if (atLineStart) out += indent();
      atLineStart = false;
      quote = c;
      out += c;
      continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const comment = css.slice(i, end < 0 ? css.length : end + 2);
      out += (atLineStart ? indent() : '') + comment + '\n';
      atLineStart = true;
      i += comment.length - 1;
      continue;
    }
    if (c === '(') paren += 1;
    if (c === ')') paren -= 1;
    if (paren > 0) {
      if (atLineStart) out += indent();
      atLineStart = false;
      out += c;
      continue;
    }
    if (/\s/.test(c)) {
      if (!atLineStart && !/\s$/.test(out)) out += ' ';
      continue;
    }
    if (c === '{') {
      out = out.replace(/\s+$/, '') + ' {\n';
      depth += 1;
      atLineStart = true;
    } else if (c === ';') {
      out = out.replace(/\s+$/, '') + ';\n';
      atLineStart = true;
    } else if (c === '}') {
      out = out.replace(/\s+$/, '');
      if (!out.endsWith('{') && !out.endsWith(';') && !out.endsWith('}') && !out.endsWith('*/')) out += ';';
      depth -= 1;
      out += `\n${indent()}}\n${depth === 0 ? '\n' : ''}`;
      atLineStart = true;
    } else {
      if (atLineStart) out += indent();
      atLineStart = false;
      out += c;
    }
  }
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

/** What a tab shows now: its published page, or the standard screen Site Builder starts from. */
function savedPage(snap: EventSnapshot, tab: SiteTab): Draft & { fonts: string[] } {
  const page = snap.sitePages?.[tab];
  const raw = page?.html
    ? { html: page.html, css: page.css || '', fonts: page.fonts?.length ? page.fonts : STANDARD_FONTS }
    : buildStandardPage(snap, tab);
  return { ...raw, html: formatHtml(raw.html), css: formatCss(raw.css) };
}

// In the preview, live parts are drawn as labelled boxes; Site Builder shows the real live screens.
const PREVIEW_CSS = `
body{margin:0;background:#f4f4f4;color:#191919;font-family:Figtree,system-ui,sans-serif}
[data-roomly-slot]{display:block;min-height:90px;margin:12px 0;border:2px dashed #e20074;border-radius:14px;background:#fff}
[data-roomly-slot]::before{content:"LIVE · " attr(data-roomly-slot) " screen";display:block;padding:34px 10px;text-align:center;color:#c00063;font:700 12px Figtree,sans-serif;letter-spacing:.04em}
[data-roomly-live]:empty::before{content:"● live " attr(data-roomly-live);display:inline-block;font:600 11px Figtree,sans-serif;padding:2px 8px;border-radius:99px;background:rgba(226,0,116,.12);color:#c00063}
`;

function previewDoc(d: Draft, fonts: string[]): string {
  const links = fonts.map((f) => `<link rel="stylesheet" href="${f.replace(/"/g, '&quot;')}">`).join('');
  // Page CSS can contain "</style>" only by mistake; keep it from closing our tag early.
  const css = d.css.replace(/<\/style/gi, '<\\/style');
  return `<!doctype html><html><head><meta charset="utf-8">${links}<style>${PREVIEW_CSS}${css}</style></head><body><div class="roomly-page">${d.html}</div></body></html>`;
}

export function SiteCodeView({ snapshot, onUpdated }: { snapshot: EventSnapshot; onUpdated: (s: EventSnapshot) => void }) {
  const [tab, setTab] = useState<SiteTab>('home');
  const [lang, setLang] = useState<'html' | 'css'>('html');
  const [drafts, setDrafts] = useState<Partial<Record<SiteTab, Draft>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const saved = useMemo(() => savedPage(snapshot, tab), [snapshot, tab]);
  const draft = drafts[tab] ?? saved;
  const dirty = draft.html !== saved.html || draft.css !== saved.css;
  const published = Boolean(snapshot.sitePages?.[tab]?.html);

  const stateOf = (t: SiteTab): 'std' | 'pub' | 'dirty' => {
    const s = savedPage(snapshot, t);
    const d = drafts[t];
    if (d && (d.html !== s.html || d.css !== s.css)) return 'dirty';
    return snapshot.sitePages?.[t]?.html ? 'pub' : 'std';
  };

  const lost = liveParts(saved.html).filter((p) => !liveParts(draft.html).includes(p));

  // Debounced preview, so typing stays smooth on big pages.
  const [doc, setDoc] = useState(() => previewDoc(draft, saved.fonts));
  useEffect(() => {
    const id = setTimeout(() => setDoc(previewDoc(draft, saved.fonts)), 250);
    return () => clearTimeout(id);
  }, [draft, saved.fonts]);

  const edit = (value: string) => {
    setMessage(null);
    setDrafts((all) => ({ ...all, [tab]: { ...draft, [lang]: value } }));
  };

  const publish = useCallback(async () => {
    if (!draft.html.trim()) return setMessage({ ok: false, text: 'The HTML is empty. Use "Reset to standard" instead.' });
    if (lost.length && !window.confirm(`These live parts are no longer on the page: ${lost.join(', ')}.\nPublish anyway?`)) return;
    setBusy(true);
    try {
      // Formatting is idempotent and keeps live slots empty, so what is saved matches what the editor shows next.
      const html = formatHtml(draft.html);
      const next = await eventscapeApi.saveSitePage(snapshot.event.id, tab, { html, css: draft.css, fonts: saved.fonts });
      onUpdated(next);
      setDrafts((all) => {
        const rest = { ...all };
        delete rest[tab];
        return rest;
      });
      setMessage({ ok: true, text: `${TAB_LABELS[tab]} published. Participants see it now.` });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }, [draft, lost, onUpdated, saved.fonts, snapshot.event.id, tab]);

  const reset = async () => {
    if (!window.confirm(`Put ${TAB_LABELS[tab]} back to the standard app screen? The published page is removed.`)) return;
    setBusy(true);
    try {
      const next = await eventscapeApi.resetSitePage(snapshot.event.id, tab);
      onUpdated(next);
      setDrafts((all) => {
        const rest = { ...all };
        delete rest[tab];
        return rest;
      });
      setMessage({ ok: true, text: `${TAB_LABELS[tab]} shows the standard screen again.` });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  // Ctrl+S publishes the open tab, same as Site Builder.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty && !busy) void publish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, dirty, publish]);

  const stateLabel = dirty ? 'Unpublished changes' : published ? 'Published' : 'Standard';
  const parts = liveParts(draft.html);

  return (
    <div>
      <PageHead
        title="Site code"
        sub="The HTML and CSS of every participant tab. The same pages as Site Builder, edited as code."
        right={<Badge tone="magenta">TECHNICIAN ONLY</Badge>}
      />
      <div className="es-tc-card">
        <div className="es-tc-bar">
          {SITE_TABS.map((t) => (
            <button key={t} className={`es-tc-pill ${t === tab ? 'on' : ''}`} onClick={() => { setTab(t); setMessage(null); }}>
              <span className={`es-tc-dot ${stateOf(t)}`} />
              {TAB_LABELS[t]}
            </button>
          ))}
          <span className="es-tc-grow" />
          <span className="es-tc-legend">
            <span className="es-tc-dot std" /> Standard <span className="es-tc-dot pub" /> Published <span className="es-tc-dot dirty" /> Unpublished
          </span>
        </div>
        <div className="es-tc-split">
          <div className="es-tc-editor-col">
            <div className="es-tc-bar">
              <Segmented<'html' | 'css'> label="Language" value={lang} options={[['html', 'HTML'], ['css', 'CSS']]} onChange={setLang} />
              <span className="es-tc-grow" />
              <span className={`es-tc-tag ${dirty ? 'warn' : published ? 'ok' : ''}`}>{stateLabel}</span>
            </div>
            <textarea
              className="es-tc-editor"
              spellCheck={false}
              value={draft[lang]}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Tab') return;
                e.preventDefault();
                const el = e.currentTarget;
                const { selectionStart: s, selectionEnd: end } = el;
                const next = `${el.value.slice(0, s)}  ${el.value.slice(end)}`;
                edit(next);
                requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
              }}
              aria-label={`${TAB_LABELS[tab]} ${lang.toUpperCase()}`}
            />
            <div className="es-tc-actions">
              <Button size="sm" variant="secondary" onClick={() => copy(draft[lang])}>Copy</Button>
              <Button size="sm" variant="secondary" disabled={!dirty || busy} onClick={() => setDrafts((all) => ({ ...all, [tab]: saved }))}>
                Undo changes
              </Button>
              <Button size="sm" variant="ghost" disabled={!published || busy} onClick={reset}>Reset to standard</Button>
              <span className="es-tc-grow" />
              {lost.length ? (
                <Status ok={false}>⚠ Live part removed: {lost.join(', ')}</Status>
              ) : parts.length ? (
                <Status ok>✓ Live parts: {parts.join(', ')}</Status>
              ) : null}
              <Button size="sm" disabled={!dirty || busy} onClick={publish}>Publish {TAB_LABELS[tab]}</Button>
            </div>
            {message ? <div className={`es-tc-msg ${message.ok ? 'ok' : 'bad'}`}>{message.text}</div> : null}
          </div>
          <div className="es-tc-stage">
            <div className="es-tc-phone">
              <iframe title={`${TAB_LABELS[tab]} preview`} srcDoc={doc} sandbox="" />
            </div>
            <small>Live parts show as boxes here. Site Builder shows them live.</small>
          </div>
        </div>
        <div className="es-tc-note">
          Ctrl+S publishes the open tab. Keep the <code>data-roomly-*</code> attributes: the app fills those parts live.
          A tab changed here and in Site Builder at the same time keeps whichever is published last.
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 2. Event data
// ---------------------------------------------------------------------------------------------

/** Sections in the order a Technician looks for them. Must match what the dev-api accepts. */
const DATA_SECTIONS: Array<keyof EventSnapshot> = [
  'event', 'venue', 'sessions', 'speakers', 'attendees', 'meals', 'mealRedemptions', 'questions',
  'announcements', 'materials', 'feedback', 'blocks', 'sitePages', 'technician', 'topAiQueries', 'auditLog',
];
const SENSITIVE = new Set<keyof EventSnapshot>(['attendees', 'mealRedemptions', 'feedback', 'questions']);

const pretty = (v: unknown) => JSON.stringify(v ?? (v === undefined ? null : v), null, 2);
const sizeOf = (v: unknown) => (Array.isArray(v) ? `${v.length}` : v && typeof v === 'object' ? `${Object.keys(v).length}` : '–');

export function EventDataView({ snapshot, onUpdated }: { snapshot: EventSnapshot; onUpdated: (s: EventSnapshot) => void }) {
  const [section, setSection] = useState<keyof EventSnapshot>('attendees');
  const [texts, setTexts] = useState<Partial<Record<keyof EventSnapshot, string>>>({});
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const savedText = pretty(snapshot[section]);
  const text = texts[section] ?? savedText;
  const dirty = text !== savedText;

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: JSON.parse(text) as unknown };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  }, [text]);

  const q = query.trim().toLowerCase();
  const visible = DATA_SECTIONS.filter((s) => !q || pretty(snapshot[s]).toLowerCase().includes(q));
  const hits = q ? text.toLowerCase().split(q).length - 1 : 0;

  const setText = (value: string) => {
    setMessage(null);
    setTexts((all) => ({ ...all, [section]: value }));
  };
  const forget = () =>
    setTexts((all) => {
      const rest = { ...all };
      delete rest[section];
      return rest;
    });

  const save = async () => {
    if (!parsed.ok) return setMessage({ ok: false, text: 'Fix the JSON first.' });
    setBusy(true);
    try {
      const next = await eventscapeApi.saveDataSection(snapshot.event.id, section, parsed.value);
      onUpdated(next);
      forget();
      setMessage({ ok: true, text: `${section} saved. Open phones and Studios reload it now.` });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  // A file can be a whole export (then this section is taken from it) or just this section.
  const loadFile = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const value = data && typeof data === 'object' && !Array.isArray(data) && section in data && 'event' in data ? data[section] : data;
      setText(pretty(value));
      setMessage({ ok: true, text: `Loaded ${file.name} into ${section}. Check it, then Save.` });
    } catch (e) {
      setMessage({ ok: false, text: `${file.name} is not valid JSON: ${(e as Error).message}` });
    }
  };

  return (
    <div>
      <PageHead
        title="Event data"
        sub="Everything the server stores about this event, section by section."
        right={<Badge tone="magenta">TECHNICIAN ONLY</Badge>}
      />
      <div className="es-tc-card">
        <div className="es-tc-bar">
          <input className="es-tc-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all sections: elena, Lunch, tk_…" />
          {q ? <span className="es-tc-tag">{visible.length} sections · {hits} in {section}</span> : null}
          <span className="es-tc-grow" />
          <Button size="sm" variant="secondary" onClick={() => downloadText(`${snapshot.event.slug || snapshot.event.id}-data.json`, pretty(snapshot))}>
            Download all
          </Button>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>Load file…</Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadFile(f);
              e.target.value = '';
            }}
          />
        </div>
        <div className="es-tc-two">
          <nav className="es-tc-tree" aria-label="Sections">
            {visible.map((s) => (
              <button key={s} className={s === section ? 'on' : ''} onClick={() => { setSection(s); setMessage(null); }}>
                <span>{s}{texts[s] !== undefined && texts[s] !== pretty(snapshot[s]) ? ' •' : ''}</span>
                <span className="es-tc-tag">{sizeOf(snapshot[s])}</span>
              </button>
            ))}
            {!visible.length ? <p className="es-tc-empty">Nothing matches “{query}”.</p> : null}
          </nav>
          <div className="es-tc-editor-col">
            <div className="es-tc-bar">
              <b className="es-tc-mono">{section}</b>
              {SENSITIVE.has(section) ? <span className="es-tc-tag warn">Personal data</span> : null}
              <span className="es-tc-grow" />
              {parsed.ok ? <Status ok>✓ Valid JSON</Status> : <Status ok={false}>✕ {parsed.error}</Status>}
            </div>
            <textarea className="es-tc-editor tall" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label={`${section} JSON`} />
            <div className="es-tc-actions">
              <Button size="sm" variant="secondary" onClick={() => copy(text)}>Copy</Button>
              <Button size="sm" variant="secondary" disabled={!dirty || busy} onClick={forget}>Undo changes</Button>
              <span className="es-tc-grow" />
              <span className="es-tc-hint">Save writes an audit entry and updates open phones.</span>
              <Button size="sm" disabled={!dirty || !parsed.ok || busy} onClick={save}>Save {section}</Button>
            </div>
            {message ? <div className={`es-tc-msg ${message.ok ? 'ok' : 'bad'}`}>{message.text}</div> : null}
          </div>
        </div>
        <div className="es-tc-note">
          Includes personal tokens and emails. The server keeps <code>event.id</code> and the section types (lists stay lists); everything else is yours to get right.
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 3. App source (read only)
// ---------------------------------------------------------------------------------------------

type SourceTree = { roots: Array<{ path: string; files: Array<{ path: string; size: number }> }> };

function Highlighted({ line, query }: { line: string; query: string }) {
  if (!query) return <>{line || ' '}</>;
  const parts = line.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i'));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

export function AppSourceView() {
  const [tree, setTree] = useState<SourceTree | null>(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState('apps/participant/src/App.tsx');
  const [content, setContent] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ 'apps/participant/src': true });

  useEffect(() => {
    fetch('/__source/tree')
      .then((r) => (r.ok ? (r.json() as Promise<SourceTree>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setTree)
      .catch(() => setError('App source is served by the Studio dev server (npm run dev). It is not available in a production build.'));
  }, []);

  useEffect(() => {
    setContent(null);
    fetch(`/__source/file?path=${encodeURIComponent(file)}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setContent)
      .catch((e) => setContent(`// Could not open ${file}: ${(e as Error).message}`));
  }, [file]);

  const lines = useMemo(() => (content ?? '').replace(/\r\n/g, '\n').split('\n'), [content]);
  const f = filter.trim().toLowerCase();
  const findQ = find.trim();
  const hitCount = findQ ? lines.filter((l) => l.toLowerCase().includes(findQ.toLowerCase())).length : 0;
  const total = tree?.roots.reduce((n, r) => n + r.files.length, 0) ?? 0;

  return (
    <div>
      <PageHead
        title="App source"
        sub="The participant app and the packages it uses. Read only: code changes go through git."
        right={<Badge tone="magenta">TECHNICIAN ONLY</Badge>}
      />
      <div className="es-tc-card">
        <div className="es-tc-bar">
          <input className="es-tc-search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter ${total || ''} files by name`} />
          <input className="es-tc-search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find in this file" />
          {findQ ? <span className="es-tc-tag">{hitCount} lines</span> : null}
          <span className="es-tc-grow" />
          <Button size="sm" variant="secondary" onClick={() => copy(file)}>Copy path</Button>
          <Button size="sm" variant="secondary" disabled={content === null} onClick={() => copy(content ?? '')}>Copy file</Button>
          <a className="es-tc-link-btn" href="/__source/zip" download>Download as zip</a>
        </div>
        {error ? <div className="es-tc-msg bad">{error}</div> : null}
        <div className="es-tc-two">
          <nav className="es-tc-tree es-tc-mono" aria-label="Files">
            {tree?.roots.map((root) => {
              const files = root.files.filter((x) => !f || x.path.toLowerCase().includes(f));
              if (!files.length) return null;
              const isOpen = Boolean(f) || open[root.path];
              return (
                <div key={root.path}>
                  <button className="es-tc-dir" onClick={() => setOpen((o) => ({ ...o, [root.path]: !isOpen }))}>
                    {isOpen ? '▾' : '▸'} {root.path}
                  </button>
                  {isOpen
                    ? files.map((x) => (
                        <button key={x.path} className={`es-tc-file ${x.path === file ? 'on' : ''}`} onClick={() => setFile(x.path)} title={x.path}>
                          {x.path.slice(root.path.length + 1) || x.path.split('/').pop()}
                        </button>
                      ))
                    : null}
                </div>
              );
            })}
          </nav>
          <div className="es-tc-editor-col">
            <div className="es-tc-bar">
              <b className="es-tc-mono">{file}</b>
              <span className="es-tc-grow" />
              <span className="es-tc-tag">{content === null ? 'Loading…' : `${lines.length} lines`}</span>
            </div>
            <pre className="es-tc-viewer">
              {lines.map((l, i) => (
                <span key={i} className={`es-tc-line ${findQ && l.toLowerCase().includes(findQ.toLowerCase()) ? 'hit' : ''}`} data-n={i + 1}>
                  <Highlighted line={l} query={findQ} />
                  {'\n'}
                </span>
              ))}
            </pre>
          </div>
        </div>
        <div className="es-tc-note">
          Served from this laptop's copy of the repo. <code>.env</code>, <code>node_modules</code> and <code>services/.data</code> are never listed.
        </div>
      </div>
    </div>
  );
}
