import React, { useState } from 'react';
import type { EventSnapshot } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card } from '@eventscape/ui';

export function MaterialsView({ snapshot }: { snapshot: EventSnapshot }) {
  const { t, loc } = useI18n();
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const openMaterial = (m: EventSnapshot['materials'][number]) => {
    setDownloadedId(m.id);
    if (m.url && !m.url.startsWith('#')) {
      const a = document.createElement('a');
      a.href = m.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (m.url.startsWith('data:')) {
        a.download = loc(m.title);
      }
      a.click();
    }
  };

  const downloadCertificate = () => {
    const html = `<!doctype html><html><body style="font-family:sans-serif;padding:48px;background:#0b0b10;color:#fff;border:6px solid #e20074;">
      <div style="color:#e20074;font-weight:900;font-size:20px;">DEUTSCHE TELEKOM · EVENTSCAPE</div>
      <h1 style="font-size:36px;margin:20px 0 8px;">Certificate of Attendance</h1>
      <p style="font-size:18px;">This confirms participation in <strong>${loc(snapshot.event.title)}</strong> on ${snapshot.event.date}.</p>
    </body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snapshot.event.slug}-certificate.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Card>
        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: 10 }}>
          03 · {t('materials')}
        </div>
        {snapshot.materials.length === 0 ? (
          <div style={{ fontSize: '0.88rem', color: 'var(--dt-text-secondary)', padding: '8px 0' }}>
            {t('materialsEmpty')}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {snapshot.materials.map((m) => {
              const linkedSess = snapshot.sessions.find((s) => s.id === m.sessionId);
              const isLocked = m.locked && linkedSess?.status !== 'done';
              return (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid var(--dt-border)',
                    background: 'var(--dt-bg-input)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <Badge tone={m.kind === 'photo' ? 'magenta' : 'neutral'}>{m.kind.toUpperCase()}</Badge>
                      <span style={{ fontWeight: 700 }}>{loc(m.title)}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
                      {loc(m.description)}
                    </div>
                  </div>
                  {isLocked ? (
                    <Badge tone="neutral">🔒 {t('lockedUntilDone')}</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant={downloadedId === m.id ? 'live' : 'primary'}
                      onClick={() => openMaterial(m)}
                    >
                      {downloadedId === m.id ? `✓ ${t('openedBtn')}` : `↓ ${t('openBtn')}`}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card highlight>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>🏅 {t('certificateTitle')}</div>
            <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>
              {loc(snapshot.event.title)} · {snapshot.event.date}
            </div>
          </div>
          <Button size="sm" onClick={downloadCertificate}>
            {t('downloadCertificate')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
