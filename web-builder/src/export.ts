// Export the current page as ONE self-contained index.html:
// markup + all CSS inline, Google Fonts linked, uploaded/pasted photos stay embedded (base64),
// web photos stay as their URLs. Opens directly in any browser, no build step needed.

import type { Editor } from 'grapesjs';

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function buildHtmlDocument(editor: Editor): { html: string; title: string } {
  const doc = editor.Canvas.getDocument();

  // getHtml() returns the wrapper as <body ...>...</body>; keep its attributes (id for body styles)
  let body = editor.getHtml();
  if (!/^\s*<body/i.test(body)) body = `<body>${body}</body>`;
  const css = editor.getCss() ?? '';

  // fonts loaded into the canvas by "Build site" (Google Fonts links)
  const fonts = [...(doc?.querySelectorAll<HTMLLinkElement>('link[href*="fonts.googleapis.com"]') ?? [])].map((l) => l.href);
  const fontTags = fonts.length
    ? `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n${fonts
        .map((f) => `<link rel="stylesheet" href="${escapeHtml(f)}">`)
        .join('\n')}\n`
    : '';

  const title = (doc?.querySelector('h1')?.textContent ?? 'Roomly page').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Roomly page';
  // the paragraph right after the main heading describes the page best; any paragraph otherwise
  const description = ((doc?.querySelector('h1 ~ p') ?? doc?.querySelector('p'))?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeHtml(description)}">\n` : ''}${fontTags}<style>
${css}
</style>
</head>
${body}
</html>
`;
  return { html, title };
}

export function downloadHtml(editor: Editor) {
  const { html, title } = buildHtmlDocument(editor);
  const name = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page'}.html`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { name, bytes: html.length };
}
