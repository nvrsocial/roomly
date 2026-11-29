import React from 'react';
import type { EventTheme } from '@eventscape/types';

/**
 * Per-event design: the Site Builder's AI (and the organizer) can restyle ONE event's participant
 * site without touching the live blocks. Three parts, all stored in `event.theme`:
 *   designTokens — overrides of our CSS variables (colours, radius, font), set on the scope element;
 *   designFont   — a Google Fonts family to load;
 *   customCss    — free CSS, rewritten so every selector only matches inside `.ev-site`.
 * The same <EventDesignScope> wraps the real participant site and the Studio preview, so the
 * preview is exactly what participants get.
 */

/** Tokens the AI may change. Anything else is dropped (keeps it from breaking layout vars). */
export const DESIGN_TOKENS = [
  '--dt-magenta', // accent: main buttons, active tab, live
  '--dt-magenta-hover',
  '--dt-magenta-light', // accent used as text
  '--dt-magenta-soft', // accent tint backgrounds (chips, announcements)
  '--dt-magenta-border',
  '--dt-hero-bg', // event header block background
  '--dt-bg', // page background
  '--dt-bg-elevated', // header, tab bar
  '--dt-bg-card', // cards
  '--dt-bg-input', // inner boxes, inputs
  '--dt-border',
  '--dt-border-strong',
  '--dt-text',
  '--dt-text-secondary',
  '--dt-text-muted',
  '--dt-radius-sm',
  '--dt-radius-md',
  '--dt-radius-lg',
  '--dt-font-sans',
  '--dt-shadow',
] as const;

const TOKEN_SET = new Set<string>(DESIGN_TOKENS);
// Values must look like plain CSS values: no braces/semicolons that could escape the declaration.
const SAFE_VALUE = /^[^{};<>]{1,200}$/;

export function cleanDesignTokens(tokens: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(tokens || {})) {
    if (TOKEN_SET.has(k) && typeof v === 'string' && SAFE_VALUE.test(v.trim())) out[k] = v.trim();
  }
  return out;
}

/**
 * Prefix every selector with `scope` so event CSS cannot restyle Studio or other events.
 * Handles nested @media / @supports / @container; leaves @keyframes and @font-face alone.
 * `:root`, `html` and `body` are mapped to the scope itself.
 */
export function scopeCss(css: string, scope = '.ev-site'): string {
  const src = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/<\/?style[^>]*>/gi, '');
  let i = 0;

  const prefixSelector = (sel: string) =>
    sel
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        if (s.startsWith(scope)) return s;
        const rest = s.replace(/^(:root|html|body)\b/, '').trim();
        if (rest !== s) return rest ? `${scope} ${rest}` : scope;
        return `${scope} ${s}`;
      })
      .join(', ');

  // Reads rules until the matching `}` (or end) and returns them rewritten.
  const readBlock = (): string => {
    let out = '';
    while (i < src.length) {
      const close = src.indexOf('}', i);
      const open = src.indexOf('{', i);
      if (close !== -1 && (open === -1 || close < open)) {
        i = close + 1; // end of the enclosing at-rule
        return out;
      }
      if (open === -1) break;
      const head = src.slice(i, open).trim();
      i = open + 1;
      if (/^@(media|supports|container|layer)\b/i.test(head)) {
        out += `${head}{${readBlock()}}`;
      } else if (/^@(keyframes|-webkit-keyframes|font-face|property)\b/i.test(head)) {
        const start = i;
        let depth = 1;
        while (i < src.length && depth > 0) {
          if (src[i] === '{') depth += 1;
          else if (src[i] === '}') depth -= 1;
          i += 1;
        }
        out += `${head}{${src.slice(start, i - 1)}}`;
      } else if (head.startsWith('@')) {
        const end = src.indexOf('}', i);
        i = end === -1 ? src.length : end + 1; // unknown at-rule (e.g. @import): drop it
      } else {
        const end = src.indexOf('}', i);
        const body = src.slice(i, end === -1 ? src.length : end);
        i = end === -1 ? src.length : end + 1;
        if (head) out += `${prefixSelector(head)}{${body}}`;
      }
    }
    return out;
  };

  return readBlock();
}

const fontHref = (family: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family.trim()).replace(/%20/g, '+')}:wght@400;500;600;700;800&display=swap`;

/** Wraps a participant site (real or preview) and applies one event's design to it only. */
export function EventDesignScope({
  theme,
  children,
  className = '',
  style,
}: {
  theme?: Partial<EventTheme>;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const tokens = cleanDesignTokens(theme?.designTokens);
  const font = theme?.designFont && /^[A-Za-z0-9 ]{2,40}$/.test(theme.designFont) ? theme.designFont : '';
  // A loaded font is used even if the AI forgot to point --dt-font-sans at it.
  if (font && !tokens['--dt-font-sans']) tokens['--dt-font-sans'] = `'${font}', system-ui, sans-serif`;
  const css = theme?.customCss ? scopeCss(theme.customCss) : '';
  return (
    <div
      className={`ev-site ${className}`.trim()}
      style={{ ...(tokens as React.CSSProperties), ...style }}
      data-event-design={css || Object.keys(tokens).length || font ? 'custom' : 'default'}
    >
      {font ? <link rel="stylesheet" href={fontHref(font)} /> : null}
      {css ? <style>{css}</style> : null}
      {children}
    </div>
  );
}
