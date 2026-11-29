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
import { CopilotPanel, EventInbox, TechnicianView } from './InboxAndTechViews';
import { PublishShareView } from './PublishShareView';
import { useParticipantOrigin } from './participantUrl';
import { MaterialsInsightsView } from './MaterialsInsightsView';
import { AppSourceView, EventDataView, SiteCodeView } from './TechnicianPages';

// Copilot panel size. Below 460px wide the header wraps; below 400px high the input row is pushed out.
// The key is v2 so sizes saved with the old, smaller minimum are dropped.
const COPILOT_SIZE_KEY = 'eventscape_studio_copilot_size_v2';
const COPILOT_MIN = { w: 460, h: 400 };
const COPILOT_DEFAULT = { w: 470, h: 440 };

type StudioTab =
  | 'overview' | 'live' | 'agenda' | 'builder' | 'attendees' | 'publish' | 'inbox' | 'insights'
  | 'technician' | 'sitecode' | 'eventdata' | 'appsource';

/** Pages only the Technician sees; switching to Admin leaves them. */
const TECH_TABS: StudioTab[] = ['technician', 'sitecode', 'eventdata', 'appsource'];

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
  const [copilotSize, setCopilotSize] = useState<{ w: number; h: number }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(COPILOT_SIZE_KEY) || 'null');
      if (saved && typeof saved.w === 'number' && typeof saved.h === 'number') {
        return { w: Math.max(saved.w, COPILOT_MIN.w), h: Math.max(saved.h, COPILOT_MIN.h) };
      }
    } catch {
      /* no saved size */
    }
    return COPILOT_DEFAULT;
  });

  // The panel is pinned bottom-right, so it grows up and to the left:
  // the left edge changes width, the top edge height, the top-left corner both.
  const startCopilotResize = (e: React.PointerEvent<HTMLDivElement>, axis: 'x' | 'y' | 'xy') => {
    e.preventDefault();
    const resizeX = axis !== 'y';
    const resizeY = axis !== 'x';
    const startX = e.clientX;
    const startY = e.clientY;
    const start = copilotSize;
    let last = start;
    const onMove = (ev: PointerEvent) => {
      last = {
        w: resizeX ? Math.round(Math.min(Math.max(start.w + startX - ev.clientX, COPILOT_MIN.w), window.innerWidth - 44)) : start.w,
        h: resizeY ? Math.round(Math.min(Math.max(start.h + startY - ev.clientY, COPILOT_MIN.h), window.innerHeight - 44)) : start.h,
      };
      setCopilotSize(last);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      try {
        localStorage.setItem(COPILOT_SIZE_KEY, JSON.stringify(last));
      } catch {
        /* storage unavailable */
      }
    };
    document.body.style.userSelect = 'none';
    document.body.style.cursor = axis === 'x' ? 'ew-resize' : axis === 'y' ? 'ns-resize' : 'nwse-resize';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  // Inbox belongs to the selected event, so the badge counts only its open questions.
  const newQuestions = activeSnapshot.questions.filter((q) => q.status === 'new').length;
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

  const participantOrigin = useParticipantOrigin();
  // On Events (all events) open the participant start page; inside an event, open that event's site.
  const participantDeepLink =
    tab === 'overview'
      ? `${participantOrigin}/`
      : `${participantOrigin}/?event=${encodeURIComponent(activeSnapshot.event.id)}`;

  return (
    <div className="es-app">
      <header className="es-topbar">
        <div className="es-brand"><DtMark size={26} /><span>Roomly</span><span className="es-tag">Studio</span></div>
        <Segmented<Role>
          label="Role"
          value={role}
          options={[['admin', t('roleAdmin')], ['technician', t('roleTechnician')]]}
          onChange={(r) => {
            setRole(r);
            if (r === 'admin' && TECH_TABS.includes(tab)) setTab('overview');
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
            {item('overview', 'calendar', 'Events', <span className="es-count">{events.length}</span>)}
            <div className="es-sep" />
            {item('inbox', 'inbox', t('inbox'), newQuestions ? <span className="es-badge">{newQuestions}</span> : null)}
            {item('live', 'live', t('liveControl'), isLive ? <span className="es-live-dot" /> : null)}
            {item('agenda', 'list', t('agendaEditor'), <span className="es-count">{activeSnapshot.sessions.length}</span>)}
            {item('attendees', 'users', 'Attendance')}
            {item('publish', 'globe', 'Publish & QR')}
            {item('insights', 'sparkle', 'Insights')}
            <div className="es-sep" />
            {item('builder', 'blocks', t('siteBuilder'))}
            {role === 'technician' ? (
              <>
                <div className="es-nav-label">Technician only</div>
                {item('technician', 'plug', t('technician'))}
                {item('sitecode', 'code', 'Site code')}
                {item('eventdata', 'database', 'Event data')}
                {item('appsource', 'folder', 'App source')}
              </>
            ) : null}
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

          {tab === 'inbox' ? <EventInbox key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} /> : null}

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

          {tab === 'sitecode' && role === 'technician' ? (
            <SiteCodeView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'eventdata' && role === 'technician' ? (
            <EventDataView key={activeSnapshot.event.id} snapshot={activeSnapshot} onUpdated={replaceSnapshot} />
          ) : null}

          {tab === 'appsource' && role === 'technician' ? <AppSourceView /> : null}
        </main>
      </div>

      {/* AI Copilot: a chat bubble bottom right, opened on demand */}
      {showCopilot ? (
        <div className="es-copilot" role="dialog" aria-label="AI Copilot" style={{ width: copilotSize.w, height: copilotSize.h }}>
          <div className="es-copilot-edge es-copilot-edge-left" onPointerDown={(e) => startCopilotResize(e, 'x')} aria-hidden="true" />
          <div className="es-copilot-edge es-copilot-edge-top" onPointerDown={(e) => startCopilotResize(e, 'y')} aria-hidden="true" />
          <div className="es-copilot-grip" onPointerDown={(e) => startCopilotResize(e, 'xy')} title="Drag to resize" aria-hidden="true" />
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
        Loading Roomly Studio...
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
