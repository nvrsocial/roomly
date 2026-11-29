// "Build site" pipeline: several focused stages instead of one long generation.
//
//   1. research  (deepseek, effort high, web_search/read_url tools)  -> Brief JSON
//   2. plan      (deepseek, effort max)                              -> Plan JSON (design tokens + sections + copy)
//   3. sections  (deepseek, effort high, in parallel; hero best-of-2 picked by glm) -> HTML+CSS per section
//   4. photos    (Openverse/Wikimedia, glm checks each candidate)
//   5. review    (screenshots desktop+mobile -> glm critic -> deepseek fixes), up to 2 rounds
//
// Each stage's output is plain JSON/strings, so stages can be re-run independently.

import { chatJson, chat, parseJson, runAgent, screenshotPage, MODELS, WEB_TOOLS, type Message } from './llm';
import { resolvePhotos } from './photos';
import { photoMatches } from './ai';

// ---------- schemas passed between stages ----------

export interface Brief {
  subject: string;
  kind: string; // event, conference, business, product...
  isRealEntity: boolean; // found an official presence on the web
  officialUrl?: string;
  facts: Array<{ fact: string; source?: string }>;
  audience: string;
  tone: string;
  location?: string;
  dates?: string;
  typicalSections: string[];
  references: Array<{ url: string; note: string }>;
}

export interface Tokens {
  colors: { bg: string; surface: string; text: string; muted: string; primary: string; onPrimary: string; accent: string };
  fonts: { heading: string; body: string };
  radius: string;
  maxWidth: string;
  sectionPadding: string;
}

export interface SectionPlan {
  id: string; // short kebab id, e.g. "hero"
  type: string; // hero, about, highlights, schedule, speakers, stats, gallery, partners, faq, cta, location, footer
  goal: string;
  layout: string; // short layout idea
  copy: Record<string, unknown>; // exact texts for this section
  images: string[]; // photo search queries, English
}

export interface Plan {
  title: string;
  tokens: Tokens;
  sections: SectionPlan[];
  reference?: string; // glm description of a screenshot the user attached (not produced by the model)
}

const referenceBlock = (r?: string) =>
  r
    ? `\n\nVisual reference: the user attached screenshot(s) (described by a vision model, numbered). Match their layout, mood,
colors and typography closely unless the request says otherwise:\n${r}`
    : '';

export interface SectionCode {
  id: string;
  html: string;
  css: string;
}

export interface Issue {
  section: string;
  severity: 'high' | 'medium' | 'low';
  problem: string;
  fix: string;
}

export type Stage = (text: string) => void;

// ---------- shared rules ----------

const BANS = `Banned (never do this):
- purple/violet gradients, neon glows, glassmorphism everywhere, random blobs, emoji as icons
- cliché copy: "unlock your potential", "take it to the next level", "revolutionize", "seamless", "cutting-edge", "elevate", "journey"
- invented testimonials, invented numbers/statistics, invented partner or speaker names, fake logos
- lorem ipsum, placeholder text like "Your title here"
If a fact is not in the brief, do not state it; write neutral, concrete copy instead.`;

const FONT_CHOICES = ['Inter', 'Manrope', 'DM Sans', 'Space Grotesk', 'Sora', 'Outfit', 'Plus Jakarta Sans', 'Playfair Display', 'Fraunces', 'IBM Plex Sans'];

// ---------- 1. research ----------

const RESEARCH_SYSTEM = `You are a research assistant preparing a factual brief for a landing page.
You can call web_search and read_url. Work like this:
1. Search for the subject. If it is a real organisation/event/product, find and read its official site first.
2. Read 1-3 more relevant pages (official pages, reputable listings). Look at 2-3 strong websites in the same niche
   and note what sections they use and what makes them look premium.
3. Stop after at most 6 tool calls.
Only record facts you actually read on a page (with its URL as source). Never invent facts.
If the subject is fictional or generic (e.g. "a game jam in Vienna"), set isRealEntity=false and keep facts to
verifiable context (e.g. the city), and focus on niche conventions.

Final answer: ONLY a JSON object, no prose:
{"subject":"","kind":"","isRealEntity":false,"officialUrl":"","facts":[{"fact":"","source":""}],
 "audience":"","tone":"","location":"","dates":"","typicalSections":["hero","..."],
 "references":[{"url":"","note":"what is good about it"}]}`;

export async function research(prompt: string, stage: Stage): Promise<Brief> {
  stage('Researching…');
  const text = await runAgent(
    MODELS.text,
    [
      { role: 'system', content: RESEARCH_SYSTEM },
      { role: 'user', content: `Landing page request: "${prompt}"` },
    ],
    {
      effort: 'high',
      tools: WEB_TOOLS,
      maxRounds: 8,
      onEvent: (e) => {
        if (e.type === 'tool' && e.name === 'web_search') stage(`Searching: ${e.args.query}`);
        if (e.type === 'tool' && e.name === 'read_url') stage(`Reading ${shortUrl(e.args.url)}`);
      },
    },
  );
  return parseJson<Brief>(text);
}

const shortUrl = (u = '') => u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40);

// ---------- 2. plan ----------

const PLAN_SYSTEM = `You are a senior web designer and copywriter planning a one-page site.
Think carefully about structure, hierarchy and what will make this specific site feel premium and credible.

Rules:
- 5 to 8 sections. Always start with "hero" and end with "footer". Pick the rest from:
  about, highlights, schedule, speakers, stats, gallery, partners, faq, cta, location.
  Only include speakers/partners/stats/schedule if the brief has real data for them.
- Write the final copy for every section in "copy" (headline, subheadline, paragraphs, list items, button labels...).
  Copy must be specific to the subject and based on brief facts. Short, concrete sentences.
- Design tokens: a restrained palette that fits the subject (dark or light), one strong primary color with
  readable onPrimary, enough contrast. Fonts from this list only: ${FONT_CHOICES.join(', ')}.
- images: 0-3 English photo search queries per section describing a REAL photo (e.g. "hackers coding at night laptop").
${BANS}

Answer ONLY with JSON:
{"title":"","tokens":{"colors":{"bg":"#","surface":"#","text":"#","muted":"#","primary":"#","onPrimary":"#","accent":"#"},
 "fonts":{"heading":"","body":""},"radius":"12px","maxWidth":"1160px","sectionPadding":"96px"},
 "sections":[{"id":"hero","type":"hero","goal":"","layout":"","copy":{},"images":[]}]}`;

export async function plan(prompt: string, brief: Brief, stage: Stage, reference?: string): Promise<Plan> {
  stage('Planning the site…');
  const p = await chatJson<Plan>(
    MODELS.text,
    [
      { role: 'system', content: PLAN_SYSTEM },
      {
        role: 'user',
        content: `Request: "${prompt}"\n\nResearch brief:\n${JSON.stringify(brief, null, 1)}${referenceBlock(reference)}`,
      },
    ],
    { effort: 'max', temperature: 0.5 },
  );
  if (!p.sections?.length || !p.tokens?.colors) throw new Error('plan is incomplete');
  p.sections = p.sections.map((s, i) => ({ ...s, id: slug(s.id || s.type || `s${i}`) }));
  p.reference = reference || undefined;
  return p;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';

// ---------- base CSS from tokens (written by us, not the model: guarantees consistency) ----------

export function fontsUrl(t: Tokens): string {
  const fams = [...new Set([t.fonts.heading, t.fonts.body])]
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700;800`)
    .join('&');
  return `https://fonts.googleapis.com/css2?${fams}&display=swap`;
}

export function baseCss(t: Tokens): string {
  const c = t.colors;
  return `:root{--c-bg:${c.bg};--c-surface:${c.surface};--c-text:${c.text};--c-muted:${c.muted};--c-primary:${c.primary};--c-on-primary:${c.onPrimary};--c-accent:${c.accent};--radius:${t.radius};--max-w:${t.maxWidth};--pad-y:${t.sectionPadding};--font-h:'${t.fonts.heading}',system-ui,sans-serif;--font-b:'${t.fonts.body}',system-ui,sans-serif;}
body{margin:0;background:var(--c-bg);color:var(--c-text);font-family:var(--font-b);font-size:17px;line-height:1.6;}
h1,h2,h3,h4{font-family:var(--font-h);line-height:1.1;margin:0 0 .5em;letter-spacing:-.02em;}
p{margin:0 0 1em;}
img{max-width:100%;display:block;}
a{color:inherit;}
.wrap{max-width:var(--max-w);margin:0 auto;padding:0 24px;box-sizing:border-box;}
.btn{display:inline-block;padding:14px 28px;border-radius:999px;background:var(--c-primary);color:var(--c-on-primary);font-weight:600;text-decoration:none;}
.btn--ghost{background:transparent;color:inherit;box-shadow:inset 0 0 0 1.5px currentColor;}
@media (max-width:768px){body{font-size:16px;}:root{--pad-y:64px;}}`;
}

// ---------- 3. sections ----------

const SECTION_SYSTEM = `You are a senior front-end developer. You write ONE section of a landing page.
Shared base CSS already exists and defines:
  CSS variables --c-bg --c-surface --c-text --c-muted --c-primary --c-on-primary --c-accent --radius --max-w --pad-y --font-h --font-b
  classes .wrap (centered container), .btn (primary button), .btn--ghost (outline button), base h1-h4/p/img styles.
Rules:
- Use the CSS variables for all colors, fonts, radius and spacing. No new font families.
- Root element: <section id="SECTION_ID" class="SECTION_ID"> (footer may use <footer id=... class=...>).
- Prefix every class with the section id (e.g. .hero__title, .hero__grid). Style only via those classes.
- Responsive: CSS grid/flex, no fixed heights except min-height on hero, and a @media (max-width:768px) block.
- Strong visual hierarchy, generous whitespace, align to .wrap. Use the copy given, word for word.
- Images: never invent URLs. Use src="photo:<english query>" (and background-image:url('photo:<query>')),
  with meaningful alt text. Overlay text on photos only with a dark scrim for contrast.
- No JavaScript, no <script>, no external CSS, no icon fonts. Simple inline SVG icons are fine.
${BANS}
Output exactly:
<style>
...css for this section only...
</style>
<section id="SECTION_ID" class="SECTION_ID">...</section>`;

function sectionMessages(p: Plan, s: SectionPlan, prompt: string, variantHint = ''): Message[] {
  return [
    { role: 'system', content: SECTION_SYSTEM.replace(/SECTION_ID/g, s.id) },
    {
      role: 'user',
      content: `Site: ${p.title}. Request: "${prompt}".
All sections in order: ${p.sections.map((x) => x.id).join(', ')}.
Design tokens: ${JSON.stringify(p.tokens)}
Write the section "${s.id}" (type ${s.type}).
Goal: ${s.goal}
Layout idea: ${s.layout}
Copy (use exactly): ${JSON.stringify(s.copy)}
Photo queries to use: ${JSON.stringify(s.images)}${variantHint}${referenceBlock(p.reference)}`,
    },
  ];
}

function splitSection(id: string, raw: string): SectionCode {
  const s = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:html|css)?/gi, '');
  let css = '';
  const html = s.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, c: string) => ((css += c), '')).trim();
  const start = html.search(/<(section|footer|header)\b/i);
  return { id, html: start >= 0 ? html.slice(start) : html, css: css.trim() };
}

async function writeSection(p: Plan, s: SectionPlan, prompt: string, variantHint = '', temperature = 0.5) {
  const raw = await chat(MODELS.text, sectionMessages(p, s, prompt, variantHint), { effort: 'high', temperature });
  return splitSection(s.id, raw);
}

/** Runs async jobs with a concurrency limit (the gateway does not like 8 parallel long calls). */
async function pool<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

export async function writeSections(p: Plan, prompt: string, stage: Stage): Promise<SectionCode[]> {
  let done = 0;
  const total = p.sections.length;
  stage(`Writing sections 0/${total}…`);
  return pool(p.sections, 4, async (s) => {
    const code = s.type === 'hero' ? await bestHero(p, s, prompt, stage) : await writeSection(p, s, prompt);
    stage(`Writing sections ${++done}/${total}…`);
    return code;
  });
}

/** Best-of-2 for the first screen: two variants, glm looks at both and picks. */
async function bestHero(p: Plan, s: SectionPlan, prompt: string, stage: Stage): Promise<SectionCode> {
  const variants = await Promise.all([
    writeSection(p, s, prompt, '', 0.5),
    writeSection(p, s, prompt, '\nVariant B: try a noticeably different composition from the obvious one.', 0.9),
  ]);
  try {
    stage('Comparing two hero variants (glm)…');
    const base = baseCss(p.tokens);
    const shots = await Promise.all(
      variants.map(async (v) => {
        const resolved = await resolvePhotos(v.html); // photos must be real for a fair comparison
        const css = await resolvePhotos(v.css);
        return (await screenshotPage(resolved, `@import url('${fontsUrl(p.tokens)}');${base}${css}`)).desktop;
      }),
    );
    const verdict = await chatJson<{ best: number; reason: string }>(MODELS.vision, [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Two variants of the first screen of the site "${p.title}". Pick the one that looks more professional,
has clearer hierarchy, better contrast and a stronger first impression. Answer JSON: {"best":1 or 2,"reason":""}`,
          },
          { type: 'image_url', image_url: { url: shots[0] } },
          { type: 'image_url', image_url: { url: shots[1] } },
        ],
      },
    ]);
    return variants[verdict.best === 2 ? 1 : 0];
  } catch {
    return variants[0];
  }
}

// ---------- 4. assemble + photos ----------

export function assemble(p: Plan, sections: SectionCode[]) {
  return {
    html: sections.map((s) => s.html).join('\n'),
    css: `${baseCss(p.tokens)}\n${sections.map((s) => s.css).join('\n')}`,
  };
}

export async function resolveSectionPhotos(sections: SectionCode[]): Promise<SectionCode[]> {
  return Promise.all(
    sections.map(async (s) => ({
      ...s,
      html: await resolvePhotos(s.html, photoMatches),
      css: await resolvePhotos(s.css, photoMatches),
    })),
  );
}

// ---------- 5. visual review (glm = the eyes) ----------

const REVIEW_PROMPT = (title: string, ids: string[]) => `You are a strict senior web design reviewer.
These are screenshots of the site "${title}": first desktop (1280px wide), then mobile (390px wide).
Sections from top to bottom: ${ids.join(', ')}.
Find concrete visual problems: overlapping or cut-off elements, poor text contrast, broken or missing images,
awkward empty space, cramped or inconsistent spacing, misaligned content, tiny or huge text, broken mobile layout,
generic template look. Ignore personal taste. Reference the section id for every issue.
Answer ONLY JSON: {"score":1-10,"issues":[{"section":"<id>","severity":"high|medium|low","problem":"","fix":""}]}`;

export async function review(p: Plan, sections: SectionCode[]): Promise<{ score: number; issues: Issue[] }> {
  const page = assemble(p, sections);
  const shots = await screenshotPage(page.html, `@import url('${fontsUrl(p.tokens)}');${page.css}`);
  const r = await chatJson<{ score: number; issues: Issue[] }>(MODELS.vision, [
    {
      role: 'user',
      content: [
        { type: 'text', text: REVIEW_PROMPT(p.title, sections.map((s) => s.id)) },
        { type: 'image_url', image_url: { url: shots.desktop } },
        { type: 'image_url', image_url: { url: shots.mobile } },
      ],
    },
  ]);
  return { score: Number(r.score) || 0, issues: Array.isArray(r.issues) ? r.issues : [] };
}

const FIX_SYSTEM = `You fix one section of a landing page based on a design review.
Change ONLY what is needed to fix the listed issues; keep the copy, structure, ids and classes otherwise identical.
Keep using the shared CSS variables. Never invent image URLs (keep existing ones; new ones only as photo:<query>).
Output exactly:
<style>
...the complete CSS for this section...
</style>
<section ...>...the complete section HTML...</section>`;

async function fixSection(p: Plan, s: SectionCode, issues: Issue[]): Promise<SectionCode> {
  const raw = await chat(
    MODELS.text,
    [
      { role: 'system', content: FIX_SYSTEM },
      {
        role: 'user',
        content: `Design tokens: ${JSON.stringify(p.tokens)}
Section "${s.id}" CSS:
${s.css}

HTML:
${s.html}

Issues to fix:
${issues.map((i) => `- [${i.severity}] ${i.problem} -> ${i.fix}`).join('\n')}`,
      },
    ],
    { effort: 'low' },
  );
  const fixed = splitSection(s.id, raw);
  return fixed.html ? fixed : s;
}

// ---------- the whole pipeline ----------

export interface BuildResult {
  html: string;
  css: string;
  fontsUrl: string;
  plan: Plan;
  brief: Brief;
  score: number;
}

export async function buildSite(
  prompt: string,
  stage: Stage,
  onDraft?: (draft: { html: string; css: string; fontsUrl: string }) => void,
  reference?: string,
): Promise<BuildResult> {
  const brief = await research(prompt, stage).catch((): Brief => ({
    // research is best-effort: the site can still be built without it
    subject: prompt, kind: 'event', isRealEntity: false, facts: [], audience: '', tone: '', typicalSections: [], references: [],
  }));
  const p = await plan(prompt, brief, stage, reference);
  const fonts = fontsUrl(p.tokens);

  let sections = await writeSections(p, prompt, stage);
  stage('Finding photos (glm checks each)…');
  sections = await resolveSectionPhotos(sections);
  onDraft?.({ ...assemble(p, sections), fontsUrl: fonts });

  let score = 0;
  for (let round = 1; round <= 2; round++) {
    stage(`Design review round ${round} (glm looks at screenshots)…`);
    let r: { score: number; issues: Issue[] };
    try {
      r = await review(p, sections);
    } catch {
      break; // review is an improvement step, not a requirement
    }
    score = r.score;
    const important = r.issues.filter((i) => i.severity !== 'low');
    if (!important.length || r.score >= 9) break;
    stage(`Fixing ${important.length} issue${important.length > 1 ? 's' : ''} (score ${r.score}/10)…`);
    const bySection = new Map<string, Issue[]>();
    for (const i of important) bySection.set(slug(i.section), [...(bySection.get(slug(i.section)) ?? []), i]);
    sections = await pool(sections, 4, async (s) => {
      const list = bySection.get(s.id);
      if (!list) return s;
      const fixed = await fixSection(p, s, list).catch(() => s);
      return { ...fixed, html: await resolvePhotos(fixed.html, photoMatches), css: await resolvePhotos(fixed.css, photoMatches) };
    });
    onDraft?.({ ...assemble(p, sections), fontsUrl: fonts });
  }

  return { ...assemble(p, sections), fontsUrl: fonts, plan: p, brief, score };
}
