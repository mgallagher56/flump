# @flump/e2e

Playwright smoke suite. It runs on every PR in CI (job "E2E smoke") and takes well under three
minutes. It starts the **built** backend, web app and marketing site, so build first.

## Run it

```sh
docker compose up -d postgres                              # or any Postgres
docker compose exec postgres createdb -U postgres flump_e2e
bun run build
bun run test:e2e                                           # from the repo root
```

## Retries are off, and the quarantine list

The suite runs with `retries: 0` everywhere, CI included (backend audit 2026-11, finding L10). A
test that fails once fails the job: a pass on a second try would hide a flaky spec.

If a spec turns out to be flaky and cannot be fixed straight away, do not bring retries back. Add
it to `QUARANTINE` in [`quarantine.ts`](./quarantine.ts) with the spec file, the test title, a
reason and the date. A quarantined test is left out of the gating run, and every CI run names it
in the "E2E smoke" job summary with a warning on the run page, so it stays visible until fixed.
The list holds five entries at most and `scripts/ci-config.test.ts` checks its shape. To run only
the quarantined tests, for example to see whether one still fails:

```sh
E2E_QUARANTINE=only bun run test:e2e
```

Remove the entry in the PR that fixes the spec.

## Requirements

Needs Bun 1.4.4 (the version pinned in CI; older Bun cannot render the marketing site) and
Chromium: `bunx playwright install chromium`. Failures leave a trace under
`apps/e2e/test-results`; open it with `bunx playwright show-trace <trace.zip>`.

| Variable                                                   | Default                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------- |
| `E2E_DATABASE_URL`                                         | `postgres://postgres:postgres@localhost:5432/flump_e2e` |
| `E2E_BACKEND_PORT` / `E2E_WEB_PORT` / `E2E_MARKETING_PORT` | `4100` / `3100` / `3101`                                |

The database name must contain the word `e2e`; the suite refuses anything else because it
writes data for the dev-bypass user. Ports differ from the dev defaults so `bun run dev` can
keep running.

## How sign-in works

There is no real WorkOS in the suite. The backend runs with `AUTH_DEV_BYPASS=true` (it accepts
the dev session token). The web server runs with `NODE_ENV=development`, `AUTH_DEV_BYPASS=true`
and `E2E_DEV_SESSION=true` (`apps/web/app/utils/devSession.server.ts`): `/login` then sets an
HttpOnly `flump_dev_session` cookie and `/logout` clears it, so sign-in and sign-out are real
round trips. The flag is refused, and the web server refuses to boot, unless `NODE_ENV` is
`development` and `AUTH_DEV_BYPASS=true`, and when `RAILWAY_ENVIRONMENT` or `WORKOS_API_KEY` is
set. Never set it in a deployed environment.

Global setup signs in once, seeds the **homeowner** persona through the `/api` proxy and saves the
cookie as storage state for the authenticated specs.

### Personas

`support/personas.ts` holds two neutral sample households for the single dev-bypass user:

| Persona     | Household                                                                                                                                                                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renter`    | Age 29, £32,000 salary, Plan 2 student loan, rent £950 and other spending £800 a month, £4,500 cash (current and savings), £9,000 pension at 5% plus 4% employer, a £1,800 credit card                                                       |
| `homeowner` | Age 44, £58,000 salary, a £310,000 home with a £186,000 repayment mortgage (4.5%, 218 months, £1,250 a month), other spending £1,500, £21,000 cash (current, savings, cash ISA), £96,000 pension at 8% plus 5%, a car loan and a credit card |

Each has profile facts, accounts with rates and payments, a budget across the standard
categories, and six past months of balances written through `PUT /snapshots/:month` (the
check-in endpoint, which accepts past months), so history charts and "since last month" figures
have data. The current month is left unrecorded, so the dashboard's check-in card shows.
Dates are relative to `FROZEN_NOW` when the servers run under the frozen clock, else to today.

`applyPersona(page, name)` is idempotent: when the stored accounts, budget and salary already
match it writes nothing (it does not check the months of history). Otherwise it clears the user's financial data with
`POST /user-profile/reset-financial-data` (only if there is anything to clear: that endpoint is
rate-limited to 10 calls an hour per user) and writes the persona again. A reset leaves the
profile's `hasResetFinancialData` flag set; nothing the personas show depends on it.

Two things to know when running locally against a database you keep. A visual run spends two
resets (homeowner, then renter), so about five runs an hour reach the limit and the seed fails
with 429: recreate the database. And the smoke suite's check-in test records the current month,
which the seed does not undo, so a visual run after it shows no check-in prompt: recreate the
database before comparing shots. CI always starts from an empty database.

### The new-user journey

`tests/new-user-journey.spec.ts` walks a brand-new user through setup, a first account, a first
budget entry and the dashboard. The suite has one user, so the spec clears it with
`clearToNewUser` (the same reset endpoint) and runs in its own Playwright project, `new-user`,
after every spec in `chromium` has finished. If a `chromium` spec fails, the journey does not run.
It leaves the journey's data behind; global setup seeds the homeowner again on the next run.
Setup fills the housing step as a renter (a rent and other spending, which are budget lines and
create no account) and skips savings and debt. `tests/new-user-then-adds-accounts.spec.ts` runs
next in the same project (one worker, files in name order, so the journey sorts first): it adds a
savings account and a credit card on the state the journey left and checks the net worth. It
deletes nothing and spends no reset.

`tests/new-user-then-loads-with-ai.spec.ts` runs last in the project. It clears the user again (one
reset) and fills Flump as a connected AI app does: five reviews staged through the real `/mcp`
endpoint (`support/mcp.ts`), each opened from the Imports list and saved at 1,000 px wide. The last
one marks an invoice as paid, so it is ticked and its warning confirmed first. The app
then reads the figures back, and Home must open rather than set-up.

Each smoke project sends its own client address as `X-Forwarded-For` (`support/client-address.ts`),
and the servers share a per-run `WEB_CLIENT_IP_HMAC_KEY`, as production does. The backend then keys
its per-IP ceiling (300 requests a minute) on each project's address. Without that, the whole
suite counted as the web server's one address, and when the persona specs and the journey ran
inside one minute the journey's first budget entry was refused with 429. Each `chromium` worker
and each link spec file in `tests/links` has its own address as well (192.0.2.40 upwards, by the
file's place in name order; the owner allowed this on 19 November 2026), so the serial `links`
project needs no waits for the ceiling. The per-user limits still count every project as the one
test user. A guard in `scripts/e2e-link-addresses.test.ts` fails if a link spec leaves it out.

Against a database you keep, a full smoke run makes about seven resets and deletes (the next seed, the
renter switch, this project's two, the move to Ireland and two account deletes). On an empty
database, as on CI, it makes the six that `MAX_DESTRUCTIVE_PER_RUN` allows. So drop and create the
`flump_e2e` database before a full run again, or its teardown fails the run at seven. To skip the journey while working on
another spec, run `bunx playwright test --project=chromium`. To run only this project, run
`bunx playwright test --project=new-user --no-deps`.

### The journeys outside the UK

`tests/outside-uk.spec.ts` follows the `movedtoireland` persona: someone who moved from the UK to
Ireland, whose profile keeps the UK answers saved before the move. UK-only pages must say so, every
other page must show euros and no UK rule, and a move back must keep every figure. It runs last, in
its own project, `outside-uk`, because it moves the one user to another country; its last test moves
them back. The smoke backend runs with `OPEN_COUNTRIES=IE` for this. Its first test can wait up to a
minute, since the web server and the backend each reuse a person's areas for 30 seconds. To run it
alone, run `bunx playwright test --project=outside-uk --no-deps`.

## Known gaps

- `api-proxy.spec.ts` carries a `test.fail` for E20-N8: the root loader still serialises the
  access token into the document. When N8 lands that test goes red; remove `test.fail`.

## Visual regression

Two layers (owner, 4 December 2026), both run by `bun run test:visual:docker`:

- **Story screenshots** (Vitest browser mode, quick): every story tagged `visual` is shot after it
  renders and its play passes, once in light and once in dark (a story named "... Dark" only once),
  against `visual/__stories__/<theme>/<area>--<story file>--<story>.png` (area: web, marketing or
  ui). The tag is on every story in
  Foundations, Charts, Calculators and Pages (67 files, 274 stories). To cover another story, add
  `"visual"` to its meta's `tags`. Setup: `apps/web/.storybook/visual.setup.ts`; the comparison
  settings are in `apps/web/vite.config.mts` (the `storybook` project). Each story is shot at its
  full height, from the top: the viewport grows to the story for the shot, with sizes written in
  viewport units (`100vh` and the like) held at their 900px values, as a full-page shot keeps them.
  Before 11 December 2026 a story taller than 900px was shot as one 900px window and blank below.
  The marketing home stories are the exception, shot as their first screen (`FIRST_SCREEN_ONLY`):
  the journey reacts to how much of it is on screen, and the marketing-home page shot covers it.
  CI runs this layer on every pull request that touches what a story renders (the "🖼️ Story
  screenshots" job), so a UI change with stale baselines goes red; its diffs are the
  `story-screenshot-diffs` artifact.
- **Page screenshots** (Playwright, below): the full running app, for what only a whole page shows
  (spacing between sections, a band over another), on a short list of key pages.

With `oxipng` installed (macOS: `brew install oxipng`), `test:visual:docker` shrinks new and changed
baselines losslessly after each run.

Both are taken without the grain layer (its noise tiles carry no layout and made every baseline
several times larger).

`visual/pages.spec.ts` (config `playwright.visual.config.ts`) visits every row in
`visual/routes.ts` and takes a full-page screenshot of the key pages in `SHOT_ROUTE_NAMES`: one
page per area of the web app, one calculator, and the marketing home, pricing, features, one
feature page and one legal page. Each is shot at 375 and 1280 wide, light and dark (four Playwright
projects). The other routes get no screenshot and run only the layout checks, at 375. Every visit
checks:

- no horizontal overflow at 375 (names the elements that stick out);
- no SVG gradient `<stop>` computing to black (an unresolved CSS variable falls back to black);
- a non-empty `<title>`.

**Renter pass.** After the four homeowner projects, the `renter-setup` project
(`visual/renter.setup.ts`) re-seeds the user as the renter, and four `*-renter` projects shoot the
household-dependent routes (`RENTER_ROUTES` in `visual/routes.ts`: dashboard and budget) as
`<route>-renter-<width>-<theme>.png`. It runs
through Playwright project `dependencies`, so when any homeowner shot fails the renter pass is
skipped for that run; an `:update` run passes and so always reaches it.

It is **not a CI job** (owner, 4 December 2026): it runs locally, in Docker, before you push
any change that can move a pixel (see "Run it before pushing" below).

**Deterministic output.** `scripts/visual-docker.sh` runs the suite in the Playwright image pinned in
`visual/visual.Dockerfile` (linux/amd64, emulated on Apple Silicon) with its own empty Postgres,
seeded by the same global setup as the smoke suite. The
three servers run under libfaketime, starting at `FROZEN_NOW` in `support/clock.ts`
(`E2E_FREEZE_CLOCK=1`), and the browser clock is installed at the same instant, so month labels,
check-in prompts and chart axes never move. Animations are off, motion is reduced, fonts are
awaited, and Playwright retakes a shot until two in a row match. The budget is `maxDiffPixels: 100`
per shot (an absolute count, so a small but wrong logo still fails), and a pixel counts as
different when its colour moves more than `threshold: 0.015` (E11). Playwright's default per-pixel
threshold, 0.2, ignored every pixel of PR 812's recoloured tiles and tints (pension's teal to sky
tint is a colour distance of 10 on pixelmatch's scale; 0.2 ignores anything under 1,409), so those
changes passed. At 0.015 three runs on unchanged code are steady, and the same sky-to-teal change
fails about 1,200 pixels per shot. Known noise: the edge of the avatar ring in the top bar can
differ by up to 9 pixels (each channel off by 3 at most) between runs, well under the 100-pixel
budget; it needs no mask and is not a regression. To hide something that changes from run to run,
give it a `data-visual-mask` attribute.

**Baselines** live in `visual/__screenshots__/<route>-<project>.png`. They are only valid when
made by `scripts/visual-docker.sh`: font rendering differs on macOS and on Apple Silicon, so never
commit baselines from a plain `bun run test:visual` on your own machine. On 4 December 2026 the
Docker run reproduced the old CI job exactly: the same 32 failing shots with the same pixel counts.

### Run it before pushing

From the repo root, with Docker running (OrbStack or Docker Desktop on the Mac, `dockerd` in a
Linux cloud session):

```sh
bun run test:visual:docker                          # compare with the committed baselines
bun run test:visual:docker:update                   # rewrite baselines that differ or are missing
bun run test:visual:docker -- --stories            # only the story screenshots
bun run test:visual:docker -- --pages              # only the page screenshots
bun run test:visual:docker -- --pages --grep marketing-home  # other arguments go to Playwright
```

It copies the working tree (tracked and untracked files, not ignored ones) into a throwaway
container, installs, builds and runs there, so your checkout's `node_modules` and build output are
untouched. The first run builds a local runner image (the Playwright image plus faketime and Bun)
and takes a few minutes longer. On a Linux host the stories take about three minutes a theme and the
pages about four; Apple Silicon, which emulates amd64, is slower. Page diffs land in
`test-results-visual` and the report in `playwright-report-visual`
(`bunx playwright show-report playwright-report-visual`); story diffs in `test-results-stories`.
With `:update`, only the changed images are rewritten, and story baselines that no story takes any
more (a removed or renamed story) are deleted; a compare run fails and names them. That check runs
only after a clean story run in both themes. A new story gets its baseline on any run; a new route
needs `:update`.

It removes the containers and network it made (named `flump-visual-*`, labelled as AGENTS.md
section 18 asks) on exit, failure or interrupt, and never touches any other container. To make
later runs quicker it keeps the runner image (`flump-visual-runner:<hash>`, about 2 GB) and two
cache volumes for the worktree (`flump-visual-bun-cache-<hash>`, `flump-visual-turbo-cache-<hash>`,
labelled with the worktree, so `scripts/ops/clean-test-dbs.sh` removes them with it). Remove the
image with `docker image rm` when you no longer need it. Behind a proxy on the host's loopback (a
cloud agent session) it uses host networking, ports 4190, 3190, 3191 and 55432, and trusts the
proxy's CA.

### Updating baselines

After an intended visual change, a Playwright bump (which changes Chromium) or a new pinned image:

1. Run `bun run test:visual:docker:update`.
2. Look at every changed image (`git status`, then the diff in the PR) before committing; that
   review is the point. At `threshold: 0.015` a Chromium or font change can move many shots by a
   few colour levels at once: if pages nobody touched change with similar pixel counts, refresh
   them in a pull request of its own and check the change is rendering only.
3. Commit the images in the same pull request as the change that moved them.

Without Docker, `bun run test:visual` (after `bun run build`) still runs the layout checks
(overflow, gradient stops, titles) on your machine; expect pixel differences there.

## Design sweep

`sweep/sweep.spec.ts` (config `playwright.sweep.config.ts`, `bun run e2e:sweep` here or
`bun run sweep:design` from the root) is a **local tool, not a CI job**. For each set in
`sweep/sets.ts` it re-seeds the persona, then shoots every page at 375x812 and 1280x800, light and
dark, as a full-page JPEG and a first-view `-fold` JPEG (quality 60), and records DOM metrics:

- `renter` and `mortgage` (the homeowner): every signed-in page, plus each secondary tab as
  `<page>--<tab>`;
- `dialogs` (homeowner, viewport shots): add and edit dialogs, the budget wizard, the check-in
  sheet, "Choose what shows here", the self assessment record forms, delete account, the mobile
  nav. Nothing is ever saved, deleted or finished;
- `onboarding`: each step, moving on with Next only;
- `out` (signed out web app) and `mkt` (marketing site).

Output goes to `docs/design/e16-polish/after/<set>/<page>-<width>-<theme>[-fold].jpg`, with
`after/metrics-<set>.json` in the same shape as `before/metrics-*.json` (N1 is `foldDistinct`, N
is `pageDistinct`, counted with the money, percentage and duration patterns of `countFigures`)
plus `heroes`, `notices`, `notSet` and `primaryButtons`. Anything that could not be opened is
listed in `after/unreachable-<set>.json`. `SWEEP_SETS=renter,dialogs` runs a subset. Build first,
and use free ports and a database whose name contains `e2e`, as for the other suites.

## Phone audit sweep

`sweep/phone.spec.ts` (config `playwright.phone.config.ts`, `bun run e2e:phone` here) is a
**local tool, not a CI job**, written for the phone audit in `docs/audit/phone-audit-2026-11`.
It drives the journeys in `sweep/phoneSets.ts` (J1 to J10 in `JOURNEYS.md`) at 320x568, 375x812,
390x844 and 430x932 in light and dark with touch and mobile emulation, and the main pages again
at 812x375 landscape. At each step it records the measured checks in `sweep/phoneChecks.ts`:
horizontal overflow, targets under 44px and cramped targets, inputs under 16px, keyboard types,
`autocomplete`, clipped text, fixed chrome heights, content under the bottom bar, the headline's
position, illustrations in the first view and layout shift. Overlays also record their edge,
height, close control, focus and background scroll lock, focus return and scroll after closing,
and a focus walk through their fields. Persona sets add scroll position after bottom-bar
navigation and Back, the loading and error states, axe at 375 in both themes and a 200% text pass.

Screenshots and JSON go **outside the repository** (`PHONE_OUT`, default
`<tmpdir>/flump-phone-audit`), because the repository is public. `PHONE_SETS=renter,mkt` runs a
subset and `PHONE_WIDTHS=375` narrows the widths. The sets re-seed the single dev user (the
renter, homeowner, debt payer, self-employed and near-retirement personas in
`support/personas.ts`), and the `newuser` set clears it, so it always runs last; a full run spends
about seven of the ten data resets allowed an hour. Build first, and use free ports and a database
whose name contains `e2e`, as for the other suites. Desktop emulation shows no on-screen keyboard:
the field walk catches script-driven jumps only.

## Accessibility gate

`a11y/pages.spec.ts` (config `playwright.a11y.config.ts`, root script `bun run test:a11y`) runs
page-level accessibility checks on every row of `visual/routes.ts`, reusing the visual suite's
servers, global setup, sign-in state, frozen clock and `settle`. One test per route per project
(`a11y/projects.ts`):

| Check    | Projects                                                                  | What fails                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `axe`    | `375-light`, `375-dark`, `1280-light`, `1280-dark`, `1280-forced-colours` | `@axe-core/playwright` with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`; counted per rule id as failing nodes                                                                                                                            |
| `focus`  | the same five                                                             | Tabs through the first `MAX_TAB_STOPS` (25) elements: `no-visible-indicator` (focus changes no outline, box-shadow or border and there is no visible outline), `obscured` (the centre is under a fixed or sticky bar), `skip-link-not-first`, `no-skip-link` |
| `reflow` | `320-reflow`                                                              | `horizontal-overflow` at 320 px wide (WCAG 1.4.10), with the same overflow helper as the visual suite                                                                                                                                                        |
| `lang`   | `1280-light`                                                              | `html-lang-not-en-GB`                                                                                                                                                                                                                                        |
| `render` | `1280-forced-colours`                                                     | `empty-title`. Every project also asserts the route answers below 400 and, when signed in, does not bounce to `/login`                                                                                                                                       |

**Known-failures baseline.** `a11y/baseline.json` holds, per route, project and check, each rule
with its count. It stores no selectors or text, so it is stable from run to run. A run **fails**
when a rule appears that is not in the baseline or a count rises; the message names the route,
project, check and rule, lists example elements, and says how to update the baseline. A run
**passes** when counts fall or rules disappear, and prints an `IMPROVED` line for each, so a PR
that fixes something is never failed by a stale baseline. Lock improvements in by regenerating.

**Updating the baseline.** Locally, `A11Y_UPDATE_BASELINE=1 bun run test:a11y` rewrites
`a11y/baseline.json` (sorted keys, no timestamps; entries for routes and projects that did not
run are kept, routes no longer in `visual/routes.ts` are dropped). Or run the workflow with
`gh workflow run a11y-gate.yml --ref <branch> -f update=true` and download the result:

```sh
gh run download <run-id> -n a11y-baseline -D apps/e2e/a11y
```

Every run also writes its merged baseline to `test-results-a11y-findings/baseline.json` (the
`a11y-baseline` artifact in CI). While the committed file says `"generated": false` the suite
records and writes the baseline instead of failing, so the first run produces it.

It runs in its own workflow, `.github/workflows/a11y-gate.yml` ("Accessibility gate"), when a
pull request opens, daily on `main` and by hand. On pull requests it is **advisory**:
`continue-on-error` and not a required check. The daily run fails for real.
Make it required the same way as the visual suite once the baseline has stayed stable for about
20 pull requests. The committed baseline is generated in the CI container (Linux): contrast and reflow counts
can differ a little on macOS because fonts differ, so treat a local run as a preview; pick free `E2E_*_PORT` values and a database whose name contains `e2e`.

## Interaction cost

`interaction/flows.spec.ts` (config `playwright.interaction.config.ts`, root script
`bun run test:interaction`) measures how much effort each core task takes (E38 S0, plan
`docs/audit/plans/E38-interaction-efficiency-audit-plan.md`). It does the seven core flows of the
plan, each three ways:

| Run                | Viewport | How it acts                                                                                                                               |
| ------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `desktop-pointer`  | 1280x800 | Mouse clicks; to replace a field's text, click it, Ctrl/Cmd+A, type                                                                       |
| `phone-touch`      | 375x812  | The same with taps (touch and mobile emulation)                                                                                           |
| `desktop-keyboard` | 1280x800 | Tab to each control (Shift+Tab when it is above the focus), then Enter (Space for a switch or checkbox); arrows in menus and radio groups |

The flows are budget editing, the monthly check-in, an account's whole life (add, rename, update
the balance, delete), adding and editing a debt and modelling extra payments, Self Assessment
records, salary and pension then the pension and mortgage what-ifs, and setup for a new user.
They are in `interaction/flows.ts`, written once against the `Actor` in `interaction/actor.ts`.

**What is counted.** An init script on every page reports each trusted `pointerdown` (a click or
tap) and `keydown` (one per key, so Ctrl+A is two), and how many dialogs are showing, to the test
through an exposed binding (`interaction/counter.ts`). So the counts are what the browser received,
not what the spec intended. Per flow and run:

- clicks or taps; picking an option in a native select is counted as one click without being sent
  (Playwright sets it, the browser draws the list) and shown as "select picks";
- keystrokes, every character typed included;
- Tab hops (Tab presses; backward with Shift held, one extra keystroke, when the control is above the focus). At the
  start of a page with the main navigation, for a control in its content, the run uses the page's
  own Skip to content link (one Tab and Enter, both counted); `tests/header-tab-stops.spec.ts` holds
  what the header itself costs;
- transitions: path changes plus opens of anything with `role="dialog"` or `"alertdialog"`
  (dialogs, sheets, the All features grid, which the phone's More opens, and popovers built on them). Query or hash
  changes, menus (`role="menu"`) and scrolling are not counted.

The touch run replaces a field's text with Ctrl/Cmd+A like the mouse run; a person on a phone
would select it another way, so its keystrokes are a close stand-in rather than exact.

`interaction/counter.spec.ts` (the `counter` project, which runs first) checks the counting on a
small page of its own, with every expected number worked out by hand in a comment.

**Deterministic.** One worker, in file order. Each mode starts from the seeded homeowner (the
first flow re-seeds when needed, then waits a minute so the backend's 120 writes a minute limit
never refuses a save inside a counted flow); onboarding starts from a cleared user. In CI the
servers and the browser run on the frozen clock of `support/clock.ts`. The flows do not clean up:
resets and deletes share the backend's limit of 10 an hour per user, and a run spends 8 of them
from an empty database (one re-seed per mode after the first, one account delete per mode, one
clear per mode), 9 when global setup must reset a database that already holds data. Against a database you keep, a second run within the hour gets 429
errors: recreate the database or wait.

**Baseline.** `docs/audit/interaction-cost/baseline.json` holds the counts per flow and run, and
`baseline.md` beside it the same as a table. A run compares itself with the baseline and writes
`test-results-interaction-cost/summary.md` (and the GitHub job summary): any flow whose clicks,
keystrokes, Tab hops, route changes or transitions rise is listed, and each one is printed as a warning.
**A rise above its budget fails the run** (ED1 option (b), coordinator sign-off for the owner on
20 November 2026, PR 841). The budget is `costLimit` in `interaction/report.ts`: one click more
than the baseline, no extra route change or transition (each on its own), and keystrokes or Tab hops up to 10% more, rounded up.
A smaller rise is a warning only. The job itself is still `continue-on-error` and not a required
check (a repository setting, not changed here), so a failing run shows red without blocking a
merge until that setting changes. A run that finds lower costs lists them as improvements. A flow that fails
(most often because a page changed under it) is listed as "Not measured" and warned about, so it
never passes as "no change".

**Regenerating the baseline.** After a change that alters a flow (a redesigned page, or a fix that
saves steps):

- In CI (preferred, the counts it compares against come from the same container): run the
  workflow on your branch with `gh workflow run interaction-cost.yml --ref <branch> -f update=true`
  (the manual trigger works once the workflow is on `main`), or take the artifact from the pull
  request run, which always holds this run's baseline:

  ```sh
  gh run download <run-id> -n interaction-cost-baseline -D apps/e2e/test-results-interaction-cost
  cp apps/e2e/test-results-interaction-cost/baseline.{json,md} docs/audit/interaction-cost/
  ```

- Locally, after `bun run build`: `INTERACTION_UPDATE_BASELINE=1 bun run test:interaction`. It
  takes about five minutes. Off Linux the clock is not frozen and the file says so; the counts do
  not depend on the date within a month, but prefer the CI artifact for the committed file.

Look at the changed numbers in the diff before committing; that review is the point. When a flow
fails because a page changed, update its steps in `interaction/flows.ts` in the same pull request.

It runs in its own workflow, `.github/workflows/interaction-cost.yml` ("Interaction cost"), when a
pull request opens, daily on `main` and by hand. On pull requests it has `continue-on-error` and
is not a required check. The daily run fails for real.
