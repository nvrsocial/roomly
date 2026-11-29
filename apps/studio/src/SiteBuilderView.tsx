import React, { useEffect, useState } from 'react';
import type { BlockAudience, EventPhase, EventSnapshot, Language, SiteBlock, ThemeMode } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { I18nProvider, useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, PageHead } from '@eventscape/ui';
import { BLOCK_CATALOG, BlockListRenderer } from '@eventscape/blocks';

export function SiteBuilderView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t, loc } = useI18n();
  const [blocks, setBlocks] = useState<SiteBlock[]>(snapshot.blocks);
  const [selectedId, setSelectedId] = useState<string>(snapshot.blocks[0]?.id || '');
  const [previewLang, setPreviewLang] = useState<Language>('en');
  const [previewPhase, setPreviewPhase] = useState<EventPhase>(snapshot.event.phase);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setBlocks(snapshot.blocks);
    setSelectedId((prev) =>
      snapshot.blocks.some((b) => b.id === prev) ? prev : snapshot.blocks[0]?.id || ''
    );
    setPreviewPhase(snapshot.event.phase);
  }, [snapshot.event.id, snapshot.blocks, snapshot.event.phase]);

  const selected = blocks.find((b) => b.id === selectedId) || blocks[0];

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
    const next = [...blocks, newBlk];
    setBlocks(next);
    setSelectedId(newBlk.id);
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    const sorted = [...blocks].sort((a, b) => a.position - b.position);
    const idx = sorted.findIndex((b) => b.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    [sorted[idx], sorted[target]] = [sorted[target], sorted[idx]];
    setBlocks(sorted.map((b, i) => ({ ...b, position: i })));
  };

  const toggleBlock = (id: string) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)));
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id).map((b, i) => ({ ...b, position: i })));
  };

  const updateSelectedTitle = (val: string) => {
    if (!selected) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === selected.id ? { ...b, title: { ...b.title, [previewLang]: val } } : b
      )
    );
  };

  const updateSelectedContentField = (key: string, val: unknown) => {
    if (!selected) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === selected.id
          ? {
              ...b,
              content: {
                ...b.content,
                [previewLang]: { ...(b.content?.[previewLang] || {}), [key]: val },
              },
            }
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
              title: {
                en: b.title.en || srcTitle,
                sk: b.title.sk || srcTitle,
                de: b.title.de || srcTitle,
              },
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

  const saveLayout = async () => {
    const updated = await eventscapeApi.updateBlocks(snapshot.event.id, blocks);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
    onUpdated(updated);
  };

  const switchEventTheme = async (mode: ThemeMode) => {
    const updated = await eventscapeApi.updateEventMeta(snapshot.event.id, {
      theme: { ...snapshot.event.theme, mode },
    });
    onUpdated(updated);
  };

  const sortedBlocks = [...blocks].sort((a, b) => a.position - b.position);
  const rawLangContent = selected?.content?.[previewLang];
  const selectedContent =
    rawLangContent && Object.keys(rawLangContent).length > 0
      ? rawLangContent
      : selected?.content?.en || {};
  const faqItems = (selectedContent.items as Array<{ q: string; a: string }>) || [];
  const sponsorItems = (selectedContent.items as Array<{ name: string; tier?: string }>) || [];

  return (
    <div className="dt-builder-grid">
      <PageHead title="Site builder" sub="The participant site is a list of blocks. The phone shows it live." />
      <Card>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>{t('blockLibrary')}</div>
        <div style={{ display: 'grid', gap: 6, maxHeight: 580, overflowY: 'auto' }} className="dt-scrollbar">
          {BLOCK_CATALOG.map((item) => (
            <button
              key={item.kind}
              onClick={() => addBlock(item.kind)}
              style={{
                textAlign: 'left',
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--dt-border)',
                background: 'var(--dt-bg-input)',
                color: 'var(--dt-text)',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>+ {item.name}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--dt-text-muted)' }}>{item.description}</div>
            </button>
          ))}
        </div>
      </Card>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Badge tone="magenta">{t('previewPhone')}</Badge>
          {(['sk', 'en', 'de'] as Language[]).map((l) => (
            <Button key={l} size="sm" variant={previewLang === l ? 'primary' : 'secondary'} onClick={() => setPreviewLang(l)}>
              {l.toUpperCase()}
            </Button>
          ))}
          {(['before', 'during', 'after'] as EventPhase[]).map((p) => (
            <Button key={p} size="sm" variant={previewPhase === p ? 'live' : 'ghost'} onClick={() => setPreviewPhase(p)}>
              {p}
            </Button>
          ))}
        </div>

        <div
          data-theme={snapshot.event.theme?.mode || 'dark'}
          style={{
            width: 375,
            maxWidth: '100%',
            height: 620,
            overflowY: 'auto',
            borderRadius: 28,
            border: '4px solid var(--dt-border-strong)',
            background: 'var(--dt-bg)',
            color: 'var(--dt-text)',
            padding: 14,
            boxShadow: 'var(--dt-shadow)',
          }}
          className="dt-scrollbar"
        >
          <I18nProvider lang={previewLang} setLang={setPreviewLang}>
            <BlockListRenderer
              snapshot={{ ...snapshot, blocks: sortedBlocks }}
              phaseOverride={previewPhase}
              compact
            />
          </I18nProvider>
        </div>
      </div>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>{t('blockSettings')}</div>
          <Button size="sm" variant={savedNotice ? 'live' : 'primary'} onClick={saveLayout}>
            {savedNotice ? '✓ Saved' : t('saveBlocks')}
          </Button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid var(--dt-border)' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Participant Theme:</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <Button size="sm" variant={snapshot.event.theme?.mode === 'dark' ? 'primary' : 'secondary'} onClick={() => switchEventTheme('dark')}>Dark</Button>
            <Button size="sm" variant={snapshot.event.theme?.mode === 'light' ? 'primary' : 'secondary'} onClick={() => switchEventTheme('light')}>Light</Button>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 5, marginBottom: 12, maxHeight: 200, overflowY: 'auto' }} className="dt-scrollbar">
          {sortedBlocks.map((b, i) => (
            <div
              key={b.id}
              onClick={() => setSelectedId(b.id)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 8px',
                borderRadius: 8,
                border: selected?.id === b.id ? '1px solid var(--dt-magenta)' : '1px solid var(--dt-border)',
                background: 'var(--dt-bg-input)',
                cursor: 'pointer',
                opacity: b.enabled ? 1 : 0.45,
              }}
            >
              <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                {i + 1}. {loc(b.title)}
              </span>
              <div style={{ display: 'flex', gap: 3 }}>
                <button onClick={(e) => { e.stopPropagation(); moveBlock(b.id, -1); }} style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'var(--dt-text)' }}>↑</button>
                <button onClick={(e) => { e.stopPropagation(); moveBlock(b.id, 1); }} style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'var(--dt-text)' }}>↓</button>
                <button onClick={(e) => { e.stopPropagation(); toggleBlock(b.id); }} style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'var(--dt-magenta-light)' }}>
                  {b.enabled ? '●' : '○'}
                </button>
                <button onClick={(e) => { e.stopPropagation(); removeBlock(b.id); }} style={{ cursor: 'pointer', background: 'transparent', border: 'none', color: 'var(--dt-danger)' }}>✕</button>
              </div>
            </div>
          ))}
        </div>

        {selected ? (
          <div style={{ borderTop: '1px solid var(--dt-border)', paddingTop: 10, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--dt-magenta-light)' }}>
                Editing ({previewLang.toUpperCase()}): {selected.kind}
              </span>
              <Button size="sm" variant="ghost" onClick={autoTranslateSelected} title="Copy current language to empty SK/EN/DE fields">
                ✦ Fill SK/EN/DE
              </Button>
            </div>

            <input
              value={selected.title?.[previewLang] || ''}
              onChange={(e) => updateSelectedTitle(e.target.value)}
              placeholder="Block Title"
              style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.82rem' }}
            />

            {selected.kind === 'hero' ? (
              <>
                <input value={String(selectedContent.badge || '')} onChange={(e) => updateSelectedContentField('badge', e.target.value)} placeholder="Hero Top Badge" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
                <input value={String(selectedContent.highlight || '')} onChange={(e) => updateSelectedContentField('highlight', e.target.value)} placeholder="Hero Highlight Pill" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
              </>
            ) : null}

            {selected.kind === 'practical_info' ? (
              <>
                <input value={String(selectedContent.wifi || '')} onChange={(e) => updateSelectedContentField('wifi', e.target.value)} placeholder="Wi-Fi details" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
                <input value={String(selectedContent.parking || '')} onChange={(e) => updateSelectedContentField('parking', e.target.value)} placeholder="Parking details" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
                <input value={String(selectedContent.checkIn || '')} onChange={(e) => updateSelectedContentField('checkIn', e.target.value)} placeholder="Check-in info" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
              </>
            ) : null}

            {selected.kind === 'food' ? (
              <>
                <textarea rows={2} value={String(selectedContent.lunch || '')} onChange={(e) => updateSelectedContentField('lunch', e.target.value)} placeholder="Lunch menu & time..." style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
                <input value={String(selectedContent.coffee || '')} onChange={(e) => updateSelectedContentField('coffee', e.target.value)} placeholder="Coffee & snacks info" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
              </>
            ) : null}

            {selected.kind === 'travel_international' ? (
              <>
                <textarea rows={2} value={String(selectedContent.airport || '')} onChange={(e) => updateSelectedContentField('airport', e.target.value)} placeholder="Airport & tram / shuttle..." style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
                <input value={String(selectedContent.hotel || '')} onChange={(e) => updateSelectedContentField('hotel', e.target.value)} placeholder="Partner hotel info" style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }} />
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
                        style={{ flex: 1, padding: 4, borderRadius: 4, border: '1px solid var(--dt-border)', background: 'transparent', color: 'var(--dt-text)', fontSize: '0.78rem' }}
                      />
                      <button
                        type="button"
                        onClick={() => updateSelectedContentField('items', faqItems.filter((_, i) => i !== idx))}
                        style={{ background: 'transparent', border: 'none', color: 'var(--dt-danger)', cursor: 'pointer' }}
                        title="Delete FAQ item"
                      >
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
                      style={{ padding: 4, borderRadius: 4, border: '1px solid var(--dt-border)', background: 'transparent', color: 'var(--dt-text)', fontSize: '0.78rem' }}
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
                      style={{ flex: 1, padding: 5, borderRadius: 4, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.78rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => updateSelectedContentField('items', sponsorItems.filter((_, i) => i !== idx))}
                      style={{ background: 'transparent', border: 'none', color: 'var(--dt-danger)', cursor: 'pointer' }}
                      title="Delete Sponsor"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <Button size="sm" variant="secondary" onClick={() => updateSelectedContentField('items', [...sponsorItems, { name: 'Partner Company', tier: 'Sponsor' }])}>
                  + Add Sponsor
                </Button>
              </div>
            ) : null}

            {selected.kind === 'custom' || selected.kind === 'contacts' ? (
              <textarea
                rows={2}
                value={String(selectedContent.body || selectedContent.desk || '')}
                onChange={(e) =>
                  updateSelectedContentField(selected.kind === 'contacts' ? 'desk' : 'body', e.target.value)
                }
                placeholder="Content text..."
                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }}
              />
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
              <span style={{ color: 'var(--dt-text-secondary)' }}>Audience:</span>
              <select
                value={selected.audience}
                onChange={(e) =>
                  setBlocks((prev) =>
                    prev.map((b) =>
                      b.id === selected.id ? { ...b, audience: e.target.value as BlockAudience } : b
                    )
                  )
                }
                style={{ padding: '3px 6px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.76rem' }}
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
                            ? {
                                ...b,
                                visibleIn: e.target.checked
                                  ? [...b.visibleIn, p]
                                  : b.visibleIn.filter((x) => x !== p),
                              }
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
        ) : null}
      </Card>
    </div>
  );
}
