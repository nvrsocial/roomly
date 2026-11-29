import React, { useState } from 'react';
import type { EventAudience, EventSnapshot, EventType, Language } from '@eventscape/types';
import { COMPANY_VENUES, eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, Icon, PageHead, PhaseBadge, Segmented } from '@eventscape/ui';

export function EventsOverview({
  events,
  activeEventId,
  onSelectEvent,
  onOpenLive,
  onOpenAgenda,
  onCreated,
  onUpdated,
  onDeleted,
}: {
  events: EventSnapshot[];
  activeEventId: string;
  onSelectEvent: (id: string) => void;
  onOpenLive: (id: string) => void;
  onOpenAgenda: (id: string) => void;
  onCreated: (snap: EventSnapshot) => void;
  onUpdated?: (snap: EventSnapshot) => void;
  onDeleted: (deletedId: string) => void;
}) {
  const { t, loc } = useI18n();
  const [showWizard, setShowWizard] = useState(false);
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'external' | 'internal'>('all');
  const [editingSnap, setEditingSnap] = useState<EventSnapshot | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('09:00');
  const [editEndTime, setEditEndTime] = useState('17:00');
  const [editColor, setEditColor] = useState('#e20074');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editLogoUrl, setEditLogoUrl] = useState('');

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [audience, setAudience] = useState<EventAudience>('internal');
  const [type, setType] = useState<EventType>('team_day');
  const [expectedAttendees, setExpectedAttendees] = useState(35);
  const [date, setDate] = useState('2027-05-12');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [primaryColor, setPrimaryColor] = useState('#e20074');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [logoImageUrl, setLogoImageUrl] = useState('');
  const [venueId, setVenueId] = useState(COMPANY_VENUES[0].id);
  const [customVenueName, setCustomVenueName] = useState('');
  const [customVenueAddress, setCustomVenueAddress] = useState('');
  const [customVenueCity, setCustomVenueCity] = useState('Košice');
  const [customRooms, setCustomRooms] = useState('Main Hall, Breakout A');
  const [includeStarterAgenda, setIncludeStarterAgenda] = useState(true);
  const [languages, setLanguages] = useState<Language[]>(['sk', 'en', 'de']);
  const [aiPrompt, setAiPrompt] = useState('');

  const concurrentSameDay = events.filter((e) => e.event.date === date);
  const sameVenueConflict = concurrentSameDay.some((e) => e.event.venueId === venueId && venueId !== 'custom');

  const handleAiFill = () => {
    const p = aiPrompt.toLowerCase();
    if (!aiPrompt.trim()) return;
    setTitle(aiPrompt.trim().slice(0, 48));
    setAudience(p.includes('hackathon') || p.includes('conf') || p.includes('external') ? 'external' : 'internal');
    setType(p.includes('hackathon') ? 'hackathon' : p.includes('train') ? 'training' : 'team_day');
    const num = aiPrompt.match(/(\d+)/);
    if (num) setExpectedAttendees(Number(num[1]));
    if (p.includes('k2')) setVenueId('venue-k2');
  };

  const readImageFile = (file: File | undefined, cb: (dataUrl: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = await eventscapeApi.createEvent({
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      audience,
      type,
      expectedAttendees,
      date,
      endDate: endDate || undefined,
      startTime,
      endTime,
      primaryColor,
      logoText: title.trim(),
      logoImageUrl: logoImageUrl || undefined,
      coverImageUrl: coverImageUrl || undefined,
      venueId,
      customVenue:
        venueId === 'custom'
          ? {
              name: customVenueName.trim() || 'External Venue',
              address: customVenueAddress.trim() || 'City Center',
              city: customVenueCity.trim() || 'Košice',
              roomNames: customRooms
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            }
          : undefined,
      includeStarterAgenda,
      languages,
    });
    setShowWizard(false);
    setTitle('');
    setSubtitle('');
    setCoverImageUrl('');
    setLogoImageUrl('');
    onCreated(created);
  };

  const openEditModal = (snap: EventSnapshot) => {
    setEditingSnap(snap);
    setEditTitle(snap.event.title.en || '');
    setEditSubtitle(snap.event.subtitle.en || '');
    setEditDate(snap.event.date);
    setEditEndDate(snap.event.endDate || '');
    setEditStartTime(snap.event.startTime);
    setEditEndTime(snap.event.endTime);
    setEditColor(snap.event.theme?.primaryColor || '#e20074');
    setEditCoverUrl(snap.event.theme?.coverImageUrl || '');
    setEditLogoUrl(snap.event.theme?.logoImageUrl || '');
  };

  const saveEditEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSnap) return;
    const updated = await eventscapeApi.updateEventMeta(editingSnap.event.id, {
      title: { ...editingSnap.event.title, en: editTitle, sk: editTitle, de: editTitle },
      subtitle: { ...editingSnap.event.subtitle, en: editSubtitle, sk: editSubtitle, de: editSubtitle },
      date: editDate,
      endDate: editEndDate || undefined,
      startTime: editStartTime,
      endTime: editEndTime,
      theme: {
        ...editingSnap.event.theme,
        primaryColor: editColor,
        coverImageUrl: editCoverUrl || undefined,
        logoImageUrl: editLogoUrl || undefined,
      },
    });
    setEditingSnap(null);
    onUpdated?.(updated);
  };

  const handleDuplicate = async (eventId: string) => {
    const dup = await eventscapeApi.duplicateEvent(eventId);
    onCreated(dup);
  };

  const handleDelete = async (eventId: string, eventTitle: string) => {
    if (events.length <= 1) return;
    if (!window.confirm(`Delete event "${eventTitle}"?`)) return;
    await eventscapeApi.deleteEvent(eventId);
    onDeleted(eventId);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead
        title="Events"
        sub="Click an event to open it. Live events open Live control, others open the agenda."
        right={<Button onClick={() => setShowWizard(!showWizard)}>{showWizard ? 'Close' : `+ ${t('newEvent')}`}</Button>}
      />

      {showWizard ? (
        <Card highlight style={{ padding: 20 }}>
          <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: 10 }}>
            New Event Wizard (Clean Template Generator)
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='Describe to AI: e.g. "Team day for 30 people on 4 June in Košice K2"'
              style={{
                flex: 1,
                minWidth: 240,
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--dt-magenta-border)',
                background: 'var(--dt-bg-input)',
                color: 'var(--dt-text)',
              }}
            />
            <Button size="sm" variant="secondary" type="button" onClick={handleAiFill}>
              ✦ Auto-fill from sentence
            </Button>
          </div>

          <form onSubmit={handleCreate} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Event Name *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cloud Native Hackathon"
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Subtitle / Tagline</label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short description for attendees"
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as EventAudience)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              >
                <option value="internal">Internal (~80% · Entra ID · Light DT)</option>
                <option value="external">External (~20% · Link/Code · Dark DT)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Event Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as EventType)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              >
                <option value="team_day">Team Day</option>
                <option value="training">Training</option>
                <option value="workshop">Workshop</option>
                <option value="hackathon">Hackathon (+ Judging block)</option>
                <option value="conference">Conference</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Start Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>End Date (if multi-day)</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Start & End Time</label>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Venue</label>
              <select
                value={venueId}
                onChange={(e) => setVenueId(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
              >
                {COMPANY_VENUES.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
                <option value="custom">+ Custom / Outside Venue</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Expected Attendees & Brand Color</label>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <input
                  type="number"
                  value={expectedAttendees}
                  onChange={(e) => setExpectedAttendees(Number(e.target.value))}
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}
                />
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  title="Accent Brand Color"
                  style={{ width: 42, height: 36, borderRadius: 8, border: '1px solid var(--dt-border)', background: 'transparent', cursor: 'pointer' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Cover Image (optional)</label>
              <input type="file" accept="image/*" onChange={(e) => readImageFile(e.target.files?.[0], setCoverImageUrl)} style={{ width: '100%', fontSize: '0.78rem', marginTop: 6 }} />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Event Logo (optional)</label>
              <input type="file" accept="image/*" onChange={(e) => readImageFile(e.target.files?.[0], setLogoImageUrl)} style={{ width: '100%', fontSize: '0.78rem', marginTop: 6 }} />
            </div>

            {venueId === 'custom' ? (
              <>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Custom Venue Name</label>
                  <input value={customVenueName} onChange={(e) => setCustomVenueName(e.target.value)} placeholder="e.g. Kulturpark Košice" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>City & Address</label>
                  <input value={customVenueAddress} onChange={(e) => setCustomVenueAddress(e.target.value)} placeholder="e.g. Kukučínova 2, Košice" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Rooms (comma separated)</label>
                  <input value={customRooms} onChange={(e) => setCustomRooms(e.target.value)} placeholder="Main Hall, Room A, Room B" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }} />
                </div>
              </>
            ) : null}

            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', fontSize: '0.82rem', flexWrap: 'wrap' }}>
                <span>Languages:</span>
                {(['sk', 'en', 'de'] as Language[]).map((l) => (
                  <label key={l} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={languages.includes(l)}
                      onChange={(e) =>
                        setLanguages((prev) =>
                          e.target.checked ? [...prev, l] : prev.filter((x) => x !== l)
                        )
                      }
                    />
                    {l.toUpperCase()}
                  </label>
                ))}
                <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" checked={includeStarterAgenda} onChange={(e) => setIncludeStarterAgenda(e.target.checked)} />
                  Add 2 starter agenda slots
                </label>
                {concurrentSameDay.length > 0 ? (
                  <Badge tone={sameVenueConflict ? 'danger' : 'warn'}>
                    {sameVenueConflict
                      ? `⚠ Venue already booked on ${date}`
                      : `ℹ ${concurrentSameDay.length} other event(s) run on ${date}`}
                  </Badge>
                ) : null}
              </div>
              <Button type="submit">Create Clean Event</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {editingSnap ? (
        <Card highlight style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong>⚙ Edit Event Settings: {loc(editingSnap.event.title)}</strong>
            <Button size="sm" variant="ghost" onClick={() => setEditingSnap(null)}>✕</Button>
          </div>
          <form onSubmit={saveEditEvent} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <input required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title *" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input value={editSubtitle} onChange={(e) => setEditSubtitle(e.target.value)} placeholder="Subtitle" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} title="Start Date" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} title="End Date (optional)" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="time" value={editStartTime} onChange={(e) => setEditStartTime(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="time" value={editEndTime} onChange={(e) => setEditEndTime(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <label style={{ fontSize: '0.76rem', color: 'var(--dt-text-secondary)' }}>
              Cover: <input type="file" accept="image/*" onChange={(e) => readImageFile(e.target.files?.[0], setEditCoverUrl)} style={{ fontSize: '0.74rem' }} />
            </label>
            <label style={{ fontSize: '0.76rem', color: 'var(--dt-text-secondary)' }}>
              Logo: <input type="file" accept="image/*" onChange={(e) => readImageFile(e.target.files?.[0], setEditLogoUrl)} style={{ fontSize: '0.74rem' }} />
            </label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="color" value={editColor} onChange={(e) => setEditColor(e.target.value)} style={{ width: 42, height: 36, borderRadius: 8, border: '1px solid var(--dt-border)', background: 'transparent' }} />
              <Button size="sm" type="submit">Save Settings</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Segmented<'all' | 'external' | 'internal'>
        label="Event type"
        value={audienceFilter}
        options={[['all', 'All events'], ['external', 'External'], ['internal', 'Internal']]}
        onChange={setAudienceFilter}
      />

      <div className="es-ev-grid">
        {events
          .filter((snap) => audienceFilter === 'all' || snap.event.audience === audienceFilter)
          .map((snap) => {
          const isActive = snap.event.id === activeEventId;
          const stop = (e: React.MouseEvent, run: () => void) => {
            e.stopPropagation();
            run();
          };
          return (
            <div
              key={snap.event.id}
              role="button"
              tabIndex={0}
              className={`es-ev-card ${isActive ? 'selected' : ''}`}
              onClick={() => onSelectEvent(snap.event.id)}
              onKeyDown={(e) => { if (e.key === 'Enter') onSelectEvent(snap.event.id); }}
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {snap.event.phase === 'during' ? <Badge tone="magenta">Live</Badge> : <PhaseBadge phase={snap.event.phase} />}
                <Badge tone={snap.event.audience === 'external' ? 'magenta' : 'neutral'}>
                  {snap.event.audience === 'external' ? 'External' : 'Internal'}
                </Badge>
              </div>
              <h3>{loc(snap.event.title)}</h3>
              <div className="es-ev-meta"><Icon name="calendar" />{snap.event.date}{snap.event.endDate ? ` – ${snap.event.endDate}` : ''} · {snap.event.startTime}–{snap.event.endTime}</div>
              <div className="es-ev-meta"><Icon name="pin" />{snap.venue.name}</div>
              <div className="es-ev-meta"><Icon name="list" />{snap.sessions.length} sessions · code {snap.event.accessCode}</div>
              <div className="es-ev-actions">
                <Button size="sm" variant="ghost" onClick={(e) => stop(e, () => openEditModal(snap))}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={(e) => stop(e, () => handleDuplicate(snap.event.id))}>Clone</Button>
                {events.length > 1 ? (
                  <Button size="sm" variant="ghost" style={{ marginLeft: 'auto' }} onClick={(e) => stop(e, () => handleDelete(snap.event.id, loc(snap.event.title)))}>
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
