import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EventSnapshot, Language, LiveStreamPayload, Session, ThemeMode } from '@eventscape/types';
import { eventscapeApi, useEventStream } from '@eventscape/api-client';
import { I18nProvider, translate, useI18n } from '@eventscape/i18n';
import {
  Badge,
  Button,
  Card,
  DtMark,
  DtThemeSync,
  LanguageSwitcher,
  ThemeSwitcher,
} from '@eventscape/ui';
import { BlockListRenderer } from '@eventscape/blocks';
import { AuthGate } from './AuthGate';
import { AgendaView } from './AgendaView';
import { MaterialsView } from './MaterialsView';
import { AskAiView } from './AskAiView';
import { SessionDetailModal } from './SessionDetailModal';
import { PhoneStage } from './PhoneStage';
import { MealsView } from './MealsView';
import { AccountChooser } from './AccountChooser';
import { findMe, loadUser, saveUser, type ParticipantUser } from './session';

type Tab = 'home' | 'agenda' | 'materials' | 'meals' | 'ask' | 'settings';

/** Outline Wi-Fi glyph for the header button (an emoji would change size per platform). */
function WifiIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 8.8a15 15 0 0 1 20 0" />
      <path d="M5 12.5a10 10 0 0 1 14 0" />
      <path d="M8.5 16a5 5 0 0 1 7 0" />
      <path d="M12 19.5h.01" />
    </svg>
  );
}

function ParticipantShell({
  events,
  activeSnapshot,
  setActiveEventId,
  refreshEvents,
  lang,
  setLang,
  theme,
  setTheme,
  largeText,
  setLargeText,
  highContrast,
  setHighContrast,
  onSignOut,
  sseConnected,
  liveToast,
  onDismissToast,
  initialRoomId,
  initialTab,
  user,
  onSignIn,
}: {
  events: EventSnapshot[];
  activeSnapshot: EventSnapshot;
  setActiveEventId: (id: string) => void;
  refreshEvents: () => void;
  lang: Language;
  setLang: (l: Language) => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  onSignOut: () => void;
  sseConnected: boolean;
  liveToast: string | null;
  onDismissToast: () => void;
  initialRoomId: string;
  initialTab: Tab;
  user: ParticipantUser | null;
  onSignIn: () => void;
}) {
  const { t, loc } = useI18n();
  const me = findMe(activeSnapshot, user);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [showWifi, setShowWifi] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (
      activeSnapshot.event.languages.length > 0 &&
      !activeSnapshot.event.languages.includes(lang)
    ) {
      setLang(activeSnapshot.event.languages[0]);
    }
  }, [activeSnapshot.event.id, activeSnapshot.event.languages, lang, setLang]);
  const [starredByEvent, setStarredByEvent] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem('eventscape_starred_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { 'evt-tech-forward': ['sess-b1', 'sess-demos'] };
  });

  const starredIds = starredByEvent[activeSnapshot.event.id] || [];

  const toggleStar = (sessionId: string) => {
    setStarredByEvent((prev) => {
      const current = prev[activeSnapshot.event.id] || [];
      const updated = current.includes(sessionId)
        ? current.filter((id) => id !== sessionId)
        : [...current, sessionId];
      const next = { ...prev, [activeSnapshot.event.id]: updated };
      try {
        localStorage.setItem('eventscape_starred_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const navItems: Array<{ id: Tab; label: string; icon: string }> = [
    { id: 'home', label: t('navHome'), icon: '◈' },
    { id: 'agenda', label: t('navAgenda'), icon: '◷' },
    { id: 'materials', label: t('navMaterials'), icon: '◫' },
    { id: 'meals', label: t('navMeals'), icon: '▣' },
    { id: 'ask', label: t('navAsk'), icon: '✦' },
    { id: 'settings', label: t('navSettings'), icon: '⚙' },
  ];

  return (
    <div
      style={
        tab === 'ask'
          ? // Ask AI is one white surface from the header line to the tab bar line (no card in a card).
            { minHeight: '100vh', paddingBottom: 78, display: 'flex', flexDirection: 'column', background: 'var(--dt-bg-elevated)' }
          : { minHeight: '100vh', paddingBottom: 78 }
      }
    >
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'var(--dt-bg-elevated)',
          borderBottom: '1px solid var(--dt-border)',
          backdropFilter: 'blur(10px)',
        }}
      >
        {/* One row (user's pick "variant 1"): logo · event name + connection state · Wi-Fi icon ·
            language dropdown. No event dropdown and no theme button: the theme is in Settings. */}
        <div className="pp-header">
          <DtMark size={28} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="pp-header-title">{loc(activeSnapshot.event.title)}</div>
            <div className="pp-header-status" style={{ color: sseConnected ? 'var(--dt-live)' : 'var(--dt-text-muted)' }}>
              ● {sseConnected ? 'SSE Live' : 'Local Mode'}
            </div>
          </div>
          {activeSnapshot.venue.wifiSsid ? (
            <button
              type="button"
              className={`pp-header-btn ${showWifi ? 'is-on' : ''}`}
              onClick={() => setShowWifi(!showWifi)}
              aria-pressed={showWifi}
              aria-label="Wi-Fi"
              title="Wi-Fi"
            >
              <WifiIcon />
            </button>
          ) : null}
          {activeSnapshot.event.languages.length > 1 ? (
            <label className="pp-header-btn pp-lang" title="Language">
              <select value={lang} onChange={(e) => setLang(e.target.value as Language)} aria-label="Language">
                {activeSnapshot.event.languages.map((code) => (
                  <option key={code} value={code}>
                    {code.toUpperCase()}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">{lang.toUpperCase()}</span>
              <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10">
                <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </label>
          ) : null}
        </div>
        {showWifi && activeSnapshot.venue.wifiSsid ? (
          <div style={{ maxWidth: 980, margin: '0 auto', padding: '0 16px 10px' }}>
            <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--dt-magenta-soft)', border: '1px solid var(--dt-magenta-border)', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>
                <strong>SSID:</strong> {activeSnapshot.venue.wifiSsid} · {loc(activeSnapshot.venue.wifiNote)}
              </span>
              <button onClick={() => setShowWifi(false)} style={{ background: 'transparent', border: 'none', color: 'var(--dt-text)', cursor: 'pointer' }}>✕</button>
            </div>
          </div>
        ) : null}
      </header>

      <main
        style={
          tab === 'ask'
            ? { flex: 1, display: 'flex', flexDirection: 'column', width: '100%', maxWidth: 980, margin: '0 auto', padding: '14px 16px 0', boxSizing: 'border-box' }
            : { maxWidth: 980, margin: '0 auto', padding: '18px 16px' }
        }
      >
        {liveToast ? (
          <div
            style={{
              marginBottom: 14,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--dt-magenta)',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              fontWeight: 700,
              fontSize: '0.88rem',
              boxShadow: '0 8px 24px rgba(226,0,116,0.35)',
            }}
          >
            <span>{liveToast}</span>
            <button onClick={onDismissToast} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 800 }}>✕</button>
          </div>
        ) : null}

        {tab === 'home' ? (
          <BlockListRenderer
            snapshot={activeSnapshot}
            callbacks={{
              onSelectSession: setSelectedSession,
              onOpenTab: (nextTab) => setTab(nextTab),
              onToggleStar: toggleStar,
              starredIds,
              onSubmitFeedback: async (rating, comment) => {
                await eventscapeApi.submitFeedback(activeSnapshot.event.id, rating, comment).catch(() => {});
                refreshEvents();
              },
            }}
          />
        ) : null}

        {tab === 'agenda' ? (
          <AgendaView
            snapshot={activeSnapshot}
            starredIds={starredIds}
            initialRoomId={initialRoomId}
            onToggleStar={toggleStar}
            onSelectSession={setSelectedSession}
          />
        ) : null}

        {tab === 'materials' ? <MaterialsView snapshot={activeSnapshot} /> : null}

        {tab === 'meals' ? <MealsView snapshot={activeSnapshot} user={user} me={me} onSignIn={onSignIn} /> : null}

        {tab === 'ask' ? <AskAiView snapshot={activeSnapshot} /> : null}

        {tab === 'settings' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <Card>
              <div style={{ fontWeight: 800, marginBottom: 12 }}>{t('navSettings')}</div>
              <div style={{ display: 'grid', gap: 12 }}>
                {user ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <span>{t('signedInAs')}</span>
                    <span style={{ textAlign: 'right', minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 700 }}>{user.name}</span>
                      <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--dt-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</span>
                    </span>
                  </div>
                ) : null}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t('language')}</span>
                  <LanguageSwitcher lang={lang} onChange={setLang} available={activeSnapshot.event.languages} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t('themeMode')}</span>
                  <ThemeSwitcher theme={theme} onChange={setTheme} />
                </div>
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span>{t('largerText')}</span>
                  <input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} />
                </label>
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span>{t('highContrast')}</span>
                  <input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />
                </label>
              </div>
            </Card>
            <Card>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>{t('myEvents')}</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {events.map((s) => (
                  <button
                    key={s.event.id}
                    onClick={() => {
                      setActiveEventId(s.event.id);
                      setTab('home');
                    }}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: 8,
                      border:
                        s.event.id === activeSnapshot.event.id
                          ? '1px solid var(--dt-magenta)'
                          : '1px solid var(--dt-border)',
                      background: 'var(--dt-bg-input)',
                      color: 'var(--dt-text)',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>{loc(s.event.title)}</span>
                    <Badge tone={s.event.phase === 'during' ? 'live' : 'neutral'}>{s.event.date}</Badge>
                  </button>
                ))}
              </div>
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--dt-text-muted)' }}>
                  📱 {t('pwaTip')}
                </span>
                <Button variant="secondary" onClick={onSignOut}>
                  {t('signOut')}
                </Button>
              </div>
            </Card>
          </div>
        ) : null}
      </main>

      <nav
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 40,
          background: 'var(--dt-bg-elevated)',
          borderTop: '1px solid var(--dt-border)',
        }}
      >
        <div
          style={{
            maxWidth: 980,
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))`,
          }}
        >
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '10px 2px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                  cursor: 'pointer',
                  color: active ? 'var(--dt-magenta)' : 'var(--dt-text-secondary)',
                  fontWeight: active ? 800 : 600,
                  fontSize: '0.74rem',
                  borderTop: active ? '2px solid var(--dt-magenta)' : '2px solid transparent',
                }}
              >
                <span style={{ fontSize: '1.05rem', lineHeight: 1 }}>{item.icon}</span>
                {/* One line only: the Ask AI input sits right above the bar and expects its height */}
                <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {selectedSession ? (
        <SessionDetailModal
          session={selectedSession}
          snapshot={activeSnapshot}
          isStarred={starredIds.includes(selectedSession.id)}
          onToggleStar={() => toggleStar(selectedSession.id)}
          onClose={() => setSelectedSession(null)}
        />
      ) : null}
    </div>
  );
}

export function App() {
  const [events, setEvents] = useState<EventSnapshot[]>([]);
  const [activeEventId, setActiveEventId] = useState<string>('evt-tech-forward');
  const [entered, setEntered] = useState(false);
  const [lang, setLang] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [largeText, setLargeText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [initialRoomId, setInitialRoomId] = useState<string>('all');
  const [initialTab, setInitialTab] = useState<Tab>('home');
  // The signed-in person (Entra ID in the live system). Kept across reloads.
  const [user, setUserState] = useState<ParticipantUser | null>(loadUser);
  const [showAccounts, setShowAccounts] = useState<null | 'gate' | 'tab'>(null);
  const setUser = useCallback((next: ParticipantUser | null) => {
    saveUser(next);
    setUserState(next);
  }, []);

  const refreshEvents = useCallback(async () => {
    const list = await eventscapeApi.listEvents();
    setEvents(list);
  }, []);

  useEffect(() => {
    refreshEvents();
    const onFocus = () => refreshEvents();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshEvents]);

  const deepLinkAppliedRef = useRef(false);

  // Deep link support: ?event=<id>, ?code=<ACCESS_CODE>, and ?room=<roomId> (applied once)
  useEffect(() => {
    if (deepLinkAppliedRef.current || events.length === 0) return;
    deepLinkAppliedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const paramEvent = params.get('event');
    const paramCode = params.get('code');
    const paramRoom = params.get('room');
    // ?me=<personalToken>: the attendee's personal link opens their meal pass
    const paramMe = params.get('me');
    if (paramRoom) {
      setInitialRoomId(paramRoom);
      setInitialTab('agenda');
    }
    let match: EventSnapshot | undefined;
    if (paramEvent) {
      match = events.find((e) => e.event.id === paramEvent);
    } else if (paramCode) {
      match = events.find(
        (e) => e.event.accessCode.toUpperCase() === paramCode.toUpperCase()
      );
    }
    if (paramMe) {
      // A personal link signs the person in, the same as the Entra ID sign-in would
      const owner = (match ? [match] : events)
        .flatMap((e) => e.attendees)
        .find((a) => a.personalToken === paramMe);
      if (owner) {
        match = match ?? events.find((e) => e.event.id === owner.eventId);
        setUser({ email: owner.email, name: owner.name });
        setInitialTab('meals');
      }
    }
    if (match) {
      setActiveEventId(match.event.id);
      setEntered(true);
    }
  }, [events, setUser]);

  const activeSnapshot =
    events.find((e) => e.event.id === activeEventId) || events[0];

  const langRef = useRef(lang);
  langRef.current = lang;
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const userRef = useRef(user);
  userRef.current = user;

  const handleStreamEvent = useCallback((evt: LiveStreamPayload) => {
    // A meal scan is news only on the phone whose pass was scanned.
    if (evt.type === 'meal_redeemed') {
      const data = (evt.data || {}) as { attendeeId?: string; undone?: boolean };
      const me = findMe(eventsRef.current.find((e) => e.event.id === evt.eventId), userRef.current);
      if (data.undone || !me || data.attendeeId !== me.id) return;
      setLiveToast(`✓ ${translate(langRef.current, 'mealCollectedToast')}`);
      setTimeout(() => setLiveToast(null), 5000);
      return;
    }
    const map: Record<string, string> = {
      session_updated: '⚡ Schedule updated live by organizers',
      announcement_added: '📢 New organizer announcement posted',
      question_updated: '💬 Organizers replied to an event question',
      blocks_updated: '✨ Event page layout updated',
      event_updated: 'ℹ Event information updated',
    };
    const msg = map[evt.type];
    if (!msg) return;
    setLiveToast(msg);
    setTimeout(() => setLiveToast(null), 5000);
  }, []);

  const handleSwitchEvent = useCallback((id: string) => {
    setActiveEventId(id);
    setInitialRoomId('all');
    setInitialTab('home');
  }, []);

  const handleSignOut = useCallback(() => {
    setUser(null);
    setEntered(false);
    setInitialRoomId('all');
    setInitialTab('home');
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [setUser]);

  const { connected } = useEventStream(
    entered ? activeSnapshot?.event.id : undefined,
    refreshEvents,
    handleStreamEvent
  );

  useEffect(() => {
    if (activeSnapshot?.event.theme?.mode) {
      setTheme(activeSnapshot.event.theme.mode);
    }
  }, [activeSnapshot?.event.id]);

  if (!activeSnapshot) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--dt-text-secondary)', background: 'var(--dt-bg)', minHeight: '100vh' }}>
        Loading Roomly...
      </div>
    );
  }

  return (
    <I18nProvider lang={lang} setLang={setLang}>
      <DtThemeSync
        theme={theme}
        largeText={largeText}
        highContrast={highContrast}
        primaryColor={activeSnapshot.event.theme?.primaryColor}
      />
      <PhoneStage>
      {!entered ? (
        <AuthGate
          events={events}
          lang={lang}
          user={user}
          onSignIn={() => setShowAccounts('gate')}
          onLangChange={setLang}
          onEnterEvent={(id) => {
            setActiveEventId(id);
            setEntered(true);
          }}
        />
      ) : (
        <ParticipantShell
          events={events}
          activeSnapshot={activeSnapshot}
          setActiveEventId={handleSwitchEvent}
          refreshEvents={refreshEvents}
          lang={lang}
          setLang={setLang}
          theme={theme}
          setTheme={setTheme}
          largeText={largeText}
          setLargeText={setLargeText}
          highContrast={highContrast}
          setHighContrast={setHighContrast}
          onSignOut={handleSignOut}
          sseConnected={connected}
          liveToast={liveToast}
          onDismissToast={() => setLiveToast(null)}
          initialRoomId={initialRoomId}
          initialTab={initialTab}
          user={user}
          onSignIn={() => setShowAccounts('tab')}
        />
      )}
      {showAccounts ? (
        <AccountChooser
          events={events}
          onClose={() => setShowAccounts(null)}
          onChoose={(account, eventIds) => {
            setUser(account);
            // From the start screen: open the person's event; from the Coupons tab: stay where they are
            if (showAccounts === 'gate') {
              const target = eventIds.includes(activeEventId) ? activeEventId : eventIds[0];
              if (target) setActiveEventId(target);
              setEntered(true);
            }
            setShowAccounts(null);
          }}
        />
      ) : null}
      </PhoneStage>
    </I18nProvider>
  );
}
