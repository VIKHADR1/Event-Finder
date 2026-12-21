# CampusPulse Project Guide

This guide describes the project as implemented in the repository. It covers the application structure, runtime architecture, data model, core workflows, security controls, local development, and deployment assumptions.

## 1. Product overview

CampusPulse is a campus event discovery and attendance application. Students browse and save approved events, register or join waitlists, check in, and track attendance points. Organizers manage their own event rosters. Faculty administrators review event submissions, moderate reported comments, manage rosters, and configure event approval and participation settings.

The application is a single Next.js web application backed by PostgreSQL. There is no separate API service: server-rendered pages, route handlers, authentication, and database access run in the Next.js application.

## 2. System architecture

```mermaid
flowchart LR
    Browser[Browser]
    Next[Next.js application]
    Auth[Auth.js]
    Drizzle[Drizzle ORM]
    DB[(PostgreSQL)]
    Local[(Local uploads)]
    S3[(S3-compatible object storage)]

    Browser -->|Pages and UI actions| Next
    Next --> Auth
    Next --> Drizzle
    Drizzle --> DB
    Next -->|Local development or fallback| Local
    Next -->|Optional production storage| S3
```

### Request lifecycle

1. The browser requests a page or posts an action to a Next.js route handler.
2. Server components and handlers use Auth.js to resolve the current session where authentication is required.
3. Inputs are parsed with Zod schemas. The action endpoint also validates request origin, content type, and JSON body size.
4. Domain functions in `lib/` apply permissions and business rules.
5. Drizzle issues parameterized PostgreSQL queries. Database constraints, indexes, triggers, and transactions enforce important invariants.
6. Route handlers return JSON, CSV, or media responses; pages render server-side and use client components for interactive actions.

### Important entry points

| Area | Entry point | Responsibility |
| --- | --- | --- |
| Discover feed | `app/page.tsx` | Reads filters and renders the event feed |
| Event detail | `app/events/[id]/page.tsx` | Shows an event, admission controls, comments, and authorized review controls |
| New event | `app/events/new/page.tsx` | Presents the event form and approval expectations |
| Dashboard | `app/dashboard/page.tsx` | Shows a member's RSVPs, attendance, points, and submitted events |
| Admin/organizer console | `app/admin/page.tsx` | Event review queue, reported comments, rosters, and admin settings |
| Action API | `app/api/actions/route.ts` | Handles sign-up, event creation, RSVP, check-in, saves, comments, moderation, and settings |
| Roster export | `app/api/report/[id]/route.ts` | Exports an authorized event roster as CSV |
| Media API | `app/api/media/[user]/[id]/route.ts` | Finalizes user uploads and serves processed cover images |
| Authentication API | `app/api/auth/[...nextauth]/route.ts` | Exposes Auth.js handlers |

## 3. Repository structure

```text
app/                 Next.js App Router pages, layouts, error states, and route handlers
  admin/             Faculty-admin and organizer consoles; roster pages
  api/               Actions, authentication, media, and CSV export endpoints
  dashboard/         Member dashboard
  events/            Event details and event creation
  login/             Sign-in and demo sign-up UI
  profile/           Member profile
components/          Shared navigation, event cards/lists, UI, and client mutations
db/                  Drizzle schema, migrations, database scripts, and demo seed
  migrations/        PostgreSQL migration SQL and Drizzle metadata
lib/                 Domain logic, validation, feed queries, auth helpers, media, and time
public/              Static images and people photos
scripts/             Local demo bootstrap script
tests/               Unit/rule, database integration, and browser tests
```

### Key shared modules

| File | Purpose |
| --- | --- |
| `db/schema.ts` | PostgreSQL table, enum, index, and check-constraint definitions |
| `db/index.ts` | Postgres.js connection pool and Drizzle database instance |
| `lib/domain.ts` | Permission checks, RSVP/check-in transactions, points, and tag helpers |
| `lib/feed.ts` | Approved-event feed query, filtering, sorting, and cursor pagination |
| `lib/validation.ts` | Zod schemas for users, event forms, actions, media, and feed filters |
| `lib/http.ts` | Request-origin checking and consistent API error responses |
| `lib/limits.ts` | Database-backed rate limits and university-domain configuration |
| `lib/media.ts` | Local or S3-compatible image upload processing and retrieval |
| `lib/roster.ts` | Roster access and CSV-safe output helpers |
| `auth.ts` | Auth.js credentials/optional OIDC configuration and session-to-member lookup |

## 4. Technology stack

| Concern | Technology |
| --- | --- |
| Runtime | Node.js 22.18+ |
| Web framework | Next.js 16 App Router |
| UI | React 19, TypeScript, Tailwind CSS 4, Lucide icons |
| Authentication | Auth.js v5 credentials provider, optional OpenID Connect |
| Validation | Zod |
| Database | PostgreSQL 18; `pg_trgm` extension for substring search |
| ORM and driver | Drizzle ORM / Drizzle Kit, Postgres.js |
| Password hashing | `@node-rs/argon2` |
| Image processing | Sharp |
| Object storage | Optional AWS SDK-compatible S3 or R2 |
| Tests | Node test runner through `tsx`; Playwright Core for browser tests |
| Local services | Docker Compose for PostgreSQL |

## 5. Database design

The canonical typed schema is `db/schema.ts`; SQL migrations under `db/migrations/` define the deployed database, including custom SQL triggers and indexes. PostgreSQL stores timestamps with timezone. The application stores/compares instants in UTC and formats event times for the configured campus timezone.

```mermaid
erDiagram
    USERS ||--o{ EVENTS : creates
    USERS ||--o{ REGISTRATIONS : joins
    EVENTS ||--o{ REGISTRATIONS : has
    EVENTS ||--o{ EVENT_TAGS : tagged_with
    TAGS ||--o{ EVENT_TAGS : labels
    USERS ||--o{ SAVED_EVENTS : saves
    EVENTS ||--o{ SAVED_EVENTS : saved_by
    USERS ||--o{ EVENT_COMMENTS : writes
    EVENTS ||--o{ EVENT_COMMENTS : discusses
    USERS ||--o{ POINT_LEDGER : earns
    EVENTS ||--o{ POINT_LEDGER : awards
    REGISTRATIONS ||--o{ CHECKIN_REQUESTS : records
    USERS ||--o{ CHECKIN_REQUESTS : performs
```

### Tables

| Table | Contents and role |
| --- | --- |
| `users` | Unique email and optional student ID; name, faculty, year, role, optional password hash and avatar |
| `events` | Event content, schedule, location, creator, review status, cover URL, points, registration configuration, and derived occupied-seat count |
| `registrations` | One row per event/member pair; registration state, waitlist ordering timestamp, check-in time, and unique check-in code |
| `tags` | Deduplicated tag names |
| `event_tags` | Many-to-many event/tag association |
| `saved_events` | Many-to-many member/event saved list |
| `event_comments` | Event discussion, with report and hidden/moderation flags |
| `point_ledger` | Append-only signed point awards and reversals, with reason and awarding staff member |
| `checkin_requests` | Idempotency record for check-in changes, including no-op requests |
| `settings` | Single-row campus settings: minimum verified events and organizer auto-approval |
| `rate_limits` | Atomic counters and expiry timestamps for application rate limits |

### Enumerated states

- `role`: `STUDENT`, `ORGANIZER`, `FACULTY_ADMIN`
- Event review status: `PENDING_REVIEW`, `APPROVED`, `REJECTED`
- Registration/attendance status: `REGISTERED`, `WAITLISTED`, `CANCELLED`, `CHECKED_IN`
- Point category: `PARTICIPATION`, `ORGANIZER`

### Relationships and integrity rules

- Events, registrations, saved events, comments, point entries, tags, and check-in requests reference their parent records through foreign keys.
- Unique constraints prevent duplicate emails, student IDs, event registrations, saved-event pairs, tag names, check-in codes, and ledger idempotency keys.
- Event checks require a positive event duration, positive points, a valid deadline, and an occupied count within the configured capacity.
- Registration checks require a check-in timestamp exactly when status is `CHECKED_IN`.
- A PostgreSQL trigger maintains `events.occupied` when a registration enters or leaves the active (`REGISTERED`/`CHECKED_IN`) states.
- A PostgreSQL trigger rejects update/delete/truncate operations on the point ledger. Corrections are appended as compensating signed entries rather than rewriting history.
- Search uses GIN trigram indexes for event text and tag names. Feed indexes support status/time, popularity, points, newest-first, and creator queries.
- Waitlist ordering uses `queued_at` and the registration ID as tie-breaker.

### Concurrency and points

Admission, cancellation, waitlist promotion, and check-in lock the event row inside a database transaction. This serializes seat changes for a given event. A unique event/member registration index provides a second line of protection against duplicate registrations. When a registered attendee cancels, the oldest waitlisted member is promoted in the same transaction.

Check-in requests require an idempotency key and lock the registration. The same key cannot safely be reused for a different member/staff/presence value. Verified check-ins append a positive ledger entry; reversing one appends a negative entry. The unique key prevents a repeated request from awarding the same points twice.

## 6. How the main workflows work

### Sign-in and roles

- Credentials are checked against the configured university email domain and stored password hash.
- Password self-sign-up is available only when `DEMO_MODE=true`.
- If all OIDC settings are present, Auth.js adds a university OpenID Connect provider. The callback requires a verified email on the configured domain.
- Sessions use JWT strategy with a 12-hour maximum age. Current member role/profile data is loaded from PostgreSQL.
- Roles are `STUDENT`, `ORGANIZER`, and `FACULTY_ADMIN`; permissions are enforced server-side, not only hidden in the UI.

### Event submission and approval

1. A signed-in member submits an event. Zod validates field lengths, dates, points, capacity, tags, and registration settings.
2. Faculty administrators publish immediately. Organizers publish immediately only when the admin setting `auto_approve` is enabled. Other submissions are stored as `PENDING_REVIEW`.
3. Pending submissions are available to the creator and faculty administrators, but are excluded from public discovery.
4. A faculty administrator uses **Console → Pending review** or the pending event's detail page to approve or reject it.
5. Approved events appear in the discover feed and become available for RSVP/comments.

### Discovery and saved events

The feed includes only approved events that have not ended. It supports free-text search, tags, faculty, point category, date range, registration access, seat availability, sorting, saved-only filtering, and cursor pagination. The browser's filter values are parsed and bounded by `feedSchema`; the database query uses indexed predicates where available.

### RSVP and waitlists

An eligible member joins an approved event. If registration is open and capacity remains, the status becomes `REGISTERED`; if capacity is reached, it becomes `WAITLISTED`. Leaving an event marks the registration `CANCELLED`; if an active seat was freed, the next waiter is promoted. Deadlines, event end time, capacity, and already-checked-in status are checked on the server.

### Roster and check-in

An organizer can manage only their own approved event roster. Faculty administrators can manage all approved event rosters. Staff can check in a registered attendee using their registration row or unique code. Check-in requests are transactionally recorded and award points through the ledger. The roster endpoint can export active roster rows as CSV.

### Comments and moderation

Members can comment on approved events and report comments. Faculty administrators can hide reported comments. Hidden comments are excluded from the event discussion.

## 7. Security and privacy controls

These are controls implemented in the current source, not a third-party security certification.

### Implemented controls

- **Authentication:** Auth.js credentials and optional OIDC; credential hashes use Argon2. Credentials and OIDC email are constrained to the configured university domain.
- **Authorization:** Sensitive operations call server-side role/ownership guards. Only faculty admins review submissions/change global settings/moderate comments; organizer roster access is scoped to the organizer's own event.
- **Input validation:** Zod discriminated unions validate API actions. Event fields, IDs, image types/sizes, feed filters, and action-specific values have explicit bounds.
- **Cross-site request protection:** Mutating JSON and media-finalization handlers check the request `Origin` against `AUTH_URL` and reject cross-site fetch metadata.
- **Rate limiting:** PostgreSQL-backed atomic limits are applied to credentials, sign-up, event actions, uploads, and CSV export. Stored rate-limit keys are SHA-256 hashes of identities.
- **Database integrity:** Foreign keys, unique/check constraints, transaction locks, triggers, and idempotency keys protect core state transitions.
- **Image handling:** Only JPEG, PNG, and WebP inputs up to 5 MB are accepted; Sharp checks decoded format and limits input to 25 megapixels, rotates/resizes images, and re-encodes to WebP. S3 uploads use short-lived signed URLs and a staging prefix.
- **HTTP/CSV output:** Security headers include `X-Content-Type-Options: nosniff`, a restrictive baseline Content Security Policy, and `Referrer-Policy`. CSV cells are escaped to reduce spreadsheet formula injection.
- **Error responses:** Expected validation/domain errors have explicit status codes; unexpected errors are logged server-side and return a generic message.

### Deployment security requirements

- Use `DEMO_MODE=false`; do not run the demo seed against a production database.
- Set a unique high-entropy `AUTH_SECRET`, canonical HTTPS `AUTH_URL`, exact `UNIVERSITY_DOMAIN`, and correct campus timezone. Keep credentials and OIDC/S3 secrets in a secret manager, not source control.
- Use a separate production database; use a pooled `DATABASE_URL` for app traffic and direct `DIRECT_URL` for migrations where applicable. Enable TLS and backups.
- If rate limiting by client IP is desired, configure `TRUSTED_IP_HEADER` only behind a proxy that overwrites that header. Otherwise clients may spoof it; the code defaults to an `unknown` IP identity.
- Use S3/R2 or mount a persistent shared `LOCAL_STORAGE_PATH` for multi-instance deployment. Grant least-privilege storage access and expire abandoned staging uploads.
- Enforce upload and request size limits at the reverse proxy as well as in the application. Review the baseline Content Security Policy and add directives only as required by the deployment.
- Use least-privilege database grants, monitored backups, and application logging/alerting. Run migrations once per release.

## 8. Configuration and running locally

### Prerequisites

- Node.js 22.18+
- Docker Desktop with Compose

### First run

From the repository root:

```powershell
npm ci
npm run demo
```

The demo command creates a local `.env` if needed, starts PostgreSQL on `127.0.0.1:54832`, runs migrations and demo seeds, then starts the Next.js development server at `http://localhost:3000`. Demo accounts and their shared password are shown on the login page and in `README.md`; do not use them outside a local demo.

For later sessions, start the database and app:

```powershell
docker compose start --wait
npm run dev
```

If the local Next.js Turbopack development process crashes in the environment, run the webpack dev server instead:

```powershell
npm run dev -- --webpack
```

Stop the local database with `docker compose stop`. Local image uploads are written under `.uploads` unless `LOCAL_STORAGE_PATH` or S3 is configured.

### Environment variables

Use `.env.example` as the configuration reference. Important settings include:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by the app and, absent `DIRECT_URL`, migration commands |
| `DIRECT_URL` | Optional direct PostgreSQL connection for migrations |
| `AUTH_SECRET` | Auth.js signing/encryption secret |
| `AUTH_URL` | Canonical application origin used for origin validation and authentication callbacks |
| `DEMO_MODE` | Enables demo-only self-sign-up; must be false in production |
| `UNIVERSITY_DOMAIN` | Allowed university email domain |
| `NEXT_PUBLIC_CAMPUS_TIMEZONE` | Campus timezone used for event presentation and local form values |
| `POOL_SIZE` | Maximum Postgres.js pool size per app process |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Enable university OIDC login when all are provided |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT` | Optional S3-compatible image storage configuration |
| `COVER_STORAGE` | Set to `postgres` to persist processed cover images in PostgreSQL |
| `LOCAL_STORAGE_PATH` | Optional persistent directory for local image storage |
| `TRUSTED_IP_HEADER` | Optional proxy-supplied client IP header for IP-aware rate limits |
| `DEMO_ACCESS_PASSWORD` | Optional HTTP Basic password for a hosted demo; required on Render when `DEMO_MODE=true` |

## 9. Database and test commands

| Command | Purpose |
| --- | --- |
| `npm run db:generate` | Generate a Drizzle migration from schema changes; custom SQL may still be required |
| `npm run db:migrate` | Apply migrations from `db/migrations/` |
| `npm run db:seed` | Insert/refresh local demo data without resetting existing decisions |
| `npm run db:provision -- <email> <name> <faculty> <role> [studentId]` | Provision a domain-checked user; use `PROVISION_PASSWORD` via a secret manager if password login is needed |
| `npm test` | Run rule and validation tests |
| `npm run test:db` | Run database integration/concurrency tests against local Compose PostgreSQL |
| `npm run test:browser` | Run browser-level tests; Chrome is expected locally, or set `CHROME_CHANNEL=msedge` |
| `npm run typecheck` | Generate Next.js route types and run TypeScript checking |
| `npm run lint` | Run ESLint |
| `npm run build` | Create the production build |

The integration tests exercise database state transitions, competing RSVPs, waitlist promotion, retries, reversals, ledger immutability, and pagination. The browser test suite uses a dedicated test database/build port as documented in `README.md`.

## 10. Production deployment outline

CampusPulse is deployed as a Node.js web service on Render with PostgreSQL on Neon. For the concrete service settings and environment variable list, see the deployment instructions in `README.md`. The key operational requirements are:

1. Use a separate Neon database for production. Set `DATABASE_URL` to Neon's pooled URL for app traffic and `DIRECT_URL` to its direct URL for migrations. The migration creates `pg_trgm` for search.
2. Set `AUTH_URL` to the canonical Render HTTPS URL, generate a unique `AUTH_SECRET`, configure `UNIVERSITY_DOMAIN` and `NEXT_PUBLIC_CAMPUS_TIMEZONE`, and set `DEMO_MODE=false`.
3. Use Node.js 22.18 or newer. On Render, run `npm ci && npm run build`, start with `npm start`, and set `/healthz` as the health check. Apply migrations once before serving the new schema; never seed production.
4. Configure university OIDC for production sign-in and provision elevated organizer/admin roles through the database provisioning command.
5. Render's local filesystem is ephemeral. Use `COVER_STORAGE=postgres`, S3-compatible storage, or a persistent storage volume for uploads.
6. Keep database and provider credentials in Render's environment settings, and configure Neon backups, monitoring, and appropriately sized connection pools.

For a protected demo instead of production, set `DEMO_MODE=true` and provide `DEMO_ACCESS_PASSWORD`. Render deliberately locks demo mode when that password is missing. Use a separate database and fictional records.

## 11. Source-of-truth references

- Product setup and deployment steps: `README.md`
- Typed database schema: `db/schema.ts`
- Custom database constraints/triggers: `db/migrations/0000_melodic_fat_cobra.sql`
- Check-in idempotency table: `db/migrations/0001_checkin_requests.sql`
- Authentication and session behavior: `auth.ts`
- Business transactions: `lib/domain.ts`
- Action endpoint and event review rules: `app/api/actions/route.ts`
- Image processing and storage: `lib/media.ts` and `app/api/media/[user]/[id]/route.ts`
