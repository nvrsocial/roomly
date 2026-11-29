import React, { useCallback, useEffect, useState } from 'react';
import type { EventSnapshot, Language, Role, ThemeMode } from '@eventscape/types';
import { eventscapeApi, useEventStream } from '@eventscape/api-client';
import { I18nProvider, useI18n } from '@eventscape/i18n';
import {
  Badge,
  Button,
  DtMark,
  DtThemeSync,
  LanguageSwitcher,
  ThemeSwitcher,
} from '@eventscape/ui';
import { EventsOverview } from './EventsOverview';
import { LiveControlView } from './LiveControlView';
import { AgendaEditorView } from './AgendaEditorView';
import { SiteBuilderView } from './SiteBuilderView';
import { AttendeesImportView } from './AttendeesImportView';
import { CopilotPanel, QuestionsInboxView, TechnicianView } from './InboxAndTechViews';
import { PublishShareView } from './PublishShareView';
import { MaterialsInsightsView } from './MaterialsInsightsView';

type StudioTab = 'overview' | 'live' | 'agenda' | 'builder' | 'attendees' | 'publish' | 'inbox' | 'insights' | 'technician';

function StudioShell({
  events,
  activeSnapshot,
  setActiveEventId,
  replaceSnapshot,
  removeSnapshot,
  lang,
  setLang,
  theme,
  setTheme,
  role,
  setRole,
}: {
  events: EventSnapshot[];
  activeSnapshot: EventSnapshot;
  setActiveEventId: (id: string) => void;
  replaceSnapshot: (snap: EventSnapshot) => void;
  removeSnapshot: (id: string) => void;
  lang: Language;
  setLang: (l: Language) => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  role: Role;
  setRole: (r: Role) => void;
}) {
  const { t, loc } = useI18n();
  const [tab, setTab] = useState<StudioTab>('overview');
  const [showCopilot, setShowCopilot] = useState(false);
  const openQuestionsCount = activeSnapshot.questions.filter((q) => q.status === 'new').length;

  const nav: Array<{ id: StudioTab; label: string; badge?: number; techOnly?: boolean }> = [
    { id: 'overview', label: `1. ${t('overview')}` },
    { id: 'agenda', label: `2. ${t('agendaEditor')}` },
    { id: 'builder', label: `3. ${t('siteBuilder')}` },
    { id: 'attendees', label: `4. ${t('attendeesImport')}` },
    { id: 'publish', label: `5. ${t('publishNav')}` },
    { id: 'live', label: `6. ⚡ ${t('liveControl')}` },
    { id: 'inbox', label: `7. ${t('inbox')}`, badge: openQuestionsCount },
    { id: 'insights', label: `8. 📊 ${t('materialsInsights')}` },
    { id: 'technician', label: `🛠 ${t('technician')}`, techOnly: true },
  ];

  const participantDeepLink = `http://localhost:5173/?event=${encodeURIComponent(activeSnapshot.event.id)}`;

  return (
    <div style={{ minHeight: '100vh' }}>
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'var(--dt-bg-elevated)',
          borderBottom: '1px solid var(--dt-border)',
        }}
      >
        <div
          style={{
            maxWidth: 1480,
            margin: '0 auto',
            padding: '10px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <DtMark size={30} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1rem' }}>{t('studioTitle')}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--dt-text-secondary)' }}>
                Active: <strong>{loc(activeSnapshot.event.title)}</strong> · Code: <strong style={{ color: 'var(--dt-magenta-light)' }}>{activeSnapshot.event.accessCode}</strong>
              </div>
            </div>
            <select
              value={activeSnapshot.event.id}
              onChange={(e) => setActiveEventId(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--dt-border-strong)',
                background: 'var(--dt-bg-input)',
                color: 'var(--dt-text)',
                fontWeight: 600,
              }}
            >
              {events.map((s) => (
                <option key={s.event.id} value={s.event.id}>
                  {loc(s.event.title)} ({s.event.audience})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', background: 'var(--dt-bg-input)', borderRadius: 8, padding: 2, border: '1px solid var(--dt-border)' }}>
              {(['admin', 'technician'] as Role[]).map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    setRole(r);
                    if (r === 'admin' && tab === 'technician') setTab('overview');
                  }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: 'none',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: role === r ? 'var(--dt-magenta)' : 'transparent',
                    color: role === r ? '#ffffff' : 'var(--dt-text-secondary)',
                  }}
                >
                  {r === 'admin' ? t('roleAdmin') : t('roleTechnician')}
                </button>
              ))}
            </div>
            <LanguageSwitcher lang={lang} onChange={setLang} />
            <ThemeSwitcher theme={theme} onChange={setTheme} />
            <Button
              size="sm"
              variant={showCopilot ? 'primary' : 'secondary'}
              onClick={() => setShowCopilot(!showCopilot)}
            >
              ✦ AI Copilot
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => window.open(participantDeepLink, '_blank', 'noopener,noreferrer')}
            >
              Open Participant Site ↗
            </Button>
          </div>
        </div>
      </header>

      <div className={showCopilot ? 'dt-studio-grid with-copilot' : 'dt-studio-grid'}>
        <aside className="dt-studio-nav">
          {nav
            .filter((item) => !item.techOnly || role === 'technician')
            .map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: active ? '1px solid var(--dt-magenta)' : '1px solid var(--dt-border)',
                    background: active ? 'var(--dt-magenta-soft)' : 'var(--dt-bg-card)',
                    color: active ? 'var(--dt-text)' : 'var(--dt-text-secondary)',
                    fontWeight: active ? 700 : 600,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span>{item.label}</span>
                  {item.badge ? <Badge tone="magenta">{item.badge}</Badge> : null}
                </button>
              );
            })}
        </aside>

        <main>
          {tab === 'overview' ? (
            <EventsOverview
              events={events}
              activeEventId={activeSnapshot.event.id}
              onSelectEvent={setActiveEventId}
              onOpenLive={(id) => {
                setActiveEventId(id);
                setTab('live');
              }}
              onOpenAgenda={(id) => {
                setActiveEventId(id);
                setTab('agenda');
              }}
              onCreated={(snap) => {
                replaceSnapshot(snap);
                setActiveEventId(snap.event.id);
                setTab('agenda');
              }}
              onUpdated={replaceSnapshot}
              onDeleted={removeSnapshot}
            />
          ) : null}

          {tab === 'live' ? (
            <LiveControlView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'agenda' ? (
            <AgendaEditorView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'builder' ? (
            <SiteBuilderView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'attendees' ? (
            <AttendeesImportView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'publish' ? (
            <PublishShareView
              key={activeSnapshot.event.id}
              snapshot={activeSnapshot}
              onUpdated={replaceSnapshot}
              onNavigate={(target) => setTab(target)}
            />
          ) : null}

          {tab === 'inbox' ? (
            <QuestionsInboxView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'insights' ? (
            <MaterialsInsightsView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'technician' && role === 'technician' ? (
            <TechnicianView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}
        </main>

        {showCopilot ? (
          <aside>
            <CopilotPanel
              snapshot={activeSnapshot}
              onApplied={(nextSnap) => {
                replaceSnapshot(nextSnap);
                setActiveEventId(nextSnap.event.id);
              }}
            />
          </aside>
        ) : null}
      </div>
    </div>
  );
}

export function App() {
  const [events, setEvents] = useState<EventSnapshot[]>([]);
  const [activeEventId, setActiveEventId] = useState<string>(() => {
    try {
      return localStorage.getItem('eventscape_studio_active_event_v1') || 'evt-tech-forward';
    } catch {
      return 'evt-tech-forward';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('eventscape_studio_active_event_v1', activeEventId);
    } catch {
      // ignore
    }
  }, [activeEventId]);
  const [lang, setLang] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [role, setRole] = useState<Role>('admin');

  const refresh = useCallback(async () => {
    const list = await eventscapeApi.listEvents();
    setEvents(list);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const replaceSnapshot = useCallback((snap: EventSnapshot) => {
    setEvents((prev) => {
      const exists = prev.some((e) => e.event.id === snap.event.id);
      return exists ? prev.map((e) => (e.event.id === snap.event.id ? snap : e)) : [...prev, snap];
    });
  }, []);

  const removeSnapshot = useCallback((id: string) => {
    setEvents((prev) => {
      const next = prev.filter((e) => e.event.id !== id);
      if (id === activeEventId && next[0]) {
        setActiveEventId(next[0].event.id);
      }
      return next;
    });
  }, [activeEventId]);

  const activeSnapshot = events.find((e) => e.event.id === activeEventId) || events[0];
  useEventStream(activeSnapshot?.event.id, refresh);

  if (!activeSnapshot) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#fff', background: '#07070c', minHeight: '100vh' }}>
        Loading EventScape Studio...
      </div>
    );
  }

  return (
    <I18nProvider lang={lang} setLang={setLang}>
      <DtThemeSync theme={theme} />
      <StudioShell
        events={events}
        activeSnapshot={activeSnapshot}
        setActiveEventId={setActiveEventId}
        replaceSnapshot={replaceSnapshot}
        removeSnapshot={removeSnapshot}
        lang={lang}
        setLang={setLang}
        theme={theme}
        setTheme={setTheme}
        role={role}
        setRole={setRole}
      />
    </I18nProvider>
  );
}
