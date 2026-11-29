# Roomly

Backend for running events: users and roles, events with `INTERNAL` / `EXTERNAL` categories,
participant registration and CSV/JSON import, a per-user inbox for organizer messages,
announcements (scheduled + live over WebSocket) and QR meal vouchers.

Stack: Java 21, Spring Boot 4.2, Spring Security (JWT, HS256), Spring Data JPA, PostgreSQL 17, Flyway,
springdoc-openapi, Testcontainers.

## Quick start (local)

```bash
docker compose up -d          # PostgreSQL on localhost:5432
./mvnw spring-boot:run        # app on http://localhost:8080, profile "dev" by default
```

The `dev` profile:

- creates the first admin `admin@roomly.local` / `admin12345` if no admin exists;
- seeds demo data (users `anna@roomly.local`, `peter@roomly.local`, `maria@roomly.local`, password `password123`,
  two published events and one draft, registrations, a meal voucher, an announcement, an inbox message);
- uses a built-in JWT secret and does not enforce the meal voucher date.

Swagger UI: http://localhost:8080/swagger-ui.html. Ready-made requests: [`test.http`](test.http)
(IntelliJ HTTP Client, "Run All").

## Run in Docker

```bash
cp .env.example .env          # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose --profile app up --build
```

The image runs with the `prod` profile: no demo data, Swagger disabled unless `SWAGGER_ENABLED=true`.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | `dev` | `dev` or `prod` |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | local compose database | PostgreSQL connection |
| `JWT_SECRET` | dev-only value in `dev` | HS256 secret, at least 32 bytes; required outside `dev` |
| `JWT_TTL` | `PT1H` | Access token lifetime |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | empty (dev: see above) | First admin, created only if no admin exists |
| `APP_CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:5173` | Allowed frontend origins (REST and WebSocket) |
| `APP_TIME_ZONE` | `Europe/Bratislava` | Zone used for "today" when scanning meal vouchers |
| `SWAGGER_ENABLED` | `false` in `prod` | Expose `/swagger-ui.html` and `/v3/api-docs` |

## Roles

- `USER` – sees published events, registers for them, reads own inbox, announcements and meal vouchers.
- `ADMIN` – everything under `/api/admin/**`: users, events, participants and import, messages,
  announcements, meal vouchers and scanning.

Role and `enabled` are re-read from the database on every request, so demoting or disabling a user
takes effect immediately, even for already issued tokens.

## API overview

| Area | User endpoints | Admin endpoints |
|---|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login` | |
| Profile | `GET/PATCH /api/users/me`, `PUT /api/users/me/password` | `/api/admin/users` CRUD, `PUT /{id}/password` |
| Events | `GET /api/events`, `GET /api/events/{id}` | `/api/admin/events` CRUD, `PATCH /{id}/status` |
| Registration | `POST/GET/DELETE /api/events/{id}/registration`, `GET /api/users/me/registrations` | `/api/admin/events/{id}/participants` list/add/status/delete, `POST .../import` (multipart `file`, `.csv` or `.json`) |
| Inbox | `GET /api/inbox`, `GET /api/inbox/unread-count`, `GET/PATCH/DELETE /api/inbox/{id}`, `POST /api/inbox/read-all` | `/api/admin/messages` CRUD; send to `recipientIds`, `broadcast` or `toRegistered` |
| Announcements | `GET /api/events/{id}/announcements` | `/api/admin/events/{id}/announcements`, `/api/admin/announcements/{id}` |
| Meals | `GET /api/users/me/meal-vouchers`, `GET .../{id}/qr` (PNG) | `POST/GET /api/admin/events/{id}/meal-vouchers`, `.../stats`, `POST /api/admin/meal-vouchers/scan` |

Event status flow: `DRAFT -> PUBLISHED -> CANCELLED | FINISHED` (a draft can also be cancelled).
Cancelled and finished events are read-only.

### Live announcements

STOMP over WebSocket at `/ws`; subscribe to `/topic/events/{eventId}/announcements`.
Only announcements with audience `ALL` of non-draft events are pushed; `PARTICIPANTS` announcements are
available through the REST endpoint to registered participants only.

### Participant import format

CSV (comma or semicolon, header required) or JSON (array, or `{"participants": [...]}`).
Recognised columns: `email` (required), `first_name`/`firstName`, `last_name`/`lastName`, `phone`, `company`.
Valid rows are imported, invalid and duplicate rows are reported back with their row number.
See `src/test/resources/participants.csv` and `participants.json`.

### Errors

All errors share one JSON shape:

```json
{"timestamp": "...", "status": 400, "error": "Bad Request", "message": "Validation failed",
 "path": "/api/auth/register", "fieldErrors": {"email": "must be a well-formed email address"}}
```

## Tests

```bash
./mvnw verify                 # unit + integration tests, Docker required for Testcontainers
```

## Database migrations

Flyway scripts live in `src/main/resources/db/migration`. `V8__seed_demo_data.sql` only inserts data when
the placeholder `seed_demo_data` is `true` (set in the `dev` profile).
