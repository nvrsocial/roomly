import type { Editor } from 'grapesjs';

// Ready-made sections in the style of a hackathon landing page. Users drag them in
// and change texts, photos and backgrounds (Style Manager → Background).

const CATEGORY = 'Roomly';
const ACCENT = '#e20074';

const hero = `
<section style="position:relative;min-height:88vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:96px 24px;color:#fff;
background-image:linear-gradient(rgba(10,10,20,.65),rgba(10,10,20,.65)),url('https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1600');background-size:cover;background-position:center;">
  <div style="max-width:880px">
    <p style="letter-spacing:.2em;text-transform:uppercase;font-size:14px;margin:0 0 16px;opacity:.85">April 12–13, 2026 · Košice</p>
    <h1 style="font-size:clamp(40px,7vw,80px);line-height:1.05;margin:0 0 24px;font-weight:800">Hackathon 2026</h1>
    <p style="font-size:20px;line-height:1.5;margin:0 0 40px;opacity:.9">48 hours, teams of up to 5 people and real challenges from our partners.</p>
    <a href="#register" style="display:inline-block;padding:16px 36px;border-radius:999px;background:${ACCENT};color:#fff;font-weight:700;text-decoration:none">Register now</a>
  </div>
</section>`;

const about = `
<section style="padding:96px 24px;background:#fff;color:#111">
  <div style="max-width:1100px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:48px;align-items:center">
    <div>
      <h2 style="font-size:40px;margin:0 0 20px">About the event</h2>
      <p style="font-size:18px;line-height:1.7;color:#444;margin:0">Tell people who the event is for, what challenges they will tackle and what they get: prizes, mentoring, networking.</p>
    </div>
    <img src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=900" alt="Team at work" style="width:100%;border-radius:20px;object-fit:cover;aspect-ratio:4/3"/>
  </div>
</section>`;

const scheduleRow = (time: string, title: string) => `
    <div style="display:flex;gap:24px;padding:20px 0;border-bottom:1px solid rgba(255,255,255,.12)">
      <strong style="min-width:90px;color:${ACCENT}">${time}</strong><span>${title}</span>
    </div>`;

const schedule = `
<section style="padding:96px 24px;background:#111827;color:#f3f4f6">
  <div style="max-width:800px;margin:0 auto">
    <h2 style="font-size:40px;margin:0 0 32px;text-align:center">Schedule</h2>
    ${scheduleRow('09:00', 'Registration and coffee')}
    ${scheduleRow('10:00', 'Opening, challenge presentations')}
    ${scheduleRow('11:00', 'Hacking starts')}
    ${scheduleRow('18:00', 'Mentoring sessions')}
    ${scheduleRow('11:00', 'Day 2 — team pitches and awards')}
  </div>
</section>`;

const logo = (n: number) =>
  `<img src="https://placehold.co/200x80/f3f4f6/6b7280?text=Partner+${n}" alt="Partner ${n}" style="width:100%;max-width:200px;margin:0 auto;display:block"/>`;

const partners = `
<section style="padding:80px 24px;background:#f9fafb">
  <div style="max-width:1100px;margin:0 auto;text-align:center">
    <h2 style="font-size:32px;margin:0 0 40px;color:#111">Partners</h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:32px;align-items:center">
      ${[1, 2, 3, 4].map(logo).join('')}
    </div>
  </div>
</section>`;

const footer = `
<footer style="padding:48px 24px;background:#0b0b12;color:#9ca3af;text-align:center;font-size:14px">
  <p style="margin:0 0 8px;color:#fff;font-weight:700">Hackathon 2026</p>
  <p style="margin:0">Contact: <a href="mailto:info@example.com" style="color:${ACCENT}">info@example.com</a></p>
</footer>`;

const icon = (label: string) =>
  `<div style="font-size:11px;font-weight:600;padding:6px 0;text-align:center">${label}</div>`;

export function addRoomlyBlocks(editor: Editor) {
  const bm = editor.BlockManager;
  const blocks: Array<[string, string, string]> = [
    ['roomly-hero', 'Hero', hero],
    ['roomly-about', 'About', about],
    ['roomly-schedule', 'Schedule', schedule],
    ['roomly-partners', 'Partners', partners],
    ['roomly-footer', 'Footer', footer],
  ];
  for (const [id, label, content] of blocks) {
    bm.add(id, { label: icon(label), category: CATEGORY, content: content.trim() });
  }
}

export const STARTER_PAGE = hero + about + footer;
