# Runbook: the marketing site as a static Railway website

Owner: the repo owner. Every step marked **Owner** needs the Railway dashboard and is a set of instructions only. No agent runs them.

## Why

The marketing service is an Express server (`apps/marketing/server.ts`) that renders the same 17 pages on every request and holds about 126 MB of memory around the clock. Nothing it does needs a running process: every page is the same for every visitor. Railway serves a static website from its edge with no container and no running cost ("Websites" in the Railway docs). The marketing build now writes the whole site as files to `apps/marketing/dist/static` (`server/prerender.ts`), next to the server build, so both modes build from one command and the switch is a Railway setting.

## What moves and how

| Server (per request)                                                    | Static site (at build time)                                                                                                      |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| SSR of each page, head meta, canonical, share image tags, preload links | Each page rendered once by the same code (`server/renderPage.ts`); the HTML matches the server's except for the nonce attributes |
| CSP with a per-request nonce                                            | CSP with the `sha256-` hash of each inline script, written to `_headers` (`docs/security/headers-and-csp.md`)                    |
| HSTS, `X-Frame-Options`, nosniff, Referrer-Policy, Permissions-Policy   | The same list (`securityHeaders`), in `_headers` for every path                                                                  |
| `X-Robots-Tag: noindex` unless `ALLOW_INDEXING` and `FLUMP_LAUNCH`      | The same rule, in `_headers`; the brand book stays noindex                                                                       |
| 301s for `/mcp`, `/tools` and the former calculator pages               | The same table (`redirectTable`), in `_redirects`, with and without the trailing slash                                           |
| Brand book at `/brand-book/`, bare address 301                          | `brand-book/index.html` and its assets, the 301 in `_redirects`                                                                  |
| 404 page with HTTP 404                                                  | `404.html`, which the host serves with 404 for any unknown path when no fallback file is set                                     |
| `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`              | Files with the same content; `security.txt` expires a year after the build                                                       |
| `/healthz`                                                              | A file with the same body, `no-store`                                                                                            |
| Asset caching, `.ico` type, compression                                 | `_headers` rules; Railway compresses every file itself                                                                           |
| `assertLaunchReady` at boot, launch placeholder scan after the build    | `assertLaunchReady` at the start of the static build, and the placeholder scan covers `dist/static`                              |
| Per-IP page limit (`express-rate-limit`)                                | Not needed: a static file reads nothing per request. Railway's edge has its own rate limits                                      |
| Counting visits (self-hosted Umami, `UMAMI_URL` and `UMAMI_SITE_ID`)    | The Umami script tag on every page and its origin in the CSP, written at build time. See "Counting visits" below                 |

Known differences:

- Addresses in another letter case (`/Pricing`) render the page on the server and answer 404 on the static site, unless Railway's rule matching ignores case. Every link on the site and in the sitemap is lower case.
- `SITE_URL`, `ALLOW_INDEXING`, `FLUMP_LAUNCH`, `VITE_APP_URL` (or `APP_URL`), `SECURITY_CONTACT`, `UMAMI_URL` and `UMAMI_SITE_ID` are read at build time. A change needs a redeploy, which is automatic when a variable changes.
- `SITE_PREVIEW_PASSWORD` has no effect on the static site, because no server runs there to ask for it. Until launch, the Cloudflare gate in front of `flump.io` and `www` is what keeps the site private.
- On the web app, the limit on wrong preview passwords is per visitor address as Railway reports it. Keep Cloudflare's proxy off in front of the web app until launch, or every visitor would share one count.
- `FLUMP_API_URL` (the backend's origin) is read at build time too: the build reads which areas are open to everyone from `GET /v1/features/public` (`apps/marketing/server/openAreas.ts`). The five areas and Connect AI always show, with no tag; the list decides only what has its own switch (Flump Plus, the plan for two, Group expenses, the news list, the home page's "Look around with an example" button, the Work log and Invoices lines on `/features`, and whether Plus names Connect AI). Unset, all of those count as closed. Set but unreachable, the build fails and the last good build keeps serving. The list is read at each deploy, so a flag moved on the rollout page reaches the site at the next deploy; a redeploy of the service picks it up sooner. A redeploy that reuses the cached build layer does not read the list again: set `NO_CACHE=1` on the service if that matters. A turbo cache hit (local or remote) replays the list from the cached build too, since the cache key covers `FLUMP_API_URL` but not the backend's answer.
- Redirects: the server lowercases the path, collapses repeated slashes (`//mcp`), decodes escapes (`/%6Dcp`) and drops the query string before it looks up a 301. The static `_redirects` rules match the path literally, so `/MCP` or `//mcp` answers 404, and the host may append the query string to the target (`/mcp?x=1` to `/features/ai-connection?x=1`). The pages ignore the query string, so either target shows the same page.

## Counting visits

The server-side page counter (`ANALYTICS_MODE`) was removed on 21 December 2026: the static site could not run it. Visits are now counted in the browser by Flump's own self-hosted Umami (owner, 21 December 2026; `docs/runbooks/umami.md`). When `UMAMI_URL` and `UMAMI_SITE_ID` are both valid at build time, the build adds the Umami script tag to every page and exactly the Umami origin to `script-src` and `connect-src` in `_headers`; otherwise it adds nothing. The tag is an external script, so the inline script hashes do not change. The cookie page says what is counted (cookies statement 0.5).

## Steps

1. **Owner**: merge the change and wait for CI to pass.
2. **Owner**: in the Flump project, choose Create, then Website, and connect the Flump repository on `main`.
3. **Owner**: in the new service's Settings:
   - Root directory: the repository root (`/`).
   - Config file: `apps/marketing/railway.website.json` (Railpack, with the same build command as the Dockerfile). If the setting is not offered for a website, set the build command by hand to the `buildCommand` in that file.
   - Website type: Static site.
   - Output directory: `apps/marketing/dist/static`.
   - Fallback file: empty. Railpack may set `index.html` for a Vite project: clear it, or every unknown address answers 200 with the home page.
4. **Owner**: copy these variables from the current marketing service, as set there: `FLUMP_LAUNCH`, `ALLOW_INDEXING`, `SITE_URL`, `SECURITY_CONTACT`, `UMAMI_URL` and `UMAMI_SITE_ID` (once counting visits is set up, `docs/runbooks/umami.md`), and set `VITE_APP_URL` to the web app's address (without it the build uses the Railway default web address, as the server does).
5. **Owner**: deploy and check on the website's Railway domain:
   - `curl -sI https://<website-domain>/` shows `content-security-policy` with `sha256-` entries and no `nonce-`, `strict-transport-security`, and `x-robots-tag: noindex, nofollow` until launch.
   - `/pricing` and `/pricing/` answer 200, `/no-such-page` answers 404 with the not-found page.
   - `/mcp` answers 301 to `/features/ai-connection`, `/tools` answers 301 to the web app, `/brand-book` answers 301 to `/brand-book/`, which answers 200.
   - `curl -sI` on `/mcp?x=1` answers 301 to `/features/ai-connection` (with or without `?x=1`), and `/MCP` answers 301 or 404 (see "Known differences"). Note which.
   - `curl -sI` on `/no-such-page` answers 404 and still has `content-security-policy` and `x-robots-tag`.
   - `curl -sI` on `/.well-known/security.txt` answers 200 with `content-type: text/plain`.
   - `curl -sI` on `/healthz` and on `/favicon.ico` each show exactly one `content-type` line (`application/json` and `image/x-icon`).
   - Images load on `/brand-book/` in a browser.
   - A file under `/assets/` has `cache-control: public, max-age=31536000, immutable`.
   - `MARKETING_URL=https://<website-domain> bash scripts/ops/smoke.sh production` passes its marketing lines.
   - The home page in a browser has no console errors.
     If the CSP or the other headers are missing, Railway did not read `_headers`: stop here and keep the server service.
6. **Owner**: move the custom domain from the marketing service to the website (Settings, Networking), then point the uptime monitor at the website (same `/healthz`).
7. **Owner**: after a quiet day, remove the old marketing service. The saving starts only then.

Rollback: move the domain back to the marketing service and redeploy it. The server build is unchanged and still built by the same command.
