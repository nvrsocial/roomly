import React, { useEffect } from 'react';
import type { EventPhase, Language, SessionStatus, ThemeMode } from '@eventscape/types';
import { LANGUAGES, useI18n } from '@eventscape/i18n';

export { buildIcsContent, downloadIcsFile } from './ics';
export { QrCodeBox } from './QrCodeBox';
export { Icon } from './Icon';

/** Page title, one line under it, and an optional action on the right. Same on every Studio page. */
export function PageHead({ title, sub, right }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="dt-page-head">
      <div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {right ? <div className="dt-page-head-right">{right}</div> : null}
    </div>
  );
}

/** A pill switch for a few options, e.g. All / External / Internal. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="dt-segmented" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" className={value === id ? 'active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function DtThemeSync({
  theme,
  largeText = false,
  highContrast = false,
  primaryColor,
}: {
  theme: ThemeMode;
  largeText?: boolean;
  highContrast?: boolean;
  primaryColor?: string;
}) {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-scale', largeText ? 'large' : 'normal');
    root.setAttribute('data-contrast', highContrast ? 'high' : 'normal');
    if (primaryColor) {
      root.style.setProperty('--dt-magenta', primaryColor);
    } else {
      root.style.setProperty('--dt-magenta', '#e20074');
    }
  }, [theme, largeText, highContrast, primaryColor]);

  return null;
}

export function DtMark({ size = 28 }: { size?: number }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: 6,
        background: 'var(--dt-magenta)',
        color: '#ffffff',
        fontWeight: 900,
        fontSize: Math.round(size * 0.62),
        letterSpacing: '-0.04em',
        lineHeight: 1,
        flexShrink: 0,
      }}
      aria-label="Deutsche Telekom"
    >
      T
    </span>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  children,
  style,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'live';
  size?: 'sm' | 'md' | 'lg';
}) {
  const pad =
    size === 'sm' ? '6px 12px' : size === 'lg' ? '12px 20px' : '9px 16px';
  const fontSize = size === 'sm' ? '0.82rem' : size === 'lg' ? '1rem' : '0.9rem';

  const variantStyle: React.CSSProperties =
    variant === 'primary'
      ? {
          background: 'var(--dt-magenta)',
          color: '#ffffff',
          border: '1px solid transparent',
        }
      : variant === 'secondary'
      ? {
          background: 'var(--dt-bg-card)',
          color: 'var(--dt-text)',
          border: '1px solid var(--dt-border-strong)',
        }
      : variant === 'danger'
      ? {
          background: 'var(--dt-danger-soft)',
          color: 'var(--dt-danger)',
          border: '1px solid transparent',
        }
      : variant === 'live'
      ? {
          background: 'var(--dt-live-soft)',
          color: 'var(--dt-live)',
          border: '1px solid transparent',
        }
      : {
          background: 'transparent',
          color: 'var(--dt-text-secondary)',
          border: '1px solid transparent',
        };

  return (
    <button
      {...props}
      className={`dt-btn dt-btn-${variant}${props.className ? ` ${props.className}` : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        padding: pad,
        fontSize,
        fontWeight: 600,
        borderRadius: 'var(--dt-radius-sm)',
        cursor: props.disabled ? 'not-allowed' : 'pointer',
        opacity: props.disabled ? 0.55 : 1,
        transition: 'transform 120ms ease, background 120ms ease, opacity 120ms ease',
        fontFamily: 'inherit',
        ...variantStyle,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function Card({
  children,
  highlight = false,
  style,
  onClick,
}: {
  children: React.ReactNode;
  highlight?: boolean;
  style?: React.CSSProperties;
  onClick?: () => void;
}) {
  return (
    <div
      className="dt-card"
      onClick={onClick}
      style={{
        background: 'var(--dt-bg-card)',
        border: highlight
          ? '1px solid var(--dt-magenta-border)'
          : '1px solid var(--dt-border)',
        borderRadius: 'var(--dt-radius-lg)',
        padding: 18,
        boxShadow: highlight ? '0 0 0 1px var(--dt-magenta-border)' : 'none',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'border-color 150ms ease, transform 150ms ease',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'magenta',
}: {
  children: React.ReactNode;
  tone?: 'magenta' | 'live' | 'warn' | 'danger' | 'neutral';
}) {
  const tones: Record<string, React.CSSProperties> = {
    magenta: {
      background: 'var(--dt-magenta-soft)',
      color: 'var(--dt-magenta-light)',
      border: '1px solid transparent',
    },
    live: {
      background: 'var(--dt-live-soft)',
      color: 'var(--dt-live)',
      border: '1px solid transparent',
    },
    warn: {
      background: 'var(--dt-warn-soft)',
      color: 'var(--dt-warn)',
      border: '1px solid transparent',
    },
    danger: {
      background: 'var(--dt-danger-soft)',
      color: 'var(--dt-danger)',
      border: '1px solid transparent',
    },
    neutral: {
      background: 'var(--dt-bg-input)',
      color: 'var(--dt-text-secondary)',
      border: '1px solid var(--dt-border)',
    },
  };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: '0.72rem',
        fontWeight: 600,
        maxWidth: '100%',
        ...tones[tone],
      }}
    >
      {children}
    </span>
  );
}

export function SessionStatusBadge({
  status,
  delayMin,
}: {
  status: SessionStatus;
  delayMin: number;
}) {
  const { t } = useI18n();
  if (status === 'cancelled') {
    return <Badge tone="danger">{t('cancelled')}</Badge>;
  }
  if (status === 'live') {
    return (
      <Badge tone="live">
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: 'var(--dt-live)',
            display: 'inline-block',
          }}
        />
        {t('liveStatus')}
        {delayMin > 0 ? ` (+${delayMin}m)` : ''}
      </Badge>
    );
  }
  if (delayMin > 0) {
    return (
      <Badge tone="warn">
        {t('delayed')} +{delayMin} min
      </Badge>
    );
  }
  if (status === 'done') {
    return <Badge tone="neutral">{t('completed')}</Badge>;
  }
  return <Badge tone="neutral">{t('scheduled')}</Badge>;
}

export function PhaseBadge({ phase }: { phase: EventPhase }) {
  const { t } = useI18n();
  if (phase === 'during') {
    return <Badge tone="live">{t('phaseDuring')}</Badge>;
  }
  if (phase === 'after') {
    return <Badge tone="neutral">{t('phaseAfter')}</Badge>;
  }
  return <Badge tone="magenta">{t('phaseBefore')}</Badge>;
}

export function LanguageSwitcher({
  lang,
  onChange,
  available = ['sk', 'en', 'de'],
}: {
  lang: Language;
  onChange: (l: Language) => void;
  available?: Language[];
}) {
  return (
    <div
      style={{
        display: 'inline-flex',
        background: 'var(--dt-bg-input)',
        border: '1px solid var(--dt-border)',
        borderRadius: 8,
        padding: 2,
        gap: 2,
      }}
    >
      {LANGUAGES.filter((item) => available.includes(item.code)).map((item) => {
        const active = item.code === lang;
        return (
          <button
            key={item.code}
            onClick={() => onChange(item.code)}
            title={item.native}
            style={{
              padding: '4px 9px',
              borderRadius: 6,
              border: 'none',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: active ? 'var(--dt-magenta)' : 'transparent',
              color: active ? '#ffffff' : 'var(--dt-text-secondary)',
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function ThemeSwitcher({
  theme,
  onChange,
}: {
  theme: ThemeMode;
  onChange: (t: ThemeMode) => void;
}) {
  const { t } = useI18n();
  // Both labels sit in the same grid cell and only the current one is visible, so the button
  // is always as wide as the longer label. Fixed height + line-height 1 on the icon stop the
  // ☀ glyph (drawn from a fallback font) from making the button taller. Together this keeps
  // the button, and everything next to or below it, in place when the theme changes.
  const labels: Array<{ mode: ThemeMode; icon: string; text: string }> = [
    { mode: 'light', icon: '◐', text: t('darkTheme') }, // shown in light mode: switch to dark
    { mode: 'dark', icon: '☀', text: t('lightTheme') }, // shown in dark mode: switch to light
  ];
  return (
    <button
      onClick={() => onChange(theme === 'dark' ? 'light' : 'dark')}
      style={{
        display: 'inline-grid',
        alignItems: 'center',
        justifyItems: 'center',
        height: 28,
        boxSizing: 'border-box',
        padding: '0 10px',
        borderRadius: 8,
        border: '1px solid var(--dt-border)',
        background: 'var(--dt-bg-input)',
        color: 'var(--dt-text-secondary)',
        fontFamily: 'inherit',
        fontSize: '0.78rem',
        fontWeight: 600,
        lineHeight: 1,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
      title="Toggle Deutsche Telekom Dark / Light Theme"
    >
      {labels.map((l) => {
        const current = (theme === 'dark') === (l.mode === 'dark');
        return (
          <span
            key={l.mode}
            aria-hidden={!current}
            style={{ gridArea: '1 / 1', display: 'inline-flex', alignItems: 'center', gap: 5, visibility: current ? 'visible' : 'hidden' }}
          >
            <span style={{ display: 'inline-block', width: '1em', height: '1em', lineHeight: 1, textAlign: 'center', overflow: 'visible' }}>{l.icon}</span>
            {l.text}
          </span>
        );
      })}
    </button>
  );
}

export function TimeDisplay({
  startTime,
  endTime,
  originalStartTime,
  originalEndTime,
  delayMin,
}: {
  startTime: string;
  endTime: string;
  originalStartTime?: string;
  originalEndTime?: string;
  delayMin: number;
}) {
  return (
    <span className="dt-tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {delayMin > 0 && originalStartTime ? (
        <span
          style={{
            textDecoration: 'line-through',
            color: 'var(--dt-text-muted)',
            fontSize: '0.85em',
          }}
        >
          {originalStartTime}–{originalEndTime}
        </span>
      ) : null}
      <strong
        style={{
          color: delayMin > 0 ? 'var(--dt-warn)' : 'var(--dt-text)',
          fontWeight: 700,
        }}
      >
        {startTime}–{endTime}
      </strong>
    </span>
  );
}
