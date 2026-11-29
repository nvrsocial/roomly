import React, { useState } from 'react';
import type { EventSnapshot, Language } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, DtMark, LanguageSwitcher, PhaseBadge } from '@eventscape/ui';
import type { ParticipantUser } from './session';

export function AuthGate({
  events,
  lang,
  user,
  onSignIn,
  onLangChange,
  onEnterEvent,
}: {
  events: EventSnapshot[];
  lang: Language;
  user: ParticipantUser | null;
  /** Opens the (demo) Entra ID account picker. */
  onSignIn: () => void;
  onLangChange: (l: Language) => void;
  onEnterEvent: (eventId: string, authMode: 'entra' | 'code' | 'guest') => void;
}) {
  const { t, loc } = useI18n();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const match = events.find(
      (snap) => snap.event.accessCode.toUpperCase() === code.trim().toUpperCase()
    );
    if (!match) {
      setError(t('invalidCode'));
      return;
    }
    setError('');
    onEnterEvent(match.event.id, 'code');
  };

  return (
    <div
      className="dt-network-dots"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'var(--dt-bg)',
      }}
    >
      <div style={{ width: '100%', maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <DtMark size={34} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{t('appName')}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--dt-text-secondary)' }}>
                {t('dtTagline')}
              </div>
            </div>
          </div>
          <LanguageSwitcher lang={lang} onChange={onLangChange} />
        </div>

        <Card highlight style={{ padding: 24 }}>
          <Badge tone="magenta">NO APP DOWNLOAD · SK · EN · DE</Badge>
          <h1 style={{ margin: '12px 0 6px 0', fontSize: '1.55rem', fontWeight: 800 }}>
            {t('welcomeTitle')}
          </h1>
          <p style={{ margin: '0 0 18px 0', color: 'var(--dt-text-secondary)', fontSize: '0.92rem' }}>
            {t('welcomeSubtitle')}
          </p>

          <form onSubmit={handleCodeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--dt-text-secondary)' }}>
              {t('signInCode')}
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('codePlaceholder')}
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--dt-border-strong)',
                  background: 'var(--dt-bg-input)',
                  color: 'var(--dt-text)',
                  fontFamily: 'inherit',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  fontWeight: 700,
                }}
              />
              <Button type="submit">{t('enterEvent')}</Button>
            </div>
            {error ? <div style={{ color: 'var(--dt-danger)', fontSize: '0.82rem' }}>{error}</div> : null}
          </form>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--dt-text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {t('myEvents')} ({events.length})
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {events.map((snap) => (
                <button
                  key={snap.event.id}
                  onClick={() =>
                    onEnterEvent(
                      snap.event.id,
                      snap.event.audience === 'internal' ? 'entra' : 'guest'
                    )
                  }
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--dt-border-strong)',
                    background: 'var(--dt-bg-input)',
                    color: 'var(--dt-text)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{loc(snap.event.title)}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--dt-text-secondary)', marginTop: 2 }}>
                      {snap.event.date} · {snap.venue.name}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <PhaseBadge phase={snap.event.phase} />
                    <Badge tone={snap.event.audience === 'external' ? 'magenta' : 'neutral'}>
                      {snap.event.accessCode}
                    </Badge>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {user ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <Button
                variant="secondary"
                style={{ width: '100%' }}
                onClick={() => {
                  // Continue into an event the signed-in person is registered for
                  const email = user.email.toLowerCase();
                  const mine = events.find((e) => e.attendees.some((a) => a.email.toLowerCase() === email));
                  onEnterEvent((mine ?? events[0])?.event.id, 'entra');
                }}
              >
                🔐 {t('signedInAs')} {user.name}
              </Button>
              <button type="button" className="pp-link" onClick={onSignIn} style={{ justifySelf: 'center' }}>
                {t('chooseAccount')}
              </button>
            </div>
          ) : (
            <Button variant="secondary" style={{ width: '100%' }} onClick={onSignIn}>
              🔐 {t('signInEntra')}
            </Button>
          )}
        </Card>
      </div>
    </div>
  );
}
