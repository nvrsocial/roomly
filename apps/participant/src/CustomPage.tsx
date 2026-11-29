// A tab page made in Studio → Site Builder (plain HTML + CSS from the visual editor).
// The page CSS is scoped to this page (every selector is prefixed), so it cannot touch the app's
// header, tab bar or dialogs. Live parts are marked with data-roomly-* attributes
// (see apps/studio/src/builder/standardPage.ts):
//   data-roomly-slot="agenda" | "materials" | "meals" | "ask" | "settings"
//                                     the real app screen is rendered inside (React portal), so it
//                                     stays live; the page may restyle it with --dt-* variables
//   data-roomly-phases, data-roomly-live="phase" | "announcements", data-roomly-tab, data-roomly-form="feedback"
// The page HTML is only re-rendered when it changes; live data is filled in on every update.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EventSnapshot, FeedbackSubmission, SitePage } from '@eventscape/types';
import { useI18n } from '@eventscape/i18n';

const TABS = ['home', 'agenda', 'materials', 'meals', 'ask', 'settings'] as const;
type TabId = (typeof TABS)[number];
export type SlotContent = Partial<Record<string, React.ReactNode>>;

const SCOPE = '.roomly-page';

/** Prefixes every selector with the page scope; body/html/:root mean the page itself. */
export function scopeCss(css: string, scope = SCOPE): string {
  const source = css.replace(/@import[^;]*;/gi, '').replace(/@charset[^;]*;/gi, '');
  let out = '';
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf('{', i);
    if (open < 0) break;
    let depth = 1;
    let j = open + 1;
    while (j < source.length && depth > 0) {
      if (source[j] === '{') depth++;
      else if (source[j] === '}') depth--;
      j++;
    }
    const head = source.slice(i, open).trim();
    const body = source.slice(open + 1, j - 1);
    if (/^@(media|supports|container|layer)\b/i.test(head)) out += `${head}{${scopeCss(body, scope)}}`;
    else if (head.startsWith('@')) out += `${head}{${body}}`; // @keyframes, @font-face: as they are
    else if (head) {
      const selectors = head
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (/^(html|body|:root)\b/i.test(s) ? s.replace(/^(html|body|:root)\s*/i, `${scope} `).trim() : `${scope} ${s}`));
      out += `${selectors.join(',')}{${body}}`;
    }
    i = j;
  }
  return out;
}

export function CustomPage({
  snapshot,
  page,
  slots,
  onOpenTab,
  onSubmitFeedback,
  style,
}: {
  snapshot: EventSnapshot;
  page: SitePage;
  /** live app screens by slot name, e.g. { agenda: <AgendaView …/> } */
  slots: SlotContent;
  onOpenTab: (tab: TabId) => void;
  onSubmitFeedback: (rating: FeedbackSubmission['rating'], comment: string) => void;
  style?: React.CSSProperties;
}) {
  const { t, loc, lang } = useI18n();
  const hostRef = useRef<HTMLDivElement>(null);
  const [slotEls, setSlotEls] = useState<Array<{ name: string; el: HTMLElement }>>([]);
  // first [data-roomly-item] of each announcements slot, kept as the template for new items
  const templates = useRef(new WeakMap<Element, Element>());
  const handlers = useRef({ onOpenTab, onSubmitFeedback, thanks: t('feedbackThanks') });
  handlers.current = { onOpenTab, onSubmitFeedback, thanks: t('feedbackThanks') };

  // 1) the page itself, only when it changes; then find the places for the live screens
  useLayoutEffect(() => {
    const host = hostRef.current!;
    host.innerHTML = `<style>${scopeCss(page.css)}</style>${page.html}`;
    templates.current = new WeakMap();
    setSlotEls(
      [...host.querySelectorAll<HTMLElement>('[data-roomly-slot]')].map((el) => {
        el.replaceChildren(); // the editor's preview content, if any, is not part of the page
        return { name: el.dataset.roomlySlot ?? '', el };
      }),
    );
    for (const href of page.fonts ?? []) {
      if (document.head.querySelector(`link[href="${CSS.escape(href)}"]`)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.appendChild(link);
    }
  }, [page.html, page.css, page.fonts]);

  // 2) live data: phase, sections for this phase, announcements
  useEffect(() => {
    const r = hostRef.current!;
    const phase = snapshot.event.phase;
    const phaseText = phase === 'during' ? t('phaseDuring') : phase === 'after' ? t('phaseAfter') : t('phaseBefore');
    r.querySelectorAll<HTMLElement>('[data-roomly-live="phase"]').forEach((el) => (el.textContent = phaseText));

    const announcements = snapshot.announcements.slice(0, 3);
    r.querySelectorAll<HTMLElement>('[data-roomly-live="announcements"]').forEach((slot) => {
      let template = templates.current.get(slot);
      if (!template) {
        const first = slot.querySelector('[data-roomly-item]');
        if (!first) return;
        template = first.cloneNode(true) as Element;
        templates.current.set(slot, template);
      }
      slot.querySelectorAll('[data-roomly-item]').forEach((el) => el.remove());
      for (const ann of announcements) {
        const item = template.cloneNode(true) as Element;
        const author = item.querySelector('[data-roomly-field="author"]');
        const message = item.querySelector('[data-roomly-field="message"]');
        if (author) author.textContent = ann.author;
        if (message) message.textContent = loc(ann.message);
        slot.appendChild(item);
      }
    });

    r.querySelectorAll<HTMLElement>('[data-roomly-phases]').forEach((el) => {
      const phases = (el.dataset.roomlyPhases ?? '').split(/\s+/).filter(Boolean);
      const phaseOk = phases.length === 0 || phases.includes(phase);
      const emptySlot = el.matches('[data-roomly-live="announcements"]') && announcements.length === 0;
      el.style.display = phaseOk && !emptySlot ? '' : 'none';
    });
  }, [page.html, page.css, snapshot, lang]);

  // 3) taps on tab links and the feedback form (live screens handle their own clicks)
  useEffect(() => {
    const r = hostRef.current!;
    const onClick = (e: Event) => {
      const target = e.target as Element;
      if (target.closest?.('[data-roomly-slot]')) return;
      const link = target.closest?.('[data-roomly-tab]');
      if (link) {
        e.preventDefault();
        const tab = link.getAttribute('data-roomly-tab') as TabId;
        if (TABS.includes(tab)) handlers.current.onOpenTab(tab);
        return;
      }
      const anchor = target.closest?.('a[href]');
      if (anchor && anchor.getAttribute('href')?.startsWith('#')) e.preventDefault(); // no jumps to # in the app
    };
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (form.getAttribute('data-roomly-form') !== 'feedback') return;
      e.preventDefault();
      const data = new FormData(form);
      const rating = Math.min(5, Math.max(1, Number(data.get('rating')) || 5)) as FeedbackSubmission['rating'];
      handlers.current.onSubmitFeedback(rating, String(data.get('comment') ?? ''));
      const thanks = document.createElement('p');
      thanks.className = 'rp-text';
      thanks.textContent = `✓ ${handlers.current.thanks}`;
      form.replaceChildren(thanks);
    };
    r.addEventListener('click', onClick);
    r.addEventListener('submit', onSubmit);
    return () => {
      r.removeEventListener('click', onClick);
      r.removeEventListener('submit', onSubmit);
    };
  }, []);

  return (
    <>
      {/* the page brings its own padding: the default margin cancels the app's <main> padding */}
      <div ref={hostRef} className="roomly-page" style={{ margin: '-18px -16px', ...style }} />
      {slotEls.map(({ name, el }, i) => (slots[name] ? createPortal(slots[name], el, `${name}-${i}`) : null))}
    </>
  );
}
