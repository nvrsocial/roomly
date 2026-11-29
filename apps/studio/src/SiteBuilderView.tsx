import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BlockAudience, EventPhase, EventSnapshot, EventTheme, Language, SiteBlock, ThemeMode } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { I18nProvider, useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, PageHead } from '@eventscape/ui';
import { BLOCK_CATALOG, BlockListRenderer, EventDesignScope } from '@eventscape/blocks';

interface AiTurn {
  id: string;
  prompt: string;
  scope: string; // "Whole site" or the picked block's title
  summary?: string;
  changes?: string[];
  error?: string;
}

const AI_EXAMPLES = [
  'Find a photo of a frog on the internet and put it at the bottom with a funny caption',
  'Calm jungle theme: dark green, rounded cards, a frog photo in the header',
  'Add a sponsor banner at the top: "Powered by T-Systems", magenta gradient',
  'Make it look like a premium night conference: black, gold accent, serif headings',
  'Move FAQ above the rooms and hide the feedback block',
  'Softer and friendlier: pastel colours, bigger corners, rounded font',
];

/**
 * Site builder for the event selected in Studio (option A: design on top of the live site).
 * The phone shows the real participant blocks with the event's design. The organizer changes the
 * design by asking the AI (colours, font, CSS, cover photo, order, visibility, texts) or by hand
 * (click a block to pick it, drag to reorder, edit fields below). Everything is a draft until Apply.
 */
export function SiteBuilderView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t, loc, lang } = useI18n();
  const [blocks, setBlocks] = useState<SiteBlock[]>(snapshot.blocks);
  const [theme, setTheme] = useState<EventTheme>(snapshot.event.theme);
  const [selectedId, setSelectedId] = useState<string>('');
  const [previewLang, setPreviewLang] = useState<Language>('en');
  const [previewPhase, setPreviewPhase] = useState<EventPhase>(snapshot.event.phase);
  const [prompt, setPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [turns, setTurns] = useState<AiTurn[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const historyEnd = useRef<HTMLDivElement | null>(null);

  // A different event (or a save from elsewhere) resets the draft.
  useEffect(() => {
    setBlocks(snapshot.blocks);
    setTheme(snapshot.event.theme);
    setSelectedId((prev) => (snapshot.blocks.some((b) => b.id === prev) ? prev : ''));
    setPreviewPhase(snapshot.event.phase);
  }, [snapshot.event.id, snapshot.blocks, snapshot.event.theme, snapshot.event.phase]);

  useEffect(() => {
    setTurns([]);
    setPrompt('');
  }, [snapshot.event.id]);

  useEffect(() => {
    historyEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [turns]);

  const sortedBlocks = useMemo(() => [...blocks].sort((a, b) => a.position - b.position), [blocks]);
  const selected = blocks.find((b) => b.id === selectedId);
  const dirty =
    JSON.stringify(blocks) !== JSON.stringify(snapshot.blocks) ||
    JSON.stringify(theme) !== JSON.stringify(snapshot.event.theme);
  const hasCustomDesign = Boolean(
    theme.customCss || theme.designFont || Object.keys(theme.designTokens || {}).length || theme.coverImageUrl
  );

  // ---------- AI ----------
  const askAi = async (text: string) => {
    const request = text.trim();
    if (!request || aiBusy) return;
    const turn: AiTurn = {
      id: `t-${Date.now()}`,
      prompt: request,
      scope: selected ? loc(selected.title) || selected.kind : 'Whole site',
    };
    setTurns((prev) => [...prev, turn]);
    setPrompt('');
    setAiBusy(true);
    try {
      const proposal = await eventscapeApi.designWithAi(snapshot.event.id, {
        prompt: request,
        selectedBlockId: selected?.id,
        draft: { theme, blocks },
        lang: lang as Language,
      });
      setTheme(proposal.theme);
      setBlocks(proposal.blocks);
      setTurns((prev) => prev.map((x) => (x.id === turn.id ? { ...x, summary: proposal.summary, changes: proposal.changes } : x)));
    } catch (e) {
      setTurns((prev) => prev.map((x) => (x.id === turn.id ? { ...x, error: (e as Error).message } : x)));
    } finally {
      setAiBusy(false);
    }
  };

  // ---------- apply / discard ----------
  const apply = async () => {
    setSaving(true);
    try {
      await eventscapeApi.updateBlocks(snapshot.event.id, blocks);
      const updated = await eventscapeApi.updateEventMeta(snapshot.event.id, { theme });
      onUpdated(updated);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setBlocks(snapshot.blocks);
    setTheme(snapshot.event.theme);
  };

  const resetDesign = () => {
    setTheme({
      ...theme,
      designTokens: {},
      designFont: '',
      customCss: '',
      coverImageUrl: '',
    });
  };

  // ---------- blocks by hand ----------
  const addBlock = (kind: SiteBlock['kind']) => {
    const meta = BLOCK_CATALOG.find((c) => c.kind === kind)!;
    const newBlk: SiteBlock = {
      id: `blk-${Date.now()}`,
      eventId: snapshot.event.id,
      kind,
      position: blocks.length,
      enabled: true,
      visibleIn: ['before', 'during', 'after'],
      audience: 'all',
      title: meta.defaultTitle,
      config: {},
      content: { en: { body: '' }, sk: { body: '' }, de: { body: '' } },
    };
    setBlocks([...blocks, newBlk]);
    setSelectedId(newBlk.id);
  };

  const renumber = (list: SiteBlock[]) => list.map((b, i) => ({ ...b, position: i }));

  const moveBlock = (id: string, dir: -1 | 1) => {
    const sorted = [...sortedBlocks];
    const idx = sorted.findIndex((b) => b.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    [sorted[idx], sorted[target]] = [sorted[target], sorted[idx]];
    setBlocks(renumber(sorted));
  };

  // Drag & drop in the phone: put `id` right before `beforeId`.
  const moveBefore = (id: string, beforeId: string) => {
    const moving = sortedBlocks.find((b) => b.id === id);
    if (!moving) return;
    const rest = sortedBlocks.filter((b) => b.id !== id);
    const at = rest.findIndex((b) => b.id === beforeId);
    rest.splice(at < 0 ? rest.length : at, 0, moving);
    setBlocks(renumber(rest));
  };

  const toggleBlock = (id: string) => setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)));
  const removeBlock = (id: string) => {
    setBlocks((prev) => renumber(prev.filter((b) => b.id !== id).sort((a, b) => a.position - b.position)));
    if (selectedId === id) setSelectedId('');
  };

  const updateSelectedTitle = (val: string) => {
    if (!selected) return;
    setBlocks((prev) => prev.map((b) => (b.id === selected.id ? { ...b, title: { ...b.title, [previewLang]: val } } : b)));
  };

  const updateSelectedContentField = (key: string, val: unknown) => {
    if (!selected) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === selected.id
          ? { ...b, content: { ...b.content, [previewLang]: { ...(b.content?.[previewLang] || {}), [key]: val } } }
          : b
      )
    );
  };

  const autoTranslateSelected = () => {
    if (!selected) return;
    const srcTitle = selected.title?.[previewLang] || selected.title?.en || '';
    const srcContent = selected.content?.[previewLang] || {};
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === selected.id
          ? {
              ...b,
              title: { en: b.title.en || srcTitle, sk: b.title.sk || srcTitle, de: b.title.de || srcTitle },
              content: {
                en: Object.keys(b.content?.en || {}).length ? b.content.en : { ...srcContent },
                sk: Object.keys(b.content?.sk || {}).length ? b.content.sk : { ...srcContent },
                de: Object.keys(b.content?.de || {}).length ? b.content.de : { ...srcContent },
              },
            }
          : b
      )
    );
  };

  const rawLangContent = selected?.content?.[previewLang];
  const selectedContent =
    rawLangContent && Object.keys(rawLangContent).length > 0 ? rawLangContent : selected?.content?.en || {};
  const faqItems = (selectedContent.items as Array<{ q: string; a: string }>) || [];
  const sponsorItems = (selectedContent.items as Array<{ name: string; tier?: string }>) || [];
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '6px 8px',
    borderRadius: 6,
    border: '1px solid var(--dt-border)',
    background: 'var(--dt-bg-input)',
    color: 'var(--dt-text)',
    fontSize: '0.8rem',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  };

  return (
    <div className="es-page">
      <PageHead
        title="Site builder"
        sub={`Design the participant site of ${loc(snapshot.event.title)}. Ask the AI or edit by hand; nothing goes live until you apply.`}
      />

      <div className="sb-grid">
        {/* ---------- phone preview ---------- */}
        <div className="sb-phone-col">
          <div className="sb-preview-bar">
            {(['sk', 'en', 'de'] as Language[]).map((l) => (
              <Button key={l} size="sm" variant={previewLang === l ? 'primary' : 'secondary'} onClick={() => setPreviewLang(l)}>
                {l.toUpperCase()}
              </Button>
            ))}
            <span className="sb-sep" />
            {(['before', 'during', 'after'] as EventPhase[]).map((p) => (
              <Button key={p} size="sm" variant={previewPhase === p ? 'live' : 'ghost'} onClick={() => setPreviewPhase(p)}>
                {p}
              </Button>
            ))}
          </div>

          <div className="sb-phone" data-theme={theme.mode || 'light'}>
            <div className="sb-phone-screen dt-scrollbar">
              <EventDesignScope theme={theme} style={{ minHeight: '100%', padding: 14 }}>
                <I18nProvider lang={previewLang} setLang={setPreviewLang}>
                  <BlockListRenderer
                    snapshot={{ ...snapshot, event: { ...snapshot.event, theme }, blocks: sortedBlocks }}
                    phaseOverride={previewPhase}
                    compact
                    editor={{
                      selectedId,
                      onSelect: (id) => setSelectedId((prev) => (prev === id ? '' : id)),
                      onMove: moveBefore,
                    }}
                  />
                </I18nProvider>
              </EventDesignScope>
            </div>
          </div>
          <p className="sb-hint">Click a block to change only that block. Drag blocks to reorder.</p>
        </div>

        {/* ---------- AI + manual editing ---------- */}
        <div className="sb-side">
          <Card highlight>
            <div className="sb-ai-head">
              <strong>✦ Design with AI</strong>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {dirty ? <Badge tone="warn">Draft</Badge> : <Badge tone="neutral">Live</Badge>}
                {hasCustomDesign ? (
                  <Button size="sm" variant="ghost" onClick={resetDesign} title="Back to the standard Roomly look (blocks stay)">
                    Reset design
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="sb-scope">
              {selected ? (
                <>
                  <span>
                    Changing only: <b>{loc(selected.title) || selected.kind}</b>
                  </span>
                  <button type="button" onClick={() => setSelectedId('')} aria-label="Change the whole site instead">
                    ✕
                  </button>
                </>
              ) : (
                <span>Changing: <b>the whole site</b> · click a block in the phone to narrow it down</span>
              )}
            </div>

            {turns.length === 0 ? (
              <div className="sb-examples">
                {AI_EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setPrompt(ex)}>
                    {ex}
                  </button>
                ))}
              </div>
            ) : (
              <div className="sb-history dt-scrollbar">
                {turns.map((turn) => (
                  <div key={turn.id} className="sb-turn">
                    <div className="sb-turn-prompt">
                      {turn.prompt}
                      <span>{turn.scope}</span>
                    </div>
                    {turn.error ? (
                      <div className="sb-turn-error">{turn.error}</div>
                    ) : turn.summary ? (
                      <div className="sb-turn-answer">
                        {turn.summary}
                        {turn.changes?.length ? (
                          <ul>
                            {turn.changes.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : (
                      <div className="sb-turn-wait">Designing… (10–30 s)</div>
                    )}
                  </div>
                ))}
                <div ref={historyEnd} />
              </div>
            )}

            <form
              className="sb-ai-form"
              onSubmit={(e) => {
                e.preventDefault();
                askAi(prompt);
              }}
            >
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    askAi(prompt);
                  }
                }}
                placeholder={selected ? `What should change in “${loc(selected.title)}”?` : 'Describe the look you want…'}
              />
              <Button type="submit" disabled={aiBusy || !prompt.trim()}>
                {aiBusy ? 'Working…' : 'Ask AI'}
              </Button>
            </form>

            <div className="sb-apply">
              <span>{dirty ? 'Preview only — participants still see the live version.' : 'Participants see this version.'}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <Button size="sm" variant="ghost" onClick={discard} disabled={!dirty || saving}>
                  Discard
                </Button>
                <Button size="sm" variant={savedNotice ? 'live' : 'primary'} onClick={apply} disabled={!dirty || saving}>
                  {savedNotice ? '✓ Applied' : saving ? 'Applying…' : 'Apply'}
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="sb-blocks-head">
              <strong>{t('blockSettings')}</strong>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Theme</span>
                {(['light', 'dark'] as ThemeMode[]).map((m) => (
                  <Button key={m} size="sm" variant={theme.mode === m ? 'primary' : 'secondary'} onClick={() => setTheme({ ...theme, mode: m })}>
                    {m === 'light' ? 'Light' : 'Dark'}
                  </Button>
                ))}
              </div>
            </div>

            <div className="sb-block-list dt-scrollbar">
              {sortedBlocks.map((b, i) => (
                <div
                  key={b.id}
                  onClick={() => setSelectedId(b.id === selectedId ? '' : b.id)}
                  className={`sb-block-row ${selectedId === b.id ? 'is-selected' : ''} ${b.enabled ? '' : 'is-off'}`}
                >
                  <span>
                    {i + 1}. {loc(b.title)}
                  </span>
                  <div style={{ display: 'flex', gap: 3 }}>
                    <button onClick={(e) => { e.stopPropagation(); moveBlock(b.id, -1); }} title="Up">↑</button>
                    <button onClick={(e) => { e.stopPropagation(); moveBlock(b.id, 1); }} title="Down">↓</button>
                    <button onClick={(e) => { e.stopPropagation(); toggleBlock(b.id); }} title={b.enabled ? 'Hide' : 'Show'} style={{ color: 'var(--dt-magenta-light)' }}>
                      {b.enabled ? '●' : '○'}
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); removeBlock(b.id); }} title="Remove" style={{ color: 'var(--dt-danger)' }}>✕</button>
                  </div>
                </div>
              ))}
            </div>

            <select
              value=""
              onChange={(e) => e.target.value && addBlock(e.target.value as SiteBlock['kind'])}
              style={{ ...inputStyle, marginTop: 8 }}
              aria-label={t('blockLibrary')}
            >
              <option value="">+ Add a block…</option>
              {BLOCK_CATALOG.map((item) => (
                <option key={item.kind} value={item.kind}>
                  {item.name} — {item.description}
                </option>
              ))}
            </select>

            {selected ? (
              <div style={{ borderTop: '1px solid var(--dt-border)', paddingTop: 10, marginTop: 10, display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--dt-magenta-light)' }}>
                    Editing ({previewLang.toUpperCase()}): {selected.kind}
                  </span>
                  <Button size="sm" variant="ghost" onClick={autoTranslateSelected} title="Copy current language to empty SK/EN/DE fields">
                    ✦ Fill SK/EN/DE
                  </Button>
                </div>

                <input value={selected.title?.[previewLang] || ''} onChange={(e) => updateSelectedTitle(e.target.value)} placeholder="Block Title" style={inputStyle} />

                {selected.kind === 'hero' ? (
                  <>
                    <input value={String(selectedContent.badge || '')} onChange={(e) => updateSelectedContentField('badge', e.target.value)} placeholder="Hero Top Badge" style={inputStyle} />
                    <input value={String(selectedContent.highlight || '')} onChange={(e) => updateSelectedContentField('highlight', e.target.value)} placeholder="Hero Highlight Pill" style={inputStyle} />
                  </>
                ) : null}

                {selected.kind === 'practical_info' ? (
                  <>
                    <input value={String(selectedContent.wifi || '')} onChange={(e) => updateSelectedContentField('wifi', e.target.value)} placeholder="Wi-Fi details" style={inputStyle} />
                    <input value={String(selectedContent.parking || '')} onChange={(e) => updateSelectedContentField('parking', e.target.value)} placeholder="Parking details" style={inputStyle} />
                    <input value={String(selectedContent.checkIn || '')} onChange={(e) => updateSelectedContentField('checkIn', e.target.value)} placeholder="Check-in info" style={inputStyle} />
                  </>
                ) : null}

                {selected.kind === 'food' ? (
                  <>
                    <textarea rows={2} value={String(selectedContent.lunch || '')} onChange={(e) => updateSelectedContentField('lunch', e.target.value)} placeholder="Lunch menu & time..." style={inputStyle} />
                    <input value={String(selectedContent.coffee || '')} onChange={(e) => updateSelectedContentField('coffee', e.target.value)} placeholder="Coffee & snacks info" style={inputStyle} />
                  </>
                ) : null}

                {selected.kind === 'faq' ? (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {faqItems.map((item, idx) => (
                      <div key={idx} style={{ padding: 6, borderRadius: 6, background: 'var(--dt-bg-input)', display: 'grid', gap: 4 }}>
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <input
                            value={item.q}
                            onChange={(e) => {
                              const next = [...faqItems];
                              next[idx] = { ...next[idx], q: e.target.value };
                              updateSelectedContentField('items', next);
                            }}
                            placeholder="Question"
                            style={{ ...inputStyle, background: 'transparent' }}
                          />
                          <button type="button" onClick={() => updateSelectedContentField('items', faqItems.filter((_, i) => i !== idx))} style={{ background: 'transparent', border: 'none', color: 'var(--dt-danger)', cursor: 'pointer' }} title="Delete FAQ item">
                            ✕
                          </button>
                        </div>
                        <input
                          value={item.a}
                          onChange={(e) => {
                            const next = [...faqItems];
                            next[idx] = { ...next[idx], a: e.target.value };
                            updateSelectedContentField('items', next);
                          }}
                          placeholder="Answer"
                          style={{ ...inputStyle, background: 'transparent' }}
                        />
                      </div>
                    ))}
                    <Button size="sm" variant="secondary" onClick={() => updateSelectedContentField('items', [...faqItems, { q: 'New question?', a: 'Verified answer.' }])}>
                      + Add FAQ Item
                    </Button>
                  </div>
                ) : null}

                {selected.kind === 'sponsors' ? (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {sponsorItems.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <input
                          value={item.name}
                          onChange={(e) => {
                            const next = [...sponsorItems];
                            next[idx] = { ...next[idx], name: e.target.value };
                            updateSelectedContentField('items', next);
                          }}
                          placeholder="Sponsor name"
                          style={inputStyle}
                        />
                        <button type="button" onClick={() => updateSelectedContentField('items', sponsorItems.filter((_, i) => i !== idx))} style={{ background: 'transparent', border: 'none', color: 'var(--dt-danger)', cursor: 'pointer' }} title="Delete Sponsor">
                          ✕
                        </button>
                      </div>
                    ))}
                    <Button size="sm" variant="secondary" onClick={() => updateSelectedContentField('items', [...sponsorItems, { name: 'Partner Company', tier: 'Sponsor' }])}>
                      + Add Sponsor
                    </Button>
                  </div>
                ) : null}

                {selected.kind === 'custom' && typeof selectedContent.html === 'string' ? (
                  <>
                    <textarea
                      rows={6}
                      value={String(selectedContent.html)}
                      onChange={(e) => updateSelectedContentField('html', e.target.value)}
                      placeholder="Section HTML"
                      style={{ ...inputStyle, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '0.72rem' }}
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--dt-text-muted)' }}>
                      Made by the AI. Easier: pick it in the phone and ask the AI to change it.
                    </span>
                  </>
                ) : selected.kind === 'custom' || selected.kind === 'contacts' ? (
                  <textarea
                    rows={2}
                    value={String(selectedContent.body || selectedContent.desk || '')}
                    onChange={(e) => updateSelectedContentField(selected.kind === 'contacts' ? 'desk' : 'body', e.target.value)}
                    placeholder="Content text..."
                    style={inputStyle}
                  />
                ) : null}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                  <span style={{ color: 'var(--dt-text-secondary)' }}>Audience:</span>
                  <select
                    value={selected.audience}
                    onChange={(e) => setBlocks((prev) => prev.map((b) => (b.id === selected.id ? { ...b, audience: e.target.value as BlockAudience } : b)))}
                    style={{ ...inputStyle, width: 'auto', fontSize: '0.76rem' }}
                  >
                    <option value="all">Everyone</option>
                    <option value="attendees_only">Attendees only</option>
                  </select>
                </div>

                <div style={{ fontSize: '0.75rem', color: 'var(--dt-text-secondary)' }}>Visible in phases:</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['before', 'during', 'after'] as EventPhase[]).map((p) => (
                    <label key={p} style={{ fontSize: '0.76rem', display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input
                        type="checkbox"
                        checked={selected.visibleIn.includes(p)}
                        onChange={(e) =>
                          setBlocks((prev) =>
                            prev.map((b) =>
                              b.id === selected.id
                                ? { ...b, visibleIn: e.target.checked ? [...b.visibleIn, p] : b.visibleIn.filter((x) => x !== p) }
                                : b
                            )
                          )
                        }
                      />
                      {p}
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <p className="sb-hint" style={{ marginTop: 10 }}>Pick a block (in the phone or the list) to edit its texts.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
