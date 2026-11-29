# AGENTS.md — context for a new session

Read this first instead of re-reading the whole project. More: [README.md](README.md) (stack, run), [GUIDE.md](GUIDE.md) (user guide in Ukrainian, describes the OLD numbered menu), [VISION.md](VISION.md) (the original task).

Last updated: 2026-11-29.

---

## 1. The project in 5 lines

**EventScape** for Deutsche Telekom: an event guide for participants (phone-first web app, SK/EN/DE, no app install) and a **Studio** for organizers (Admin + Technician).
- `apps/participant` (`:5173`): entry with event code, Home blocks, Agenda (+ `.ics`), Materials, Ask AI (grounded chat + "send to organizers"), Settings.
- `apps/studio` (`:5174`): Inbox, Events, Live Control, Agenda, Attendance (CSV/API import), Publish & QR, Insights, Site Builder, Technician; AI Copilot.
- `services/dev-api` (`:8080`): zero-dependency Node REST + SSE API with JSON storage in `services/.data/eventscape-dev-db.json`. This is what the demo runs on.
- `backend/`: Spring Boot + Postgres version (Docker). Not used locally.
- `packages/`: `types`, `i18n`, `ui` (design system: `theme.css`, Button, Card, Badge, Icon, PageHead, Segmented…), `blocks` (participant site blocks), `api-client` (REST + SSE client, seed data).

## 2. How the user wants to work

- **Talk to the user in Ukrainian.** Code, comments and UI text are in English.
- Simple, readable code. Plain CSS with variables; no UI kits (no Tailwind/MUI/shadcn).
- For big changes: plan → visual → approval → code. Commit or push only when asked.
- Design skills are installed in `.claude/skills/`: **impeccable**, **design-taste-frontend** (made for marketing sites; for this app only its general rules apply), **playwright-cli** (browser checks and screenshots).

## 3. Run

```
npm install
npm run dev        # dev-api :8080 + participant :5173 + studio :5174
npm run typecheck  # both apps
```

- No tests exist. Check with `npm run typecheck` and in the browser.
- `.env` (copy of `.env.example`) holds `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`. **Empty = no AI model:** chat and Copilot use keyword fallbacks in `services/dev-api/src/server.mjs`.

## 4. Design (branch `restyle-light-ux`, not merged, not committed yet)

The look and UX were copied from the user's other project (`D:\remove_after_hackathon`, the EventScape admin):
- **Light by default:** white cards on light grey `#f4f4f4`, ink `#191919`, ONE accent: Telekom magenta `#e20074` (main actions, active nav, live state). Dark theme stays as an option. Font: Figtree (TeleNeo is not freely licensed).
- **Tokens** in `packages/ui/src/theme.css` (`--dt-*`). Most pages use inline styles that read these tokens, so changing a token restyles everything. `--dt-magenta-light` is "magenta as text" (#c00063 on light).
- **Studio frame** (`apps/studio/src/App.tsx` + `studio.css`, classes `es-*`):
  - top bar: brand · Admin/Technician · language · theme · "Participant site";
  - sidebar: Inbox, Events | Live Control, Agenda, Attendance, Publish & QR, Insights | Site Builder (+ Technician for that role);
  - **the selected event is at the bottom of the sidebar; there is no event dropdown.** Pick another event by clicking its card in Events;
  - AI Copilot is a chat bubble bottom right (`es-copilot-fab` → `CopilotPanel` with `onClose`).
- **Inbox** covers all events (`AllEventsInbox`), each question tagged with its event; the answer form opens per card.
- **Live Control:** one row per session (time · title + room · status · +5 +10 +15 · Cancel); room move and Live/Done behind "⋯"; past sessions folded; one announcement field, SK/DE on demand.
- **Agenda:** schedule list first; "Add session" form and "Paste a schedule" open on demand.
- **Every Studio page** starts with `PageHead` (big title + one line).
- **Participant site:** on screens ≥ 760px it is shown inside a phone (`apps/participant/src/PhoneStage.tsx` + `participant.css`) with a short "What the participant sees" note. The phone screen has `transform` so the app's fixed tab bar and dialogs stay inside; an inner `.pp-phone-scroll` scrolls. On a real phone the site fills the screen.
- The event header block on the participant site is a magenta "island" (`.dt-hero` overrides tokens to white).
- Event theme per event (`event.theme.mode`): seed data now uses `light` for both demo events.

## 5. Decisions and fixes

- **Copilot without a model** (`wrapFallbackCopilot` in `server.mjs`): it says exactly what it will change (list of steps + Apply), answers the readiness check, and when it does not understand (e.g. "hello") it asks back with quick replies instead of inventing a change. Intents: delay (`late`, `delay`, `10 min`, `mešk`, `spät`), Wi-Fi/parking block, add/new session or Q&A, readiness (`missing`, `publish`, `check`). Earlier it always answered "Prepared N preview change(s)…" and turned anything unknown into "add a session".
- Studio role, language and theme are UI state only (no login).
## 6. Gotchas on this machine

- **Run from the Claude desktop app:** the launch config `delete-dev` lives in `D:\remove_after_hackathon\.claude\launch.json` and runs `cmd /c "set PORT=8080&& npm --prefix D:/delete run dev"`. Without `PORT=8080` the app's `PORT=5174` leaks into dev-api and the API lands on the Studio port. It shares ports 8080/5173 with the other project, so run one at a time.
- **The dev-api does not reload on change:** restart `npm run dev` after editing `server.mjs`.
- **Git Bash collapses `\\` in heredocs:** `\b` became a backspace character in a JS regex once. Write files with the Write/Edit tools, not `cat <<EOF` / inline Python with escapes.
- **Playwright CLI** is installed locally (not global): `.claude/playwright/node_modules/.bin/playwright-cli open|goto|snapshot|click <ref>|fill <ref> "text" --submit|screenshot --filename=.playwright-cli/x.png|resize 1440 900|console error|close`. It uses the installed Chrome. Screenshots and logs go to `.playwright-cli/` (git-ignored).
- Python on this machine prints with cp1251: printing Slovak/German text can crash a script after the work is done. Write to files or avoid printing.

## 7. Next steps

1. Ask the user whether to commit the branch `restyle-light-ux`.
2. Not checked yet: Studio on narrow screens, the New Event wizard, the Technician page in the new look.
3. GUIDE.md still describes the old numbered menu (1–8); update it when the new layout is accepted.
4. Keep this file updated: status, decisions, gotchas.
