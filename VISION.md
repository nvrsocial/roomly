# EventScape — Product Vision & Project Skeleton (v2)

> 2026-11-28 · Supersedes the earlier vision where it conflicts with it. `docs/SPEC.md` stays as the detailed reference for features that remain in scope; **the venue map (3D and 2D) is out of scope for now** and may return later as an optional block.
>
> Screens for all three roles: `mockup/skeleton.html` (served at `http://localhost:5180/skeleton.html`).

---

## 1. What changed (feedback from the challenge owners)

| Topic | Decision |
|---|---|
| Roles | Three profiles: **Participant**, **Admin**, **Technician**. |
| Admin | Creates the event, builds the agenda, imports attendees, and **runs the event live** (e.g. "Dinner is 10 min late"). |
| Technician | Owns the technical setup of each event site. **Goal: the Admin can do all of it alone** through a **block-based site builder** and **AI help**. The Technician role stays for advanced settings and integrations. |
| Map | **Removed for now.** Rooms are text (name, building, floor, short directions). |
| Concurrent events | **Several events can run on the same day/time.** Every screen is scoped to one event, with an event switcher. |
| AI | Two assistants: **Admin copilot** and **Participant chatbot**. All AI runs **server-side via API**. |
| Registration | Stays on the company's **existing registration site**. The Admin **imports** registrations (counts, names, emails, …) into EventScape through an import interface. |
| Audience | **~80% internal** events (employees, known company venues, 20–50 people) and **~20% external** events (hackathons, conferences, 300+ people, outside venues). |
| Languages | **Every event (internal and external) offers Slovak, English and German**; each participant picks their language. |
| Frontend | **React.** |

---

## 2. One product, two event audiences

The first question when creating an event is **"Who is this event for?"** The answer sets a **template** (preset blocks, login method, defaults). Same codebase, same site URL pattern (`/e/{slug}`).

| | Internal (~80%) | External (~20%) |
|---|---|---|
| Typical | Team day, training, all-hands, workshop · 20–50 people | Hackathon, conference, partner day · 100–300+ people |
| Participant login | **Corporate Microsoft account** (Entra ID), one click | **Personal link** from email; **short code** as fallback |
| Attendee source | Import from the registration site, or an Outlook group | Import from the registration site |
| Venue | Picked from the **company venue list** (address, rooms, Wi-Fi, directions pre-filled) | New venue; Admin fills it with AI help |
| Branding | Company default theme | Custom event theme (logo, colours, cover) |
| Default blocks | Now & Next · Agenda · Announcements · Materials · AI chat · Practical info | + Travel & international info · FAQ · Contacts · Sponsors/partners · Teams & judging (hackathon) · Feedback |
| Languages | SK · EN · DE (participant chooses) | SK · EN · DE (participant chooses) |
| Typical setup time | ~5 min | ~15–20 min |

Implementation: `events.audience ∈ {internal, external}` + `events.type` + `events.size` → `templates` table (block list + settings). Changing audience later re-suggests blocks but never deletes content.

---

## 3. Roles and permissions

| Capability | Participant | Admin | Technician |
|---|:-:|:-:|:-:|
| See event site, agenda, live changes, materials, AI chat | ✓ | ✓ (preview) | ✓ (preview) |
| Create event, choose audience/template | – | ✓ | ✓ |
| Edit agenda, speakers, info, materials | – | ✓ | ✓ |
| Import attendees from registration site | – | ✓ | ✓ |
| Live control (delay, move, announce, cancel) | – | ✓ | ✓ |
| Site builder: add/arrange/configure blocks, theme | – | ✓ | ✓ |
| Advanced: custom domain, theme code, integrations & API keys, AI limits, data retention, webhooks, logs | – | – | ✓ |
| Manage users & roles | – | – | ✓ (or org owner) |

Studio users log in with Entra ID. Roles are per organisation and can be narrowed per event.

---

## 4. Participant — flow and functions

**Entry**
1. *Internal:* open link/QR → **Sign in with company account** (Entra ID) → done. *External:* tap **Open my event guide** in the welcome email (personal token) → done; fallback: enter 6-char code.
2. **My events** (only if the person is attending more than one event that day or week): list with status (*Now*, *Today 14:00*, *Tomorrow*). Tap one → that event's site. Switcher in the header to change event.
3. **First visit:** choose language **SK / EN / DE** (pre-selected from profile or browser), optional **Larger text**. Then Home.

**Home (blocks configured by Admin; default order)**
- **Announcements** banner (live).
- **Now**: sessions running now; parallel sessions side by side; each shows room as text.
- **Next**: next sessions; delayed items show the **new time and the old time struck through** with a label (e.g. *Dinner +10 min*).
- Quick tiles for other enabled blocks (Agenda, Materials, Info, Ask AI, …).
- Phase-aware: before (countdown, practical info, plan your day) · during (now/next) · after (thank you, materials, feedback).

**Agenda**: day list, parallel sessions grouped, filters (track/room/my ⭐), ⭐ my sessions, live times. **Add to Outlook** for one session / my sessions / whole event.

**Session detail**: title, time (live), room (building, floor, short directions text), description, speakers, materials (locked until after the talk), **Join in Teams** (hybrid), **Add to calendar**, ⭐.

**Ask (AI chatbot)**: answers only about this event, in the participant's language, **only from real event data** (agenda incl. live delays, announcements, info blocks, uploaded documents, admin answers) and shows the source under each answer. Can open a session, add to calendar, show practical info. If it does not know, it says so and **offers to send the question to the organizers**; the participant confirms, and gets the answer later in the same chat (+ notification). Full rules in §7.1.

**Materials / after**: slides per session, photos, feedback (1-tap rating), certificate (if enabled).

**Settings**: language SK/EN/DE, larger text, high contrast, notifications, switch event, sign out.

---

## 5. Admin — flow and functions

1. **Events overview**
   - Today's timeline showing **concurrent events** side by side; list of upcoming/drafts with readiness %.
   - **+ New event**; quick **Live** entry for events happening now.
2. **New event wizard** (one screen, then details)
   - **Who is it for?** Internal / External.
   - **Type** (Team day, Training, Workshop, Hackathon, Conference, Other) and **size**.
   - **Date & time** (single or multi-day). Overlapping events are allowed; the wizard shows "2 other events run at this time" as info, and warns only if the **same room** is double-booked.
   - **Venue**: internal → pick from company venues/rooms; external → new venue (name, address).
   - Languages: SK · EN · DE preselected (can disable one).
   - Or **describe it to AI** in one sentence → draft with all fields → confirm.
3. **Attendees — import from registration site**
   - Source: **Registration site (API)** · **Upload export (CSV/Excel)** · **Outlook group** (internal).
   - Step 1 connect/upload → Step 2 **match columns** (auto-suggested: name, email, language, company, diet, custom) → Step 3 **preview** (new / updated / duplicates / invalid emails) → **Import**.
   - **Sync** button and auto-sync (every 15 min for API sources); last sync time, counts (registered, by language, internal/external).
   - Per attendee: resend invite, revoke link, remove. External events: welcome email with personal link is sent automatically on import (can be turned off).
4. **Agenda**
   - **Paste table** (Excel/Outlook/slides), **From text with AI**, **+ Add session** form.
   - Day timeline by room; conflict warnings (same room, same speaker).
   - Session fields: title (SK/EN/DE with auto-translate), time, room, speakers, description, Teams link, materials.
5. **Site builder** (the "technical" part, simplified for the Admin) — see §6.
6. **Publish**: link, QR (PDF for posters/badges), **Share to Teams**, **Outlook invitation**; readiness checklist.
7. **Live control** (phone-friendly, per event; switcher if several events are live)
   - List of today's sessions with status. Per session: **+5 / +10 / +15 min**, **Change time**, **Move room**, **Cancel**. Option *shift all following sessions*.
   - **Announcement**: text → AI translates to SK/EN/DE → choose audience → send (banner + push).
   - Every change reaches participants in ≤ 2 s and shows as "*Dinner +10 min*" with the old time struck through. Undo for 30 s.
   - Inbox: questions the chatbot couldn't answer → answer once → added to the event's knowledge.
8. **After**: publish materials, send thank-you + feedback, simple insights (attendance, top questions, ratings), **Duplicate as template**.

**Admin AI copilot** (side panel on every page)
- "Create a team day for 30 people on 4 June in Košice, room K2" → event draft.
- "Add lunch 12:00–13:00 and move the workshop after it" → agenda changes.
- "Dinner is 10 minutes late, tell everyone" → delay + translated announcement.
- "Add a block with parking and Wi-Fi info" → builder change.
- Always shows a **preview of changes → Apply / Discard**. Never applies silently.

---

## 6. Site builder (blocks)

Each event site is an **ordered list of blocks**. The template creates the initial list; the Admin adds, removes, reorders, and configures blocks; AI can do it from a sentence.

**Block catalog (v1)**

| Block | Content / settings | Data source |
|---|---|---|
| Hero | Title, date, venue text, cover image, countdown on/off | Event |
| Announcements | Live banner | Live control |
| Now & Next | Count of items, show rooms | Agenda |
| Agenda | Default view (list/by room), filters, ⭐ on/off | Agenda |
| Speakers | Grid/list | Speakers |
| Practical info | Rich text: address, directions, parking, Wi-Fi, dress code | Manual / AI |
| Rooms & directions | List of rooms with building/floor/text directions (replaces map) | Venue |
| Food | Menu, times, diets | Manual |
| Travel & international | Hotels, airport, transport, phrases | Manual / AI |
| FAQ | Q&A pairs | Manual / AI from documents |
| Contacts | People, phone, email, emergency | Manual |
| Materials | Slides, photos, recordings | Uploads |
| AI chat | Greeting, suggested questions | Knowledge base |
| Teams & judging | Teams, criteria, timeline (hackathon) | Manual |
| Sponsors / partners | Logos + links | Uploads |
| Feedback | Rating + comment | Built-in |
| Custom text / image / link / embed | Free content | Manual |

**Builder UI**: left = block library; centre = live phone preview (switch SK/EN/DE); right = settings of the selected block; top = **AI prompt** ("Make it look more festive", "Add FAQ from this PDF"); **Theme** (internal: company default; external: logo, colours, cover). Every block has `visibleIn` (before/during/after) and `audience` (all/attendees only).

**Technician extras**: custom CSS/theme tokens, custom domain, block visibility rules, integration settings, export/import site as JSON.

---

## 7. AI (via API)

- All AI calls go through backend endpoints; the provider API key is stored server-side only (Technician sets it in *Integrations*). Model: Claude via Anthropic API (configurable).
- **Participant chatbot** — see §7.1.
- **Admin copilot** — see §7.2.
- **Helpers**: translate SK⇄EN⇄DE, parse agenda from table/text, column mapping suggestions for imports, FAQ generation from documents.
- Limits & logging per event (Technician settings).

### 7.1 Participant chatbot — grounded answers and escalation to the Admin

**Knowledge sources (the only allowed sources):**
1. Structured event data, read live via tools: agenda with current times/delays/room changes, rooms (text directions), speakers, active announcements.
2. Content of the event's site blocks (practical info, food, FAQ, contacts, travel…).
3. Documents the Admin uploaded to the event (PDF/DOCX), chunked and embedded in pgvector.
4. Answers the Admin gave to earlier unanswered questions.

**Grounding rules (enforced in the system prompt and in code):**
- The bot answers **only** from the sources above. No general-knowledge guesses about the event (times, places, menu, Wi-Fi, parking…).
- Every answer shows its **source** ("From the agenda", "From the organizers' announcement 18:02", "From document *Guest guide.pdf*").
- Time-sensitive answers always come from a tool call (`get_now`, `get_session`), never from cached text, so delays such as "Dinner +10 min" are reflected.
- If retrieval returns nothing relevant (similarity below threshold) or the tool result does not contain the answer, the bot must **not** answer the question. It replies: *"I don't have this information yet. Shall I send your question to the organizers?"* with buttons **Send to organizers** / **No, thanks**.
- Questions outside the event (weather, general tech questions…) are politely declined.

**Tools:** `get_now`, `search_sessions`, `get_session`, `get_info(blockKind)`, `search_documents(query)`, `add_to_calendar(sessionId)`, `create_admin_question(question, lang)` — the last one is called **only after the participant taps "Send to organizers"**.

**Escalation flow:**
```
Participant asks → bot finds no grounded answer → "Shall I send it to the organizers?"
   → participant taps Send → unanswered_question created (event, attendee, question, language, chat context)
   → Admin is notified: red badge "Questions (N)" in Studio + Live panel, optional push/e-mail/Teams to on-duty admins
   → Admin opens Inbox → sees question (+ AI-suggested answer draft if partial info exists) → writes/edits answer
      → [Reply to this person] and/or [Add to event knowledge] (default: both) and/or [Turn into announcement for everyone]
   → participant gets the answer in the same chat thread + notification ("Organizers answered your question")
   → if added to knowledge, the bot answers the same question for everyone from now on
```
- Duplicate questions are grouped ("3 people asked about parking") so the Admin answers once.
- Status per question: `new → in_progress → answered | dismissed`; dismissed questions get a polite closing message to the participant.
- Guests without login (external public mode) can still send questions; they see the answer only while their browser session lasts.

### 7.2 Admin copilot — helps build and run the event site

Side panel on every Studio page, aware of the current event and page. Everything it does is returned as a **change set** (create/update/delete operations) rendered as a preview → **Apply / Edit / Discard**. Nothing is saved without Apply.

| Admin says | Copilot prepares |
|---|---|
| "Team day for 30 people on 4 June in Košice, room K2, workshops after lunch" | Event draft: audience, type, date, venue, template, empty agenda slots |
| *(pastes an email with the program)* | Sessions with times, rooms, speakers, SK/EN/DE titles |
| "Add a parking and Wi-Fi block at the top" | New Practical-info block, filled from the venue record, moved to position 1 |
| "Make an FAQ from this PDF" | FAQ block with Q&A pairs, each linked to the document |
| "What's missing before I publish?" | Readiness checklist with one-click fixes |
| "Dinner is 10 minutes late, tell everyone" | Session +10 min + announcement in SK/EN/DE |
| "Answer the parking question: garage K2, level −1" | Answer to the grouped unanswered questions + knowledge entry |

The copilot has write tools only for the current event and only within the Admin's permissions; all applied change sets go to `audit_log` with undo.

---

## 8. Registration import (integration with the existing registration site)

- Connector types: **REST API** (pull with API key/OAuth; optional webhook push), **file export** (CSV/XLSX), **Outlook/Entra group** (internal).
- Field mapping saved per source; dedupe by email; updates overwrite changed fields; removals mark attendee as *cancelled* (not deleted).
- Import log: who, when, counts, errors; downloadable error report.
- Interface on the registration side is theirs; we need from them: endpoint (or export format), auth method, field list.

---

## 9. Architecture

```
React (Vite, TS)                         Spring Boot 4.2 (Java 21)                 External
┌──────────────────────┐   REST/JSON   ┌──────────────────────────────┐   ┌──────────────────────┐
│ apps/participant     │──────────────►│ API (springdoc OpenAPI)      │──►│ Registration site API │
│ apps/studio          │◄── SSE ───────│ Live events (SSE)            │   │ Microsoft Entra ID    │
│  (admin+technician)  │               │ Security: Entra ID + tokens  │──►│ Microsoft Graph       │
│ packages/ui, blocks, │               │ Jobs: sync, emails (JobRunr) │   │ (Outlook, Teams, mail)│
│  api-client          │               │ AI: Spring AI → Anthropic    │──►│ Anthropic API         │
└──────────────────────┘               │ Files: S3/MinIO              │   └──────────────────────┘
                                       └──────────────┬───────────────┘
                                                      ▼
                                         PostgreSQL 17 + pgvector (Flyway)
```

- **Frontend**: React 19, TypeScript, Vite, React Router, Tailwind + Radix UI, TanStack Query, Zustand, i18next (sk, en, de), PWA. pnpm monorepo: `apps/participant`, `apps/studio`, `packages/ui`, `packages/blocks` (block renderers shared by participant site and builder preview), `packages/api-client` (generated from OpenAPI).
- **Backend**: the existing `roomly` Spring Boot app (Java 21, Spring Boot 4.2, JPA, Flyway, PostgreSQL 17). Add: Spring Security + OAuth2 (Entra ID), springdoc-openapi, Spring AI (Anthropic + PgVectorStore), JobRunr, Apache POI/OpenCSV, Microsoft Graph SDK, Bucket4j.
- **Realtime**: Server-Sent Events, channel per event (`/api/events/{id}/stream`).
- **Local dev**: `compose.yaml` with `pgvector/pgvector:pg17`, `minio`, `mailpit`.

### Backend packages (proposal)
`event` · `template` · `block` · `session` (agenda) · `venue` (rooms as text) · `attendee` · `importer` (connectors, mapping, sync) · `live` (delays, announcements, SSE) · `ai` (chatbot, copilot, helpers, knowledge) · `material` · `auth` · `notify` (email/push/Teams) · `admin` (users, roles, settings).

### Core tables (delta vs `SPEC.md` §9)
- `events` + `audience`, `type`, `size`, `languages` (default `{sk,en,de}`), `template_id`, `theme`.
- `templates(id, audience, type, blocks jsonb, settings jsonb)`.
- `site_blocks(id, event_id, kind, position, config jsonb, content jsonb /*per language*/, visible_in[], audience)`.
- `sessions` + `delay_min`, `status (scheduled|live|done|cancelled)`, `original_start_at`.
- `registration_sources(id, org_id, kind, config jsonb /*secrets encrypted*/, field_map jsonb, auto_sync bool, last_sync_at)`, `import_runs(id, source_id, event_id, started_at, added, updated, cancelled, errors jsonb)`.
- `rooms(id, venue_id, name, building, floor, directions jsonb)` — no geometry.
- `knowledge_chunks(id, event_id, source_kind /*block|document|admin_answer|session*/, source_id, lang, content, embedding vector)`.
- `chat_threads(id, event_id, attendee_id?, lang)`, `chat_messages(id, thread_id, role, content, sources jsonb, created_at)`.
- `unanswered_questions(id, event_id, thread_id, attendee_id?, question, lang, group_key, status, answer, answered_by, added_to_knowledge bool, created_at, answered_at)`.
- Map tables from `SPEC.md` (floors, polygons, anchors) are **not created** now.

### Key endpoints (first iteration)
`POST /api/events` · `GET /api/events?date=` (concurrent events) · `PATCH /api/events/{id}` · `GET|PUT /api/events/{id}/blocks` · `POST /api/events/{id}/sessions` · `POST /api/events/{id}/sessions/import` · `POST /api/events/{id}/live/delay` · `POST /api/events/{id}/announcements` · `GET /api/events/{id}/stream` (SSE) · `POST /api/import/sources` · `POST /api/import/sources/{id}/preview` · `POST /api/import/sources/{id}/run` · `POST /api/ai/chat` · `POST /api/ai/copilot` · `GET /api/public/e/{slug}` · `POST /api/public/e/{slug}/auth/token|code`.

---

## 10. Build order (skeleton first)

1. Monorepo + Spring Boot API skeleton, Flyway `V1__init.sql` (events, templates, site_blocks, sessions, rooms, attendees, sources, announcements), OpenAPI → generated client, i18n sk/en/de.
2. Studio: events overview (concurrent events) + New event wizard (audience, type, size, venue, languages) + templates.
3. Studio: agenda (paste table + form) · Participant: Home (Now & Next), Agenda, Session detail.
4. Live control: delay / move / cancel / announcement → SSE → participant updates.
5. Attendee import (CSV first, then API connector) + participant login (Entra ID internal, token/code external).
6. Site builder (block list, preview, settings) + template presets.
7. AI: participant chatbot (agenda + info) → admin copilot (change sets) → translate helper.
8. Materials, feedback, after-event, duplicate as template, Technician settings.

## 11. Open questions
- Registration site: API or file export? Auth method? Field list?
- Company venue list: is there a source (e.g. Outlook room resources via Graph) we can import from?
- Do internal participants always have Entra ID accounts (contractors, guests from other DT companies)?
- Push notifications vs email vs Teams for internal events — which is preferred?
