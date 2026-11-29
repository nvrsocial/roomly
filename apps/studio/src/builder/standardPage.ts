// The Roomly standard Home page as plain HTML + CSS, built from the event's data.
// It looks like the participant app's Home today (packages/blocks), so a new event starts from
// the usual design and the AI edits that. Colors are literal values (not var(--dt-*)), so the page
// looks the same in the editor canvas, in the AI's screenshots and on the participant's phone.
//
// Live parts are marked with data-roomly-* attributes; the participant app fills or wires them
// (apps/participant/src/CustomHomePage.tsx):
//   data-roomly-name="Hero"              the section's name in Site Builder → Page layers
//   data-roomly-slot="agenda"            the app's live screen for that tab is rendered inside
//     (agenda, materials, meals, ask, settings); its look follows the --dt-* variables set on it
//   data-roomly-phases="before during"   section shown only in these event phases
//   data-roomly-live="phase"             text replaced by the current phase ("Live Now"…)
//   data-roomly-live="announcements"     list rebuilt from the latest announcements; its first
//     [data-roomly-item] is the template, with [data-roomly-field="author"|"message"] inside
//   data-roomly-tab="ask"                tap opens that app tab (home, agenda, materials, meals, ask, settings)
//   data-roomly-form="feedback"          form sent as event feedback (inputs "rating" and "comment")

import type { EventSnapshot, SiteBlock, SiteTab } from '@eventscape/types';
import { pickLocalized, translate } from '@eventscape/i18n';
import { AGENDA_TAB_BLOCK_KINDS, REMOVED_BLOCK_KINDS } from '@eventscape/blocks';

const LANG = 'en' as const;
const t = (key: Parameters<typeof translate>[1]) => translate(LANG, key);
const loc = (v: Parameters<typeof pickLocalized>[0]) => pickLocalized(v, LANG);

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function phaseLabel(phase: EventSnapshot['event']['phase']): string {
  return phase === 'during' ? t('phaseDuring') : phase === 'after' ? t('phaseAfter') : t('phaseBefore');
}

function blockText(block: SiteBlock): Record<string, unknown> {
  const own = block.content?.[LANG];
  return own && Object.keys(own).length > 0 ? own : block.content?.en || {};
}

const heading = (title: string, number?: string) =>
  `<h3 class="rp-h">${number ? `<span class="rp-h-num">${esc(number)}</span>` : ''}${esc(title)}</h3>`;

/** Names shown in Site Builder → Page layers (managers see these, not HTML tags). */
const SECTION_NAMES: Partial<Record<SiteBlock['kind'], string>> = {
  hero: 'Hero',
  announcements: 'Announcements',
  feedback: 'Feedback',
  ai_chat: 'Ask AI',
};

function section(block: SiteBlock, inner: string, extraClass = 'rp-card'): string {
  const phases = block.visibleIn.length ? block.visibleIn.join(' ') : 'before during after';
  const name = SECTION_NAMES[block.kind] || loc(block.title) || block.kind;
  return `<section class="${extraClass}" data-roomly-name="${esc(name)}" data-roomly-phases="${phases}">${inner}</section>`;
}

function renderBlock(block: SiteBlock, snap: EventSnapshot): string {
  const c = blockText(block);
  const title = loc(block.title);

  switch (block.kind) {
    case 'hero': {
      const badge = String(c.badge || 'DEUTSCHE TELEKOM · ROOMLY');
      const highlight = String(c.highlight || `${snap.event.expectedAttendees} attendees · ${snap.venue.city}`);
      const subtitle = loc(snap.event.subtitle);
      const cover = snap.event.theme?.coverImageUrl
        ? ` style="background:linear-gradient(135deg,rgba(10,10,16,.82),rgba(74,0,40,.72)),url('${esc(snap.event.theme.coverImageUrl)}') center/cover"`
        : '';
      return section(
        block,
        `<div class="rp-hero-top"><span class="rp-hero-badge">${esc(badge)}</span><span class="rp-chip" data-roomly-live="phase">${esc(phaseLabel(snap.event.phase))}</span></div>
<details class="rp-hero-details"><summary class="rp-hero-row"><h1 class="rp-hero-title">${esc(loc(snap.event.title))}</h1><span class="rp-hero-toggle">${esc(t('eventDetails'))} ▾</span></summary>
${subtitle ? `<p class="rp-hero-sub">${esc(subtitle)}</p>` : ''}<div class="rp-tags"><span class="rp-tag">📅 ${esc(snap.event.date)} · ${esc(snap.event.startTime)}–${esc(snap.event.endTime)}</span><span class="rp-tag">📍 ${esc(snap.venue.name)}</span><span class="rp-tag">${esc(highlight)}</span></div></details>`,
        'rp-hero',
      ).replace('<section class="rp-hero"', `<section class="rp-hero"${cover}`);
    }

    case 'announcements': {
      const latest = snap.announcements[0];
      const author = latest?.author || 'Organizers';
      const message = latest ? loc(latest.message) : 'Announcements from Live Control appear here.';
      return section(
        block,
        `<div class="rp-ann" data-roomly-item><div class="rp-ann-meta">● ${esc(t('liveBanner'))} · <span data-roomly-field="author">${esc(author)}</span></div><div class="rp-ann-text" data-roomly-field="message">${esc(message)}</div></div>`,
        'rp-anns',
      ).replace('<section class="rp-anns"', '<section class="rp-anns" data-roomly-live="announcements"');
    }

    case 'rooms_directions':
      return section(
        block,
        `${heading(title, '03')}<div class="rp-list">${snap.venue.rooms
          .map(
            (r) =>
              `<div class="rp-item"><div class="rp-item-title">${esc(r.name)}</div><div class="rp-item-meta">${esc(r.building)} · ${esc(r.floor)}${r.capacity ? ` · ${esc(r.capacity)} seats` : ''}</div><div class="rp-item-text">${esc(loc(r.directions))}</div></div>`,
          )
          .join('')}</div>`,
      );

    case 'practical_info':
      return section(
        block,
        `${heading(title)}<div class="rp-facts"><div><strong>Wi-Fi:</strong> ${esc(c.wifi || snap.venue.wifiSsid || 'DT-Guest')}</div><div><strong>Parking:</strong> ${esc(c.parking || loc(snap.venue.parkingNote))}</div>${
          c.checkIn ? `<div><strong>Check-in:</strong> ${esc(c.checkIn)}</div>` : ''
        }</div>`,
      );

    case 'speakers': {
      const items = Array.isArray(c.items) ? (c.items as Array<{ name?: string; role?: string; bio?: string }>) : [];
      const people = snap.speakers.length
        ? snap.speakers.map((s) => ({ initials: s.avatarInitials, name: s.name, role: s.role, bio: loc(s.bio) }))
        : items.map((s) => ({ initials: (s.name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2), name: s.name, role: s.role, bio: s.bio }));
      if (!people.length && !c.body) return '';
      return section(
        block,
        `${heading(title)}${
          people.length
            ? `<div class="rp-list">${people
                .map(
                  (p) =>
                    `<div class="rp-item rp-person"><div class="rp-avatar">${esc(p.initials)}</div><div><div class="rp-person-name">${esc(p.name)}</div><div class="rp-person-role">${esc(p.role)}</div>${p.bio ? `<div class="rp-item-text">${esc(p.bio)}</div>` : ''}</div></div>`,
                )
                .join('')}</div>`
            : `<p class="rp-text">${esc(c.body)}</p>`
        }`,
      );
    }

    case 'faq': {
      const items = (c.items as Array<{ q: string; a: string }>) || [];
      return section(
        block,
        `${heading(title)}<div class="rp-faq">${items
          .map((it) => `<div class="rp-faq-item"><div class="rp-faq-q">${esc(it.q)}</div><div class="rp-faq-a">${esc(it.a)}</div></div>`)
          .join('')}</div>`,
      );
    }

    case 'contacts':
      return section(block, `${heading(title)}<p class="rp-text">${esc(c.desk || 'events@telekom.sk')}</p>`);

    case 'teams_judging':
      return section(
        block,
        `${heading(`🏆 ${title}`)}<div class="rp-stats">${[
          ['35%', 'Functionality'],
          ['25%', 'User Experience'],
          ['20%', 'Reusability'],
          ['20%', 'Innovation'],
        ]
          .map(([pct, label]) => `<div class="rp-stat"><b>${pct}</b><span>${label}</span></div>`)
          .join('')}</div>`,
      );

    case 'ai_chat':
      return section(
        block,
        `<div class="rp-row"><div><div class="rp-strong">${esc(title)}</div><p class="rp-text">${esc(t('askGreeting'))}</p></div><a class="rp-btn" href="#ask" data-roomly-tab="ask">${esc(t('navAsk'))} →</a></div>`,
        'rp-card rp-card-accent',
      );

    case 'feedback':
      return section(
        block,
        `<form class="rp-feedback" data-roomly-form="feedback">${heading(t('feedbackTitle'))}<div class="rp-stars">${[1, 2, 3, 4, 5]
          .map((n) => `<label class="rp-star"><input type="radio" name="rating" value="${n}"${n === 5 ? ' checked' : ''}><span>★ ${n}</span></label>`)
          .join('')}</div><div class="rp-fb-row"><input class="rp-input" name="comment" placeholder="Quick comment..."><button class="rp-btn" type="submit">${esc(t('submitFeedback'))}</button></div></form>`,
      );

    case 'materials':
      return section(
        block,
        `<div class="rp-row">${heading(`◫ ${title}`)}<a class="rp-link" href="#materials" data-roomly-tab="materials">${esc(t('navMaterials'))} →</a></div>${
          snap.materials.length
            ? `<div class="rp-list">${snap.materials
                .slice(0, 4)
                .map((m) => `<div class="rp-item rp-row"><span>${esc(loc(m.title))}</span><span class="rp-chip-soft">${m.locked ? '🔒 Locked' : 'Ready'}</span></div>`)
                .join('')}</div>`
            : '<p class="rp-text">Presentations &amp; event photos will unlock here.</p>'
        }`,
      );

    case 'sponsors': {
      const items = (c.items as Array<{ name: string; tier?: string }>) || [
        { name: 'Deutsche Telekom IT Solutions', tier: 'Host' },
        { name: 'T-Systems', tier: 'Technology Partner' },
      ];
      return section(
        block,
        `${heading(title)}<div class="rp-stats">${items
          .map((s) => `<div class="rp-stat"><b class="rp-sponsor">${esc(s.name)}</b>${s.tier ? `<span>${esc(s.tier)}</span>` : ''}</div>`)
          .join('')}</div>`,
      );
    }

    default:
      return section(block, `${heading(title)}<p class="rp-text">${esc(c.body || c.text || '')}</p>`);
  }
}

/** Blocks of the Home page, in order. All phases are included; the app hides the ones not for now. */
function homeBlocks(snap: EventSnapshot): SiteBlock[] {
  return [...snap.blocks]
    .filter((b) => b.enabled && !REMOVED_BLOCK_KINDS.has(b.kind) && !AGENDA_TAB_BLOCK_KINDS.has(b.kind))
    .sort((a, b) => a.position - b.position);
}

export const STANDARD_FONTS = ['https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap'];

export const STANDARD_CSS = `
.rp-page{font-family:Figtree,'Segoe UI',system-ui,-apple-system,sans-serif;color:#191919;background:#f4f4f4;font-size:15px;line-height:1.45;max-width:980px;margin:0 auto;padding:18px 16px 28px;display:flex;flex-direction:column;gap:16px;min-height:100%;}
.rp-hero{background:#e20074;color:#ffffff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px -12px rgba(0,0,0,.16);overflow:hidden;}
.rp-hero-top{display:flex;align-items:center;gap:8px;margin-bottom:6px;min-width:0;}
.rp-hero-badge{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.64rem;font-weight:800;letter-spacing:.07em;}
.rp-chip{flex:none;display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.2);font-size:.72rem;font-weight:700;}
.rp-hero-details summary{list-style:none;cursor:pointer;}
.rp-hero-details summary::-webkit-details-marker{display:none;}
.rp-hero-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.rp-hero-title{margin:0;font-size:1.35rem;font-weight:800;line-height:1.15;letter-spacing:-.02em;min-width:0;}
.rp-hero-toggle{flex:none;padding:4px 10px;border-radius:999px;border:1px solid currentColor;font-size:.72rem;font-weight:700;opacity:.9;}
.rp-hero-sub{margin:10px 0 10px;font-size:.88rem;opacity:.9;}
.rp-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;}
.rp-tag{padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.16);font-size:.76rem;font-weight:600;}
.rp-anns{display:flex;flex-direction:column;gap:8px;}
.rp-ann{background:#fce6f2;border:1px solid #f3b3d4;border-radius:12px;padding:11px 14px;}
.rp-ann-meta{font-size:.72rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#c00063;margin-bottom:3px;}
.rp-ann-text{font-size:.92rem;font-weight:500;}
.rp-card{background:#ffffff;border:1px solid #e3e3e3;border-radius:14px;padding:18px;}
.rp-card-accent{border-color:#f3b3d4;}
.rp-h{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:1rem;font-weight:700;}
.rp-h-num{color:#e20074;font-weight:800;font-size:.82rem;letter-spacing:.04em;}
.rp-list{display:grid;gap:10px;}
.rp-item{background:#f7f7f7;border:1px solid #e3e3e3;border-radius:8px;padding:10px;}
.rp-item-title{font-weight:700;font-size:.9rem;color:#c00063;}
.rp-item-meta{font-size:.76rem;color:#6b6b6b;margin-bottom:4px;}
.rp-item-text{font-size:.82rem;color:#4b4b4b;}
.rp-facts{display:grid;gap:8px;font-size:.88rem;color:#4b4b4b;}
.rp-facts strong{color:#191919;}
.rp-person{display:flex;gap:10px;align-items:flex-start;}
.rp-avatar{width:38px;height:38px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:#fce6f2;border:1px solid #f3b3d4;color:#c00063;font-weight:800;font-size:.82rem;}
.rp-person-name{font-weight:700;font-size:.88rem;}
.rp-person-role{font-size:.76rem;color:#c00063;}
.rp-faq{display:grid;gap:10px;}
.rp-faq-item{border-bottom:1px solid #e3e3e3;padding-bottom:8px;}
.rp-faq-item:last-child{border-bottom:none;}
.rp-faq-q{font-weight:700;font-size:.88rem;margin-bottom:3px;}
.rp-faq-a{font-size:.84rem;color:#4b4b4b;}
.rp-text{margin:0;font-size:.86rem;color:#4b4b4b;}
.rp-strong{font-weight:700;font-size:.95rem;}
.rp-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.rp-row .rp-h{margin:0;}
.rp-btn{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 14px;border-radius:10px;border:none;background:#e20074;color:#ffffff;font:inherit;font-size:.85rem;font-weight:700;text-decoration:none;cursor:pointer;}
.rp-link{color:#c00063;font-size:.85rem;font-weight:700;text-decoration:none;}
.rp-chip-soft{flex:none;padding:2px 8px;border-radius:999px;background:#e3f4ea;color:#0a7a4a;font-size:.72rem;font-weight:700;}
.rp-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.rp-stat{background:#f7f7f7;border:1px solid #e3e3e3;border-radius:8px;padding:10px;text-align:center;display:flex;flex-direction:column;gap:2px;font-size:.76rem;font-weight:600;}
.rp-stat b{color:#e20074;font-weight:900;font-size:1.15rem;}
.rp-stat b.rp-sponsor{color:#191919;font-size:.86rem;font-weight:800;}
.rp-feedback{display:flex;flex-direction:column;gap:10px;margin:0;}
.rp-feedback .rp-h{margin:0;}
.rp-stars{display:flex;gap:6px;flex-wrap:wrap;}
.rp-star input{position:absolute;opacity:0;pointer-events:none;}
.rp-star span{display:inline-block;padding:6px 10px;border-radius:8px;border:1px solid #e3e3e3;background:#f7f7f7;color:#4b4b4b;font-weight:700;font-size:.85rem;cursor:pointer;}
.rp-star input:checked + span{border-color:#e20074;background:#fce6f2;color:#c00063;}
.rp-fb-row{display:flex;gap:8px;}
.rp-input{flex:1;min-width:0;padding:8px 10px;border-radius:8px;border:1px solid #e3e3e3;background:#f7f7f7;color:#191919;font:inherit;font-size:.88rem;}
.rp-page-ask{background:#ffffff;padding-top:14px;padding-bottom:0;flex:1;}
.rp-page-ask>[data-roomly-slot="ask"]{flex:1;display:flex;flex-direction:column;}
.rp-slot{display:block;min-width:0;}
`.trim();

/** The live app screen of each tab (data-roomly-slot) and its name in Page layers. */
export const SLOT_NAMES: Record<Exclude<SiteTab, 'home'>, string> = {
  agenda: 'Agenda list',
  materials: 'Materials list',
  meals: 'Coupons pass',
  ask: 'Assistant chat',
  settings: 'Settings',
};

export const slotHtml = (slot: keyof typeof SLOT_NAMES) =>
  `<div class="rp-slot" data-roomly-slot="${slot}" data-roomly-name="${SLOT_NAMES[slot]}"></div>`;

/**
 * The standard page of a tab. Home: today's Home blocks (English texts; live parts filled by the app).
 * Other tabs: just the tab's live app screen, so they look exactly like the app until someone edits them.
 */
export function buildStandardPage(snap: EventSnapshot, tab: SiteTab = 'home'): { html: string; css: string; fonts: string[] } {
  if (tab !== 'home') {
    const pageClass = tab === 'ask' ? 'rp-page rp-page-ask' : 'rp-page';
    return { html: `<div class="${pageClass}">\n${slotHtml(tab)}\n</div>`, css: STANDARD_CSS, fonts: STANDARD_FONTS };
  }
  const body = homeBlocks(snap)
    .map((b) => renderBlock(b, snap))
    .filter(Boolean)
    .join('\n');
  return { html: `<div class="rp-page">\n${body}\n</div>`, css: STANDARD_CSS, fonts: STANDARD_FONTS };
}
