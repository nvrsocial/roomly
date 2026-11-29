import React from 'react';
import type { EventSnapshot } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';
import { Button } from '@eventscape/ui';
import { knownAccounts, type ParticipantUser } from './session';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * Stand-in for the Microsoft Entra ID account picker: lists the registered people.
 * Replace with the real sign-in; everything else only needs the signed-in email.
 */
export function AccountChooser({
  events,
  onChoose,
  onClose,
}: {
  events: EventSnapshot[];
  onChoose: (user: ParticipantUser, eventIds: string[]) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const accounts = knownAccounts(events);

  return (
    <div className="pp-sheet-backdrop" onClick={onClose}>
      <div className="pp-sheet" role="dialog" aria-modal="true" aria-label={t('chooseAccount')} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{t('chooseAccount')}</div>
        <p style={{ margin: '4px 0 14px', fontSize: '0.8rem', color: 'var(--dt-text-secondary)', lineHeight: 1.45 }}>
          {t('chooseAccountHint')}
        </p>
        <div style={{ display: 'grid', gap: 8, maxHeight: '50vh', overflowY: 'auto' }}>
          {accounts.map((acc) => (
            <button key={acc.email} type="button" className="pp-account" onClick={() => onChoose({ email: acc.email, name: acc.name }, acc.eventIds)}>
              <span className="pp-avatar" aria-hidden="true">{initials(acc.name)}</span>
              <span style={{ minWidth: 0 }}>
                <span className="pp-account-name">{acc.name}</span>
                <span className="pp-account-email">{acc.email}</span>
              </span>
            </button>
          ))}
        </div>
        <Button variant="ghost" onClick={onClose} style={{ width: '100%', marginTop: 12 }}>
          {t('cancelBtn')}
        </Button>
      </div>
    </div>
  );
}
