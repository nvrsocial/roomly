import React, { useEffect, useMemo, useState } from 'react';
import type { EventSnapshot, Session } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';
import { AgendaTabBlocks } from '@eventscape/blocks';
import {
  Badge,
  Button,
  Card,
  SessionStatusBadge,
  TimeDisplay,
  buildIcsContent,
  downloadIcsFile,
} from '@eventscape/ui';

export function AgendaView({
  snapshot,
  starredIds,
  initialRoomId = 'all',
  onToggleStar,
  onSelectSession,
}: {
  snapshot: EventSnapshot;
  starredIds: string[];
  initialRoomId?: string;
  onToggleStar: (sessionId: string) => void;
  onSelectSession: (session: Session) => void;
}) {
  const { lang, t, loc } = useI18n();
  const [viewMode, setViewMode] = useState<'timeline' | 'rooms'>('timeline');
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [roomFilter, setRoomFilter] = useState<string>(initialRoomId);

  useEffect(() => {
    if (initialRoomId === 'all') {
      setRoomFilter('all');
      return;
    }
    const matched = snapshot.venue.rooms.find(
      (r) =>
        r.id === initialRoomId ||
        r.name.toLowerCase() === initialRoomId.trim().toLowerCase()
    );
    setRoomFilter(matched ? matched.id : 'all');
  }, [initialRoomId, snapshot.event.id, snapshot.venue.rooms]);

  const getRoom = (roomId: string) => snapshot.venue.rooms.find((r) => r.id === roomId);

  const filteredSessions = useMemo(() => {
    return [...snapshot.sessions]
      .filter((s) => (onlyStarred ? starredIds.includes(s.id) : true))
      .filter((s) => (roomFilter === 'all' ? true : s.roomId === roomFilter))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [snapshot.sessions, onlyStarred, starredIds, roomFilter]);

  const handleExportIcs = (onlyMine: boolean) => {
    const subset = onlyMine
      ? snapshot.sessions.filter((s) => starredIds.includes(s.id))
      : snapshot.sessions;
    const ics = buildIcsContent(
      loc(snapshot.event.title),
      snapshot.event.date,
      subset.length > 0 ? subset : snapshot.sessions,
      snapshot.venue,
      lang
    );
    downloadIcsFile(`${snapshot.event.slug}-${onlyMine ? 'my' : 'full'}.ics`, ics);
  };

  const timeSlots = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const s of filteredSessions) {
      const key = `${s.startTime}–${s.endTime}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries());
  }, [filteredSessions]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant={viewMode === 'timeline' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('timeline')}
            >
              {t('listView')}
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'rooms' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('rooms')}
            >
              {t('roomView')}
            </Button>
            <Button
              size="sm"
              variant={onlyStarred ? 'primary' : 'secondary'}
              onClick={() => setOnlyStarred(!onlyStarred)}
            >
              ⭐ {t('mySessions')} ({starredIds.length})
            </Button>
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--dt-border-strong)',
                background: 'var(--dt-bg-input)',
                color: 'var(--dt-text)',
                fontSize: '0.82rem',
              }}
            >
              <option value="all">{t('filterByRoom')}</option>
              {snapshot.venue.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button size="sm" variant="secondary" onClick={() => handleExportIcs(true)}>
              📅 {t('exportMySchedule')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => handleExportIcs(false)}>
              {t('exportFullAgenda')}
            </Button>
          </div>
        </div>
      </Card>

      {filteredSessions.length === 0 ? (
        <Card>
          <div style={{ color: 'var(--dt-text-secondary)' }}>{t('noSessionsMatch')}</div>
        </Card>
      ) : viewMode === 'timeline' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {timeSlots.map(([slot, items]) => (
            <div key={slot} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="dt-tabular" style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--dt-magenta-light)' }}>
                  {slot}
                </span>
                {items.length > 1 ? <Badge tone="magenta">{items.length} Parallel</Badge> : null}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: items.length > 1 ? 'repeat(auto-fit, minmax(260px, 1fr))' : '1fr',
                  gap: 10,
                }}
              >
                {items.map((s) => {
                  const room = getRoom(s.roomId);
                  const isStarred = starredIds.includes(s.id);
                  return (
                    <Card
                      key={s.id}
                      highlight={s.status === 'live'}
                      onClick={() => onSelectSession(s)}
                      style={{ opacity: s.status === 'cancelled' ? 0.55 : 1 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                        <SessionStatusBadge status={s.status} delayMin={s.delayMin} />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStar(s.id);
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            fontSize: '1.15rem',
                            cursor: 'pointer',
                            color: isStarred ? 'var(--dt-magenta)' : 'var(--dt-text-muted)',
                          }}
                          title="Star session"
                        >
                          {isStarred ? '★' : '☆'}
                        </button>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 4 }}>
                        {loc(s.title)}
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)', marginBottom: 10 }}>
                        {loc(s.description)}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--dt-magenta-light)' }}>
                          📍 {room?.name || s.roomId}
                        </span>
                        <TimeDisplay
                          startTime={s.startTime}
                          endTime={s.endTime}
                          originalStartTime={s.originalStartTime}
                          originalEndTime={s.originalEndTime}
                          delayMin={s.delayMin}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 12,
          }}
        >
          {snapshot.venue.rooms.map((room) => {
            const roomSessions = filteredSessions.filter((s) => s.roomId === room.id);
            return (
              <Card key={room.id}>
                <div style={{ fontWeight: 800, color: 'var(--dt-magenta-light)', marginBottom: 2 }}>
                  {room.name}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--dt-text-muted)', marginBottom: 10 }}>
                  {room.building} · {room.floor}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {roomSessions.length === 0 ? (
                    <span style={{ fontSize: '0.82rem', color: 'var(--dt-text-muted)' }}>—</span>
                  ) : (
                    roomSessions.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => onSelectSession(s)}
                        style={{
                          padding: 10,
                          borderRadius: 8,
                          background: 'var(--dt-bg-input)',
                          border: '1px solid var(--dt-border)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                          <TimeDisplay
                            startTime={s.startTime}
                            endTime={s.endTime}
                            originalStartTime={s.originalStartTime}
                            originalEndTime={s.originalEndTime}
                            delayMin={s.delayMin}
                          />
                          <SessionStatusBadge status={s.status} delayMin={s.delayMin} />
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{loc(s.title)}</div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Food & Coffee and other blocks that belong next to the schedule (edited in the Site Builder). */}
      <AgendaTabBlocks snapshot={snapshot} />
    </div>
  );
}
