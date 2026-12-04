# Mobile end-to-end tests (`apps/mobile/e2e`)

Maestro flows on an Android emulator against a local fixture server (E12 slice S2c, plan section 9.5). The flows never sign in to real WorkOS and never call a real backend.

| Path                    | What it is                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flows/`                | Maestro flows. `engine-check.yaml` (the dev device check on Hermes) and, since S2a, `sign-in`, `sign-in-denied`, `not-invited`, `sign-out` and `session-ended`, and since S3, `check-in-walkthrough`, `check-in-backend-down` and `terms-required`. Each starts from a fixture reset (`scripts/fixture.js`) and a cleared app (`subflows/launch-signed-out.yaml`) |
| `scripts/`, `subflows/` | Maestro scripts that set the fixture scenario, and shared steps. Not flows: `maestro test flows` runs only `flows/`                                                                                                                                                                                                                                               |
| `fixture-server/`       | A WorkOS stand-in and canned `/v1` on one port (8787), Node built-ins only. Signing key, ids and tokens are made at runtime. Listens on loopback only                                                                                                                                                                                                             |
| `install-maestro.sh`    | Installs the pinned Maestro CLI and refuses a download whose SHA-256 differs from the one committed in the script                                                                                                                                                                                                                                                 |
| `run-android-flows.sh`  | Installs the debug APK and runs the given flow set (`full`, `smoke` or flow names joined by commas) once per given theme (`light`, `dark` or both)                                                                                                                                                                                                                |
| `prebuild-android.sh`   | Runs `expo prebuild --clean` only when Expo's native fingerprint changed since the last prebuild, or with `--rebuild`                                                                                                                                                                                                                                             |

## The fixture server

```bash
bun apps/mobile/e2e/fixture-server/main.ts
```

The emulator reaches it as `http://10.0.2.2:8787` (the `e2e` profile in `eas.json` sets `EXPO_PUBLIC_API_URL` to that). Routes and scenarios are listed at the top of `fixture-server/server.ts`. A flow chooses a scenario before launching the app, for example with Maestro's `runScript` and `http.post` to `/__fixture/scenario` with `{"refresh": "rejected"}`. Each refresh replaces the refresh token; the old one gives back the same new pair for 30 seconds and is refused after that, as real WorkOS does (the owner's sign-in on 26 November 2026, spike notes).

### Check-in data (S3)

For the monthly check-in the server serves `GET /v1/accounts`, `GET /v1/account-details`, `GET /v1/snapshots/check-ins` and `PUT /v1/snapshots/:month` (bearer required; query strings are ignored). The data is six manual accounts in a saved order that is not web's check-in order, with last month recorded for all six, the month before for three, and nothing this month; last month is both started and completed. The mortgage has a rate and payment and a balance equal to last month's figure, so the engine offers a calculated figure. A `PUT` is applied as the backend does: liabilities stored negative, one row per account and month, a current-month write moves the balance, `checkIn: true` with a value starts the month and `complete: true` finishes it. Every reset rebuilds the data with new ids.

The `data` scenario key chooses `ok` (the default), `unavailable` (the four routes answer 503 `service_unavailable`) or `empty` (no accounts, no rows, no check-in months). For Home (S5) it also chooses `owner` or `renter` (the home-owning and renting households of `apps/e2e/support/personas.ts`, copied into `fixtures.ts` and pinned to the source by `home-data.test.ts`, with the six months before this one recorded) or `everything` (personas.ts `EVERYTHING`: joint home and mortgage, a rental flat, pensions and debts, net worth £641,700, as the design prototype) or `malformed` (the `ok` data with the first account's balance missing from `GET /v1/accounts`). For the accounts screens (S6) it also chooses `joint` (a joint 50% mortgage and home, an overdrawn current account and savings, two months recorded) or `twoMonths` (two recorded months only, below the history chart's three), both pinned by `home-data.test.ts`. `GET /__fixture/stats` also gives `snapshotPuts`, `putsWithoutCheckIn`, `latestStartedMonth`, `latestCompletedMonth` and `currentMonth` (the London month of the server's clock).

- `check-in-walkthrough.yaml` updates the first card, says "No change" to the second, keeps the next three and the mortgage's calculated figure, screenshots the summary, then `scripts/assert-check-in.js` fails the flow unless this month is completed, at least three saves arrived and all sent `checkIn: true`.
- `terms-required.yaml` starts with `{"terms": "required"}` (the API answers 403 `terms_not_accepted`, PR #939), signs in to the terms screen, switches to `{"terms": "agreed"}` and taps Try again until Home shows.
- `home-with-data.yaml` signs in as the home owner and checks the hero, its change line and the trend bars by test id, relaunches as the renter (the line saying the student loan is not counted shows too), then as `malformed` (the out-of-step error with Try again), with a screenshot of each. `home-empty.yaml` signs in with no accounts and checks the empty prompt's link and the check-in row. `home-strip.yaml` (S5b) signs in as the renter and checks both cells of the two-figure strip, then relaunches as `pension-only` and as `no-budget` (the one prompt with its link), with a screenshot of each.
- `accounts-list.yaml` opens the Accounts tab as the home owner, then the `joint`, `empty` and `malformed` households; `account-detail.yaml` opens the joint mortgage's page from the list and Back, then a link to an account that does not exist; `net-worth-history.yaml` opens history from Home's link as the home owner, then from the Accounts list with `twoMonths` (no chart yet). `account-add.yaml` (E12 S8) adds a savings account from the empty list and sees it on the list and Home, then is refused a student loan with no plan; `account-edit.yaml` updates the current account's balance in place and renames it in Edit; `account-delete.yaml` cancels, then confirms, the delete inside Edit. The stand-in applies `POST /v1/accounts`, `POST /v1/accounts/mortgage-with-property`, `PATCH /v1/accounts/:id` (with `If-Match`) and `DELETE /v1/accounts/:id` as the backend does (`fixture-server/account-writes.ts`). Each checks by test id with a screenshot of each state.
- `pay.yaml` (E12 S13) opens the Pay tab as the renter: the hero with "Unverified estimate", the strip of three and the hero's working, then the what-if with a £10,000 pay rise typed (the result shows, the hero stays, and `scripts/assert-account-data.js` with `PROFILE_WRITES` fails the flow unless nothing was saved), then "Edit pay details" saves a new salary: "Saved" and exactly one profile write. The stand-in's `PATCH /v1/user-profile` answers with the whole saved profile, the household's pay facts included, and counts `profileWrites`. The prompts, typed take-home, refused, error, terms, out of step and offline stay in Jest (`Pay.test.tsx`).
- `savings.yaml` (E12 S12) opens Your savings from More as the home owner: the hero and the strip by test id, then the hero's working, then the what-if with £500 a month typed over the saved £300 (the result shows, the hero stays, and nothing is saved), then a row opens the account form for that account. Empty, error, terms, out of step and offline stay in Jest (`Savings.test.tsx`).
- `debt.yaml` (E12 S11) opens Cards and loans from More as the home owner: the hero, the strip and the list by test id, then the what-if with £100 a month typed (the result shows, the hero stays, and `scripts/assert-account-data.js` with `ACCOUNT_WRITES` fails the flow unless nothing was saved), then a row opens the account form for that debt. `mortgage.yaml` opens Your mortgage from More as the home owner: the hero and the strip of three, the what-if on Rate change (nothing saved), then Your details. `pension.yaml` (E12 S12) opens Your pension from More as the home owner: the hero and "Going in each month", the what-if with 10% typed (the result shows, nothing saved), then the "UK pension rules" drawer. Empty, partial, error, terms, out of step and offline stay in Jest (`Debt.test.tsx`, `Mortgage.test.tsx`, `Pension.test.tsx`).
- `self-assessment.yaml` (E12 S13) opens `flump://page/tax` as the `self-employed` household (Self Assessment off, two records read from two pages of `GET /v1/tax-records`): web's one button turns it on (one profile write), the hero with "Unverified estimate" and the strip show, "Add income or expense" adds a self-employed record (`TAX_WRITES` 1), the source page opens from "Income sources" with it listed, and Delete asks first, then deletes it (`TAX_WRITES` 2). The stand-in serves the tax records one row a page with `X-Next-Cursor`, and their writes with the strict bodies and If-Match (`fixture-server/tax-records.ts`). The figures, loading, empty, error, terms, out of step and offline stay in Jest (`SelfAssessment.test.tsx`, `SelfAssessmentSource.test.tsx`).
- `check-in-backend-down.yaml` starts with `{"data": "unavailable"}`, waits for the load error (the app retries twice first), checks the empty-state sentence is absent, switches to `{"data": "ok"}` and taps Try again until the first card shows.

Nothing in `app/` or `src/` may import from `e2e/` (Oxlint), and the production bundle check fails on the fixture address or `__fixture`.

## Running the flows: `bun run test:e2e:android`

Android e2e is not in CI (owner, 4 December 2026: it took up to 70 minutes a run). Run it on your own machine before merging a change to the app, and after a change to a shared package it uses (`finance-engine`, `api-contract`, `api-client`, `tokens`, `format`, `business-details`).

Start an emulator in Android Studio's Device Manager (API 34, Google APIs), then from the repo root:

```bash
bun run test:e2e:android              # every flow, light
bun run test:e2e:android both         # every flow, light and dark (what CI used to run on main)
bun run test:e2e:android light smoke  # engine-check and sign-in only
bun run test:e2e:android light budget,debt   # just these flows
bun run test:e2e:android light --rebuild     # prebuild the native project even if nothing native changed
```

`run-local.sh` needs `ANDROID_HOME` set to the Android SDK (`export ANDROID_HOME="$HOME/Library/Android/sdk"` on a Mac), `adb` on PATH and a JDK 17; it installs the pinned Maestro on first use if `maestro` is not on PATH. It builds the shared packages, runs `expo prebuild` (which replaces the generated `android/` folder) only when Expo's native fingerprint changed since the last prebuild, saving 2 to 4 minutes on a run that changed JavaScript only, checks the backup rules leave out the secure store, builds the debug APK for the emulator's CPU, stops any Metro on port 8081, starts the fixture server and a Metro with the fixture values and no `.env` file, then runs `run-android-flows.sh`. Screenshots, JUnit reports and logs go to `E2E_OUT` (default: a new temporary folder, printed at the end). The fixture server and Metro are stopped when it exits.

For the run, the runner sets the emulator's three animation scales to 0 (Developer options, "Remove animations") and puts them back as they were when it ends, even after a failure. React Native reads that as Reduce motion, so the page titles' orbs stand still: while they drifted the screen never settled, Maestro waited about 10 seconds after every swipe and tap, and scrolls on the long Budget, Debt and Mortgage pages timed out (4 December 2026).

The runner runs one flow at a time and, before each flow and each theme switch, stops the app and waits for its screens to go. A flow's `clearState` on a live screen let Android's delayed task removal kill the freshly launched app (a black screen, seen twice on 25 November). If the screens stay, the run fails rather than retries. Give the emulator 4096 MB of RAM: with the AVD default of 2560 MB, the first sign-in after boot ran it out of memory, Zygote could not fork Chrome's process and the flow stayed on the sign-in screen (26 November). A failed flow does not stop the others; each flow writes its own JUnit report. Every screenshot a flow that ran takes (`takeScreenshot: <name>-${THEME}`) must exist for each theme that ran. No retries: a red run is read from the screenshots and logs.

It proves Hermes at runtime on Android only. iOS is a hand check on a Mac.

## By hand, step by step

What `run-local.sh` does, for when you want Metro and the app on screen while you write a flow. Android Studio with an emulator running, then from `apps/mobile`.

**Never alongside the real settings.** A debug build loads its JavaScript from Metro on port 8081, whatever port a second Metro uses, so a second Metro for the fixture does nothing while the real one runs: the app keeps loading the real bundle (seen 26 November 2026). And Expo reads `.env.local` unless told not to, while Metro's cache can keep values from an earlier start. So: stop every other Metro first, start this one with `EXPO_NO_DOTENV=1` (Expo then reads no `.env` file at all, so the real `.env.local` cannot leak in) and `--clear` (no cached values).

```bash
lsof -ti tcp:8081 | xargs kill   # stops any Metro already on 8081, the real-config one included
bun e2e/fixture-server/main.ts &
EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://10.0.2.2:8787 EXPO_PUBLIC_WORKOS_API_URL=http://10.0.2.2:8787 \
  EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture EXPO_PUBLIC_MARKETING_URL=https://flump.example \
  EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example \
  bunx expo run:android --port 8081
maestro test -e THEME=light e2e/flows
```

You know it took when Sign in comes straight back signed in with no WorkOS page: the fixture's authorize page redirects at once. If a WorkOS page appears, the app is on the real settings; stop and start again from the first line. Go back to the real settings the same way: stop this Metro, then start yours without `EXPO_NO_DOTENV`.

### Large text and the iPhone

- **Tabs at large text.** From 150% text the tab bar is a sideways-scrolling row of labels (phone audit P19), so a tab can sit past the bar's edge, where `tapOn` cannot reach it. A flow that may run at large text taps tabs through `subflows/tap-tab.yaml` with `TAB` set to the tab's test id; it swipes the bar until the tab shows. The sign-out subflow already does.
- **`hideKeyboard` on the iPhone.** On the iOS simulator Maestro's `hideKeyboard` fails on the number pad, which has no return key (seen 2 December 2026 with `debt.yaml`). The local runner is Android only, where it works, so the flows keep it; for an iPhone check by hand, run a copy without that step.
