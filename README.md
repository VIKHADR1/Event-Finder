# CampusPulse

CampusPulse helps a university community discover campus events, manage registrations and waitlists, check in attendees, and track participation. Students can browse and save events; organizers manage their event rosters; faculty administrators review submissions and moderate activity.

The app is built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, Auth.js, Drizzle ORM, and PostgreSQL. It is deployed as a Node.js web service on Render with PostgreSQL hosted by Neon.

For architecture, data integrity, and implementation details, see the [project guide](docs/PROJECT_GUIDE.md). See [PHOTOS.md](PHOTOS.md) for image attribution.

## Live deployment

The production web app runs on Render and uses a Neon PostgreSQL database. The Render service needs a public HTTPS URL and the Neon connection strings configured as environment variables.

### Deploy or connect the Render service

1. Create a Render **Web Service** from this repository. Select the Node runtime and use Node.js **22.18 or newer**.
2. Set the build command to:

   ```sh
   npm ci && npm run build
   ```

3. Set the start command to:

   ```sh
   npm start
   ```

4. Set the health check path to `/healthz`.
5. Add the environment variables below in Render before the first build. Use the actual public Render URL and university email domain for your deployment. `NEXT_PUBLIC_CAMPUS_TIMEZONE` is embedded during the build, so changing it requires a redeploy.
6. Apply database migrations to Neon before serving the app (see [Database migrations](#database-migrations)).

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon **pooled** connection string for application traffic |
| `DIRECT_URL` | Neon **direct/unpooled** connection string for migrations |
| `AUTH_URL` | The canonical public HTTPS origin, e.g. `https://your-service.onrender.com` |
| `AUTH_SECRET` | A new, private, high-entropy secret |
| `UNIVERSITY_DOMAIN` | The exact email domain allowed to sign in |
| `NEXT_PUBLIC_CAMPUS_TIMEZONE` | Campus IANA timezone, e.g. `Asia/Bangkok` |
| `DEMO_MODE` | `false` for a production deployment; see demo mode below |
| `POOL_SIZE` | Maximum database connections per app instance; keep within Neon limits |
| `COVER_STORAGE` | Set to `postgres` to store uploaded covers in Neon instead of Render's ephemeral disk |

Use the connection strings provided by Neon, including their TLS options. `DIRECT_URL` is optional for local development; migrations use it when set and otherwise fall back to `DATABASE_URL`. Keep all credentials in Render's environment settings or another secret manager—never commit them to the repository.

### Authentication and account provisioning

Production self-sign-up is disabled. To let university members sign in, configure OIDC by setting `OIDC_ISSUER`, `OIDC_CLIENT_ID`, and `OIDC_CLIENT_SECRET` in Render. Register this callback URL with the identity provider:

```text
https://your-service.onrender.com/api/auth/callback/university
```

Only verified email addresses at `UNIVERSITY_DOMAIN` are accepted. New OIDC users are created as students. Provision organizer or faculty administrator accounts using `db:provision`; configure OIDC or supply `PROVISION_PASSWORD` securely for the command.

```sh
npm run db:provision -- staff@university.edu "Morgan Lee" Engineering FACULTY_ADMIN
npm run db:provision -- lead@university.edu "Kai Ray" "Student Union" ORGANIZER
```

Do not use the demo seed or demo accounts in the production database.

### Private demo mode

For a shareable demo rather than a production service, set `DEMO_MODE=true` and set a unique `DEMO_ACCESS_PASSWORD` in Render. The browser will ask for HTTP Basic Authentication before showing the app; the login page then provides the demo role choices. A Render deployment in demo mode without `DEMO_ACCESS_PASSWORD` is intentionally locked. The password also protects app routes and media; `/healthz` remains available for Render health checks.

Use a separate Neon database for a demo. Demo mode enables demo-only sign-up, and seeded demo data is fictional. Do not put real student records in a demo deployment.

### Database migrations

Run migrations once for a deployment before the app needs the schema. They use `DIRECT_URL` when present:

```sh
npm run db:migrate
```

Run this command from an environment where the Render/Neon variables are available and verify it targets the intended Neon database. Render's pre-deploy command can be used where available; otherwise run the migration manually as a one-off command. Do not run `db:seed` against a production database.

The migrations create the PostgreSQL schema, integrity triggers, and the `pg_trgm` extension used for search. The Neon database role must be allowed to create that extension; Neon supports `pg_trgm`.

## Run locally

### Requirements

- Node.js 22.18 or newer
- Docker Desktop with Docker Compose

Start a complete local demo from the repository root:

```sh
npm ci
npm run demo
```

The demo command creates a local `.env` if needed, starts PostgreSQL in Docker on `127.0.0.1:54832`, runs migrations, seeds fictional sample data, and starts the Next.js development server at [http://localhost:3000](http://localhost:3000). Use the demo account shortcuts on the login page.

For later sessions, start the database and app separately:

```sh
docker compose start --wait
npm run dev
```

Stop the local database with:

```sh
docker compose stop
```

Local cover uploads are stored in `.uploads` by default. Local environment settings are documented in [.env.example](.env.example); keep actual `.env` files private.

## Main capabilities

- Search and filter approved campus events by date, tag, faculty, points, and availability.
- Submit events for review and save events to a personal list.
- Register for events, join capacity-based waitlists, and promote the next attendee when a seat opens.
- Manage event rosters, check attendees in, and export authorized rosters as CSV.
- Track verified attendance and points through an append-only ledger.
- Comment on events and report comments for administrator moderation.
- Store processed cover images in PostgreSQL, local storage, or S3-compatible storage.

## Validation

Run focused code checks:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The database integration and browser suites need the local Compose PostgreSQL service:

```sh
npm run test:db
npm run test:browser
```

The database suite tests concurrent RSVPs, capacity, waitlist promotion, check-in, ledger integrity, and feed pagination. The browser suite runs a production build on port `3182` and expects Chrome to be installed; set `CHROME_CHANNEL=msedge` to use Microsoft Edge.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Create the production build |
| `npm start` | Start the production server |
| `npm run db:generate` | Generate a Drizzle migration from schema changes |
| `npm run db:migrate` | Apply migrations from `db/migrations/` |
| `npm run db:seed` | Add or refresh fictional demo data; requires `DEMO_MODE=true` |
| `npm run db:provision -- <email> <name> <faculty> <role> [studentId]` | Create or update a university account |
| `npm test` | Run rule and validation tests |
| `npm run test:db` | Run PostgreSQL integration tests |
| `npm run test:browser` | Run browser workflow tests |
| `npm run typecheck` | Generate Next.js route types and run TypeScript checks |
| `npm run lint` | Run ESLint |

## Repository map

```text
app/                 Next.js pages, layouts, and route handlers
components/          Shared interface components
db/                  Drizzle schema, migrations, and database scripts
docs/                Architecture and project guide
lib/                 Domain logic, validation, feed, media, and helpers
public/              Static assets
scripts/             Local demo bootstrap
tests/               Unit, database integration, and browser tests
```
