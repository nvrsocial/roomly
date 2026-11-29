import React, { useState } from 'react';
import type { EventSnapshot } from '@eventscape/types';
import { mealPassCode, mealRedemptionsOf, mealsOf } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, QrCodeBox } from '@eventscape/ui';

// Which attendee this phone belongs to, per event: { [eventId]: attendeeId }.
const PASS_OWNER_KEY = 'eventscape_meal_pass_v1';

function readOwners(): Record<string, string> {
  try {
    const saved = JSON.parse(localStorage.getItem(PASS_OWNER_KEY) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

export function readMealPassOwner(eventId: string): string | undefined {
  return readOwners()[eventId];
}

export function saveMealPassOwner(eventId: string, attendeeId: string | null) {
  const owners = readOwners();
  if (attendeeId) owners[eventId] = attendeeId;
  else delete owners[eventId];
  try {
    localStorage.setItem(PASS_OWNER_KEY, JSON.stringify(owners));
  } catch {
    // storage unavailable: the pass lasts until the page is reloaded
  }
}

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Meals tab: the attendee's personal meal pass (a QR the organizer scans at the food counter)
 * and which meals they have collected. Updates live: the scan in the Studio sends an SSE event.
 */
export function MealsView({ snapshot }: { snapshot: EventSnapshot }) {
  const { t, loc } = useI18n();
  const eventId = snapshot.event.id;
  const [ownerId, setOwnerId] = useState<string | undefined>(() => readMealPassOwner(eventId));
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const me = snapshot.attendees.find((a) => a.id === ownerId);
  const meals = mealsOf(snapshot);
  const mine = mealRedemptionsOf(snapshot).filter((r) => r.attendeeId === me?.id);

  const findPass = (e: React.FormEvent) => {
    e.preventDefault();
    const key = email.trim().toLowerCase();
    if (!key) return;
    const match = snapshot.attendees.find((a) => a.email.toLowerCase() === key);
    if (!match) {
      setError(t('mealNotFound'));
      return;
    }
    setError('');
    saveMealPassOwner(eventId, match.id);
    setOwnerId(match.id);
  };

  const forget = () => {
    saveMealPassOwner(eventId, null);
    setOwnerId(undefined);
    setEmail('');
  };

  if (!me) {
    return (
      <Card>
        <Badge tone="magenta">{t('navMeals').toUpperCase()}</Badge>
        <div style={{ fontWeight: 800, fontSize: '1.15rem', margin: '10px 0 6px' }}>{t('mealPassTitle')}</div>
        <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--dt-text-secondary)', lineHeight: 1.5 }}>
          {t('mealPassFindHint')}
        </p>
        <form onSubmit={findPass} style={{ display: 'grid', gap: 8 }}>
          <input
            className="pp-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('mealEmailPlaceholder')}
            aria-label="Email"
          />
          <Button type="submit" disabled={!email.trim()} style={{ width: '100%' }}>
            {t('mealShowPass')}
          </Button>
          {error ? <div style={{ color: 'var(--dt-danger)', fontSize: '0.82rem' }} role="alert">{error}</div> : null}
        </form>
      </Card>
    );
  }

  const now = new Date().toTimeString().slice(0, 5);
  const serving = meals.find((m) => m.startTime <= now && now <= m.endTime);
  const servingDone = serving ? mine.find((r) => r.mealId === serving.id) : undefined;
  const diet = me.diet && me.diet.toLowerCase() !== 'none' ? me.diet : '';
  const cancelled = me.status === 'cancelled';

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card highlight style={{ textAlign: 'center', padding: '20px 18px' }}>
        <Badge tone="magenta">{t('mealPassTitle').toUpperCase()}</Badge>
        <div style={{ fontWeight: 800, fontSize: '1.2rem', marginTop: 10 }}>{me.name}</div>
        <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)', marginTop: 2 }}>{me.company}</div>

        <div className={`pp-meal-qr ${servingDone || cancelled ? 'is-used' : ''}`}>
          <QrCodeBox value={mealPassCode(eventId, me.personalToken)} size={216} />
          {servingDone && serving ? (
            <div className="pp-meal-stamp" role="status">
              <span aria-hidden="true">✓</span>
              {loc(serving.name)} · {t('mealCollectedAt').toLowerCase()} {hhmm(servingDone.redeemedAt)}
            </div>
          ) : null}
        </div>

        <p style={{ margin: '0 auto', maxWidth: '30ch', fontSize: '0.84rem', color: cancelled ? 'var(--dt-danger)' : 'var(--dt-text-secondary)', lineHeight: 1.45 }}>
          {cancelled ? t('mealPassCancelled') : t('mealShowAtCounter')}
        </p>
        {diet ? (
          <div style={{ marginTop: 10 }}>
            <Badge tone="warn">{t('mealDiet')}: {diet}</Badge>
          </div>
        ) : null}
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>{t('mealsToday')}</div>
        <div style={{ display: 'grid', gap: 8 }}>
          {meals.map((m) => {
            const got = mine.find((r) => r.mealId === m.id);
            const isServing = serving?.id === m.id;
            return (
              <div key={m.id} className={`pp-meal-row ${got ? 'is-collected' : ''}`}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{loc(m.name)}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>
                    {m.startTime}–{m.endTime}
                  </div>
                </div>
                {got ? (
                  <Badge tone="live">✓ {t('mealCollectedAt')} {hhmm(got.redeemedAt)}</Badge>
                ) : isServing ? (
                  <Badge tone="magenta">{t('mealServingNow')}</Badge>
                ) : now < m.startTime ? (
                  <Badge tone="neutral">{t('mealFrom')} {m.startTime}</Badge>
                ) : (
                  <Badge tone="neutral">{t('mealNotCollected')}</Badge>
                )}
              </div>
            );
          })}
        </div>
        <button type="button" className="pp-link" onClick={forget} style={{ marginTop: 14 }}>
          {t('mealNotYou')}
        </button>
      </Card>
    </div>
  );
}
