# Runbook: counting visits with self-hosted Umami

Owner: the repo owner. Every step marked **Owner** needs the Railway dashboard and is a set of instructions only. No agent runs them.

Owner decision, 21 December 2026: self-hosted Umami on Flump's Railway project, no paid service. The wording that covers it is cookies statement 0.5 and privacy notice 0.11 (`docs/legal/legal-pages-review.md` round 17). Do not switch it on before cookies 0.5 is live on the site.

## What it is

One Umami service serves the tracker (`/script.js`), the collector (`/api/send`) and the dashboard. It keeps its rows in its own Postgres, separate from Flump's database. No cookie is set. Umami makes a visitor code from the website, the internet address, the browser and a salt; with `SALT_ROTATION=day` the code changes every day. The internet address is not stored.

The code is off unless both of an app's variables are valid (`packages/ui/src/analytics/umami.ts` `parseUmamiConfig`): no script tag, no CSP change and nothing sent.

| App       | Variables                                           | Read                                           | Code                                                                 |
| --------- | --------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Marketing | `UMAMI_URL`, `UMAMI_SITE_ID`                        | At build time (static site), or at server boot | `apps/marketing/server/umami.ts`, `src/utils/visitCounting.ts`       |
| Web app   | `UMAMI_URL`, `UMAMI_APP_ID`                         | Per request (root loader and CSP middleware)   | `apps/web/app/services/umami.server.ts`, `app/services/analytics.ts` |
| Phone app | `EXPO_PUBLIC_UMAMI_URL`, `EXPO_PUBLIC_UMAMI_APP_ID` | At bundle time (Expo inlines them)             | `apps/mobile/src/config.ts`, `src/data/visitCounting.ts`             |

`UMAMI_URL` is the service's https origin with no path (`https://stats.example`). Each id is the UUID Umami gives the website.

## Set up

1. **Owner**: in the Flump project (region EU West, Amsterdam), add a Postgres database for Umami only. Do not give it a public TCP proxy.
2. **Owner**: add a service from the image `ghcr.io/umami-software/umami:postgresql-latest` (or pin a version). Variables:
   - `DATABASE_URL`: the reference to the Umami Postgres's private URL.
   - `APP_SECRET`: a long random value (Railway's generated secret).
   - `SALT_ROTATION=day`.
   - Do not set `ENABLE_CLIENT_SALT`.
3. **Owner**: give the service a public domain (Railway's, or a custom one such as `stats.flump.io`). Only this service is public.
4. **Owner**: sign in to the dashboard as `admin` with the default password `umami`, and change the password at once. Then add two websites: the marketing site (domain `flump.io`) and the app (domain `app.flump.io`). Copy each website id.
5. **Owner**: in each website's settings, leave data sharing and share links off.
6. **Owner**: set on the marketing service `UMAMI_URL` and `UMAMI_SITE_ID`, and on the web service `UMAMI_URL` and `UMAMI_APP_ID`. The marketing site is rebuilt when a variable changes.
7. **Owner**, for the phone app (see "The phone app" below): add a third website, "Flump phone app", with the domain `phone-app.flump.io` (a label: the app files every view under that host name). Copy its id.

## Check it works

- A page on each site has a `<script defer src="<UMAMI_URL>/script.js" ...>` tag with `data-auto-track="false"` and `data-before-send="flumpUmamiBeforeSend"`. The tracker sends nothing by itself: each page view comes from the site's own code after it has installed the hook (`trackUmamiPageView`), so a page whose bundle does not load sends nothing.
- The `Content-Security-Policy` of each site lists the Umami origin in `script-src` and `connect-src` and nowhere else. On the static site, read `_headers` in the build output.
- Opening a page shows a view in the dashboard within a minute. In the app, an address such as `/app/accounts/<uuid>` shows as `/app/accounts/:id`, and the page title is empty.
- After pressing "Don't count my visits" on `/cookies` (or the Settings switch in the app), new page views are not sent: the browser's network panel shows no request to `/api/send`.

## The phone app

The phone app has no tracker script. `apps/mobile/src/data/visitCounting.ts` posts Umami's own payload to `{EXPO_PUBLIC_UMAMI_URL}/api/send`: one view per screen (the route's name from Expo Router, such as `/budget` or `/accounts/:id`, never its params), and the same fixed named events as the web app where the phone has the feature (`@repo/ui/analytics/app-events`). Each payload has the website id, the host name `phone-app.flump.io`, a blank title, no referrer, the phone's language and a device type (`mobile`, or `tablet` for an iPad or a large Android screen). No screen size, no install or app-made id, no cookie, and Umami's `x-umami-cache` token is never read or sent back. A send is given up after 5 seconds and never retried.

Signed out, nothing is sent (the Fable decider's condition, round 18 of `docs/legal/legal-pages-review.md`): no screen view and no event until someone is signed in (`useCountScreenViews` reads the session), and never from the signed-out routes (`(signed-out)/tools`, `auth/callback`) or the development screens (`(dev)`, the gallery). The "Count my visits" switch on Settings, Data shows only in a build that counts.

User agent: Umami drops a request whose user agent its bot check (`isbot`) matches. React Native's own on Android (`okhttp/4.x`) matches, so every Android view would be lost; the iOS one (`Flump/1 CFNetwork/... Darwin/...`) passes but names no system Umami can read. The app sends a fixed one instead, in the header and in the payload's `userAgent` (which Umami prefers): `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) FlumpApp`, `Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) FlumpApp` or `Mozilla/5.0 (Linux; Android 15) FlumpApp`, with only the system's major version, the same for every phone on it. Checked on 21 December 2026 against `isbot` 5.2.6, `detect-browser` 5 and `ua-parser-js` 2 (Umami's versions): none is a bot, and each reads as iOS or Android.

Visitor counts run low: Umami's visitor code is made from the internet address and the user agent, so phones on the same system version behind one address (a home or office network, a mobile carrier's shared address) count as one visitor. Views and events are still counted one by one.

Set up:

1. **Owner**: add the "Flump phone app" website (step 7 above). Until its id is in the build, counting in the app is off.
2. **Owner**: do not set the variables until the privacy notice 0.11 and cookies statement 0.5 wording that names the phone app (approved with changes, round 18 of `docs/legal/legal-pages-review.md`) is live in production, and until a build with this code (nothing sent while signed out) ships.
3. **Owner**: set `EXPO_PUBLIC_UMAMI_URL` (the same https origin as `UMAMI_URL`) and `EXPO_PUBLIC_UMAMI_APP_ID` (the new website's id) in the EAS environment of the release profile. Both are public: Expo puts every `EXPO_PUBLIC_*` value in the bundle. A missing or invalid value turns counting off; it never stops the build or sign-in. A new build is needed for a change to reach phones.

Check it works: in a build with both set, check that the sign-in screen and the tools before sign-in send nothing, then sign in, open a few screens and see the views in the "Flump phone app" website within a minute, with Android and iOS listed under operating systems. Switch off "Count my visits" on Settings, Data, and no further request goes to `/api/send` (a proxy such as Charles or mitmproxy shows none).

The person's choice is `flump.visit-counting-off` in the phone's secure store, kept through sign-out. It is left out of the iOS reinstall wipe, so on iOS it also outlasts a reinstall; an Android uninstall clears it (the privacy notice asks people to switch it off again after a reinstall).

## Switch off

Unset the variables on the marketing and web services, and the two `EXPO_PUBLIC_UMAMI_*` values in EAS (phones keep counting until they have a build without them; stopping the Umami service stops collection at once). The marketing site rebuilds without the tag and the CSP entry; the app stops adding them on its next request. Stopping the Umami service alone also stops collection, but leaves the script tag on the pages.

## Retention: 25 months

The notice promises 25 months. Umami has no retention setting and never deletes its own rows, so Flump's backend does it: its daily retention run (`apps/backend/src/jobs/umami-retention.ts`) also deletes every Umami row of visit data older than 25 months (`website_event`, `event_data`, `session_data`, `revenue`, `session_link`, `session_replay`, `heatmap_event`, `error_event`), then each visitor record (`session`) older than 25 months that has no row left. Set-up tables (users, websites, reports) are never touched. It needs no extra Railway service and costs nothing extra.

It is **off until the owner sets `UMAMI_DATABASE_URL` on the backend**. That must be done within 30 days of switching counting on (the Fable decider's condition, round 17 of `docs/legal/legal-pages-review.md`).

### Turn it on

1. **Owner**: on the backend service, add `UMAMI_DATABASE_URL` as a reference to the Umami Postgres's private URL: `${{Postgres-kIJQ.DATABASE_URL}}` (the `*.railway.internal` one, never `DATABASE_PUBLIC_URL`). The backend reads it when it starts, so it takes effect on the next deploy.
2. **Owner**: set `UMAMI_DB_SSL` to match the backend's own `DB_SSL` (Railway's Postgres has a self-signed certificate, so `no-verify` if that is what `DB_SSL` uses). Unset means TLS with a verified certificate, which a self-signed certificate fails.
3. Check: about 3 to 4 minutes after the backend starts, its log has one `umami retention umami_<table> deleted=<n>` line per table. A line `umami retention run failed (...)` means it could not connect or Umami's tables have changed: see below. It retries every 15 minutes until it succeeds, then runs daily.

Turning it on now deletes nothing: no row is 25 months old until early 2029 (counting starts with the release after 21 December 2026). The first run's log lines show it can reach the database.

A dry run counts the rows due without deleting: `UMAMI_DATABASE_URL=... UMAMI_DB_SSL=... bun run --cwd apps/backend retention:umami -- --dry-run` (in the built image, `bun dist/jobs/umami-retention-purge.js --dry-run`). It needs a machine on Railway's private network with the variables in its environment, for example a backend deployed with them set. It counts a visitor record only once its rows are gone, so it shows fewer of those than a real run deletes.

To stop it, unset `UMAMI_DATABASE_URL` and redeploy. `RETENTION_SCHEDULE_ENABLED=false` stops it together with Flump's own purge.

### Umami upgrades

The image tag `postgresql-latest` floats, so Umami's tables can change on a redeploy. The run checks the tables on every run:

- `UmamiSchemaChangedError`: a table it must purge is gone. It deletes nothing until the code is updated. Compare Umami's `prisma/schema.prisma` with `UMAMI_RETENTION_POLICIES`.
- `umami retention unknown tables (...)` with a warning: Umami added a table the job does not know. If it holds rows about visits or visitors, add a policy for it; if it holds set-up only, add it to `UMAMI_KNOWN_OTHER_TABLES`.

Pinning a version tag instead of `postgresql-latest` keeps upgrades deliberate.

Notes: each run uses its own short connection (10 s to connect, 60 s per statement) and deletes in batches of 5,000, so it never holds Umami's tables for long. A run that overlaps another (several backend instances, or the command) skips on an advisory lock. The time is the backend's run time, the same clock as Flump's own purge. Rows with no `created_at` are not deleted; Umami always sets it.

## Not used

Umami's `identify`, error capture, performance metrics, session replay, heatmaps, links and pixels. The before-send hooks drop every payload type but page views and named events.
