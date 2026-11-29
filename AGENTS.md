# AGENTS.md — context for a new session

Read this first instead of re-reading the whole project. More: [README.md](README.md) (stack, run), [GUIDE.md](GUIDE.md) (user guide in Ukrainian, describes the OLD numbered menu), [VISION.md](VISION.md) (the original task).

Last updated: 2026-11-29.

---

## 1. The project in 5 lines

**Roomly** (renamed from EventScape on 2026-11-29: only the name people see changed — page titles, Studio brand, i18n `appName`/`studioTitle`, FAQ text, `.ics` PRODID, AI prompts, "DEUTSCHE TELEKOM · ROOMLY" badges, dev-api log lines, and the saved `.data` JSON. Internal names stay `eventscape`: npm packages `@eventscape/*`, `eventscapeApi`, localStorage keys, the DB file name, `es-*` CSS classes. Comments saying "the EventScape admin" mean the user's other project and were kept) for Deutsche Telekom: an event guide for participants (phone-first web app, SK/EN/DE, no app install) and a **Studio** for organizers (Admin + Technician).
- `apps/participant` (`:5173`): entry with event code, Home blocks, Agenda (+ `.ics`), Materials, Ask AI (grounded chat + "send to organizers"), Settings.
- `apps/studio` (`:5174`): Events | Inbox, Live Control, Agenda, Attendance (CSV/API import), Publish & QR, Insights, Site Builder, Technician; AI Copilot.
- `services/dev-api` (`:8080`): zero-dependency Node REST + SSE API with JSON storage in `services/.data/eventscape-dev-db.json`. This is what the demo runs on.
- `backend/`: Spring Boot + Postgres version (Docker). Not used locally.
- `packages/`: `types`, `i18n`, `ui` (design system: `theme.css`, Button, Card, Badge, Icon, PageHead, Segmented…), `blocks` (participant site blocks), `api-client` (REST + SSE client, seed data).

## 2. How the user wants to work

- **Talk to the user in Ukrainian.** Code, comments and UI text are in English.
- Simple, readable code. Plain CSS with variables; no UI kits (no Tailwind/MUI/shadcn).
- For big changes: plan → visual → approval → code. Commit or push only when asked.
- **After every change, update this file** (what changed, where, why), so a new session does not re-read the code.
- Design skills are installed in `.claude/skills/`: **impeccable**, **design-taste-frontend** (made for marketing sites; for this app only its general rules apply), **playwright-cli** (browser checks and screenshots).

## 3. Run

```
npm install
npm run dev        # dev-api :8080 + participant :5173 + studio :5174
npm run typecheck  # both apps
```

- No tests exist. Check with `npm run typecheck` and in the browser.
- `.env` (copy of `.env.example`) holds `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`. **Empty = no AI model:** chat and Copilot use keyword fallbacks in `services/dev-api/src/server.mjs`.
- `getLlmConfig()` also accepts `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` (the user's local `.env` uses `AI_*` for key and URL, `LLM_MODEL` for the model). Live since 2026-11-29: hackathon OpenAI-compatible endpoint, model `deepseek-v4.1-flash`. On start the dev-api logs "External LLM enabled (…)" when it sees a key + URL; check that line with `preview_logs`. A grounded chat answer whose source mentions `EVENT_DATA` came from the model (that word is only in the LLM prompt).

## 4. Design (branch `restyle-light-ux`, not merged, not committed yet)

The look and UX were copied from the user's other project (`D:\remove_after_hackathon`, the EventScape admin):
- **Light by default:** white cards on light grey `#f4f4f4`, ink `#191919`, ONE accent: Telekom magenta `#e20074` (main actions, active nav, live state). Dark theme stays as an option. Font: Figtree (TeleNeo is not freely licensed).
- **Tokens** in `packages/ui/src/theme.css` (`--dt-*`). Most pages use inline styles that read these tokens, so changing a token restyles everything. `--dt-magenta-light` is "magenta as text" (#c00063 on light).
- **Studio frame** (`apps/studio/src/App.tsx` + `studio.css`, classes `es-*`):
  - top bar: brand · Admin/Technician · language · theme · "Participant site". That button depends on the tab: on **Events** it opens the participant start page (`/`, code entry + event list); on any event page (Inbox, Live, Agenda…) it opens `/?event=<selected event id>`. Earlier it always added the selected event, which defaults to TECH FORWARD;
  - sidebar: Events | Questions Inbox, Live Control, Agenda, Attendance, Publish & QR, Insights | Site Builder (+ Technician for that role). Everything below the first separator belongs to the selected event;
  - **the selected event is at the bottom of the sidebar; there is no event dropdown.** Pick another event by clicking its card in Events;
  - AI Copilot is a chat bubble bottom right (`es-copilot-fab` → `CopilotPanel` with `onClose`). The panel is **resizable**: left edge = width, top edge = height, top-left corner = both (`.es-copilot-edge-left`, `.es-copilot-edge-top`, `.es-copilot-grip`; `startCopilotResize(e, 'x' | 'y' | 'xy')` in `App.tsx`; right/bottom edges touch the screen corner, so they have no handles; constants `COPILOT_MIN` 460×400 and `COPILOT_DEFAULT` 470×440 at the top of `App.tsx`; below 460px wide the header wraps to two lines, below 400px high the input row is pushed out of the card; size saved in `localStorage` key `eventscape_studio_copilot_size_v2`, bumped from v1 to drop sizes saved under the old 340×360 minimum. The user's screenshots are taken at 125% Windows scaling: divide their pixels by 1.25 to get CSS px). The quick-command chips ("Create a new hackathon site…" etc.) were removed: they took too much space.
  - The Admin/Technician `Segmented` is centred in the top bar (`.es-topbar .dt-segmented { align-self: center }`; the design-system default `flex-start` pinned it to the top). Hidden below 1024px.
- **Questions Inbox** shows only the **selected event's** questions (`EventInbox` in `InboxAndTechViews.tsx`, open ones first; the nav badge counts that event's open questions). It sits under the separator above Live Control. Earlier it was `AllEventsInbox` (all events, each card tagged with its event) at the top of the sidebar; changed 2026-11-29 at the user's request. The answer form opens per card.
- **Live Control:** one row per session (time · title + room · status · +5 +10 +15 · Cancel); room move and Live/Done behind "⋯"; past sessions folded; one announcement field, SK/DE on demand.
- **Agenda:** schedule list first; "Add session" form and "Paste a schedule" open on demand.
- **Every Studio page** starts with `PageHead` (big title + one line).
- **Participant site:** on screens ≥ 760px it is shown inside a phone (`apps/participant/src/PhoneStage.tsx` + `participant.css`) with a short "What the participant sees" note. The phone screen has `transform` so the app's fixed tab bar and dialogs stay inside; an inner `.pp-phone-scroll` scrolls. On a real phone the site fills the screen.
- **Participant header is one row, ~58px** (`apps/participant/src/App.tsx`, classes `.pp-header*` in `participant.css`; the user picked "variant 1" of 10 mockups on 2026-11-29): DT mark · event name + "● SSE Live" (left-aligned, ellipsis) · Wi-Fi icon button (`WifiIcon` SVG, magenta when the SSID panel is open) · language pill "EN ▾" (an invisible native `<select>` covers the pill, so phones open their own picker; hidden if the event has one language). No event dropdown and no theme button: the theme is changed only in Settings. Before: centred name over a second row with "📶 Wi-Fi" + SK/EN/DE (~90px).
- **Ask AI has no card in a card** (`AskAiView.tsx`): chips, messages and input sit directly on one white surface (`--dt-bg-elevated`) that App.tsx stretches from the header line to the tab bar line (root becomes a flex column only on the `ask` tab). The input row is `position: sticky; bottom: 59px` (tab bar height). The page scrolls as a whole, so `endRef.scrollIntoView({ block: 'end' })` brings the newest message into view; `behavior: 'smooth'` did not move the phone frame's inner scroller, so it is instant on purpose.
- **Hero block is compact** (`hero` in `SingleBlockRenderer`, `packages/blocks`): badge line (one line, ellipsis) + ONE status chip (before: `⏳ 164d 5h`, tooltip "Starts in … · Before Event"; during: Live; after: phase), title, and a "Details ▾" pill (`eventDetails` i18n key). Subtitle, date/time, venue and attendance only show when Details is open (`heroDetailsOpen` state).
- **Food & Coffee lives in the Agenda tab**, not on Home: `AGENDA_TAB_BLOCK_KINDS` (`food`) in `packages/blocks` is excluded by `BlockListRenderer` (Home + Site Builder preview) and rendered by `<AgendaTabBlocks>` at the bottom of `apps/participant/src/AgendaView.tsx`. Still edited in the Site Builder (catalog says "shown in the Agenda tab").
- **Travel & International block removed** (2026-11-29): `travel_international` added to `REMOVED_BLOCK_KINDS` in both `packages/blocks` and `server.mjs`; render code and catalog entry deleted; removed from seed/templates/Copilot prompt; `loadDb` strips it from saved events.
- **Home does not repeat the Agenda tab:** block kinds `now_next` ("Happening now / Up next") and `agenda` ("Agenda preview") were removed on 2026-11-29 at the user's request. `REMOVED_BLOCK_KINDS` in `packages/blocks/src/index.tsx` (not in `BLOCK_CATALOG`, filtered out in `BlockListRenderer`, render code deleted) and the same set in `services/dev-api/src/server.mjs` (`loadDb` strips them from saved events and re-saves; the blocks PUT and Copilot `add_block` ignore them; removed from the seed, the new-event template and the Copilot prompt). Also removed from `packages/api-client` seed/templates and the unused `happeningNow`/`upNext` i18n keys. The kinds stay in the `BlockKind` type so old data still parses.
- The event header block on the participant site is a magenta "island" (`.dt-hero` overrides tokens to white).
- **Theme toggle does not move anything** (`ThemeSwitcher` in `packages/ui/src/index.tsx`, used in the Studio top bar and in the participant header + Settings). It used to change size: "◐ DT Dark" vs "☀ DT Light" have different widths and ☀ comes from a fallback font (+1px height), which shifted SK/EN/DE next to it and pushed Settings rows down. Now both labels share one grid cell (only the current one visible, so width = longer label), height is fixed at 28px, icon box is 1em with line-height 1, and `fontFamily: 'inherit'` (buttons do not inherit Figtree by themselves, it was Arial; do not use the `font` shorthand next to `fontSize` in inline styles, React warns about it). Checked with a script that compares every element's box in light vs dark: 0 moved on all 8 Studio pages (+ open Copilot) and all 5 participant tabs.
- Event theme per event (`event.theme.mode`): seed data now uses `light` for both demo events.

## 4b. Coupons (QR food check-in), added 2026-11-29, not run or tested yet

Internal names say `meal*` (first version was "meal pass"); everything people see says **Coupons**.
- **Data:** `EventSnapshot.meals?: MealSlot[]` = the coupons: `name` SK/EN/DE, `startTime`/`endTime`, `perPerson` (how many times each person may use it, default 1), `audience` `'all' | 'selected'` + `attendeeIds` (only chosen people). `mealRedemptions?: MealRedemption[]` = each use (attendeeId, mealId, redeemedAt, by). Rule "how many may this person use" = `mealAllowance(meal, attendeeId)` (0 = not for them), same function in `packages/api-client` and `server.mjs`. Missing `meals` → `DEFAULT_MEALS` (Breakfast 08:00–10:00, Lunch 12:00–13:30); an EMPTY list is the admin's choice and stays empty (`mealsOf()` checks `Array.isArray`, `ensureMeals()` only fills a missing field). Seed TECH FORWARD: Breakfast 08:15–09:30, Lunch 12:00–13:00.
- **QR text:** `ROOMLY:<eventId>:<personalToken>`, one QR per person for all their coupons.
- **API:** `PUT /api/events/:id/meals` `{ meals }` (admin; `sanitizeMeals()` fills missing languages from one name, checks HH:mm, clamps perPerson 1–20, drops unknown attendees, generates ids for new ones; SSE `meals_updated`). `POST /api/events/:id/meals/redeem` `{ mealId, code? | attendeeId?, by? }` → always 200 with `MealScanResult.result`: `ok` | `already` (all uses spent, + `previous`) | `not_eligible` (coupon is for chosen people only) | `not_found` | `wrong_event` | `cancelled` | `unknown_meal`, plus `used`/`allowed` and `snapshot`. `DELETE /api/events/:id/meals/redemptions/:rid` = undo. Redeem/undo emit SSE `meal_redeemed`. Client: `eventscapeApi.updateMeals`, `redeemMeal`, `undoMealRedemption`.
- **Studio:** Live Control sub-switch "Sessions & announcements" | "Coupons" (`view` in `LiveControlView.tsx`) → `MealCheckInView.tsx`: coupon picker (defaults to the one valid now), "Set up coupons" opens `CouponEditor.tsx` (rows: name, from, to, per person, Everyone / Chosen people with attendee chips; presets Breakfast, Lunch, Coffee ×2, Dinner; "Edit SK / DE"; typing the English name also fills SK/DE while they match), "used / allowed" bar, camera scanner (browser `BarcodeDetector`, no npm dependency: Chrome/Edge/Android only, others type the code; same code is ignored while it stays in view + 4 s), beep, colour result card with Undo, list per attendee: `used/allowed`, "Not for them", Hand out / Undo. Camera needs localhost or https. CSS `es-meal-*`, `es-scanner*`, `es-scan-result*`, `es-coupon-*`, `es-field*` in `studio.css`. Icons `qr`, `camera`, `food`.
- **Participant: no email form.** The signed-in person lives in `apps/participant/src/session.ts` (`ParticipantUser { email, name }`, localStorage `eventscape_participant_user_v1`; `findMe(snapshot, user)` matches the event's attendee by email). Set by: the demo Entra ID account picker `AccountChooser.tsx` (bottom sheet listing registered people; opened by "Sign in with Microsoft Entra ID" on the start screen, which then shows "Signed in as …", or from the Coupons tab) and the personal link `?me=<personalToken>`. Sign out clears it. **Replace the picker with the real Entra sign-in; the rest only needs the email.** Settings shows "Signed in as".
- **Coupons tab** (`navMeals`: Coupons / Kupóny / Gutscheine, icon ▣, 6 tabs; tab labels are one line so the bar stays 59px) → `MealsView.tsx`: not signed in → sign-in card; signed in but not registered / no coupons → "You have no coupons"; else the QR (grey + green stamp when every coupon valid now is used up), diet, and only the coupons meant for this person: ×N, dots for used/left, Used HH:mm / N/M left / Now / From HH:mm / Not used. Toast "Coupon used" only on the phone of the scanned person. CSS `pp-meal-*`, `pp-coupon-dots`, `pp-sheet*`, `pp-account`, `pp-avatar` in `participant.css`.
- Demo accounts (TECH FORWARD): `elena.kovacova@telekom.sk` (Vegetarian), `lukas.schneider@t-systems.de`, `sofia.novak@partner-tech.eu`. AI & Cloud Team Day has no attendees in the dev-api seed.

## 5. Decisions and fixes

- **Copilot without a model** (`wrapFallbackCopilot` in `server.mjs`): it says exactly what it will change (list of steps + Apply), answers the readiness check, and when it does not understand (e.g. "hello") it asks back with quick replies instead of inventing a change. Intents: delay (`late`, `delay`, `10 min`, `mešk`, `spät`), Wi-Fi/parking block, add/new session or Q&A, readiness (`missing`, `publish`, `check`). Earlier it always answered "Prepared N preview change(s)…" and turned anything unknown into "add a session".
- Studio role, language and theme are UI state only (no login).
- **Copilot voice input stays on until the mic button is clicked again** (`toggleVoice` / `stopVoice` in `CopilotPanel`, `InboxAndTechViews.tsx`): Web Speech API with `continuous = true`; Chrome still ends a run after a long silence, so `onend` restarts it while `keepListeningRef` is true. Final text of each run is kept in `committed`, so nothing is lost or duplicated between runs. `no-speech`/`aborted` errors are ignored; mic-permission errors stop it. Send, New and closing the panel also stop it. Before (`continuous = false`) it stopped at the first short pause. Tested with a fake `webkitSpeechRecognition` in the page (the preview pane has no real mic).
## 6. Gotchas on this machine

- **Previews from the Claude desktop app:** `C:\Users\maksy\Roomly\.claude\launch.json` has `dev-api` (:8080), `studio` (:5174) and `participant` on **:5175** (5173 is often taken by an old `web-builder` server from another chat; `-- --port 5175 --strictPort` overrides the hard-coded Vite port). 
- **Participant URL is discovered, not hard-coded:** a plugin in `apps/participant/vite.config.ts` writes the real dev URL to `services/.data/participant-url.txt` when the server starts listening; `apps/studio/vite.config.ts` serves it at `GET /__participant-url`; `useParticipantOrigin()` (`apps/studio/src/participantUrl.ts`) reads it, fallback `http://localhost:5173`. Used by the "Participant site" button (`App.tsx`) and the event/room QR links (`PublishShareView.tsx`). Dev-only: a production build has no such endpoint and uses the fallback. Editing a `vite.config.ts` makes Vite restart itself; with `--strictPort` the participant server once exited on that restart, so restart it from the preview pane after config edits.

- **Run from the Claude desktop app:** the launch config `delete-dev` lives in `D:\remove_after_hackathon\.claude\launch.json` and runs `cmd /c "set PORT=8080&& npm --prefix D:/delete run dev"`. Without `PORT=8080` the app's `PORT=5174` leaks into dev-api and the API lands on the Studio port. It shares ports 8080/5173 with the other project, so run one at a time.
- **The dev-api does not reload on change:** restart `npm run dev` after editing `server.mjs`.
- **Web Builder (GrapesJS, by a teammate) lives in `web-builder/`.** Merged from `f/webBuilder` into `main` on 2026-11-29 (only its 18 files were added; no conflicts) and `max-branch` follows `main`. It is a separate npm project (not in the root workspaces): run `npm install` inside `web-builder/`, then launch config `web-builder` (**:5176**, `--strictPort`). The port was 5173 and clashed with the participant app; changed on `f/webBuilder` in `8a458a1`. It reads `AI_API_KEY` / `AI_BASE_URL` from the repo-root `.env` (one level up). It reads `AI_API_KEY` / `AI_BASE_URL` from the repo-root `.env` (one level up). The copy does not follow the branch: re-run the `git archive` line to refresh it.
- **The desktop app can stop all preview servers at once** ("was stopped by the app" in `preview_list`). If a page will not load, run `preview_list` and restart `dev-api`, `participant`, `studio`.
- **Git Bash collapses `\\` in heredocs:** `\b` became a backspace character in a JS regex once. Write files with the Write/Edit tools, not `cat <<EOF` / inline Python with escapes.
- **Playwright CLI** is installed locally (not global): `.claude/playwright/node_modules/.bin/playwright-cli open|goto|snapshot|click <ref>|fill <ref> "text" --submit|screenshot --filename=.playwright-cli/x.png|resize 1440 900|console error|close`. It uses the installed Chrome. Screenshots and logs go to `.playwright-cli/` (git-ignored).
- Python on this machine prints with cp1251: printing Slovak/German text can crash a script after the work is done. Write to files or avoid printing.

## 6b. Git

- Repo: `github.com/nvrsocial/Roomly`. Working branch `max-branch`.
- **2026-11-29: `main` was replaced with this project** at the team's request. Before that `main` held a different project (a Spring Boot backend in the repo root, `com.roomly.app`, by nvrsocial and Artyom Ohorodnyk, last commit `9091d5c`) with no common history. It was not force-pushed: a merge commit with parents `9091d5c` (old main) + `max-branch` and the tree of `max-branch` was pushed as a fast-forward, so the old code is still in `main`'s history (`git show 9091d5c`, `git checkout 9091d5c -- src`).
- `target/` (old Maven build) and `.idea/` (IntelliJ settings) were committed by mistake in "improved ui"; they are untracked now and in `.gitignore`. They held only env-var references with dev defaults, no real secrets.

## 7. Next steps

1. Ask the user whether to commit the branch `restyle-light-ux`.
2. Not checked yet: coupons (Studio setup + scanner, participant Coupons tab and demo sign-in, see 4b), Studio on narrow screens, the New Event wizard, the Technician page in the new look.
3. GUIDE.md still describes the old numbered menu (1–8); update it when the new layout is accepted.
4. Keep this file updated: status, decisions, gotchas.
