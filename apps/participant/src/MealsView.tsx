import React from 'react';
import type { Attendee, EventSnapshot, MealSlot } from '@eventscape/types';
import { mealAllowance, mealPassCode, mealRedemptionsOf, mealsOf } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, QrCodeBox } from '@eventscape/ui';
import type { ParticipantUser } from './session';

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Coupons tab: the signed-in person's coupons (set up by the admins in Live Control → Coupons)
 * and one QR the counter scans for all of them. Updates live: a scan in the Studio sends an SSE event.
 * The person comes from the sign-in (`me`), so this tab never asks for an email.
 */
export function MealsView({
  snapshot,
  user,
  me,
  onSignIn,
}: {
  snapshot: EventSnapshot;
  user: ParticipantUser | null;
  me: Attendee | undefined;
  onSignIn: () => void;
}) {
  const { t, loc } = useI18n();

  if (!user) {
    return (
      <Card>
        <Badge tone="magenta">{t('navMeals').toUpperCase()}</Badge>
        <div style={{ fontWeight: 800, fontSize: '1.15rem', margin: '10px 0 6px' }}>{t('couponSignInTitle')}</div>
        <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--dt-text-secondary)', lineHeight: 1.5 }}>
          {t('couponSignInHint')}
        </p>
        <Button onClick={onSignIn} style={{ width: '100%' }}>🔐 {t('signInEntra')}</Button>
      </Card>
    );
  }

  if (!me) {
    return (
      <Card>
        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: 6 }}>{user.name}</div>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>{t('couponNoneForYou')}</p>
      </Card>
    );
  }

  const redemptions = mealRedemptionsOf(snapshot).filter((r) => r.attendeeId === me.id);
  const mine = mealsOf(snapshot)
    .map((m) => {
      const used = redemptions.filter((r) => r.mealId === m.id);
      return { meal: m, allowed: mealAllowance(m, me.id), used: used.length, last: used[used.length - 1] };
    })
    .filter((c) => c.allowed > 0);

  const now = new Date().toTimeString().slice(0, 5);
  const isNow = (m: MealSlot) => m.startTime <= now && now <= m.endTime;
  // Grey the QR when every coupon that is valid right now is used up, so the counter sees it at a glance.
  const nowCoupons = mine.filter((c) => isNow(c.meal));
  const nowUsedUp = nowCoupons.length > 0 && nowCoupons.every((c) => c.used >= c.allowed) ? nowCoupons[0] : undefined;
  const diet = me.diet && me.diet.toLowerCase() !== 'none' ? me.diet : '';
  const cancelled = me.status === 'cancelled';

  if (mine.length === 0) {
    return (
      <Card>
        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: 6 }}>{me.name}</div>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--dt-text-secondary)' }}>{t('couponNoneForYou')}</p>
      </Card>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card highlight style={{ textAlign: 'center', padding: '20px 18px' }}>
        <Badge tone="magenta">{t('mealPassTitle').toUpperCase()}</Badge>
        <div style={{ fontWeight: 800, fontSize: '1.2rem', marginTop: 10 }}>{me.name}</div>
        <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)', marginTop: 2 }}>{me.company}</div>

        <div className={`pp-meal-qr ${nowUsedUp || cancelled ? 'is-used' : ''}`}>
          <QrCodeBox value={mealPassCode(snapshot.event.id, me.personalToken)} size={216} />
          {nowUsedUp && nowUsedUp.last ? (
            <div className="pp-meal-stamp" role="status">
              <span aria-hidden="true">✓</span>
              {loc(nowUsedUp.meal.name)} · {t('mealCollectedAt').toLowerCase()} {hhmm(nowUsedUp.last.redeemedAt)}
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
          {mine.map(({ meal, allowed, used, last }) => {
            const left = Math.max(0, allowed - used);
            const usedUp = left === 0;
            return (
              <div key={meal.id} className={`pp-meal-row ${usedUp ? 'is-collected' : ''}`}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>
                    {loc(meal.name)}
                    {allowed > 1 ? <span style={{ color: 'var(--dt-text-secondary)', fontWeight: 600 }}> ×{allowed}</span> : null}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>
                    {meal.startTime}–{meal.endTime}
                  </div>
                  {allowed > 1 ? (
                    <div className="pp-coupon-dots" aria-label={`${left}/${allowed} ${t('couponLeft')}`}>
                      {Array.from({ length: allowed }, (_, i) => (
                        <span key={i} className={i < used ? 'is-used' : ''} />
                      ))}
                    </div>
                  ) : null}
                </div>
                {usedUp ? (
                  <Badge tone="live">✓ {allowed > 1 ? t('couponUsedUp') : t('mealCollectedAt')}{last ? ` ${hhmm(last.redeemedAt)}` : ''}</Badge>
                ) : used > 0 ? (
                  <Badge tone="magenta">{left}/{allowed} {t('couponLeft')}</Badge>
                ) : isNow(meal) ? (
                  <Badge tone="magenta">{t('mealServingNow')}{allowed > 1 ? ` · ${left}/${allowed}` : ''}</Badge>
                ) : now < meal.startTime ? (
                  <Badge tone="neutral">{t('mealFrom')} {meal.startTime}</Badge>
                ) : (
                  <Badge tone="neutral">{t('mealNotCollected')}</Badge>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
