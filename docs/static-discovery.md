# Static event discovery

The Render static site runs `npm ci && npm run build:discovery` with Node 22.18 or later and publishes `frontend/out`. The static service tracks `deploy/discovery` and the Next.js service tracks `deploy/campuspulse`. Publish compatible API changes first, then bring them into the discovery branch before rebuilding the static site. Set `NEXT_PUBLIC_EVENT_ORIGIN` to the full HTTPS origin of the Next.js web service when deploying elsewhere. Use the same campus time zone as the web service. No database or auth secrets belong in the static build.

The export includes an anonymous snapshot of approved upcoming events. The browser removes ended events, requests fresh listings from `/api/discover` in the background, and applies the current search, date range, category, sort and pagination locally. The snapshot can be stale until that request completes. Rebuild the static site after removing any listing that must also be purged from the snapshot.

Event details, account pages, uploads and registration stay on the original Next.js host. The static site never receives session cookies or attendee records. Selecting a server action opens a cancellable waiting dialog. The app checks readiness again after an idle minute without periodic server pings.

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm run build:discovery`. Test the static export over HTTP with the discovery request delayed. Check mobile and desktop search, cancel a pending navigation, then release the request and open an event.
