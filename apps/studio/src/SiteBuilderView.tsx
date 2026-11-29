// Site Builder: every tab of the participant app is its own page, edited in a visual editor with AI,
// inside the same phone the participant sees. Pick a tab (pills or the phone's tab bar); the AI only
// ever gets that tab's page. A tab starts from the Roomly standard (builder/standardPage.ts): Home is
// today's Home blocks, the other tabs are just their live app screen. Publish / Reset work per tab;
// unpublished edits of other tabs are kept while switching.
import React, { useEffect, useRef, useState } from 'react';
import type { EventSnapshot, SiteTab } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Button, PageHead } from '@eventscape/ui';
import { buildStandardPage } from './builder/standardPage';
import { setSlotSnapshot } from './builder/slotPreview';
import {
  createSiteEditor,
  type PageSection,
  type SiteEditor,
  type SitePageData,
  type SlotLook,
} from './builder/siteEditor';

const TABS: Array<{ id: SiteTab; icon: string; label: 'navHome' | 'navAgenda' | 'navMaterials' | 'navMeals' | 'navAsk' | 'navSettings' }> = [
  { id: 'home', icon: '◈', label: 'navHome' },
  { id: 'agenda', icon: '◷', label: 'navAgenda' },
  { id: 'materials', icon: '◫', label: 'navMaterials' },
  { id: 'meals', icon: '▣', label: 'navMeals' },
  { id: 'ask', icon: '✦', label: 'navAsk' },
  { id: 'settings', icon: '⚙', label: 'navSettings' },
];
type TabState = 'std' | 'pub' | 'dirty';
const STATE_TEXT: Record<TabState, string> = { std: 'Standard', pub: 'Published', dirty: 'Unpublished changes' };

const ACCENTS = ['#e20074', '#0d8f86', '#1d4ed8', '#191919', '#c2410c'];

const PHASE_WORDS: Record<string, string> = { before: 'before', during: 'during', after: 'after' };
/** "Shown during, after the event" for sections that are not always visible. */
function phaseText(phases: string[]): string {
  return `Shown ${phases.map((p) => PHASE_WORDS[p] ?? p).join(', ')} the event`;
}

/** The page a tab opens with: unpublished edits, else the published page, else the standard. */
function pageFor(tab: SiteTab, snap: EventSnapshot, drafts: Map<SiteTab, SitePageData>): SitePageData {
  const draft = drafts.get(tab);
  if (draft) return draft;
  const published = snap.sitePages?.[tab];
  if (published) return { html: published.html, css: published.css, fonts: published.fonts ?? [] };
  return buildStandardPage(snap, tab);
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return <span>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>;
}

export function SiteBuilderView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t, loc } = useI18n();
  const canvasRef = useRef<HTMLDivElement>(null);
  const blocksRef = useRef<HTMLDivElement>(null);
  const stylesRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<SiteEditor | null>(null);
  // the latest snapshot for actions; the editor itself is created once per event
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;

  const [tab, setTab] = useState<SiteTab>('home');
  const tabRef = useRef<SiteTab>('home');
  const drafts = useRef(new Map<SiteTab, SitePageData>()); // unpublished pages of tabs not open now
  const [dirtyTabs, setDirtyTabs] = useState<Set<SiteTab>>(new Set());

  const [prompt, setPrompt] = useState('');
  const [shots, setShots] = useState<string[]>([]);
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: '', error: false });
  const [busy, setBusy] = useState(false);
  const [overlay, setOverlay] = useState<'off' | 'full' | 'compact'>('off');
  const [seconds, setSeconds] = useState(0);
  const [selected, setSelected] = useState<{ name: string; slot: boolean } | null>(null);
  const [look, setLook] = useState<SlotLook | null>(null);
  const [sections, setSections] = useState<PageSection[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  const tabLabel = (id: SiteTab) => t(TABS.find((x) => x.id === id)!.label);
  const tabState = (id: SiteTab): TabState => (dirtyTabs.has(id) ? 'dirty' : snapshot.sitePages?.[id] ? 'pub' : 'std');
  const markDirty = (id: SiteTab, dirty: boolean) =>
    setDirtyTabs((prev) => {
      if (prev.has(id) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(id);
      else next.delete(id);
      return next;
    });

  // the live app screens in the canvas always show the current event data
  useEffect(() => setSlotSnapshot(snapshot), [snapshot]);

  useEffect(() => {
    const els = { canvas: canvasRef.current!, blocks: blocksRef.current!, styles: stylesRef.current! };
    const snap = snapRef.current;
    setSlotSnapshot(snap);
    drafts.current = new Map();
    tabRef.current = 'home';
    setTab('home');
    setDirtyTabs(new Set());
    const editor = createSiteEditor(
      els,
      {
        setStatus: (text, error = false) => setStatus({ text, error }),
        setBusy: (b, withOverlay = false) => {
          setBusy(b);
          setOverlay(b && withOverlay ? 'full' : 'off');
        },
        setOverlayCompact: (compact) => setOverlay((o) => (o === 'off' ? o : compact ? 'compact' : 'full')),
        onShotsChange: setShots,
        onDirty: (dirty) => markDirty(tabRef.current, dirty),
        onSelect: (sel) => {
          setSelected(sel);
          setLook(sel?.slot ? editorRef.current?.getSlotLook() ?? null : null);
        },
        onSectionsChange: setSections,
      },
      pageFor('home', snap, drafts.current),
    );
    editorRef.current = editor;
    setStatus({ text: snap.sitePages?.home ? 'Published page loaded' : 'Roomly standard page', error: false });
    return () => {
      editor.destroy();
      editorRef.current = null;
      Object.values(els).forEach((el) => el.replaceChildren()); // StrictMode mounts twice
    };
  }, [snapshot.event.id]);

  // timer in the AI overlay
  useEffect(() => {
    if (overlay === 'off') return;
    const t0 = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [overlay === 'off']);

  const switchTab = (next: SiteTab) => {
    const editor = editorRef.current;
    if (!editor || busy || next === tabRef.current) return;
    const current = tabRef.current;
    if (dirtyTabs.has(current)) drafts.current.set(current, editor.getPage()); // keep unpublished edits
    tabRef.current = next;
    setTab(next);
    setSelected(null);
    setLook(null);
    editor.load(pageFor(next, snapRef.current, drafts.current), drafts.current.has(next));
    const state = dirtyTabs.has(next) ? 'dirty' : snapRef.current.sitePages?.[next] ? 'pub' : 'std';
    setStatus({ text: state === 'std' ? `${tabLabel(next)}: Roomly standard page` : `${tabLabel(next)}: ${STATE_TEXT[state].toLowerCase()}`, error: false });
  };

  const publish = async () => {
    const editor = editorRef.current;
    if (!editor || busy) return;
    const current = tabRef.current;
    setBusy(true);
    setStatus({ text: `Publishing ${tabLabel(current)}…`, error: false });
    try {
      const next = await eventscapeApi.saveSitePage(snapRef.current.event.id, current, editor.getPage());
      onUpdated(next);
      drafts.current.delete(current);
      editor.markPublished();
      markDirty(current, false);
      setStatus({ text: `${tabLabel(current)} published · participants see it now`, error: false });
    } catch (e) {
      setStatus({ text: `Publish failed: ${(e as Error).message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  const resetToStandard = async () => {
    const editor = editorRef.current;
    if (!editor || busy) return;
    const current = tabRef.current;
    if (!window.confirm(`Go back to the Roomly standard ${tabLabel(current)} tab? Your changes to this tab will be lost. Other tabs are not touched.`)) return;
    setBusy(true);
    try {
      let snap = snapRef.current;
      if (snap.sitePages?.[current]) {
        snap = await eventscapeApi.resetSitePage(snap.event.id, current);
        onUpdated(snap);
      }
      drafts.current.delete(current);
      editor.load(buildStandardPage(snap, current));
      markDirty(current, false);
      setStatus({ text: `${tabLabel(current)} is back to the Roomly standard`, error: false });
    } catch (e) {
      setStatus({ text: `Reset failed: ${(e as Error).message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  const runAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const editor = editorRef.current;
    if (!editor || busy) return;
    const changed = await editor.runPrompt(prompt);
    if (changed) setPrompt('');
  };

  /** Stop: the model stops, every step of this run is undone (see stopPrompt in siteEditor.ts). */
  const stopAi = () => editorRef.current?.stopPrompt();

  // Esc stops a running AI edit
  useEffect(() => {
    if (overlay === 'off') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopAi();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [overlay]);

  const onPromptPaste =(e: React.ClipboardEvent<HTMLInputElement>) => {
    const files = Array.from(e.clipboardData.items)
      .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter((f): f is File => !!f);
    if (!files.length) return; // plain text pastes into the field as usual
    e.preventDefault();
    files.forEach((f) => editorRef.current?.addShot(f));
  };

  const changeLook = (patch: Partial<SlotLook>) => {
    const next = editorRef.current?.setSlotLook(patch);
    if (next) setLook(next);
  };

  // Ctrl+S publishes the open tab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void publish();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const label = tabLabel(tab);
  const state = tabState(tab);
  const langs = snapshot.event.languages;

  return (
    <div className="es-page es-sb">
      <PageHead
        title={t('siteBuilder')}
        sub="Every tab of the participant app is its own page. Pick a tab, select a block, and tell the AI what to change."
      />

      <div>
        <div className="es-sb-tabs" role="tablist" aria-label="Tab to edit">
          {TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === tab}
              className={x.id === tab ? 'is-on' : ''}
              onClick={() => switchTab(x.id)}
              disabled={busy}
              title={`${t(x.label)} · ${STATE_TEXT[tabState(x.id)]}`}
            >
              <i className={`es-sb-dot is-${tabState(x.id)}`} aria-hidden="true" />
              {t(x.label)}
            </button>
          ))}
        </div>
        <div className="es-sb-legend">
          <span><i className="es-sb-dot is-std" />Standard</span>
          <span><i className="es-sb-dot is-pub" />Published</span>
          <span><i className="es-sb-dot is-dirty" />Unpublished changes</span>
        </div>
      </div>

      <form className="es-sb-bar" onSubmit={runAi}>
        <label className="es-sb-prompt">
          <span className="es-sb-spark" aria-hidden="true">✦</span>
          <span className="es-sb-scope" title={`The AI only changes the ${label} tab`}>{label} only</span>
          {shots.map((thumb, i) => (
            <span key={thumb} className="es-sb-shot" title={`Screenshot ${i + 1}: visual reference for the AI`}>
              <img src={thumb} alt={`Attached screenshot ${i + 1}`} />
              <button type="button" aria-label={`Remove screenshot ${i + 1}`} onClick={() => editorRef.current?.removeShot(i)}>×</button>
            </span>
          ))}
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onPaste={onPromptPaste}
            disabled={busy}
            placeholder={selected ? `What should change in “${selected.name}”?` : `Select a block in ${label}, or describe a change to the whole ${label} tab…`}
            aria-label={`Tell the AI what to change in the ${label} tab`}
          />
          {overlay !== 'off' ? (
            <Button type="button" size="sm" variant="secondary" onClick={stopAi} title="Stop the AI and undo this run (Esc)">Stop</Button>
          ) : (
            <Button type="submit" size="sm" disabled={busy}>{selected ? 'Edit block' : `Edit ${label}`}</Button>
          )}
        </label>
        <div className="es-sb-actions">
          <Button type="button" size="sm" variant="secondary" onClick={() => editorRef.current?.undo()} disabled={busy} title="Undo (Ctrl+Z)">↶</Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => editorRef.current?.redo()} disabled={busy} title="Redo (Ctrl+Shift+Z)">↷</Button>
          <Button type="button" size="sm" variant="secondary" onClick={resetToStandard} disabled={busy}>Reset {label} to standard</Button>
          <Button type="button" size="sm" onClick={publish} disabled={busy || state !== 'dirty'} title="Publish (Ctrl+S)">Publish {label}</Button>
        </div>
      </form>
      <div className={`es-sb-status ${status.error ? 'is-error' : ''}`} role="status" title={status.text}>
        <span className={`es-sb-state is-${state}`}>● {STATE_TEXT[state]}</span>
        <span className="es-sb-status-text">{status.text || `The AI only changes the ${label} tab. Other tabs are not touched.`}</span>
      </div>

      <div className="es-sb-grid">
        <aside className="es-sb-side">
          <section className="es-sb-panel">
            <h3>{label} · page layers</h3>
            {sections.length === 0 ? <p className="es-sb-hint">The page is empty. Drag a block into the phone.</p> : null}
            <ol className="es-sb-layers" aria-label={`Sections of the ${label} tab, top to bottom`}>
              {sections.map((s, i) => (
                <li
                  key={s.id}
                  draggable={!busy}
                  onDragStart={(e) => {
                    setDragId(s.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', s.name);
                  }}
                  onDragOver={(e) => {
                    if (!dragId) return;
                    e.preventDefault();
                    setDropAt(i);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId) editorRef.current?.moveSection(dragId, i);
                    setDragId(null);
                    setDropAt(null);
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setDropAt(null);
                  }}
                  className={[
                    s.selected ? 'is-selected' : '',
                    s.id === dragId ? 'is-dragging' : '',
                    dropAt === i && dragId && s.id !== dragId ? 'is-drop' : '',
                  ].join(' ')}
                >
                  <button
                    type="button"
                    onClick={() => editorRef.current?.selectSection(s.id)}
                    onKeyDown={(e) => {
                      // Alt+↑ / Alt+↓ moves the section without a mouse
                      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                      e.preventDefault();
                      editorRef.current?.moveSection(s.id, i + (e.key === 'ArrowUp' ? -1 : 1));
                    }}
                    title="Click to select · drag to move (or Alt+↑ / Alt+↓)"
                  >
                    <span className="es-sb-grip" aria-hidden="true">⠿</span>
                    <span className="es-sb-layer-name" title={s.name}>
                      {s.name}
                      {s.phases.length ? <small>{phaseText(s.phases)}</small> : null}
                    </span>
                    {s.live ? <span className="es-sb-live">LIVE</span> : null}
                  </button>
                </li>
              ))}
            </ol>
          </section>
          <section className="es-sb-panel">
            <h3>Add block</h3>
            <p className="es-sb-hint">Drag a block into the phone. Green ones are live app parts. Paste an image (Ctrl+V) to insert it.</p>
            <div ref={blocksRef} className="es-sb-gjs" />
          </section>
        </aside>

        <div className="es-sb-stage">
          <div className="es-sb-phone" aria-label={`Participant ${label} tab on a phone`}>
            <div className="es-sb-phone-status"><Clock /><span className="es-sb-notch" /><span>5G</span></div>
            <div className="es-sb-screen">
              {/* The participant app's own header and tab bar: not part of the page */}
              <div className="es-sb-apphead" aria-hidden="true">
                <span className="es-sb-applogo">T</span>
                <div className="es-sb-apptitle">
                  <b>{loc(snapshot.event.title)}</b>
                  <small>● SSE Live</small>
                </div>
                {snapshot.venue.wifiSsid ? (
                  <span className="es-sb-appbtn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0" />
                      <circle cx="12" cy="19" r="1" fill="currentColor" />
                    </svg>
                  </span>
                ) : null}
                {langs.length > 1 ? <span className="es-sb-appbtn">EN ▾</span> : null}
              </div>
              <div ref={canvasRef} className="es-sb-canvas" />
              <nav className="es-sb-tabbar" aria-label="Tab to edit">
                {TABS.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    className={x.id === tab ? 'is-on' : ''}
                    onClick={() => switchTab(x.id)}
                    disabled={busy}
                    aria-current={x.id === tab ? 'page' : undefined}
                  >
                    <i aria-hidden="true">{x.icon}</i>
                    {t(x.label)}
                    {tabState(x.id) !== 'std' ? <span className={`es-sb-dot is-${tabState(x.id)}`} aria-hidden="true" /> : null}
                  </button>
                ))}
              </nav>
              {overlay !== 'off' ? (
                <div className={`es-sb-overlay ${overlay === 'compact' ? 'is-compact' : ''}`}>
                  <div className="es-sb-overlay-card">
                    <span className="es-sb-spinner" />
                    <span className="es-sb-overlay-text">{status.text || 'Working…'}</span>
                    <span className="es-sb-overlay-timer">{seconds}s</span>
                    <button type="button" className="es-sb-overlay-stop" onClick={stopAi} title="Stop the AI and undo this run (Esc)">
                      <i aria-hidden="true" />Stop
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          <p className="es-sb-note">Tap a tab at the bottom of the phone to edit it. Green LIVE parts are the real app: they keep working, you change how they look.</p>
        </div>

        <aside className="es-sb-side es-sb-right">
          <section className="es-sb-panel">
            <h3>{selected ? `Selected · ${selected.name}` : 'Style'}</h3>
            {!selected ? <p className="es-sb-hint">Click something in the phone to change its look, or ask the AI.</p> : null}
            {selected?.slot && look ? (
              <div className="es-sb-look">
                <p className="es-sb-hint">The app fills this part. You and the AI change how it looks:</p>
                <div className="es-sb-field">
                  <span>Accent</span>
                  <div className="es-sb-swatches">
                    {ACCENTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={look.accent.toLowerCase() === c ? 'is-on' : ''}
                        style={{ background: c }}
                        onClick={() => changeLook({ accent: c })}
                        aria-label={`Accent ${c}`}
                      />
                    ))}
                    <input type="color" value={/^#[0-9a-f]{6}$/i.test(look.accent) ? look.accent : '#e20074'} onChange={(e) => changeLook({ accent: e.target.value })} aria-label="Custom accent color" />
                  </div>
                </div>
                <div className="es-sb-field">
                  <span>Cards</span>
                  <div className="es-sb-opts">
                    {(['shadow', 'flat'] as const).map((v) => (
                      <button key={v} type="button" className={look.cards === v ? 'is-on' : ''} onClick={() => changeLook({ cards: v })}>
                        {v === 'shadow' ? 'Shadow' : 'Flat'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="es-sb-field">
                  <span>Corners</span>
                  <div className="es-sb-opts">
                    {(['small', 'medium', 'round'] as const).map((v) => (
                      <button key={v} type="button" className={look.corners === v ? 'is-on' : ''} onClick={() => changeLook({ corners: v })}>
                        {v[0].toUpperCase() + v.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="es-sb-callout">It keeps working whatever the look: live delays, stars, scans and answers.</p>
              </div>
            ) : null}
            <div ref={stylesRef} className="es-sb-gjs" hidden={!selected} />
          </section>
          <section className="es-sb-panel">
            <h3>All tabs</h3>
            <ul className="es-sb-alltabs">
              {TABS.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => switchTab(x.id)} disabled={busy} className={x.id === tab ? 'is-on' : ''}>
                    <span>{t(x.label)}</span>
                    <span><i className={`es-sb-dot is-${tabState(x.id)}`} aria-hidden="true" />{STATE_TEXT[tabState(x.id)]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
