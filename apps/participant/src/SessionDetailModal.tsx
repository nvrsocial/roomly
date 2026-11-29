import React from 'react';
import type { EventSnapshot, Session } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';
import {
  Badge,
  Button,
  Card,
  SessionStatusBadge,
  TimeDisplay,
  buildIcsContent,
  downloadIcsFile,
} from '@eventscape/ui';

export function SessionDetailModal({
  session,
  snapshot,
  isStarred,
  onToggleStar,
  onClose,
}: {
  session: Session;
  snapshot: EventSnapshot;
  isStarred: boolean;
  onToggleStar: () => void;
  onClose: () => void;
}) {
  const { lang, t, loc } = useI18n();
  const room = snapshot.venue.rooms.find((r) => r.id === session.roomId);
  const speakers = snapshot.speakers.filter((sp) => session.speakerIds.includes(sp.id));

  const exportOne = () => {
    const ics = buildIcsContent(
      loc(snapshot.event.title),
      snapshot.event.date,
      [session],
      snapshot.venue,
      lang
    );
    downloadIcsFile(`${session.id}.ics`, ics);
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.68)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 50,
      }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 560 }}>
        <Card highlight style={{ padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <SessionStatusBadge status={session.status} delayMin={session.delayMin} />
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="sm" variant="secondary" onClick={onToggleStar}>
                {isStarred ? '★ Saved' : '☆ Save'}
              </Button>
              <Button size="sm" variant="ghost" onClick={onClose}>
                ✕
              </Button>
            </div>
          </div>

          <h2 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>
            {loc(session.title)}
          </h2>
          <div style={{ marginBottom: 12 }}>
            <TimeDisplay
              startTime={session.startTime}
              endTime={session.endTime}
              originalStartTime={session.originalStartTime}
              originalEndTime={session.originalEndTime}
              delayMin={session.delayMin}
            />
          </div>

          <p style={{ margin: '0 0 16px 0', color: 'var(--dt-text-secondary)', fontSize: '0.94rem', lineHeight: 1.5 }}>
            {loc(session.description)}
          </p>

          {room ? (
            <div
              style={{
                background: 'var(--dt-bg-input)',
                border: '1px solid var(--dt-border)',
                borderRadius: 10,
                padding: 12,
                marginBottom: 14,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--dt-magenta-light)', marginBottom: 4 }}>
                📍 {room.name} ({room.building} · {room.floor})
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>
                {t('roomDirections')}: {loc(room.directions)}
              </div>
            </div>
          ) : null}

          {speakers.length > 0 ? (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--dt-text-muted)', marginBottom: 6 }}>
                {t('speakers')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {speakers.map((sp) => (
                  <Badge key={sp.id} tone="neutral">
                    {sp.name} · {sp.role}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          {(() => {
            const linkedMaterials = [
              ...session.materials.map((m) => ({
                id: m.id,
                title: m.title,
                url: m.url,
                locked: m.lockedUntilDone && session.status !== 'done',
              })),
              ...snapshot.materials
                .filter(
                  (m) =>
                    m.sessionId === session.id &&
                    !session.materials.some((sm) => sm.id === m.id)
                )
                .map((m) => ({
                  id: m.id,
                  title: m.title,
                  url: m.url,
                  locked: m.locked && session.status !== 'done',
                })),
            ];
            if (linkedMaterials.length === 0) return null;
            return (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--dt-text-muted)', marginBottom: 6 }}>
                  {t('materials')}
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {linkedMaterials.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--dt-border)',
                      }}
                    >
                      <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>{loc(m.title)}</span>
                      {m.locked ? (
                        <Badge tone="neutral">🔒 {t('lockedUntilDone')}</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="live"
                          onClick={() => {
                            if (m.url && !m.url.startsWith('#')) {
                              const a = document.createElement('a');
                              a.href = m.url;
                              a.target = '_blank';
                              a.rel = 'noopener noreferrer';
                              if (m.url.startsWith('data:')) a.download = loc(m.title);
                              a.click();
                            }
                          }}
                        >
                          ↓ Open
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={exportOne}>📅 {t('addToOutlook')}</Button>
            {session.teamsUrl ? (
              <Button
                variant="secondary"
                onClick={() => window.open(session.teamsUrl, '_blank', 'noopener,noreferrer')}
              >
                💬 {t('joinTeams')}
              </Button>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
