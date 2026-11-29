// Page persistence. Contract for Spring (sitebuilder package):
//   POST /api/site-builder/pages       { projectData, html, css } -> { id }
//   GET  /api/site-builder/pages/{id}  -> { projectData, html, css }
//   PUT  /api/site-builder/pages/{id}  { projectData, html, css }
// Until the backend exists, falls back to localStorage automatically.

export interface PageData {
  id?: string;
  projectData: unknown; // editor.getProjectData() — lossless editor restore
  html: string; // final output for publishing/export
  css: string;
}

const BASE = '/api/site-builder/pages';
const LS = 'wb:page:';

async function http<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

function saveLocal(id: string, data: PageData) {
  try {
    localStorage.setItem(LS + id, JSON.stringify({ ...data, id }));
  } catch {
    throw new Error('Page is too large for localStorage — use image URLs instead of uploads');
  }
}

export async function loadPage(id: string): Promise<PageData> {
  try {
    return await http<PageData>(`${BASE}/${id}`);
  } catch (e) {
    const raw = localStorage.getItem(LS + id);
    if (raw) return JSON.parse(raw);
    throw e;
  }
}

export async function createPage(data: PageData): Promise<{ id: string; offline: boolean }> {
  try {
    const { id } = await http<{ id: string }>(BASE, { method: 'POST', body: JSON.stringify(data) });
    if (!id) throw new Error('no id');
    return { id: String(id), offline: false };
  } catch {
    const id = crypto.randomUUID();
    saveLocal(id, data);
    return { id, offline: true };
  }
}

export async function updatePage(id: string, data: PageData): Promise<{ offline: boolean }> {
  try {
    await http(`${BASE}/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    return { offline: false };
  } catch {
    saveLocal(id, data);
    return { offline: true };
  }
}
