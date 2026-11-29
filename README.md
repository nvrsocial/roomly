# EventScape — Deutsche Telekom Digital Event Experience (MVP Skeleton)

Browser-based, zero-install digital event platform implementing [VISION.md](VISION.md) with Deutsche Telekom design system (`#E20074` Telekom Magenta, DT Dark Hackathon + DT Light Corporate themes).

## Workspace Structure

- `apps/participant` (`:5173`) — Participant web app (Auth gate, Home blocks, Parallel Agenda + `.ics` Outlook export, Session detail + Teams join, Materials & Attendance Certificate, Grounded AI Chat + Organizer Escalation, Settings `SK/EN/DE`, Larger Text, High Contrast)
- `apps/studio` (`:5174`) — Admin & Technician Studio (Concurrent Events Overview, 1-screen New Event Wizard, Live Control with `+5/+10/+15m` delays + 30s Undo + multilingual Announcements over SSE, Agenda Editor + Paste Table, 3-column Site Builder with Live Mobile Preview, CSV/API Attendee Import, Questions Inbox, Technician Integrations, docked Admin AI Copilot with Apply/Discard Change Sets)
- `packages/types` — Shared TypeScript domain contracts
- `packages/i18n` — `SK`, `EN`, `DE` dictionary + React provider
- `packages/ui` — Deutsche Telekom Design System (`theme.css`, `Button`, `Card`, `Badge`, `TimeDisplay`, `.ics` builder)
- `packages/blocks` — 17 reusable block renderers shared between Participant Home and Studio Site Builder
- `packages/api-client` — REST + SSE (`EventSource`) client + `TECH FORWARD 2027` & concurrent `AI & Cloud Team Day Košice` seed data
- `services/dev-api` (`:8080`) — Instant zero-dependency Node 22 REST + SSE backend with local JSON persistence (`.data/eventscape-dev-db.json`) so the full demo works immediately without Docker/Java
- `backend/` — Spring Boot 4.2 (Java 21) + Flyway (`V1__init.sql`, `V2__seed_tech_forward.sql`) + PostgreSQL 17 `pgvector` + `springdoc-openapi` + modular domain packages (`event`, `template`, `block`, `session`, `venue`, `attendee`, `importer`, `live`, `ai`, `material`, `auth`, `notify`, `admin`)
- `compose.yaml` — Full production/dev stack (`pgvector/pgvector:pg17`, `minio`, `mailpit`, `backend`)

## Quick Start (Hackathon Demo — Instant)

```bash
npm install
npm run dev
```

- Participant app: `http://localhost:5173` (Demo code `TF2027` or `AI2026`, or 1-click Demo Pass)
- Studio app: `http://localhost:5174`
- Dev API + SSE: `http://localhost:8080/api/health`

## Full Spring Boot + PostgreSQL Stack (Docker)

When Docker Desktop is running:

```bash
docker compose up --build
```

Then keep running `npm run dev:participant` and `npm run dev:studio` (both proxy `/api` to `localhost:8080`). Swagger UI will be available at `http://localhost:8080/swagger-ui/index.html`.
