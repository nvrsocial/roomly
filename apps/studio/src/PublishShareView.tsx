import React, { useState } from 'react';
import type { EventSnapshot } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, QrCodeBox, PageHead } from '@eventscape/ui';
import { useParticipantOrigin } from './participantUrl';

export function PublishShareView({
  snapshot,
  onUpdated,
  onNavigate,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
  onNavigate: (tab: 'agenda' | 'builder' | 'attendees' | 'live') => void;
}) {
  const { loc } = useI18n();
  const [copied, setCopied] = useState('');
  const participantOrigin = useParticipantOrigin();

  const eventUrl = `${participantOrigin}/?code=${encodeURIComponent(snapshot.event.accessCode)}`;

  const copyText = async (label: string, text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  const togglePublish = async () => {
    const next = await eventscapeApi.updateEventMeta(snapshot.event.id, {
      published: !snapshot.event.published,
    });
    onUpdated(next);
  };

  const downloadPoster = () => {
    const html = `<!doctype html><html><body style="font-family:sans-serif;text-align:center;padding:48px;background:#0b0b10;color:#fff;border:8px solid #e20074;">
      <div style="color:#e20074;font-weight:900;font-size:20px;letter-spacing:2px;">DEUTSCHE TELEKOM · ROOMLY</div>
      <h1 style="font-size:40px;margin:24px 0 8px;">${loc(snapshot.event.title)}</h1>
      <p style="color:#b9b9cc;font-size:18px;">${snapshot.event.date} · ${snapshot.venue.name}</p>
      <div style="margin:28px auto;padding:20px;background:#fff;color:#111;display:inline-block;border-radius:16px;">
        <div style="font-size:14px;font-weight:700;">Open in mobile browser (no app install):</div>
        <div style="font-size:26px;font-weight:900;color:#e20074;margin:8px 0;">Code: ${snapshot.event.accessCode}</div>
        <div style="font-size:13px;">${eventUrl}</div>
      </div>
    </body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snapshot.event.slug}-poster.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const practical = snapshot.blocks.find((b) => b.kind === 'practical_info');
  const hasWifi = Boolean(practical?.content?.en?.wifi || snapshot.venue.wifiSsid);
  const allRoomsHaveDirections = snapshot.venue.rooms.every((r) => Boolean(r.directions?.en));

  const checks = [
    {
      label: 'Event title, date & time set',
      ok: Boolean(snapshot.event.title.en && snapshot.event.date),
      fix: null as null | (() => void),
    },
    {
      label: `Agenda has sessions (${snapshot.sessions.length})`,
      ok: snapshot.sessions.length > 0,
      fix: () => onNavigate('agenda'),
    },
    {
      label: 'All rooms have text directions',
      ok: snapshot.venue.rooms.length > 0 && allRoomsHaveDirections,
      fix: () => onNavigate('agenda'),
    },
    {
      label: 'Wi-Fi / Practical Info configured',
      ok: hasWifi,
      fix: () => onNavigate('builder'),
    },
    {
      label: 'Event site is Published',
      ok: snapshot.event.published,
      fix: togglePublish,
    },
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <PageHead title="Publish & QR" sub="Share the participant site: link, access code, QR posters for the doors." />
      <Card highlight>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <Badge tone={snapshot.event.published ? 'live' : 'warn'}>
              {snapshot.event.published ? '● PUBLISHED & LIVE' : '○ DRAFT MODE'}
            </Badge>
            <h2 style={{ margin: '8px 0 6px 0', fontSize: '1.3rem', fontWeight: 800 }}>
              Publish & Share Event Guide
            </h2>
            <div style={{ fontSize: '0.86rem', color: 'var(--dt-text-secondary)', marginBottom: 12 }}>
              Participants open directly in their browser — no app store download needed.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button onClick={togglePublish} variant={snapshot.event.published ? 'secondary' : 'primary'}>
                {snapshot.event.published ? 'Unpublish to Draft' : '🚀 Publish Event Now'}
              </Button>
              <Button variant="secondary" onClick={() => copyText('link', eventUrl)}>
                {copied === 'link' ? '✓ Copied Link' : '🔗 Copy Direct Link'}
              </Button>
              <Button variant="secondary" onClick={() => copyText('code', snapshot.event.accessCode)}>
                {copied === 'code' ? '✓ Copied Code' : `🔑 Code: ${snapshot.event.accessCode}`}
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  copyText(
                    'teams',
                    `Join ${loc(snapshot.event.title)} (${snapshot.event.date}) in your browser: ${eventUrl} · Code: ${snapshot.event.accessCode}`
                  )
                }
              >
                {copied === 'teams' ? '✓ Copied Teams Invite' : '💬 Copy Teams Message'}
              </Button>
              <Button variant="ghost" onClick={downloadPoster}>
                🖨 Download Poster (HTML)
              </Button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <QrCodeBox value={eventUrl} size={156} />
            <span style={{ fontSize: '0.74rem', color: 'var(--dt-text-muted)' }}>Scan to open guide</span>
          </div>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ fontSize: '1rem' }}>Launch Readiness Checklist</strong>
          <Badge tone={score === 100 ? 'live' : 'magenta'}>{score}% Ready</Badge>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {checks.map((c, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--dt-bg-input)',
                border: '1px solid var(--dt-border)',
              }}
            >
              <span style={{ fontSize: '0.86rem' }}>
                {c.ok ? '✅' : '⚠️'} {c.label}
              </span>
              {!c.ok && c.fix ? (
                <Button size="sm" variant="secondary" onClick={c.fix}>
                  Fix →
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 6 }}>Room Door QR Deep-Links</div>
        <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)', marginBottom: 10 }}>
          Print per-room QR links so attendees scanning outside a room jump straight to that room&apos;s live schedule.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          {snapshot.venue.rooms.map((r) => {
            const roomUrl = `${participantOrigin}/?event=${encodeURIComponent(snapshot.event.id)}&room=${encodeURIComponent(r.id)}`;
            return (
              <div key={r.id} style={{ padding: 10, borderRadius: 8, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{r.name}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--dt-text-muted)' }}>{r.floor}</div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => copyText(r.id, roomUrl)}>
                  {copied === r.id ? '✓' : 'Copy QR URL'}
                </Button>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
