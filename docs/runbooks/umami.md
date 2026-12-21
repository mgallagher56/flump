# Runbook: counting visits with self-hosted Umami

Owner: the repo owner. Every step marked **Owner** needs the Railway dashboard and is a set of instructions only. No agent runs them.

Owner decision, 21 December 2026: self-hosted Umami on Flump's Railway project, no paid service. The wording that covers it is cookies statement 0.5 and privacy notice 0.11 (`docs/legal/legal-pages-review.md` round 17). Do not switch it on before cookies 0.5 is live on the site.

## What it is

One Umami service serves the tracker (`/script.js`), the collector (`/api/send`) and the dashboard. It keeps its rows in its own Postgres, separate from Flump's database. No cookie is set. Umami makes a visitor code from the website, the internet address, the browser and a salt; with `SALT_ROTATION=day` the code changes every day. The internet address is not stored.

The code is off unless both of an app's variables are valid (`packages/ui/src/analytics/umami.ts` `parseUmamiConfig`): no script tag, no CSP change and nothing sent.

| App       | Variables                    | Read                                           | Code                                                                 |
| --------- | ---------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Marketing | `UMAMI_URL`, `UMAMI_SITE_ID` | At build time (static site), or at server boot | `apps/marketing/server/umami.ts`, `src/utils/visitCounting.ts`       |
| Web app   | `UMAMI_URL`, `UMAMI_APP_ID`  | Per request (root loader and CSP middleware)   | `apps/web/app/services/umami.server.ts`, `app/services/analytics.ts` |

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

## Check it works

- A page on each site has a `<script defer src="<UMAMI_URL>/script.js" ...>` tag with `data-auto-track="false"` and `data-before-send="flumpUmamiBeforeSend"`. The tracker sends nothing by itself: each page view comes from the site's own code after it has installed the hook (`trackUmamiPageView`), so a page whose bundle does not load sends nothing.
- The `Content-Security-Policy` of each site lists the Umami origin in `script-src` and `connect-src` and nowhere else. On the static site, read `_headers` in the build output.
- Opening a page shows a view in the dashboard within a minute. In the app, an address such as `/app/accounts/<uuid>` shows as `/app/accounts/:id`, and the page title is empty.
- After pressing "Don't count my visits" on `/cookies` (or the Settings switch in the app), new page views are not sent: the browser's network panel shows no request to `/api/send`.

## Switch off

Unset the variables on the marketing and web services. The marketing site rebuilds without the tag and the CSP entry; the app stops adding them on its next request. Stopping the Umami service alone also stops collection, but leaves the script tag on the pages.

## Retention: 25 months

The notice promises 25 months. Umami does not delete old rows itself, so schedule this monthly (a Railway cron service running `psql "$DATABASE_URL" -f`, or the database's own scheduler). This is not in place yet: it is an owner step, and the retention clean-up must be scheduled within 30 days of switching counting on (the Fable decider's condition, round 17 of `docs/legal/legal-pages-review.md`), well before the first rows are 25 months old. Table names are from Umami's `prisma/schema.prisma` (checked 21 December 2026); check them against the version you run before scheduling.

```sql
BEGIN;
DELETE FROM event_data WHERE created_at < now() - interval '25 months';
DELETE FROM revenue WHERE created_at < now() - interval '25 months';
DELETE FROM website_event WHERE created_at < now() - interval '25 months';
DELETE FROM session_data WHERE created_at < now() - interval '25 months';
-- Sessions with no event left. session_link, session_replay and heatmap_event are for features
-- Flump does not use; if they hold rows, delete those for the same sessions first.
DELETE FROM session s
WHERE s.created_at < now() - interval '25 months'
  AND NOT EXISTS (SELECT 1 FROM website_event e WHERE e.session_id = s.session_id);
COMMIT;
```

## Not used

Umami's `identify`, error capture, performance metrics, session replay, heatmaps, links and pixels. The before-send hooks drop every payload type but page views and named events.
