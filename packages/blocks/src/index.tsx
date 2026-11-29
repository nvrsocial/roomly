import React, { useState } from 'react';
import type {
  BlockKind,
  EventPhase,
  EventSnapshot,
  Language,
  Session,
  SiteBlock,
} from '@eventscape/types';
import { pickLocalized, useI18n } from '@eventscape/i18n';
import {
  Badge,
  Button,
  Card,
  PhaseBadge,
  SessionStatusBadge,
  TimeDisplay,
} from '@eventscape/ui';

export interface BlockCatalogItem {
  kind: BlockKind;
  name: string;
  category: 'core' | 'info' | 'engagement';
  description: string;
  defaultTitle: { en: string; sk: string; de: string };
}

export const BLOCK_CATALOG: BlockCatalogItem[] = [
  {
    kind: 'hero',
    name: 'Hero Header',
    category: 'core',
    description: 'Event title, date, venue summary, countdown & DT gradient',
    defaultTitle: { en: 'Event Hero', sk: 'Úvod podujatia', de: 'Event-Hero' },
  },
  {
    kind: 'announcements',
    name: 'Live Announcements',
    category: 'core',
    description: 'Real-time organizer alerts pushed via SSE',
    defaultTitle: { en: 'Live Announcements', sk: 'Živé oznamy', de: 'Live-Mitteilungen' },
  },
  {
    kind: 'now_next',
    name: 'Now & Next',
    category: 'core',
    description: 'Parallel sessions running now + upcoming delayed times',
    defaultTitle: { en: 'Now & Next', sk: 'Teraz a nasleduje', de: 'Jetzt & Danach' },
  },
  {
    kind: 'agenda',
    name: 'Agenda Preview',
    category: 'core',
    description: 'Compact day schedule with room filter',
    defaultTitle: { en: 'Program Overview', sk: 'Prehľad programu', de: 'Programmübersicht' },
  },
  {
    kind: 'rooms_directions',
    name: 'Rooms & Directions',
    category: 'info',
    description: 'Text-based room wayfinding (building, floor, directions)',
    defaultTitle: { en: 'Rooms & Directions', sk: 'Miestnosti a navigácia', de: 'Räume & Wege' },
  },
  {
    kind: 'practical_info',
    name: 'Practical Info',
    category: 'info',
    description: 'Wi-Fi SSID, parking garage, badge check-in',
    defaultTitle: { en: 'Practical Info', sk: 'Praktické info', de: 'Praktische Infos' },
  },
  {
    kind: 'food',
    name: 'Food & Catering',
    category: 'info',
    description: 'Lunch menu, coffee bars and dietary notes',
    defaultTitle: { en: 'Food & Coffee', sk: 'Občerstvenie', de: 'Verpflegung' },
  },
  {
    kind: 'travel_international',
    name: 'Travel & International',
    category: 'info',
    description: 'Airport, tram/shuttle & partner hotels for guests',
    defaultTitle: { en: 'Travel & Hotels', sk: 'Cestovanie a hotely', de: 'Anreise & Hotels' },
  },
  {
    kind: 'speakers',
    name: 'Speakers',
    category: 'core',
    description: 'Speaker profiles and roles',
    defaultTitle: { en: 'Speakers', sk: 'Rečníci', de: 'Speaker' },
  },
  {
    kind: 'faq',
    name: 'FAQ',
    category: 'info',
    description: 'Frequently asked questions (feeds AI chatbot)',
    defaultTitle: { en: 'FAQ', sk: 'Časté otázky', de: 'Häufige Fragen' },
  },
  {
    kind: 'contacts',
    name: 'Contacts',
    category: 'info',
    description: 'Organizer helpdesk, phone, email & emergency contact',
    defaultTitle: { en: 'Contacts', sk: 'Kontakty', de: 'Kontakte' },
  },
  {
    kind: 'materials',
    name: 'Materials',
    category: 'engagement',
    description: 'Presentations & event photos',
    defaultTitle: { en: 'Materials', sk: 'Materiály', de: 'Materialien' },
  },
  {
    kind: 'ai_chat',
    name: 'Ask AI Shortcut',
    category: 'engagement',
    description: 'Quick prompt launcher into the grounded AI assistant',
    defaultTitle: { en: 'Ask Event AI', sk: 'Opýtať sa AI', de: 'Event-KI fragen' },
  },
  {
    kind: 'teams_judging',
    name: 'Teams & Judging',
    category: 'engagement',
    description: 'Hackathon evaluation criteria & submission timeline',
    defaultTitle: { en: 'Judging Criteria', sk: 'Hodnotenie poroty', de: 'Bewertungskriterien' },
  },
  {
    kind: 'sponsors',
    name: 'Sponsors & Partners',
    category: 'engagement',
    description: 'Partner & host logos',
    defaultTitle: { en: 'Partners', sk: 'Partneri', de: 'Partner' },
  },
  {
    kind: 'feedback',
    name: 'Instant Feedback',
    category: 'engagement',
    description: '1-tap rating and quick participant comment',
    defaultTitle: { en: 'Feedback', sk: 'Spätná väzba', de: 'Feedback' },
  },
  {
    kind: 'custom',
    name: 'Custom Note',
    category: 'info',
    description: 'Free-form announcement or custom content block',
    defaultTitle: { en: 'Important Note', sk: 'Dôležitá poznámka', de: 'Wichtiger Hinweis' },
  },
];

export interface BlockRenderCallbacks {
  onSelectSession?: (session: Session) => void;
  onOpenTab?: (tab: 'agenda' | 'materials' | 'ask') => void;
  onToggleStar?: (sessionId: string) => void;
  starredIds?: string[];
  onSubmitFeedback?: (rating: 1 | 2 | 3 | 4 | 5, comment: string) => void;
}

export function BlockListRenderer({
  snapshot,
  phaseOverride,
  callbacks = {},
  compact = false,
}: {
  snapshot: EventSnapshot;
  phaseOverride?: EventPhase;
  callbacks?: BlockRenderCallbacks;
  compact?: boolean;
}) {
  const { lang } = useI18n();
  const phase = phaseOverride ?? snapshot.event.phase;

  const visibleBlocks = [...snapshot.blocks]
    .filter((b) => b.enabled && (b.visibleIn.length === 0 || b.visibleIn.includes(phase)))
    .sort((a, b) => a.position - b.position);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 12 : 16 }}>
      {visibleBlocks.map((block) => (
        <SingleBlockRenderer
          key={block.id}
          block={block}
          snapshot={snapshot}
          lang={lang}
          callbacks={callbacks}
          compact={compact}
        />
      ))}
    </div>
  );
}

function SectionHeading({
  number,
  title,
  action,
}: {
  number?: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {number ? (
          <span
            className="dt-tabular"
            style={{
              color: 'var(--dt-magenta)',
              fontWeight: 800,
              fontSize: '0.82rem',
              letterSpacing: '0.04em',
            }}
          >
            {number}
          </span>
        ) : null}
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>{title}</h3>
      </div>
      {action}
    </div>
  );
}

export function SingleBlockRenderer({
  block,
  snapshot,
  lang,
  callbacks,
  compact,
}: {
  block: SiteBlock;
  snapshot: EventSnapshot;
  lang: Language;
  callbacks: BlockRenderCallbacks;
  compact?: boolean;
}) {
  const { t, loc } = useI18n();
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [comment, setComment] = useState('');
  const [fbSent, setFbSent] = useState(false);

  const langContent = block.content?.[lang];
  const blockContent =
    langContent && Object.keys(langContent).length > 0
      ? langContent
      : block.content?.en || {};
  const title = pickLocalized(block.title, lang);

  if (block.kind === 'hero') {
    const badge = String(blockContent.badge || 'DEUTSCHE TELEKOM · EVENTSCAPE');
    const highlight = String(
      blockContent.highlight ||
        `${snapshot.event.expectedAttendees} attendees · ${snapshot.venue.city}`
    );
    const targetMs = Date.parse(`${snapshot.event.date}T${snapshot.event.startTime || '09:00'}:00`);
    const diffMs = Number.isNaN(targetMs) ? 0 : targetMs - Date.now();
    const days = Math.max(0, Math.floor(diffMs / 86400000));
    const hours = Math.max(0, Math.floor((diffMs % 86400000) / 3600000));
    const countdownLabel =
      snapshot.event.phase === 'before' && diffMs > 0
        ? `⏳ ${t('startsInPrefix')} ${days}d ${hours}h`
        : snapshot.event.phase === 'after'
        ? `✓ ${t('thankYouJoining')}`
        : null;

    return (
      <div
        className="dt-network-dots"
        style={{
          background: snapshot.event.theme?.coverImageUrl
            ? `linear-gradient(135deg, rgba(10,10,16,0.82), rgba(74,0,40,0.72)), url(${snapshot.event.theme.coverImageUrl}) center/cover`
            : 'var(--dt-hero-bg)',
          border: '1px solid var(--dt-magenta-border)',
          borderRadius: 'var(--dt-radius-lg)',
          padding: compact ? 16 : 22,
          position: 'relative',
          overflow: 'hidden',
          boxShadow: 'var(--dt-shadow)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {snapshot.event.theme?.logoImageUrl ? (
              <img
                src={snapshot.event.theme.logoImageUrl}
                alt="Event Logo"
                style={{ height: 26, maxWidth: 96, objectFit: 'contain', borderRadius: 4 }}
              />
            ) : null}
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                color: 'var(--dt-magenta-light)',
              }}
            >
              {badge}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {countdownLabel ? <Badge tone="magenta">{countdownLabel}</Badge> : null}
            <PhaseBadge phase={snapshot.event.phase} />
          </div>
        </div>
        <h1
          style={{
            margin: '0 0 6px 0',
            fontSize: compact ? '1.35rem' : '1.75rem',
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: '-0.02em',
          }}
        >
          {loc(snapshot.event.title)}
        </h1>
        <p style={{ margin: '0 0 14px 0', color: 'var(--dt-text-secondary)', fontSize: '0.92rem' }}>
          {loc(snapshot.event.subtitle)}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '0.8rem' }}>
          <Badge tone="neutral">📅 {snapshot.event.date} · {snapshot.event.startTime}–{snapshot.event.endTime}</Badge>
          <Badge tone="neutral">📍 {snapshot.venue.name}</Badge>
          <Badge tone="magenta">{highlight}</Badge>
        </div>
        {snapshot.event.phase === 'after' && callbacks.onOpenTab ? (
          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <Button size="sm" onClick={() => callbacks.onOpenTab?.('materials')}>
              ◫ {t('openSlidesCert')}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (block.kind === 'announcements') {
    if (snapshot.announcements.length === 0) return null;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {snapshot.announcements.slice(0, 3).map((ann) => (
          <div
            key={ann.id}
            style={{
              background:
                ann.severity === 'urgent'
                  ? 'var(--dt-danger-soft)'
                  : ann.severity === 'warning'
                  ? 'var(--dt-warn-soft)'
                  : 'var(--dt-magenta-soft)',
              border:
                ann.severity === 'urgent'
                  ? '1px solid rgba(255,59,92,0.45)'
                  : ann.severity === 'warning'
                  ? '1px solid rgba(255,159,28,0.45)'
                  : '1px solid var(--dt-magenta-border)',
              borderRadius: 'var(--dt-radius-md)',
              padding: '11px 14px',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--dt-magenta-light)', marginBottom: 3 }}>
                ● {t('liveBanner')} · {ann.author}
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 500 }}>{loc(ann.message)}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (block.kind === 'now_next') {
    const liveSessions = snapshot.sessions.filter((s) => s.status === 'live');
    const nextSessions = snapshot.sessions.filter((s) => s.status === 'scheduled').slice(0, 3);
    const getRoomName = (roomId: string) =>
      snapshot.venue.rooms.find((r) => r.id === roomId)?.name ?? roomId;

    if (liveSessions.length === 0 && nextSessions.length === 0) {
      return (
        <Card>
          <SectionHeading number="01" title={t('upNext')} />
          <div style={{ fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>
            Schedule slots have not been added yet. Add sessions in Studio → Agenda.
          </div>
        </Card>
      );
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {liveSessions.length > 0 ? (
          <div>
            <SectionHeading
              number="01"
              title={t('happeningNow')}
              action={
                callbacks.onOpenTab ? (
                  <Button size="sm" variant="ghost" onClick={() => callbacks.onOpenTab?.('agenda')}>
                    {t('navAgenda')} →
                  </Button>
                ) : null
              }
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: compact || liveSessions.length === 1 ? '1fr' : 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: 10,
              }}
            >
              {liveSessions.map((s) => (
                <Card key={s.id} highlight onClick={() => callbacks.onSelectSession?.(s)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    <SessionStatusBadge status={s.status} delayMin={s.delayMin} />
                    <span className="dt-tabular" style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
                      {s.startTime}–{s.endTime}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.98rem', marginBottom: 6 }}>
                    {loc(s.title)}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--dt-magenta-light)', fontWeight: 600 }}>
                    📍 {getRoomName(s.roomId)}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : null}

        {nextSessions.length > 0 ? (
          <div>
            <SectionHeading
              number={liveSessions.length > 0 ? '02' : '01'}
              title={t('upNext')}
              action={
                liveSessions.length === 0 && callbacks.onOpenTab ? (
                  <Button size="sm" variant="ghost" onClick={() => callbacks.onOpenTab?.('agenda')}>
                    {t('navAgenda')} →
                  </Button>
                ) : null
              }
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {nextSessions.map((s) => (
                <Card key={s.id} onClick={() => callbacks.onSelectSession?.(s)}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 3 }}>
                        {loc(s.title)}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--dt-text-secondary)' }}>
                        📍 {getRoomName(s.roomId)} · {s.track}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <TimeDisplay
                        startTime={s.startTime}
                        endTime={s.endTime}
                        originalStartTime={s.originalStartTime}
                        originalEndTime={s.originalEndTime}
                        delayMin={s.delayMin}
                      />
                      {s.delayMin > 0 ? <SessionStatusBadge status={s.status} delayMin={s.delayMin} /> : null}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (block.kind === 'rooms_directions') {
    return (
      <Card>
        <SectionHeading number="03" title={title} />
        <div style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          {snapshot.venue.rooms.map((room) => (
            <div
              key={room.id}
              style={{
                background: 'var(--dt-bg-input)',
                border: '1px solid var(--dt-border)',
                borderRadius: 'var(--dt-radius-sm)',
                padding: 10,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--dt-magenta-light)' }}>
                {room.name}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--dt-text-muted)', marginBottom: 4 }}>
                {room.building} · {room.floor} {room.capacity ? `· ${room.capacity} seats` : ''}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
                {loc(room.directions)}
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (block.kind === 'practical_info') {
    return (
      <Card>
        <SectionHeading title={title} />
        <div style={{ display: 'grid', gap: 8, fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>
          <div><strong style={{ color: 'var(--dt-text)' }}>Wi-Fi:</strong> {String(blockContent.wifi || snapshot.venue.wifiSsid || 'DT-Guest')}</div>
          <div><strong style={{ color: 'var(--dt-text)' }}>Parking:</strong> {String(blockContent.parking || loc(snapshot.venue.parkingNote))}</div>
          {blockContent.checkIn ? (
            <div><strong style={{ color: 'var(--dt-text)' }}>Check-in:</strong> {String(blockContent.checkIn)}</div>
          ) : null}
        </div>
      </Card>
    );
  }

  if (block.kind === 'food') {
    return (
      <Card>
        <SectionHeading title={`🍽 ${title}`} />
        <div style={{ display: 'grid', gap: 8, fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>
          {blockContent.lunch ? <div>{String(blockContent.lunch)}</div> : null}
          {blockContent.coffee ? <div>{String(blockContent.coffee)}</div> : null}
          {blockContent.dietary ? <div>{String(blockContent.dietary)}</div> : null}
        </div>
      </Card>
    );
  }

  if (block.kind === 'travel_international') {
    return (
      <Card>
        <SectionHeading title={`✈ ${title}`} />
        <div style={{ display: 'grid', gap: 8, fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>
          {blockContent.airport ? <div>{String(blockContent.airport)}</div> : null}
          {blockContent.hotel ? <div>{String(blockContent.hotel)}</div> : null}
        </div>
      </Card>
    );
  }

  if (block.kind === 'speakers') {
    const contentItems = Array.isArray(blockContent.items)
      ? (blockContent.items as Array<{ name?: string; role?: string; bio?: string }>)
      : [];
    if (snapshot.speakers.length === 0 && contentItems.length === 0 && !blockContent.body) {
      return null;
    }
    return (
      <Card>
        <SectionHeading title={title} />
        {snapshot.speakers.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            {snapshot.speakers.map((spk) => (
              <div
                key={spk.id}
                style={{
                  display: 'flex',
                  gap: 10,
                  padding: 10,
                  background: 'var(--dt-bg-input)',
                  borderRadius: 'var(--dt-radius-sm)',
                  border: '1px solid var(--dt-border)',
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    background: 'var(--dt-magenta-soft)',
                    border: '1px solid var(--dt-magenta-border)',
                    color: 'var(--dt-magenta-light)',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {spk.avatarInitials}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{spk.name}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--dt-magenta-light)' }}>{spk.role}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)', marginTop: 3 }}>
                    {loc(spk.bio)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : contentItems.length > 0 ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {contentItems.map((sp, i) => (
              <div key={i} style={{ padding: 10, borderRadius: 'var(--dt-radius-sm)', background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{sp.name}</div>
                {sp.role ? <div style={{ fontSize: '0.76rem', color: 'var(--dt-magenta-light)' }}>{sp.role}</div> : null}
                {sp.bio ? <div style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)', marginTop: 3 }}>{sp.bio}</div> : null}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: '0.86rem', color: 'var(--dt-text-secondary)' }}>{String(blockContent.body)}</div>
        )}
      </Card>
    );
  }

  if (block.kind === 'faq') {
    const items = (blockContent.items as Array<{ q: string; a: string }>) || [];
    return (
      <Card>
        <SectionHeading title={title} />
        <div style={{ display: 'grid', gap: 10 }}>
          {items.map((item, i) => (
            <div key={i} style={{ borderBottom: i < items.length - 1 ? '1px solid var(--dt-border)' : 'none', paddingBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 3 }}>{item.q}</div>
              <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>{item.a}</div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (block.kind === 'contacts') {
    return (
      <Card>
        <SectionHeading title={title} />
        <div style={{ fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>
          {String(blockContent.desk || 'events@telekom.sk')}
        </div>
      </Card>
    );
  }

  if (block.kind === 'teams_judging') {
    return (
      <Card>
        <SectionHeading title={`🏆 ${title}`} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
          {[
            ['35%', 'Functionality'],
            ['25%', 'User Experience'],
            ['20%', 'Reusability'],
            ['20%', 'Innovation'],
          ].map(([pct, label]) => (
            <div
              key={label}
              style={{
                background: 'var(--dt-bg-input)',
                borderRadius: 'var(--dt-radius-sm)',
                padding: 10,
                border: '1px solid var(--dt-border)',
                textAlign: 'center',
              }}
            >
              <div style={{ color: 'var(--dt-magenta)', fontWeight: 900, fontSize: '1.15rem' }}>{pct}</div>
              <div style={{ fontSize: '0.76rem', fontWeight: 600 }}>{label}</div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (block.kind === 'ai_chat') {
    return (
      <Card highlight>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{title}</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
              {t('askGreeting')}
            </div>
          </div>
          {callbacks.onOpenTab ? (
            <Button size="sm" onClick={() => callbacks.onOpenTab?.('ask')}>
              {t('navAsk')} →
            </Button>
          ) : null}
        </div>
      </Card>
    );
  }

  if (block.kind === 'feedback') {
    return (
      <Card>
        <SectionHeading title={t('feedbackTitle')} />
        {fbSent ? (
          <Badge tone="live">✓ {t('feedbackThanks')}</Badge>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {([1, 2, 3, 4, 5] as const).map((star) => (
                <button
                  key={star}
                  onClick={() => setRating(star)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: rating >= star ? '1px solid var(--dt-magenta)' : '1px solid var(--dt-border)',
                    background: rating >= star ? 'var(--dt-magenta-soft)' : 'var(--dt-bg-input)',
                    color: rating >= star ? 'var(--dt-magenta-light)' : 'var(--dt-text-secondary)',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ★ {star}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Quick comment..."
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--dt-border)',
                  background: 'var(--dt-bg-input)',
                  color: 'var(--dt-text)',
                  fontFamily: 'inherit',
                }}
              />
              <Button
                size="sm"
                onClick={() => {
                  callbacks.onSubmitFeedback?.(rating, comment);
                  setFbSent(true);
                }}
              >
                {t('submitFeedback')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    );
  }

  // agenda, materials, sponsors, custom fallback
  if (block.kind === 'agenda') {
    const getRoomName = (roomId: string) =>
      snapshot.venue.rooms.find((r) => r.id === roomId)?.name ?? roomId;
    return (
      <Card>
        <SectionHeading
          title={title}
          action={
            callbacks.onOpenTab ? (
              <Button size="sm" variant="ghost" onClick={() => callbacks.onOpenTab?.('agenda')}>
                {t('navAgenda')} →
              </Button>
            ) : null
          }
        />
        {snapshot.sessions.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>
            No sessions scheduled yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            {[...snapshot.sessions]
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
              .slice(0, 5)
              .map((s) => (
              <div
                key={s.id}
                onClick={() => callbacks.onSelectSession?.(s)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'var(--dt-bg-input)',
                  border: '1px solid var(--dt-border)',
                  cursor: callbacks.onSelectSession ? 'pointer' : 'default',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.84rem' }}>
                  <span className="dt-tabular" style={{ fontWeight: 800, color: 'var(--dt-magenta-light)', marginRight: 8 }}>
                    {s.startTime}–{s.endTime}
                  </span>
                  <strong>{loc(s.title)}</strong>
                </div>
                <Badge tone="neutral">{getRoomName(s.roomId)}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
  }

  if (block.kind === 'materials') {
    return (
      <Card>
        <SectionHeading
          title={`◫ ${title}`}
          action={
            callbacks.onOpenTab ? (
              <Button size="sm" variant="ghost" onClick={() => callbacks.onOpenTab?.('materials')}>
                {t('navMaterials')} →
              </Button>
            ) : null
          }
        />
        {snapshot.materials.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>
            Presentations & event photos will unlock here.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            {snapshot.materials.slice(0, 4).map((m) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', padding: '6px 8px', background: 'var(--dt-bg-input)', borderRadius: 8 }}>
                <span>{loc(m.title)}</span>
                <Badge tone={m.locked ? 'neutral' : 'live'}>{m.locked ? '🔒 Locked' : 'Ready'}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
  }

  if (block.kind === 'sponsors') {
    const items = (blockContent.items as Array<{ name: string; tier?: string }>) || [
      { name: 'Deutsche Telekom IT Solutions', tier: 'Host' },
      { name: 'T-Systems', tier: 'Technology Partner' },
    ];
    return (
      <Card>
        <SectionHeading title={title} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          {items.map((sp, i) => (
            <div key={i} style={{ padding: 10, borderRadius: 8, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)', textAlign: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: '0.86rem' }}>{sp.name}</div>
              {sp.tier ? <div style={{ fontSize: '0.72rem', color: 'var(--dt-magenta-light)' }}>{sp.tier}</div> : null}
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <SectionHeading title={title} />
      <div style={{ fontSize: '0.86rem', color: 'var(--dt-text-secondary)' }}>
        {String(blockContent.body || blockContent.text || `Configured block (${block.kind})`)}
      </div>
    </Card>
  );
}
