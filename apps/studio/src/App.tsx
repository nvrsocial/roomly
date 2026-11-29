import React, { useCallback, useEffect, useState } from 'react';
import type { EventSnapshot, Language, Role, ThemeMode } from '@eventscape/types';
import { eventscapeApi, useEventStream } from '@eventscape/api-client';
import { I18nProvider, useI18n } from '@eventscape/i18n';
import {
  Button,
  DtMark,
  DtThemeSync,
  Icon,
  LanguageSwitcher,
  Segmented,
  ThemeSwitcher,
} from '@eventscape/ui';
import { EventsOverview } from './EventsOverview';
import { LiveControlView } from './LiveControlView';
import { AgendaEditorView } from './AgendaEditorView';
import { SiteBuilderView } from './SiteBuilderView';
import { AttendeesImportView } from './AttendeesImportView';
import { AllEventsInbox, CopilotPanel, TechnicianView } from './InboxAndTechViews';
import { PublishShareView } from './PublishShareView';
import { MaterialsInsightsView } from './MaterialsInsightsView';

type StudioTab = 'overview' | 'live' | 'agenda' | 'builder' | 'attendees' | 'publish' | 'inbox' | 'insights' | 'technician';

/**
 * Studio frame, same model as the EventScape admin:
 *   Inbox, Events          → all events
 *   Live … Insights        → the selected event (picked by clicking a card in Events)
 *   Builder                → the selected event's participant site
 * The selected event sits at the bottom of the sidebar; there is no event dropdown.
 */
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
  const newQuestions = events.reduce((n, e) => n + e.questions.filter((q) => q.status === 'new').length, 0);
  const isLive = activeSnapshot.event.phase === 'during';

  const openEvent = (id: string, page: StudioTab) => {
    setActiveEventId(id);
    setTab(page);
  };

  const item = (id: StudioTab, icon: string, label: string, extra?: React.ReactNode) => (
    <button key={id} className={`es-nav-item ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
      <Icon name={icon} /><span>{label}</span>{extra}
    </button>
  );

  const participantDeepLink = `http://localhost:5173/?event=${encodeURIComponent(activeSnapshot.event.id)}`;

  return (
    <div className="es-app">
      <header className="es-topbar">
        <div className="es-brand"><DtMark size={26} /><span>EventScape</span><span className="es-tag">Studio</span></div>
        <Segmented<Role>
          label="Role"
          value={role}
          options={[['admin', t('roleAdmin')], ['technician', t('roleTechnician')]]}
          onChange={(r) => {
            setRole(r);
            if (r === 'admin' && tab === 'technician') setTab('overview');
          }}
        />
        <div className="es-topbar-right">
          <LanguageSwitcher lang={lang} onChange={setLang} />
          <ThemeSwitcher theme={theme} onChange={setTheme} />
          <Button size="sm" variant="secondary" onClick={() => window.open(participantDeepLink, '_blank', 'noopener,noreferrer')}>
            <Icon name="eye" /> Participant site
          </Button>
        </div>
      </header>

      <div className="es-studio">
        <aside className="es-side">
          <nav className="es-nav" aria-label="Studio">
            {item('inbox', 'inbox', t('inbox'), newQuestions ? <span className="es-badge">{newQuestions}</span> : null)}
            {item('overview', 'calendar', 'Events', <span className="es-count">{events.length}</span>)}
            <div className="es-sep" />
            {item('live', 'live', t('liveControl'), isLive ? <span className="es-live-dot" /> : null)}
            {item('agenda', 'list', t('agendaEditor'), <span className="es-count">{activeSnapshot.sessions.length}</span>)}
            {item('attendees', 'users', 'Attendance')}
            {item('publish', 'globe', 'Publish & QR')}
            {item('insights', 'sparkle', 'Insights')}
            <div className="es-sep" />
            {item('builder', 'blocks', t('siteBuilder'))}
            {role === 'technician' ? item('technician', 'plug', t('technician')) : null}
          </nav>
          <button className="es-selected" onClick={() => setTab('overview')} title="Pick another event in Events">
            <small>Selected event</small>
            <b>{isLive ? <span className="es-live-dot" /> : null}{loc(activeSnapshot.event.title)}</b>
            <span>Code {activeSnapshot.event.accessCode}</span>
          </button>
        </aside>

        <main className="es-main">
          {tab === 'overview' ? (
            <EventsOverview
              events={events}
              activeEventId={activeSnapshot.event.id}
              onSelectEvent={(id) => openEvent(id, events.find((e) => e.event.id === id)?.event.phase === 'during' ? 'live' : 'agenda')}
              onOpenLive={(id) => openEvent(id, 'live')}
              onOpenAgenda={(id) => openEvent(id, 'agenda')}
              onCreated={(snap) => {
                replaceSnapshot(snap);
                openEvent(snap.event.id, 'agenda');
              }}
              onUpdated={replaceSnapshot}
              onDeleted={removeSnapshot}
            />
          ) : null}

          {tab === 'inbox' ? <AllEventsInbox events={events} onUpdated={replaceSnapshot} /> : null}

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

          {tab === 'insights' ? (
            <MaterialsInsightsView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'technician' && role === 'technician' ? (
            <TechnicianView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}
        </main>
      </div>

      {/* AI Copilot: a chat bubble bottom right, opened on demand */}
      {showCopilot ? (
        <div className="es-copilot" role="dialog" aria-label="AI Copilot">
          <CopilotPanel
            onClose={() => setShowCopilot(false)}
            snapshot={activeSnapshot}
            onApplied={(nextSnap) => {
              replaceSnapshot(nextSnap);
              setActiveEventId(nextSnap.event.id);
            }}
          />
        </div>
      ) : (
        <button className="es-copilot-fab" onClick={() => setShowCopilot(true)}>
          <Icon name="sparkle" /> AI Copilot
        </button>
      )}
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
  const [theme, setTheme] = useState<ThemeMode>('light');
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
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--dt-text-secondary)', background: 'var(--dt-bg)', minHeight: '100vh' }}>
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
