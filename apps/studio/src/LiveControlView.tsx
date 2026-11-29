import React, { useEffect, useState } from 'react';
import type { EventPhase, EventSnapshot, SessionStatus } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, SessionStatusBadge, TimeDisplay } from '@eventscape/ui';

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
  const [annEn, setAnnEn] = useState('');
  const [annSk, setAnnSk] = useState('');
  const [annDe, setAnnDe] = useState('');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'urgent'>('warning');

  useEffect(() => {
    if (undoSeconds <= 0) return;
    const timer = setInterval(() => {
      setUndoSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [undoSeconds]);

  const applyDelay = async (
    sessionId: string,
    opts: { deltaMin?: number; status?: SessionStatus; roomId?: string }
  ) => {
    const next = await eventscapeApi.delaySession(snapshot.event.id, {
      ...opts,
      sessionId,
      shiftFollowing,
    });
    setUndoSeconds(30);
    onUpdated(next);
  };

  const handleUndo = async () => {
    const next = await eventscapeApi.undoLive(snapshot.event.id);
    setUndoSeconds(0);
    onUpdated(next);
  };

  const handleAutoTranslate = () => {
    if (!annEn.trim()) return;
    setAnnSk(`[SK] ${annEn.trim()}`);
    setAnnDe(`[DE] ${annEn.trim()}`);
  };

  const quickTemplates = [
    {
      label: '☕ Coffee Ready',
      en: 'Fresh coffee and snacks are ready in the main lobby.',
      sk: 'Čerstvá káva a občerstvenie sú pripravené v hlavnej hale.',
      de: 'Frischer Kaffee und Snacks stehen in der Lobby bereit.',
    },
    {
      label: '📣 5 Min Warning',
      en: 'Next main stage session starts in 5 minutes!',
      sk: 'Ďalšia prednáška v hlavnej sále začína o 5 minút!',
      de: 'Die nächste Hauptsession beginnt in 5 Minuten!',
    },
    {
      label: '⭐ Rate Event',
      en: 'Thank you for joining! Share 1-tap feedback on the Home tab.',
      sk: 'Ďakujeme za účasť! Ohodnoťte podujatie jedným klikom na Domove.',
      de: 'Danke für Ihre Teilnahme! Geben Sie uns kurz Feedback auf der Startseite.',
    },
  ];

  const handleRemoveAnnouncement = async (annId: string) => {
    const next = await eventscapeApi.deleteAnnouncement(snapshot.event.id, annId);
    onUpdated(next);
  };

  const sendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annEn.trim()) return;
    const next = await eventscapeApi.addAnnouncement(snapshot.event.id, {
      message: {
        en: annEn.trim(),
        sk: annSk.trim() || annEn.trim(),
        de: annDe.trim() || annEn.trim(),
      },
      audience: 'all',
      severity,
      author: 'Live Operations',
    });
    setAnnEn('');
    setAnnSk('');
    setAnnDe('');
    onUpdated(next);
  };

  const setPhase = async (phase: EventPhase) => {
    const next = await eventscapeApi.setPhase(snapshot.event.id, phase);
    onUpdated(next);
  };

  const togglePublished = async () => {
    const next = await eventscapeApi.updateEventMeta(snapshot.event.id, {
      published: !snapshot.event.published,
    });
    onUpdated(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>⚡ {t('liveControl')}</h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
              Changes propagate to all participant browsers in &lt; 1s via SSE.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button
              size="sm"
              variant={snapshot.event.published ? 'live' : 'secondary'}
              onClick={togglePublished}
            >
              {snapshot.event.published ? '● Published' : '○ Draft (Click to Publish)'}
            </Button>
            {(['before', 'during', 'after'] as EventPhase[]).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={snapshot.event.phase === p ? 'primary' : 'secondary'}
                onClick={() => setPhase(p)}
              >
                {p.toUpperCase()}
              </Button>
            ))}
            {undoSeconds > 0 ? (
              <Button size="sm" variant="danger" onClick={handleUndo}>
                ↶ {t('undoAvailable')} ({undoSeconds}s)
              </Button>
            ) : null}
          </div>
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: '0.84rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={shiftFollowing}
            onChange={(e) => setShiftFollowing(e.target.checked)}
          />
          {t('shiftFollowing')}
        </label>
      </Card>

      {snapshot.sessions.length === 0 ? (
        <Card>
          <div style={{ fontSize: '0.9rem', color: 'var(--dt-text-secondary)' }}>
            This event has no sessions yet. Add sessions in <strong>2. Agenda</strong> first, then control delays and room moves here.
          </div>
        </Card>
      ) : null}

      <div style={{ display: 'grid', gap: 10 }}>
        {snapshot.sessions.map((s) => (
          <Card key={s.id} highlight={s.status === 'live'}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <SessionStatusBadge status={s.status} delayMin={s.delayMin} />
                  <TimeDisplay
                    startTime={s.startTime}
                    endTime={s.endTime}
                    originalStartTime={s.originalStartTime}
                    originalEndTime={s.originalEndTime}
                    delayMin={s.delayMin}
                  />
                </div>
                <div style={{ fontWeight: 700, fontSize: '1rem' }}>{loc(s.title)}</div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <Button size="sm" variant="secondary" onClick={() => applyDelay(s.id, { deltaMin: 5 })}>+5m</Button>
                <Button size="sm" variant="primary" onClick={() => applyDelay(s.id, { deltaMin: 10 })}>+10m</Button>
                <Button size="sm" variant="secondary" onClick={() => applyDelay(s.id, { deltaMin: 15 })}>+15m</Button>
                <select
                  value={s.roomId}
                  onChange={(e) => applyDelay(s.id, { roomId: e.target.value })}
                  style={{
                    padding: '5px 8px',
                    borderRadius: 8,
                    border: '1px solid var(--dt-border-strong)',
                    background: 'var(--dt-bg-input)',
                    color: 'var(--dt-text)',
                    fontSize: '0.8rem',
                  }}
                >
                  {snapshot.venue.rooms.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                <Button size="sm" variant="live" onClick={() => applyDelay(s.id, { status: 'live' })}>Live</Button>
                <Button size="sm" variant="secondary" onClick={() => applyDelay(s.id, { status: 'done' })}>Done</Button>
                <Button size="sm" variant="danger" onClick={() => applyDelay(s.id, { status: 'cancelled' })}>Cancel</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card highlight>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontWeight: 800 }}>📢 {t('sendAnnouncement')}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {quickTemplates.map((tpl) => (
              <Button
                key={tpl.label}
                size="sm"
                variant="ghost"
                type="button"
                onClick={() => {
                  setAnnEn(tpl.en);
                  setAnnSk(tpl.sk);
                  setAnnDe(tpl.de);
                }}
              >
                {tpl.label}
              </Button>
            ))}
            <Button size="sm" variant="secondary" type="button" onClick={handleAutoTranslate}>
              ✦ {t('autoTranslate')}
            </Button>
          </div>
        </div>
        <form onSubmit={sendAnnouncement} style={{ display: 'grid', gap: 8 }}>
          <input
            value={annEn}
            onChange={(e) => setAnnEn(e.target.value)}
            placeholder="English announcement (e.g. Lunch moved +10 min to 12:10 at Canteen Platz)"
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              value={annSk}
              onChange={(e) => setAnnSk(e.target.value)}
              placeholder="Slovak (auto-translated or custom)"
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}
            />
            <input
              value={annDe}
              onChange={(e) => setAnnDe(e.target.value)}
              placeholder="German (auto-translated or custom)"
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as 'info' | 'warning' | 'urgent')}
              style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}
            >
              <option value="info">Info Banner</option>
              <option value="warning">Schedule Warning</option>
              <option value="urgent">Urgent Alert</option>
            </select>
            <Button type="submit">{t('sendAnnouncement')}</Button>
          </div>
        </form>

        {snapshot.announcements.length > 0 ? (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--dt-border)', display: 'grid', gap: 6 }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--dt-text-muted)' }}>
              Active Banners ({snapshot.announcements.length})
            </div>
            {snapshot.announcements.map((ann) => (
              <div key={ann.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 8, background: 'var(--dt-bg-input)', fontSize: '0.82rem' }}>
                <span><strong>[{ann.severity.toUpperCase()}]</strong> {loc(ann.message)}</span>
                <Button size="sm" variant="ghost" onClick={() => handleRemoveAnnouncement(ann.id)}>Remove</Button>
              </div>
            ))}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
