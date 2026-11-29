import React, { useState } from 'react';
import type { EventSnapshot, MaterialItem } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, PageHead } from '@eventscape/ui';

export function MaterialsInsightsView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { loc } = useI18n();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [kind, setKind] = useState<MaterialItem['kind']>('slides');
  const [sessionId, setSessionId] = useState('');
  const [url, setUrl] = useState('');
  const [locked, setLocked] = useState(true);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!title) setTitle(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const next = await eventscapeApi.addMaterial(snapshot.event.id, {
      title: { en: title.trim(), sk: title.trim(), de: title.trim() },
      description: {
        en: desc.trim() || 'Uploaded in Studio',
        sk: desc.trim() || 'Nahrané v Studio',
        de: desc.trim() || 'Im Studio hochgeladen',
      },
      kind,
      sessionId: sessionId || undefined,
      url: url.trim() || '#uploaded-material',
      locked,
    });
    setTitle('');
    setDesc('');
    setUrl('');
    onUpdated(next);
  };

  const finishEventAndUnlock = async () => {
    await eventscapeApi.unlockAllMaterials(snapshot.event.id);
    const next = await eventscapeApi.setPhase(snapshot.event.id, 'after');
    onUpdated(next);
  };

  const ratings = snapshot.feedback.map((f) => f.rating);
  const avgRating =
    ratings.length > 0
      ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
      : '—';
  const langCounts = {
    sk: snapshot.attendees.filter((a) => a.language === 'sk').length,
    en: snapshot.attendees.filter((a) => a.language === 'en').length,
    de: snapshot.attendees.filter((a) => a.language === 'de').length,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Insights" sub="Materials for participants and what they told you after the event." />
      <Card highlight>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>📊 After-Event Insights & Materials</h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
              Upload slides/photos, auto-unlock on session finish, and review attendee feedback.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button size="sm" variant="secondary" onClick={async () => onUpdated(await eventscapeApi.unlockAllMaterials(snapshot.event.id))}>
              🔓 Unlock All Materials
            </Button>
            <Button size="sm" onClick={finishEventAndUnlock}>
              🏁 Switch to AFTER & Unlock All
            </Button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--dt-text-muted)' }}>Avg Rating</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--dt-magenta)' }}>★ {avgRating}</div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--dt-text-muted)' }}>Feedback Responses</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 900 }}>{snapshot.feedback.length}</div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--dt-text-muted)' }}>Attendees (SK/EN/DE)</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
              {snapshot.attendees.length} ({langCounts.sk}/{langCounts.en}/{langCounts.de})
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--dt-text-muted)' }}>AI Questions Answered</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--dt-live)' }}>
              {snapshot.questions.filter((q) => q.status === 'answered').length}/{snapshot.questions.length}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>+ Upload / Attach Event Material</div>
        <form onSubmit={handleAdd} style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1.5fr', gap: 8 }}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (e.g. Keynote Deck.pdf) *" required style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <select value={kind} onChange={(e) => setKind(e.target.value as MaterialItem['kind'])} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}>
              <option value="slides">Slides</option>
              <option value="photo">Photo Gallery</option>
              <option value="recording">Recording</option>
              <option value="guide">Guide / PDF</option>
            </select>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}>
              <option value="">General Event Material</option>
              {snapshot.sessions.map((s) => (
                <option key={s.id} value={s.id}>Session: {loc(s.title)}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'center' }}>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Short description" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL or attach file ->" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }} />
            <input type="file" onChange={handleFileChange} style={{ fontSize: '0.78rem' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.84rem' }}>
              <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
              Lock until session ends (auto-unlocks when session marked Done)
            </label>
            <Button type="submit">Add Material</Button>
          </div>
        </form>
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Materials ({snapshot.materials.length})</div>
        {snapshot.materials.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>No materials uploaded yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {snapshot.materials.map((m) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
                <div>
                  <Badge tone="neutral">{m.kind.toUpperCase()}</Badge>{' '}
                  <strong>{loc(m.title)}</strong>
                  <div style={{ fontSize: '0.76rem', color: 'var(--dt-text-secondary)', marginTop: 2 }}>{loc(m.description)}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button
                    size="sm"
                    variant={m.locked ? 'secondary' : 'live'}
                    onClick={async () => onUpdated(await eventscapeApi.toggleMaterialLock(snapshot.event.id, m.id, !m.locked))}
                  >
                    {m.locked ? '🔒 Locked' : '🔓 Unlocked'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => onUpdated(await eventscapeApi.deleteMaterial(snapshot.event.id, m.id))}
                  >
                    ✕
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Top Participant AI Queries ({snapshot.topAiQueries?.length || 0})</div>
        {!snapshot.topAiQueries || snapshot.topAiQueries.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>
            Questions asked in Ask AI will appear here so organizers see common bottlenecks.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
            {snapshot.topAiQueries.slice(0, 6).map((item, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'var(--dt-bg-input)', fontSize: '0.84rem' }}>
                <span>{item.query}</span>
                <Badge tone="magenta">{item.count}x</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Participant Feedback Comments ({snapshot.feedback.length})</div>
        {snapshot.feedback.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>No feedback submitted yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {snapshot.feedback.map((f) => (
              <div key={f.id} style={{ padding: 10, borderRadius: 8, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)' }}>
                <Badge tone="magenta">★ {f.rating} / 5</Badge>{' '}
                <span style={{ fontSize: '0.86rem' }}>{f.comment || 'No comment'}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
