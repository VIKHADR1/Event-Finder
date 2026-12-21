# CampusPulse

CampusPulse is a campus activity feed and attendance tracker built with [Next.js 16](https://nextjs.org/docs/app/getting-started/installation), React 19, Tailwind CSS 4, TypeScript, [Drizzle](https://orm.drizzle.team/docs/get-started-postgresql), PostgreSQL, Zod and [Auth.js](https://authjs.dev/getting-started/providers/credentials).

See the [project guide](docs/PROJECT_GUIDE.md) for the application architecture, project structure, database design, workflows, security controls, and deployment details.

## Local demo

Install Node.js 22.18+ and start Docker with Compose. From this directory run

```sh
npm ci
npm run demo
```

On a fresh checkout this creates a local `.env` with a random Auth.js secret, starts PostgreSQL 18 on loopback port 54832, applies the migrations, seeds the database and starts [CampusPulse](http://localhost:3000). Open [Demo Accounts](http://localhost:3000/login) to sign in with one click. All five accounts use **`CampusPulse!26`**.

| Account | What to try |
| --- | --- |
| `student1@campus.edu` | 0/3 verified, first on the debate waitlist |
| `student2@campus.edu` | 2/3 verified, 20 participation points, registered for the AI workshop |
| `student3@campus.edu` | 4/3 verified, 25 participation and 30 organizer points |
| `organizer@campus.edu` | Open the workshop roster in the console and check in student2 |
| `admin@campus.edu` | Review two submissions, moderate comments, change the minimum and manage every roster |

To try promotion, cancel student3’s debate RSVP and reload student1’s dashboard. For check-in, use the code under the student’s event registration or search the roster by name, email or student ID. Undoing a check-in appends a negative ledger entry. All verified events count once, with one point category per event. Walk-ins can select **I'm going** on site to get a check-in code.

Use `npm run dev` for subsequent sessions. Rerunning `npm run db:seed` refreshes relative dates and fills missing demo rows without resetting existing decisions or registrations. The seed includes non-login attendees to populate real rosters. Stop PostgreSQL with `docker compose stop`. Local uploads live in `.uploads`. See [photo sources](PHOTOS.md).

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:db
npm run build
npm run test:browser
```

The database and browser suites create and remove dedicated test databases on the local Compose server. The first sends 1,000 competing RSVP calls through the application’s transaction function and checks admission, promotion, retries, reversals, immutability and pagination. The browser suite runs the production build on port 3182 with Chrome installed locally. Set `CHROME_CHANNEL=msedge` to use Edge.

## Private hosted demo

Use a dedicated Neon project with a pooled `DATABASE_URL` and direct `DIRECT_URL`. On Render, set `DEMO_MODE=true`, `UNIVERSITY_DOMAIN=campus.edu`, `COVER_STORAGE=postgres`, and separate random values for `AUTH_SECRET` and `DEMO_ACCESS_PASSWORD`. Use Node 22.18+ and set `NEXT_PUBLIC_CAMPUS_TIMEZONE` before building.

- Build with `npm ci --include=dev && npm run build && npm run db:migrate && npm run db:seed`.
- Start with `AUTH_URL="$RENDER_EXTERNAL_URL" npm start -- -H 0.0.0.0 -p "$PORT"`. Use `/healthz` for the HTTP health check.
- The browser first asks for username `campuspulse` and the private deployment password. Then choose a role on `/login`. Anybody who passes the first prompt can use the demo admin account. Keep real student data out of this deployment.

The password protects pages, APIs and media. Only the health check is open. A Render demo without a password remains locked. PostgreSQL stores converted WebP images across restarts when no S3 bucket is configured.

## Production deployment

1. Use a separate, empty PostgreSQL database with `pg_trgm` available. Set `DEMO_MODE=false` and never seed that database. Use `.env.example` as the configuration reference. Set `AUTH_URL` to the public HTTPS origin, `AUTH_SECRET` to a new high-entropy secret, `UNIVERSITY_DOMAIN` to the exact email domain and `NEXT_PUBLIC_CAMPUS_TIMEZONE` to the campus IANA zone before building. Store timestamps in UTC.
2. Set `DATABASE_URL` to a pooled connection and `DIRECT_URL` to a direct migration connection. Use PgBouncer transaction mode with prepared statements disabled in the app. Size `POOL_SIZE` per process so the total fits the pool budget. Run `npm ci`, `npm run db:migrate`, `npm run build` and `npm start`. Use a Node runtime with native Argon2 and Sharp support. Run migrations once per release. Generate schema changes with `npm run db:generate` and keep custom SQL for the GIN indexes, seat counter and ledger triggers.
3. For campus OpenID Connect set `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`. Register `https://your-host/api/auth/callback/university` at the provider. A verified university email maps to the matching user or creates a student. Password self-signup is demo-only. To provision or update a verified account, supply `PROVISION_PASSWORD` through a secret manager for that command, or leave it unset for SSO. The command updates the named role and preserves an existing password unless a replacement is provided.

   ```sh
   npm run db:provision -- staff@campus.edu "Morgan Lee" Engineering FACULTY_ADMIN
   npm run db:provision -- lead@campus.edu "Kai Ray" "Student Union" ORGANIZER
   npm run db:provision -- learner@campus.edu "Sam Lin" Science STUDENT ST12345
   ```

4. Use a private S3 or R2 bucket. Set `S3_BUCKET`, `S3_REGION`, optional `S3_ENDPOINT` and AWS SDK credentials. Allow browser PUT from the app origin with Content-Type. Grant the app read/write access for `covers/` and read/write/delete for `staging/`. Expire leftover staging objects. Uploads use short-lived signed URLs. The server verifies the bytes, MIME, size and pixel count and re-encodes to WebP. Without a bucket, mount a persistent shared `LOCAL_STORAGE_PATH` for deployed instances.
5. Run behind a trusted proxy that enforces request limits, sets the canonical host and overwrites `TRUSTED_IP_HEADER` (for example `x-real-ip`). Configure the app to use that header only when clients cannot spoof it. Rate limits share PostgreSQL across instances. Use least-privilege runtime grants, TLS, database backups and application monitoring.

## Data integrity

An event row lock serializes seat changes. A unique registration pair, occupancy trigger and capacity check provide database enforcement. Cancellations promote the oldest waiting registration in the same transaction. Check-in requests persist idempotency keys, including no-ops. Progress reads verified registrations and signed ledger sums in one snapshot. The feed uses indexed substring search and keyset cursors with the event ID as a tie-breaker. Faculty admins handle reviews, reports, thresholds and student-hosted rosters. Verified organizers manage their own rosters.

