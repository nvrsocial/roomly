// The participant Settings tab: who is signed in, language, theme, text size, contrast, my events, sign out.
// Its own component so a Site Builder page can show it as a live part (and Studio can preview it).
import React from 'react';
import type { EventSnapshot, Language, ThemeMode } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, LanguageSwitcher, ThemeSwitcher } from '@eventscape/ui';
import type { ParticipantUser } from './session';

export interface SettingsViewProps {
  events: EventSnapshot[];
  activeSnapshot: EventSnapshot;
  user: ParticipantUser | null;
  lang: Language;
  setLang: (l: Language) => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  onOpenEvent: (eventId: string) => void;
  onSignOut: () => void;
}

export function SettingsView({
  events,
  activeSnapshot,
  user,
  lang,
  setLang,
  theme,
  setTheme,
  largeText,
  setLargeText,
  highContrast,
  setHighContrast,
  onOpenEvent,
  onSignOut,
}: SettingsViewProps) {
  const { t, loc } = useI18n();
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card>
        <div style={{ fontWeight: 800, marginBottom: 12 }}>{t('navSettings')}</div>
        <div style={{ display: 'grid', gap: 12 }}>
          {user ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span>{t('signedInAs')}</span>
              <span style={{ textAlign: 'right', minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700 }}>{user.name}</span>
                <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--dt-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</span>
              </span>
            </div>
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{t('language')}</span>
            <LanguageSwitcher lang={lang} onChange={setLang} available={activeSnapshot.event.languages} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{t('themeMode')}</span>
            <ThemeSwitcher theme={theme} onChange={setTheme} />
          </div>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
            <span>{t('largerText')}</span>
            <input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
            <span>{t('highContrast')}</span>
            <input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />
          </label>
        </div>
      </Card>
      <Card>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>{t('myEvents')}</div>
        <div style={{ display: 'grid', gap: 8 }}>
          {events.map((s) => (
            <button
              key={s.event.id}
              onClick={() => onOpenEvent(s.event.id)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 10,
                borderRadius: 8,
                border: s.event.id === activeSnapshot.event.id ? '1px solid var(--dt-magenta)' : '1px solid var(--dt-border)',
                background: 'var(--dt-bg-input)',
                color: 'var(--dt-text)',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontWeight: 700 }}>{loc(s.event.title)}</span>
              <Badge tone={s.event.phase === 'during' ? 'live' : 'neutral'}>{s.event.date}</Badge>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--dt-text-muted)' }}>📱 {t('pwaTip')}</span>
          <Button variant="secondary" onClick={onSignOut}>
            {t('signOut')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
