// Edit helpers around the minimal-edit call:
//   factsForEdit()  — lets deepseek look things up on the web when the request needs real facts
//   verifyEdit()    — glm (the eyes) compares before/after screenshots with the request

import { chatJson, isStopped, parseJson, runAgent, screenshotPage, MODELS, WEB_TOOLS } from './llm';
import type { PagePart } from './ai';

const FACTS_SYSTEM = `You decide whether an edit request for a web page needs real-world facts from the internet
(names, dates, prices, addresses, schedules, speakers, descriptions of a real organisation...).
- If it does NOT (pure design/layout/style/text-tone changes), answer immediately without tools: {"facts":[]}
- If it does, use web_search / read_url (at most 4 calls) and collect only facts you actually read.
Answer ONLY JSON: {"facts":[{"fact":"","source":"url"}]}`;

export async function factsForEdit(
  prompt: string,
  pageText: string,
  onTool?: (label: string) => void,
): Promise<string> {
  try {
    const text = await runAgent(
      MODELS.text,
      [
        { role: 'system', content: FACTS_SYSTEM },
        { role: 'user', content: `Edit request: "${prompt}"\n\nVisible page text (for context):\n${pageText.slice(0, 1500)}` },
      ],
      {
        effort: 'low',
        tools: WEB_TOOLS,
        maxRounds: 6,
        onEvent: (e) => {
          if (e.type !== 'tool') return;
          onTool?.(e.name === 'web_search' ? `Searching: ${e.args.query}` : `Reading ${e.args.url?.replace(/^https?:\/\//, '').slice(0, 40)}`);
        },
      },
    );
    const { facts } = parseJson<{ facts: Array<{ fact: string; source?: string }> }>(text);
    if (!facts?.length) return '';
    return facts.map((f) => `- ${f.fact}${f.source ? ` (${f.source})` : ''}`).join('\n');
  } catch (e) {
    if (isStopped(e)) throw e;
    return ''; // facts are optional; the edit still runs
  }
}

export interface Verdict {
  done: boolean;
  problems: string[];
}

/**
 * Renders the edited part before and after the change (same page CSS, same fonts) and asks glm
 * whether the request was fulfilled and nothing got broken.
 */
export async function verifyEdit(
  prompt: string,
  before: PagePart,
  after: PagePart,
  pageCss: string,
  fontLinks: string[],
): Promise<Verdict> {
  const fonts = fontLinks.map((u) => `@import url('${u}');`).join('');
  const [b, a] = await Promise.all([
    screenshotPage(before.html, `${fonts}${pageCss}\n${before.css}`),
    screenshotPage(after.html, `${fonts}${pageCss}\n${after.css}`),
  ]);
  const v = await chatJson<Verdict>(MODELS.vision, [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `You check an edit made to a web page. Request: "${prompt}".
Image 1 = BEFORE the edit, image 2 = AFTER the edit (desktop), image 3 = AFTER on mobile.
Answer done=true only if the request is clearly fulfilled in the AFTER images and nothing else got visibly broken
(overlaps, unreadable text, missing/broken images, layout falling apart). Small taste differences are fine.
Answer ONLY JSON: {"done":true|false,"problems":["concrete problem and how to fix it"]}`,
        },
        { type: 'image_url', image_url: { url: b.desktop } },
        { type: 'image_url', image_url: { url: a.desktop } },
        { type: 'image_url', image_url: { url: a.mobile } },
      ],
    },
  ]);
  return { done: v.done !== false, problems: Array.isArray(v.problems) ? v.problems : [] };
}
