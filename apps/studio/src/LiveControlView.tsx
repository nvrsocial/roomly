import React, { useEffect, useState } from 'react';
import type { EventPhase, EventSnapshot, SessionStatus } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Icon, PageHead, Segmented, SessionStatusBadge, TimeDisplay } from '@eventscape/ui';
import { MealCheckInView } from './MealCheckInView';

type Severity = 'info' | 'warning' | 'urgent';
/** Live Control has two sub-pages: the session schedule and the food counter scanner. */
type LiveView = 'sessions' | 'meals';

const QUICK_TEMPLATES = [
  {
    label: 'Coffee ready',
    en: 'Fresh coffee and snacks are ready in the main lobby.',
    sk: 'Čerstvá káva a občerstvenie sú pripravené v hlavnej hale.',
    de: 'Frischer Kaffee und Snacks stehen in der Lobby bereit.',
  },
  {
    label: '5 min warning',
    en: 'Next main stage session starts in 5 minutes!',
    sk: 'Ďalšia prednáška v hlavnej sále začína o 5 minút!',
    de: 'Die nächste Hauptsession beginnt in 5 Minuten!',
  },
  {
    label: 'Rate the event',
    en: 'Thank you for joining! Share 1-tap feedback on the Home tab.',
    sk: 'Ďakujeme za účasť! Ohodnoťte podujatie jedným klikom na Domove.',
    de: 'Danke für Ihre Teilnahme! Geben Sie uns kurz Feedback auf der Startseite.',
  },
];

/**
 * Live control, kept calm: one row per session with the three delays and Cancel.
 * Room moves and manual Live/Done sit behind "⋯". Past sessions are folded away.
 */
export function LiveControlView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t, loc } = useI18n();
  const [shiftFollowing, setShiftFollowing] = useState(false);
  const [undoSeconds, setUndoSeconds] = useState(0);
  const [showEarlier, setShowEarlier] = useState(false);
  const [moreId, setMoreId] = useState<string | null>(null);
  const [view, setView] = useState<LiveView>('sessions');

  useEffect(() => {
    if (undoSeconds <= 0) return;
    const timer = setInterval(() => setUndoSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [undoSeconds]);

  const applyDelay = async (sessionId: string, opts: { deltaMin?: number; status?: SessionStatus; roomId?: string }) => {
    const next = await eventscapeApi.delaySession(snapshot.event.id, { ...opts, sessionId, shiftFollowing });
    setUndoSeconds(30);
    onUpdated(next);
  };

  const handleUndo = async () => {
    const next = await eventscapeApi.undoLive(snapshot.event.id);
    setUndoSeconds(0);
    onUpdated(next);
  };

  const setPhase = async (phase: EventPhase) => onUpdated(await eventscapeApi.setPhase(snapshot.event.id, phase));

  const roomName = (roomId: string) => snapshot.venue.rooms.find((r) => r.id === roomId)?.name ?? '';
  const earlier = snapshot.sessions.filter((s) => s.status === 'done');
  const current = snapshot.sessions.filter((s) => s.status !== 'done');

  const row = (s: EventSnapshot['sessions'][number]) => (
    <div key={s.id}>
      <div className={`es-row is-${s.status}`}>
        <TimeDisplay
          startTime={s.startTime}
          endTime={s.endTime}
          originalStartTime={s.originalStartTime}
          originalEndTime={s.originalEndTime}
          delayMin={s.delayMin}
        />
        <div style={{ minWidth: 0 }}>
          <div className="es-row-title">{loc(s.title)}</div>
          <div className="es-row-sub">{roomName(s.roomId)}</div>
        </div>
        <SessionStatusBadge status={s.status} delayMin={s.delayMin} />
        <div className="es-row-actions">
          {[5, 10, 15].map((m) => (
            <Button key={m} size="sm" variant="secondary" onClick={() => applyDelay(s.id, { deltaMin: m })}>+{m}</Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => applyDelay(s.id, { status: 'cancelled' })}>Cancel</Button>
          <button className="es-icon-btn" aria-label="More actions" aria-expanded={moreId === s.id} onClick={() => setMoreId(moreId === s.id ? null : s.id)}>⋯</button>
        </div>
      </div>
      {moreId === s.id ? (
        <div className="es-row" style={{ gridTemplateColumns: '96px 1fr', background: 'var(--dt-bg-input)' }}>
          <span className="es-muted">Move / set</span>
          <div className="es-row-actions" style={{ flexWrap: 'wrap' }}>
            <select className="es-input" style={{ width: 'auto' }} value={s.roomId} onChange={(e) => applyDelay(s.id, { roomId: e.target.value })} aria-label="Room">
              {snapshot.venue.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <Button size="sm" variant="secondary" onClick={() => applyDelay(s.id, { status: 'live' })}>Mark live</Button>
            <Button size="sm" variant="secondary" onClick={() => applyDelay(s.id, { status: 'done' })}>Mark done</Button>
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="es-page">
      <PageHead
        title={t('liveControl')}
        sub={
          view === 'sessions'
            ? 'Every change reaches participants in about a second.'
            : 'Scan the meal pass on the participant\'s phone. One meal per person; their pass shows it right away.'
        }
        right={
          <Segmented<EventPhase>
            label="Event phase"
            value={snapshot.event.phase}
            options={[['before', 'Before'], ['during', 'During'], ['after', 'After']]}
            onChange={setPhase}
          />
        }
      />

      <Segmented<LiveView>
        label="Live Control section"
        value={view}
        options={[['sessions', 'Sessions & announcements'], ['meals', 'Meal check-in']]}
        onChange={setView}
      />

      {view === 'meals' ? <MealCheckInView snapshot={snapshot} onUpdated={onUpdated} /> : null}

      {view === 'sessions' ? (
        <>
        <div className="es-toolbar">
          <label className="es-toggle">
            <input type="checkbox" checked={shiftFollowing} onChange={(e) => setShiftFollowing(e.target.checked)} />
            {t('shiftFollowing')}
          </label>
          {undoSeconds > 0 ? (
            <Button size="sm" variant="secondary" onClick={handleUndo}><Icon name="undo" /> Undo last change ({undoSeconds}s)</Button>
          ) : (
            <Badge tone={snapshot.event.published ? 'live' : 'neutral'}>{snapshot.event.published ? 'Published' : 'Draft'}</Badge>
          )}
        </div>

        {snapshot.sessions.length === 0 ? (
          <p className="es-muted">This event has no sessions yet. Add them in Agenda, then control delays and room moves here.</p>
        ) : (
          <div className="es-list">
            {earlier.length > 0 ? (
              <button className="es-fold" onClick={() => setShowEarlier(!showEarlier)} aria-expanded={showEarlier}>
                <Icon name={showEarlier ? 'up' : 'down'} /> {showEarlier ? 'Hide' : 'Show'} {earlier.length} earlier session{earlier.length === 1 ? '' : 's'}
              </button>
            ) : null}
            {showEarlier ? earlier.map(row) : null}
            {current.map(row)}
          </div>
        )}

        <AnnouncementComposer snapshot={snapshot} onUpdated={onUpdated} />
        </>
      ) : null}
    </div>
  );
}

/** One text field. SK and DE are filled by a template or the translate button, and can be edited on demand. */
function AnnouncementComposer({ snapshot, onUpdated }: { snapshot: EventSnapshot; onUpdated: (snap: EventSnapshot) => void }) {
  const { t, loc } = useI18n();
  const [en, setEn] = useState('');
  const [sk, setSk] = useState('');
  const [de, setDe] = useState('');
  const [severity, setSeverity] = useState<Severity>('warning');
  const [showTranslations, setShowTranslations] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!en.trim()) return;
    const next = await eventscapeApi.addAnnouncement(snapshot.event.id, {
      message: { en: en.trim(), sk: sk.trim() || en.trim(), de: de.trim() || en.trim() },
      audience: 'all',
      severity,
      author: 'Live Operations',
    });
    setEn('');
    setSk('');
    setDe('');
    onUpdated(next);
  };

  const remove = async (annId: string) => onUpdated(await eventscapeApi.deleteAnnouncement(snapshot.event.id, annId));

  return (
    <section className="es-panel">
      <h2><Icon name="live" /> {t('sendAnnouncement')}</h2>
      <form onSubmit={send} style={{ display: 'grid', gap: 12 }}>
        <div className="es-chips">
          {QUICK_TEMPLATES.map((tpl) => (
            <button key={tpl.label} type="button" className="es-chip" onClick={() => { setEn(tpl.en); setSk(tpl.sk); setDe(tpl.de); }}>
              {tpl.label}
            </button>
          ))}
        </div>
        <textarea
          className="es-input"
          rows={2}
          value={en}
          onChange={(e) => setEn(e.target.value)}
          placeholder="e.g. Lunch moves 10 minutes later, to 12:10 at Canteen Platz."
        />
        {showTranslations ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input className="es-input" value={sk} onChange={(e) => setSk(e.target.value)} placeholder="Slovak (empty = English text)" />
            <input className="es-input" value={de} onChange={(e) => setDe(e.target.value)} placeholder="German (empty = English text)" />
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <Segmented<Severity>
              label="Banner type"
              value={severity}
              options={[['info', 'Info'], ['warning', 'Change'], ['urgent', 'Urgent']]}
              onChange={setSeverity}
            />
            <button type="button" className="es-link" onClick={() => setShowTranslations(!showTranslations)}>
              {showTranslations ? 'Hide SK / DE' : 'Edit SK / DE'}
            </button>
          </div>
          <Button type="submit" disabled={!en.trim()}><Icon name="send" /> Send to everyone</Button>
        </div>
      </form>

      {snapshot.announcements.length > 0 ? (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--dt-border)', display: 'grid', gap: 6 }}>
          <div className="es-muted" style={{ fontWeight: 600 }}>On the event site now · {snapshot.announcements.length}</div>
          {snapshot.announcements.map((ann) => (
            <div key={ann.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '0.88rem' }}>
              <span><Badge tone={ann.severity === 'urgent' ? 'danger' : ann.severity === 'warning' ? 'warn' : 'neutral'}>{ann.severity}</Badge> {loc(ann.message)}</span>
              <Button size="sm" variant="ghost" onClick={() => remove(ann.id)}>Remove</Button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
