// Low-level client for the hackathon gateway (LiteLLM -> vLLM, OpenAI-compatible).
// What the gateway supports (checked): function tools (type "function" only — the official
// DeepSeek built-in web tools are NOT available here), reasoning_content in answers, and
// switching thinking on/off via chat_template_kwargs.

export const MODELS = {
  text: 'deepseek-v4.1-flash', // planning, writing, code
  vision: 'glm-5.3-flash', // the "eyes": screenshots, photos, visual review
} as const;

export type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
export type Content = string | Part[];

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: Content | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  reasoning_content?: string; // must be sent back on assistant turns in tool loops
}

/** How hard the model thinks: off for quick edits, high for code, max for planning. */
export type Effort = 'off' | 'low' | 'high' | 'max';

export interface ChatOptions {
  effort?: Effort;
  tools?: ToolDef[];
  json?: boolean; // ask for a JSON object answer
  temperature?: number;
  signal?: AbortSignal;
}

// ---------- Stop: one AI run at a time; Stop aborts every request of that run ----------

let runSignal: AbortSignal | undefined;

/** Set by the editor for the duration of one AI run; every AI/tool request listens to it. */
export function setRunSignal(signal?: AbortSignal) {
  runSignal = signal;
}

export class StoppedError extends Error {
  constructor() {
    super('Stopped');
    this.name = 'AbortError';
  }
}

export function isStopped(e: unknown): boolean {
  return e instanceof StoppedError || (e as Error)?.name === 'AbortError' || !!runSignal?.aborted;
}

/** fetch() that is cancelled by Stop (and refuses to start after Stop). */
export function aiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (runSignal?.aborted) return Promise.reject(new StoppedError());
  return fetch(url, { ...init, signal: init.signal ?? runSignal });
}

export interface ToolDef {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

function body(model: string, messages: Message[], o: ChatOptions, stream = false) {
  const b: Record<string, unknown> = { model, messages, temperature: o.temperature ?? 0.4, stream };
  if (o.effort) {
    b.chat_template_kwargs = { thinking: o.effort !== 'off' };
    if (o.effort !== 'off') b.reasoning_effort = o.effort === 'max' ? 'high' : o.effort;
  }
  if (o.tools?.length) {
    b.tools = o.tools;
    b.tool_choice = 'auto';
  }
  if (o.json) b.response_format = { type: 'json_object' };
  return b;
}

export async function complete(model: string, messages: Message[], o: ChatOptions = {}): Promise<Message> {
  const res = await aiFetch('/ai/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body(model, messages, o)),
    signal: o.signal,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status} ${text.slice(0, 200)}`);
  }
  const json = await res.json();
  const msg = json?.choices?.[0]?.message;
  if (!msg) throw new Error('empty model response');
  return msg as Message;
}

/** Plain text answer. */
export async function chat(model: string, messages: Message[], o: ChatOptions = {}): Promise<string> {
  const msg = await complete(model, messages, o);
  const text = typeof msg.content === 'string' ? msg.content : '';
  if (!text.trim()) throw new Error('empty model response');
  return text;
}

/** JSON answer, parsed. Tolerates ```json fences and text around the object. */
export async function chatJson<T>(model: string, messages: Message[], o: ChatOptions = {}): Promise<T> {
  let text: string;
  try {
    text = await chat(model, messages, { ...o, json: true });
  } catch (e) {
    // some backends reject response_format: retry without it
    if (!/400/.test((e as Error).message)) throw e;
    text = await chat(model, messages, o);
  }
  return parseJson<T>(text);
}

export function parseJson<T>(text: string): T {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.search(/[[{]/);
  const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
  if (start < 0 || end < start) throw new Error('model did not return JSON');
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

// ---------- web tools (executed by the Vite dev server, see server/tools.ts) ----------

export const WEB_TOOLS: ToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Search the web. Returns up to 6 results with title, url and snippet.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Search query, in English unless the topic is local' } },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_url',
      description: 'Read the text of a web page (first ~6000 characters). Use it on the most relevant search results.',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Absolute http(s) URL' } },
        required: ['url'],
      },
    },
  },
];

export async function runWebTool(name: string, args: Record<string, string>): Promise<string> {
  const url =
    name === 'web_search'
      ? `/tools/search?q=${encodeURIComponent(args.query ?? '')}`
      : name === 'read_url'
        ? `/tools/read?url=${encodeURIComponent(args.url ?? '')}`
        : null;
  if (!url) return JSON.stringify({ error: `unknown tool ${name}` });
  try {
    const res = await aiFetch(url);
    return (await res.text()).slice(0, 7000);
  } catch (e) {
    if (isStopped(e)) throw e;
    return JSON.stringify({ error: (e as Error).message });
  }
}

export type AgentEvent = { type: 'tool'; name: string; args: Record<string, string> } | { type: 'thinking' };

/**
 * Tool loop: the model may call tools several times before its final answer.
 * reasoning_content is passed back on every assistant turn (the DeepSeek thinking-mode contract).
 */
export async function runAgent(
  model: string,
  messages: Message[],
  o: ChatOptions & { maxRounds?: number; onEvent?: (e: AgentEvent) => void },
): Promise<string> {
  const history = [...messages];
  const maxRounds = o.maxRounds ?? 8;
  for (let round = 0; round < maxRounds; round++) {
    const last = round === maxRounds - 1;
    o.onEvent?.({ type: 'thinking' });
    const msg = await complete(model, history, { ...o, tools: last ? undefined : o.tools });
    if (!msg.tool_calls?.length) {
      const text = typeof msg.content === 'string' ? msg.content : '';
      if (text.trim()) return text;
      history.push({ role: 'user', content: 'Give your final answer now.' });
      continue;
    }
    history.push({
      role: 'assistant',
      content: msg.content ?? '',
      tool_calls: msg.tool_calls,
      reasoning_content: msg.reasoning_content,
    });
    const results = await Promise.all(
      msg.tool_calls.map(async (call) => {
        let args: Record<string, string> = {};
        try {
          args = JSON.parse(call.function.arguments || '{}');
        } catch {
          /* keep empty */
        }
        o.onEvent?.({ type: 'tool', name: call.function.name, args });
        return { id: call.id, content: await runWebTool(call.function.name, args) };
      }),
    );
    for (const r of results) history.push({ role: 'tool', tool_call_id: r.id, content: r.content });
  }
  throw new Error('agent did not finish');
}

/** Renders HTML+CSS in a headless browser on the dev server: desktop (1280) and mobile (390) shots. */
export async function screenshotPage(html: string, css: string): Promise<{ desktop: string; mobile: string }> {
  const res = await aiFetch('/tools/screenshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ html, css }),
  });
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(`screenshot failed: ${json.error ?? res.status}`);
  return json;
}
