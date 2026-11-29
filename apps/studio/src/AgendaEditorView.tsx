import React, { useEffect, useMemo, useState } from 'react';
import type { EventSnapshot, Session } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, PageHead } from '@eventscape/ui';

export function AgendaEditorView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t, loc } = useI18n();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [titleEn, setTitleEn] = useState('');
  const [titleSk, setTitleSk] = useState('');
  const [titleDe, setTitleDe] = useState('');
  const [descEn, setDescEn] = useState('');
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('15:00');
  const [roomId, setRoomId] = useState(snapshot.venue.rooms[0]?.id || 'room-main');
  const [track, setTrack] = useState('Main Stage');
  const [teamsUrl, setTeamsUrl] = useState('');
  const [speakerIds, setSpeakerIds] = useState<string[]>([]);
  const [rawTable, setRawTable] = useState('15:15-16:00 | Closing Awards & Wrap-up | ' + (snapshot.venue.rooms[0]?.name || 'Main Room'));

  // Speaker form
  const [spkName, setSpkName] = useState('');
  const [spkRole, setSpkRole] = useState('');
  const [spkCompany, setSpkCompany] = useState('Deutsche Telekom');

  // Room quick form
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomFloor, setNewRoomFloor] = useState('1st Floor');
  const [newRoomDirections, setNewRoomDirections] = useState('');

  useEffect(() => {
    setRoomId(snapshot.venue.rooms[0]?.id || 'room-main');
    setRawTable('15:15-16:00 | Closing Awards & Wrap-up | ' + (snapshot.venue.rooms[0]?.name || 'Main Room'));
    setEditingId(null);
  }, [snapshot.event.id, snapshot.venue]);

  // Conflict detector (same room or same speaker overlapping)
  const conflictSessionIds = useMemo(() => {
    const conflicts = new Set<string>();
    const list = snapshot.sessions.filter((s) => s.status !== 'cancelled');
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const overlap = a.startTime < b.endTime && b.startTime < a.endTime;
        if (!overlap) continue;
        const sameRoom = a.roomId === b.roomId;
        const sharedSpeaker = a.speakerIds.some((id) => b.speakerIds.includes(id));
        if (sameRoom || sharedSpeaker) {
          conflicts.add(a.id);
          conflicts.add(b.id);
        }
      }
    }
    return conflicts;
  }, [snapshot.sessions]);

  const startEdit = (s: Session) => {
    setEditingId(s.id);
    setTitleEn(s.title.en);
    setTitleSk(s.title.sk);
    setTitleDe(s.title.de);
    setDescEn(s.description.en || '');
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setRoomId(s.roomId);
    setTrack(s.track);
    setTeamsUrl(s.teamsUrl || '');
    setSpeakerIds(s.speakerIds || []);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitleEn('');
    setTitleSk('');
    setTitleDe('');
    setDescEn('');
    setTeamsUrl('');
    setSpeakerIds([]);
  };

  const resetFormAndClose = () => {
    resetForm();
    setShowForm(false);
  };

  const [sessionError, setSessionError] = useState('');

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) return;
    if (startTime >= endTime) {
      setSessionError('End time must be after start time.');
      return;
    }
    setSessionError('');
    const next = await eventscapeApi.upsertSession(snapshot.event.id, {
      id: editingId || undefined,
      title: {
        en: titleEn.trim(),
        sk: titleSk.trim() || titleEn.trim(),
        de: titleDe.trim() || titleEn.trim(),
      },
      description: {
        en: descEn.trim(),
        sk: descEn.trim(),
        de: descEn.trim(),
      },
      startTime,
      endTime,
      roomId,
      track: track || 'General',
      teamsUrl: teamsUrl.trim() || undefined,
      speakerIds,
    });
    resetForm();
    onUpdated(next);
  };

  const handleDelete = async (sessionId: string) => {
    const next = await eventscapeApi.deleteSession(snapshot.event.id, sessionId);
    if (editingId === sessionId) resetForm();
    onUpdated(next);
  };

  const handleImportTable = async () => {
    if (!rawTable.trim()) return;
    const next = await eventscapeApi.importSessionsTable(snapshot.event.id, rawTable);
    onUpdated(next);
  };

  const handleAddSpeaker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spkName.trim()) return;
    const company = spkCompany.trim() || 'Deutsche Telekom';
    const next = await eventscapeApi.upsertSpeaker(snapshot.event.id, {
      name: spkName.trim(),
      role: spkRole.trim() || 'Speaker',
      company,
      bio: { en: company, sk: company, de: company },
    });
    setSpkName('');
    setSpkRole('');
    onUpdated(next);
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    const next = await eventscapeApi.upsertRoom(snapshot.event.id, {
      id: editingRoomId || undefined,
      name: newRoomName.trim(),
      building: snapshot.venue.name,
      floor: newRoomFloor.trim() || 'Ground Floor',
      directions: {
        en: newRoomDirections.trim() || `Follow signage to ${newRoomName.trim()}.`,
        sk: newRoomDirections.trim() || `Sledujte značenie k ${newRoomName.trim()}.`,
        de: newRoomDirections.trim() || `Beschilderung zu ${newRoomName.trim()} folgen.`,
      },
    });
    setEditingRoomId(null);
    setNewRoomName('');
    setNewRoomDirections('');
    onUpdated(next);
  };

  const formOpen = showForm || Boolean(editingId);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead
        title={t('agendaEditor')}
        sub={`${snapshot.sessions.length} sessions in ${snapshot.venue.rooms.length} rooms. Changes show on the participant site at once.`}
        right={
          <>
            <Button variant="secondary" onClick={() => setShowPaste(!showPaste)}>{showPaste ? 'Close paste' : 'Paste a schedule'}</Button>
            <Button onClick={() => (formOpen ? resetFormAndClose() : setShowForm(true))}>{formOpen ? 'Close form' : `+ ${t('addSession')}`}</Button>
          </>
        }
      />

      {formOpen ? (
        <Card highlight={Boolean(editingId)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>
            {editingId ? '✎ Edit Session' : `+ ${t('addSession')}`}
          </div>
          {editingId ? (
            <Button size="sm" variant="ghost" onClick={resetForm}>Cancel Edit</Button>
          ) : null}
        </div>
        <form onSubmit={handleSaveSession} style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1.2fr', gap: 8 }}>
            <input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Session title (EN) *" required style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}>
              {snapshot.venue.rooms.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <input value={titleSk} onChange={(e) => setTitleSk(e.target.value)} placeholder="Slovak title (optional)" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
            <input value={titleDe} onChange={(e) => setTitleDe(e.target.value)} placeholder="German title (optional)" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
            <input value={track} onChange={(e) => setTrack(e.target.value)} placeholder="Track (e.g. AI & Cloud)" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 8 }}>
            <input value={descEn} onChange={(e) => setDescEn(e.target.value)} placeholder="Session description..." style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
            <input value={teamsUrl} onChange={(e) => setTeamsUrl(e.target.value)} placeholder="Microsoft Teams URL (hybrid)" style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
          </div>

          {snapshot.speakers.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: '0.8rem' }}>
              <span style={{ color: 'var(--dt-text-muted)' }}>Speakers:</span>
              {snapshot.speakers.map((sp) => (
                <label key={sp.id} style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '4px 8px', borderRadius: 6, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
                  <input
                    type="checkbox"
                    checked={speakerIds.includes(sp.id)}
                    onChange={(e) =>
                      setSpeakerIds((prev) =>
                        e.target.checked ? [...prev, sp.id] : prev.filter((id) => id !== sp.id)
                      )
                    }
                  />
                  {sp.name}
                </label>
              ))}
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'var(--dt-danger)', fontSize: '0.8rem' }}>{sessionError}</span>
            <Button type="submit">{editingId ? 'Save Session Changes' : 'Add Session'}</Button>
          </div>
        </form>
      </Card>

      ) : null}

      {showPaste ? (
      <Card>
        <div style={{ fontWeight: 800, marginBottom: 6 }}>{t('pasteTable')}</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--dt-text-secondary)', marginBottom: 8 }}>
          Format: <code>HH:mm-HH:mm | Title | Room Name</code> (tab, pipe, or semicolon separated)
        </div>
        <textarea rows={2} value={rawTable} onChange={(e) => setRawTable(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontFamily: 'monospace', marginBottom: 8 }} />
        <Button size="sm" variant="secondary" onClick={handleImportTable}>
          ✦ {t('parseWithAi')}
        </Button>
      </Card>

      ) : null}

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>Schedule ({snapshot.sessions.length})</div>
          {conflictSessionIds.size > 0 ? (
            <Badge tone="danger">⚠ {conflictSessionIds.size} session(s) have room/speaker overlap</Badge>
          ) : null}
        </div>
        {snapshot.sessions.length === 0 ? (
          <div style={{ fontSize: '0.86rem', color: 'var(--dt-text-secondary)' }}>
            No sessions yet. Add one above or paste a schedule table!
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {snapshot.sessions.map((s) => {
              const room = snapshot.venue.rooms.find((r) => r.id === s.roomId);
              const hasConflict = conflictSessionIds.has(s.id);
              return (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: hasConflict ? '1px solid var(--dt-danger)' : '1px solid var(--dt-border)',
                    background: 'var(--dt-bg-input)',
                  }}
                >
                  <div>
                    <span className="dt-tabular" style={{ fontWeight: 800, color: 'var(--dt-magenta-light)', marginRight: 10 }}>
                      {s.startTime}–{s.endTime}
                    </span>
                    <strong>{loc(s.title)}</strong>
                    {hasConflict ? <span style={{ marginLeft: 8, color: 'var(--dt-danger)', fontSize: '0.76rem', fontWeight: 700 }}>⚠ Conflict</span> : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Badge tone="neutral">{room?.name || s.roomId}</Badge>
                    <Button size="sm" variant="secondary" onClick={() => startEdit(s)}>Edit</Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(s.id)}>✕</Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        <Card>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Speakers ({snapshot.speakers.length})</div>
          <form onSubmit={handleAddSpeaker} style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <input value={spkName} onChange={(e) => setSpkName(e.target.value)} placeholder="Speaker name *" style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
              <input value={spkRole} onChange={(e) => setSpkRole(e.target.value)} placeholder="Role (e.g. Lead Architect)" style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={spkCompany} onChange={(e) => setSpkCompany(e.target.value)} placeholder="Company" style={{ flex: 1, padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
              <Button size="sm" type="submit">+ Add Speaker</Button>
            </div>
          </form>
          <div style={{ display: 'grid', gap: 6 }}>
            {snapshot.speakers.map((sp) => (
              <div key={sp.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 9px', borderRadius: 8, background: 'var(--dt-bg-input)', fontSize: '0.82rem' }}>
                <span><strong>{sp.name}</strong> · {sp.role}</span>
                <button onClick={async () => onUpdated(await eventscapeApi.deleteSpeaker(snapshot.event.id, sp.id))} style={{ background: 'transparent', border: 'none', color: 'var(--dt-danger)', cursor: 'pointer' }}>✕</button>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Rooms and directions ({snapshot.venue.rooms.length})</div>
          <form onSubmit={handleAddRoom} style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <input value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder="Room name *" style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
              <input value={newRoomFloor} onChange={(e) => setNewRoomFloor(e.target.value)} placeholder="Floor (e.g. 2nd Floor)" style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={newRoomDirections} onChange={(e) => setNewRoomDirections(e.target.value)} placeholder="Directions text (replaces map)" style={{ flex: 1, padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.84rem' }} />
              <Button size="sm" type="submit">{editingRoomId ? 'Save Room' : '+ Add Room'}</Button>
              {editingRoomId ? (
                <Button size="sm" variant="ghost" type="button" onClick={() => { setEditingRoomId(null); setNewRoomName(''); setNewRoomDirections(''); }}>✕</Button>
              ) : null}
            </div>
          </form>
          <div style={{ display: 'grid', gap: 5, fontSize: '0.8rem' }}>
            {snapshot.venue.rooms.map((r) => (
              <div key={r.id} style={{ padding: '5px 8px', borderRadius: 6, background: 'var(--dt-bg-input)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <strong>{r.name}</strong> ({r.floor}): <span style={{ color: 'var(--dt-text-secondary)' }}>{loc(r.directions)}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingRoomId(r.id);
                    setNewRoomName(r.name);
                    setNewRoomFloor(r.floor);
                    setNewRoomDirections(r.directions.en || '');
                  }}
                >
                  ✎
                </Button>
              </div>
            ))}
          </div>
        </Card>
      </div>

    </div>
  );
}
