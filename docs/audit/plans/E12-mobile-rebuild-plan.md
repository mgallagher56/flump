# E12 Mobile rebuild: implementation plan

Revision 4, 2026-11-25. Written against `origin/main` at `a0805b08`. Revision 3 (2026-11-14) is in git history at `a0805b08`; this revision replaces it.

Decisions: open. O1 (framework) and O5 (where data lives) were decided on 25 November 2026; O2 and O4 keep the defaults on record; the open items are in section 10.1. Slices S1a, D1, B-A and P5 touch none of the open items and can start now.

## State of the plan

| Question | Answer |
| --- | --- |
| What is decided | O1: Expo for iOS and Android (owner, 25 November 2026). O5: the server stays the one home for finance data, built so an encrypted mode stays possible later (Fable decider at the owner's delegation, 25 November 2026). Both are in `DECISIONS.md`. The rulings R1 to R6 of 14 November are in `DECISIONS.md` round 10. |
| What can start now | S1a (project skeleton and CI), and beside it D1 (value map field), B-A (clock tolerance) and P5 (shared copy package, web only). None needs anything from the owner. |
| What blocks later slices | S2a: owner step OS1 (a redirect address and a test user in the WorkOS dashboard), best requested now because it gates the largest risk (R3). S19: owner steps OS3 to OS8 and OS12 to OS16 (accounts, fees, signing, submission keys). S7: nothing now that O4 keeps its default. |
| What already exists | The shared packages: `@flump/tokens` with a generated native theme, `@flump/format`, `@flump/api-contract`, `@flump/api-client`, `@flump/finance-engine` (now with the check-in rules), and the `/v1` API with deletion, export and the client policy route. Section 3. |
| How it stays current | [E12-mobile-parity-log.md](./E12-mobile-parity-log.md) records each web change a mobile user would notice up to 22 December 2026; later gaps are files in [mobile-parity/](./mobile-parity/README.md). This plan is re-read against `main` before each slice is specified in full. |

**Goal:** a new `apps/mobile` Expo app for iOS and Android that does what the Flump web app does, signed in through the real WorkOS flow, using the shared maths, formatting, API contract and design tokens, so web, marketing and mobile feel like one product.

**Companions:** [E12-feature-inventory.md](./E12-feature-inventory.md) (written 2026-11-11, out of date: P4), [`docs/ux/CROSS-PLATFORM.md`](../../ux/CROSS-PLATFORM.md), [`docs/ux/UX-GUIDELINES.md`](../../ux/UX-GUIDELINES.md), [`docs/ux/STYLE-GUIDE.md`](../../ux/STYLE-GUIDE.md), [`docs/copy/COPY-GUIDE.md`](../../copy/COPY-GUIDE.md), [`docs/api/versioning.md`](../../api/versioning.md), [E34-shared-finances-research.md](./E34-shared-finances-research.md).

**Confidence tags.** **CODE** means read in the repo at the commit above. **CONFIRMED** means read in a primary source on 25 November 2026, which is named. **[U]** means not confirmed; the text says where to check.

## What was stale in revision 3

Each item was checked against `origin/main` at `a0805b08`.

| # | Revision 3 said | Now (CODE unless marked) | Effect |
| --- | --- | --- | --- |
| 1 | O1 framework open, blocks a start | Decided: Expo (owner, 25 November) | S1a can start |
| 2 | `apps/mobile-companion` is parked; S20 deletes it | Deleted in #827. No Expo or React Native version is pinned anywhere in the repo now | S20 is removed. S1a picks the SDK with no old pin to match |
| 3 | P2: the web check-in walk-through not merged | Merged (#709, #727). `CheckInSheet` is replaced by `CheckInStep`, `CheckInCard`, `CheckInSummary` | S3 copies a shipped flow |
| 4 | P3: the check-in builders must move to the engine | Done. `packages/finance-engine/src/check-in.ts` holds the steps, order, calculated figure (`calculateCheckInBalance`), answers, payloads and summary; the server recomputes a `calculated` value and rejects one that differs. Web re-exports them from `apps/web/app/features/snapshot/checkInModel.ts` | S3 has no prerequisite move |
| 5 | B-A: client policy route and clock tolerance both open | `GET /app/client-policy` is built (`apps/backend/src/config/client-policy.config.ts`, contract `packages/api-contract/src/domains/app.ts`). The verifier still passes no clock tolerance | B-A shrinks to the clock tolerance |
| 6 | `NAV_BREAKPOINT` is 1024px; R4 not on web | `NAV_BREAKPOINT` is `48rem` (768px), built in #704 and #710 | R4 is web behaviour now |
| 7 | Tabs: Home, Accounts, Budget, Tax and pay, More | `BOTTOM_BAR_TABS` is Home, Accounts, Budget, Pay, then a More button | Mobile tab labels follow web: "Pay" |
| 8 | Palette is Direction C (teal, sand, charcoal) | Midnight (dark) and Mint (light) replaced it on 24 November (`DECISIONS.md`; `docs/ux/STYLE-GUIDE.md` section 14) | Mobile takes whatever `@flump/tokens/native` generates; no palette words in this plan |
| 9 | R1 to R6 to be recorded; doc edits listed in section 11 | Recorded in `DECISIONS.md` round 10. CROSS-PLATFORM, UX-GUIDELINES E2, the copy guide tagline and AGENTS.md section 10 (parity rows) are updated | Old section 11 is removed except the native file set wording (10.3) |
| 10 | The tagline is "Flump: finance without the fog" | Same, fixed wording in `COPY-GUIDE.md` section 2.1 | No change |
| 11 | Web pages listed for parity | Web has since gained Retirement (E33), invoicing (E37), mortgage estimates (E39), imports, beta invites and the joint marker on accounts (E34 C1, C2) | P4, the feature inventory rewrite, matters more; new parity slices S21 to S23 |
| 12 | Legal pages wait for a solicitor | Live on the marketing site since 25 November (E19): `/privacy`, `/terms`, `/cookies` and `/accessibility`, written by Fable and approved by an independent Fable reviewer at the owner's delegation, not reviewed by a solicitor. Web Settings links all four. None of them mentions a mobile app yet | The sign-in screen and S9 link them; S19 adds the app to the privacy notice, cookies page and data map before submission (section 8) |
| 13 | Exact to be re-checked at the next revision | Re-checked today: still pre-1.0, no release, no React layer (CONFIRMED, github.com/expo/exact README) | `docs/technology-watch.md` updated |
| 14 | `createApiClient` has no caller | Still true | S2b is its first caller |
| 15 | Subagent models | AGENTS.md section 6 (tiers moved up on 13 November) | Section 2 updated |
| 16 | The check-in stores only finished months | A started check-in is stored (25 November): saves sent with `checkIn: true` write a started `snapshot_checkins` row, `GET /snapshots/check-ins` returns `latestStartedMonth`, and Home says "Continue check-in" when the engine's `selectCheckInPartDone` says so | S3 sends `checkIn: true` and labels the way in the same way |

---

## 1. Owner rulings and scope

### 1.1 Rulings

Rulings R1 to R6 of 14 November 2026 stand as recorded in `DECISIONS.md` round 10. In short: R1 net worth follows the user's two choices (property, student loan) and the app shows the figure from `GET /v1/portfolio-snapshot`, which must itself come from the engine's net worth basis (`packages/finance-engine/src/net-worth-basis.ts`) under O5 seam 1, checked in S5; R2 bank sync waits until Flump has revenue; R3 the monthly check-in walks through each account and is the app's most important flow; R4 the tab bar is for phones, with a header menu button and a theme toggle; R5 loading appears after about 200ms and stays at least about 400ms; R6 the tagline.

### 1.2 Scope

**First store release:** sign-in, the monthly check-in, Home, Accounts and account detail with history, adding and editing accounts, settings (profile, net worth choices, theme, export, delete account), offline reading. Slices S1a to S9, then S18 and S19.

**Full parity:** every page of the web app. Slices S10 to S17 and S21 to S23.

**Out of scope:** bank linking (R2); push notifications (O3); offline editing; widgets, watch, tablet layouts, in-app purchases, marketing pages; CSV import (mobile links to the website); a device-only mode (O5).

---

## 2. Rules every slice inherits

Copied from AGENTS.md, the `docs/ux` documents, the copy guide and the owner decisions. Where they disagree with this list, they win.

**Process**

- Read first: `AGENTS.md`; `docs/ux/CROSS-PLATFORM.md`; the UX-GUIDELINES sections for the screen; STYLE-GUIDE section 12 for each component; the copy guide for any words.
- One slice is one PR. No stacking.
- Local checks before a push: `rtk bun run lint`, `rtk bun run check-types`, `rtk bun run check:laws`, and the tests of the packages touched. CI runs the rest.
- Subagent models follow AGENTS.md section 6: `opus` for code and all review, `sonnet` for mechanical work, `fable` for plans and complicated decisions. Auth, security, data handling and money stay on `opus`.
- Every PR that adds or changes a screen runs the CROSS-PLATFORM section 7 checklist and deletes the [mobile-parity/](./mobile-parity/README.md) file it closes, if there is one.

**Money and data**

- No money maths in the app. Every figure comes from `@flump/finance-engine` or the backend. A check fails on tax thresholds written as literals in `apps/mobile`.
- **O5 seam 1:** no figure exists only on the server. If a slice needs a figure that only a backend service computes, the computation moves into the engine first and the server calls it.
- **O5 seam 2:** screens reach data only through `src/data/` (the `@flump/api-client` instance and one query key factory). A Biome rule forbids `fetch` and `@flump/api-client` imports outside `src/data/`.
- Tax years use the clock-injectable family in `packages/finance-engine/src/uk-tax-year.ts`.
- Every figure is formatted by `@flump/format`, with tabular numerals. Unknown shows "Not set", never 0. A failure never renders as empty or zero. Saved data shown offline carries its age.
- Headline figures read saved data only. What-ifs live in a `ScenarioZone` (no badge since 24 Dec 2026) and never write.

**Look and words**

- Colours, sizes, radii, shadows and durations come from `@flump/tokens/native` through `useTheme()`. No hex or rgb literal in `apps/mobile`. The palette is Midnight (dark) and Mint (light) since 24 November 2026, replacing Direction C; teal is the brand colour, apricot is debt, red is for errors and destructive actions only.
- One headline figure per screen, in a `HeroFigure`, the same figure as the web page (table in `docs/design/e16-polish/PLAN.md` section 2). At most 4 figures in the first view and 12 before any disclosure.
- Never judge anyone's finances. No "only" or "just" about money, no alarm colour or warning icon on an ordinary balance, no streaks, points or confetti, no comparison with other people, nothing that ranks renting below owning. A missed month is never mentioned.
- Words follow the copy guide: plain, sentence case, en-GB, no exclamation marks. One approved word per idea ("debts", "what you own", "left over each month", "estimate"). Fixed notices come from `packages/finance-engine/src/disclaimers.ts` and are never reworded.
- Facts, not recommendations (`docs/compliance/advice-boundary-policy.md`).

**Platform**

- Native chrome: stack headers, the back gesture never blocked, native sheets and pickers, platform alerts for destructive confirmation, edge to edge on Android.
- Touch targets at least 48 by 48. Text follows the system size; layouts hold at 200% text and 320 points wide.
- Every pressable has a role and a label. Motion honours Reduce Motion.

**Security**

- No mock tokens or mock fallbacks in `apps/mobile`; `scripts/check-no-mock-auth.sh` covers it.
- The refresh token lives only in the secure store, readable when unlocked and on this device only; the access token only in memory. No secret in the bundle.
- A network failure never ends a session. A session ends when the token endpoint rejects the refresh token, or a request gets a second 401 after a successful refresh.
- Destructive actions go through `ConfirmDialog`.

**Component files.** Each component lives in its own PascalCase directory with `X.tsx`, `X.styles.ts` (a StyleSheet factory that takes the theme), `X.test.tsx`, `X.states.ts` (named prop sets for the gallery and tests, in place of a Storybook file) and `index.ts`. The AGENTS.md wording is approved in S1 (10.3).

### The failures most likely to ship by accident

Each is pinned by a test in the slice named.

1. A failed request or no network shown as "no accounts yet" (S3, S5).
2. A cold start with no network wiping saved data or ending the session (S7).
3. A 401 signing the user out, or many 401s causing many refreshes (S2b).
4. A missing number shown as 0 (S3 and every calculator slice).
5. Sign-out or deletion leaving data or a working token on the device (S2b, S9).
6. A check-in that saves a guess (S3).
7. The offline cache restored onto another device from a backup (S7).

---

## 3. What exists today

All **CODE** at `a0805b08`.

| Thing | State | Left for mobile |
| --- | --- | --- |
| `@flump/tokens` | `packages/tokens`: authored tokens, `scripts/build-native-tokens.ts`, the committed `src/native.generated.ts` exported as `@flump/tokens/native` (light and dark colours, shadows, spacing, radii, sizes, type, durations, easings, breakpoints), with drift and contrast tests. Now Midnight and Mint | The mobile-only contrast pairs (placeholder, disabled, tab icon states); literal scans extended to `apps/mobile` |
| `@flump/format` | Currency, percent, dates, tax years, durations; a shared fixture run on V8 and JavaScriptCore | Run the fixture on Hermes, iOS and Android (S1a) |
| `@flump/api-contract` | Zod schemas by domain, the route manifest including `app/client-policy`, the error body, pagination, headers, a guarded `openapi.json` | Nothing before S2b |
| `@flump/api-client` | `createApiClient({ baseUrl, getAccessToken, onUnauthorised, client, fetch, timeoutMs })`: `/v1`, response validation, one shared refresh per burst of 401s, `X-Flump-Client`, `getClientPolicy()`. No caller yet | First caller in S2b |
| `@flump/finance-engine` | All maths. Now includes the check-in rules (`check-in.ts`, `check-in-day.ts`), net worth basis, snapshots, the picture, joint shares (`joint-share.ts`), disclaimers | Run its vectors on Hermes (S1) |
| Backend API | `/v1` stable surface; strict bodies; one error body; cursor pagination; `Idempotency-Key` on creates and `If-Match` on updates; client policy route | B-A: clock tolerance |
| Erasure and export | `apps/backend/src/modules/privacy/`: immediate deletion after a typed phrase with recent sign-in, tombstone, write fence, JSON and CSV export, registry of every table | Mobile screens (S9) |
| Web navigation | `navConfig.ts`: `BOTTOM_BAR_TABS` (Home, Accounts, Budget, Pay) and a More button | S4 test that mobile matches |
| Web copy | Feature copy lives in `apps/web/app/features/*/…Copy.ts`, which mobile cannot import. Fixed notices are in the engine | P5 |
| CI | `.github/workflows/ci-pipeline.yml`: lint and types, Vitest, build, Storybook a11y, E2E smoke, Docker, audit; advisory visual and a11y workflows | `mobile-checks` (S1a) and `mobile-e2e-android` (S2c) |
| Versions | React 19.3.1 (exact pins; `packages/ui` declares the range `^19.2.3`), TypeScript 7.0.2, Bun 1.4.4; `bunfig.toml` holds a 7-day release-age gate | S1a records the SDK and keeps one React |

---

## 4. Technology

### 4.1 Framework (decided: O1)

**Expo with React Native, a development build (not Expo Go), Hermes, Expo Router, EAS Build and Submit.**

Facts, CONFIRMED on docs.expo.dev on 25 November 2026:

- The current SDK is 58 (15 October 2026), with React Native 0.88 and React 19.3.0. It needs iOS 16.4 or later (Xcode 26.4 or later) and Android 7 or later. The New Architecture is always on and cannot be turned off since SDK 55.
- Metro configures itself for a monorepo from SDK 52 when `metro.config.js` uses `expo/metro-config`. Bun workspaces are supported through `workspaces`. Isolated installs are supported from SDK 54, though some libraries may fail with them, and the docs give no hoisted fallback for Bun. Only one copy of React and React Native is allowed.
- Expo Router's version matches the SDK. Routes are typed automatically. Native tabs import from `expo-router/native-tabs` from SDK 58.

**[U] to settle in S1a:** whether SDK 58 accepts the repo's React 19.3.1 or wants 19.3.0 exactly (`expo-doctor` says; one React version is a law, AGENTS.md section 9); whether the repo's Bun install is isolated or hoisted; which export condition Metro picks for the shared packages (`module` points at `src`); whether TypeScript 7 works with Expo's base config. The release-age gate means SDK patch releases arrive a week late, which is fine.

Exact was re-checked on 25 November and is not a candidate (`docs/technology-watch.md`).

### 4.2 Project layout in the monorepo

```text
apps/mobile/                 @flump/mobile, a Bun workspace like apps/web
  app.config.ts              name, scheme "flump", bundle ids, plugins
  eas.json                   profiles: development, e2e, preview, production
  metro.config.js            expo/metro-config, nothing custom unless S1a proves it is needed
  app/                       Expo Router routes only, thin files that render a screen
    _layout.tsx              providers: theme, session, query client
    (auth)/sign-in.tsx
    (app)/_layout.tsx        session gate, tab bar
    (app)/(tabs)/{index,accounts,budget,pay,more}.tsx
    (app)/page/[key].tsx     a More page, also flump://page/<key> (S4)
    (app)/check-in.tsx
    (dev)/{gallery,engine-check}.tsx   left out of production builds
  src/
    config.ts                checked public config (API address, WorkOS client id, scheme)
    auth/                    PKCE, token store, session machine, sign-out
    data/                    the one data door: api client, query keys, cache (O5 seam 2)
    features/<name>/         hooks and reducers per feature
    screens/<Name>/          screen components
    components/<Name>/       primitives, five files each
    theme/                   ThemeProvider and useTheme over @flump/tokens/native
    copy/                    mobile-only words
  e2e/flows/                 Maestro flows
  e2e/fixture-server/        canned /v1 and a WorkOS stand-in, built from the contract schemas
```

The generated `ios/` and `android/` folders are not committed (continuous native generation). Docker images copy the new manifest and do not install it, as for any workspace that is not filtered in.

### 4.3 What is shared and what is not

| Shared, imported as is | Not shared |
| --- | --- |
| `@flump/finance-engine`: every figure, the check-in rules, the net worth basis, disclaimers | `@repo/ui` and Panda CSS: web only. Mobile has its own components with the same names, variants and states (CROSS-PLATFORM section 3) |
| `@flump/api-contract`: schemas and types; forms validate with them | React Router loaders and actions, the web proxy, cookies |
| `@flump/api-client`: transport, refresh, errors | Storybook: replaced by `X.states.ts` and the dev gallery |
| `@flump/format`: every figure and date | Web feature copy modules, until P5 moves the shared flows |
| `@flump/tokens/native`: the generated theme | Playwright: replaced by Maestro |
| Fixed wording: the engine's disclaimers; the tagline | The marketing site |

**P5, shared copy.** When a mobile slice needs words a web flow already uses (first S3, the check-in words in `apps/web/app/features/snapshot/snapshotCopy.ts`), that copy module moves to a new `packages/copy` workspace, imported by both apps, in the same PR. No mobile slice copies web words by hand. `scripts/check-copy.ts` is extended to the new package.

### 4.4 Navigation

Expo Router, file based. `(auth)` for sign-in; `(app)` for the signed-in app with a tab bar whose entries, order and icons equal web's `BOTTOM_BAR_TABS` plus More: **Home, Accounts, Budget, Pay, More**. More is an ordinary fifth tab that opens our own list (the pages web's drawer lists, plus Settings and Connect AI), not the system overflow. S4 chose the JavaScript tab bar with our own `TabBar` over native tabs (`expo-router/native-tabs`): its roles, targets and large-text layout can be tested in Jest, which native tabs cannot (9.7).

Under R4 each top-level screen's header has a menu button that opens the More list, and one button that cycles System, Light and Dark, as web's phone bar (`Header.tsx`, `ThemeToggle`). Both the menu button and the More tab stay (S4, 10.3); the button came with S9.

Deep links use the `flump://` scheme and, later, universal and app links on the website's domain. A link opened while signed out resumes after sign-in and never performs a write.

### 4.5 State and data

TanStack Query for server state; React context for session and theme; local state for forms. Query keys from one factory in `src/data/queryKeys.ts`. Retries twice on `unavailable` and `server` only. A 401 is handled inside `@flump/api-client`.

The app calls `/v1` directly with a bearer token. Creates send an `Idempotency-Key`; updates send `If-Match` and treat 412 as "this changed elsewhere, reload". Money is a JSON number in pounds.

### 4.6 Where data lives (decided: O5)

**The server is the one home for finance data. The phone is a client of the same `/v1` API as web, with an encrypted read-only cache.** Decided by a Fable decider at the owner's delegation; the record, reasons, triggers and marketing limits are in `DECISIONS.md` (25 November 2026). In three lines: the check-in across web and phone, couples sharing (E34), the AI connection and future bank sync all need a server that can read the data; a device-only app loses its history with the phone and splits the product; four cheap seams keep an opt-in encrypted mode possible later.

The four seams, and where each lands:

| Seam | Rule | Lands in |
| --- | --- | --- |
| 1 | No figure only on the server; the engine computes, the server may check | Section 2 rule; every slice's review |
| 2 | One data door: only `src/data/` talks to the API | S1b Biome rule; S2b and S3 follow it |
| 3 | `docs/system/value-map.yaml` gains a field per value: does the server need to read it (sharing, AI connection, bank) or only store it | Slice D1, filled in as slices touch values |
| 4 | Cache encrypted with a device-only key, out of backups, cleared on sign-out | S7 |

**Seam budget.** The decision drops the seams if they cost more than about 5 agent-days in all. Each slice that does seam work states its share in its PR description under "Seam cost", and the plan keeps a running total here. Estimate today: seam 1 is a review rule (0), seam 2 is a lint rule in S1b (0.5), seam 3 is D1 (1), seam 4 is the part of S7 beyond a plain cache (1.5): about 3 in all. If the running total passes 5, the coordinator stops the seam work and records the app as plain option (a) in `DECISIONS.md`.

Running total: 1 agent-day (S1a 0; S1b 0.5, the data door rule in `biome.json`; S2c 0; S2a 0; S3 0; S2b 0; S9 0; S7 0.5, the sealing, the key and the wipes beyond a plain cache).

**The cache (S7).** The last successful responses for the screens in the first release, kept 7 days, labelled with their age, read-only; writes need a connection (round 2, E12 D4-A). Platform facts, CONFIRMED on 25 November 2026:

- `expo-secure-store` uses the Keychain on iOS and Keystore-encrypted storage on Android. `keychainAccessible` defaults to "when unlocked" and has "this device only" variants; this-device-only items do not move to a new device. Some iOS versions refused values over about 2048 bytes, so the store holds keys and tokens only (docs.expo.dev/versions/latest/sdk/securestore).
- On Android, secure store data is left out of Auto Backup automatically when the app has no custom backup config. Auto Backup otherwise copies up to 25 MB per app to Google Drive, end-to-end encrypted on Android 9 or later when a screen lock is set (developer.android.com/identity/data/autobackup).
- On iOS everything in the app container except `tmp` and `Library/Caches` is backed up unless marked excluded (Apple documentation).
- `expo-sqlite` can be built with SQLCipher (`useSQLCipher` in its config plugin), opened with `PRAGMA key`. Without SQLCipher in the build the key does nothing silently, so a test checks `PRAGMA cipher_version` (docs.expo.dev/versions/latest/sdk/sqlite).

**Changed decision (owner, 27 November 2026: "Encrypted file").** The paragraph below is the plan as first written; S7 was built with an AES-256-GCM sealed file instead (see "Built (S7)" below).

So S7 uses SQLCipher with a random key kept in the secure store as "when unlocked, this device only", puts the database file in an excluded location on iOS, and adds an Android backup rule that leaves it out. A backup restored to a new phone carries no usable cache, which is the intent: the new phone signs in and fetches.

**Built (S7, 27 November 2026).** Not SQLCipher: the owner chose the encrypted file on 27 November 2026, from the options the S7 lane sent through the coordinator. The cache is one file sealed with AES-256-GCM through expo-crypto 58.0.8's native AES module (CryptoKit on iOS, javax.crypto on Android, a fresh random nonce on every write), which every build already carries, so S7 adds no native module and no rebuild; SQLCipher could replace the store behind `CacheStore` later. Each write goes to a temporary name and is moved over the file, so a cut-short write is never read; a truncated, changed, empty or wrongly keyed file reads as no cache. After the coordinator's security review: the seal binds a SHA-256 of the signed-in person's `sub` (`flump.auth.cache-owner`, saved with the refresh token), so one person's file never opens for another even if every wipe step failed; and the file keeps the latest time the phone's clock has shown, so a clock turned back is treated as too old, with the age checked again each minute while figures show. The bound this gives: turning the clock back cannot stretch the 7 days past the last time the app was used. It cannot stop a phone kept offline with an honest clock reading for the full 7 days, or one whose clock is held at a time after its last use. The 7 days is O4's default on record (round 2, D4-A). The file is `offline/reads.sealed` in the cache folder (iOS `Library/Caches`, Android `cacheDir`), outside both platforms' backups; its random key is `flump.offline-cache-key` in the secure store, "when unlocked, this device only". A file without its key, changed, or sealed under another key is deleted unread. Detail in `apps/mobile/src/data/cacheStore.ts` and `offlineCache.ts`.

**Offline mid-session (27 November 2026).** The device check found the app noticed being offline only at launch: nothing watched the connection after start-up, and `restoredOffline` could be entered only from `loading` or `signingIn`. Now expo-network 58.0.5 (an Expo SDK module, so a rebuild of the development client, and no outside service) feeds the same state: a drop moves `signedIn` to `restoredOffline` (event `CONNECTION_LOST`) and drops the access token from memory, as a launch with no network leaves it, and a return tries the quiet reconnect at once. The refresh token, the sealed file, its owner binding, the 7 days and every wipe are unchanged. Screens keep one place in the tree online and offline, so a sheet or form open when the connection drops keeps what was typed, its Save off with "Saving needs a connection. What you typed stays here, so you can save it once you reconnect."; the ways in to editing hide as at launch.

**Lost or replaced phone.** Sign in on the new phone; everything is on the server. Nothing to restore.

### 4.7 Forms and money entry

react-hook-form with the contract's Zod schemas. One `CurrencyInput` and one `PercentInput` with the decimal pad, tolerant parsing, formatting on blur from `@flump/format`. Blank is sent as absent.

### 4.8 Charts

`react-native-svg` with `d3-shape` and `d3-scale` behind a small charts module. Every chart has a one-sentence summary, a "Show data" list, direct labels, dashed forecasts, at most three series and at least three points.

### 4.9 Updates and compatibility

- Over-the-air updates stay on the preview channel; a change to how money is shown goes through store review (round 2, D11-A). EAS Update's free plan covers 1,000 monthly active users (CONFIRMED, expo.dev/pricing).
- The app checks `GET /v1/app/client-policy` on launch and on return to the foreground; below the minimum it shows "Update required" with a store link; if the check fails it carries on.
- Within `/v1` changes are additive (`docs/api/versioning.md`). An unknown account type is shown neutrally with "Update the app to see this".

---

## 5. Sign-in with WorkOS on mobile

### 5.1 Facts

**CODE**

- Web signs in with `@workos-inc/authkit-react-router` and forwards the access token to the backend as a bearer token.
- The backend verifier (`apps/backend/src/auth/workos-jwt.verifier.ts`) checks RS256 against the WorkOS key set, requires `exp` and `sub`, accepts one issuer, and requires the `client_id` claim to equal the configured client id. So native tokens must carry web's client id, or the verifier must learn a second one. That a native PKCE sign-in on web's client id works is [U], settled in S2a.
- The verifier passes no clock tolerance (B-A).
- `BackendError` has a `not-invited` kind for the closed beta.
- Deletion and reset need a typed phrase and a recent sign-in.

**CONFIRMED (workos.com/docs, read 25 November 2026)**

- WorkOS has no React Native or Expo SDK or guide. The app uses the AuthKit API directly with PKCE.
- The code exchange accepts no client secret when a `code_verifier` is sent.
- A custom scheme redirect registered in the dashboard is shown in WorkOS's Android documentation.

**Answered on the owner's devices, 26 November 2026** (an Android 17 emulator and an iOS 26.1 simulator; detail and evidence in [E12-spike-notes.md](./E12-spike-notes.md), "The owner's real sign-in (S2b)"): refresh needs no secret, so B-B is not needed; the refresh token is replaced on use, and WorkOS accepts the old one for a 30 second grace period, then refuses it, with no reuse detection; an access token lasts 300 seconds; iOS's private sheet keeps nothing, Android's Custom Tab shares Chrome's WorkOS session, and sign-out no longer uses the browser (S2b). The questions as first asked:

**[U] (as asked before S2a): settled at the start of S2, before code**

- Refresh without a secret. The API reference lists `client_secret` as required for the refresh grant, while the iOS SDK documentation describes a public client refreshing without one. S2a tries it against the WorkOS test environment. If it is refused, B-B (a backend route that holds the secret and refreshes for the app) is built first.
- Whether a refresh token is replaced on use and the old one rejected at once.
- How long an access token lasts.
- How the system browser sheet behaves with a private session on iOS and Custom Tabs on Android, and whether signing out needs the browser.

### 5.2 Flow and states

1. The app opens the WorkOS sign-in page in the system browser sheet (`expo-web-browser` auth session) with a PKCE challenge and a `state`. It never sees the password.
2. It checks `state`, exchanges the code with the verifier, keeps the access token in memory and the refresh token in the secure store ("when unlocked, this device only").
3. Sign-out wipes the device first (secure store, cache, preferences, memory) without needing the network, then asks the backend to revoke the WorkOS session (`POST /v1/session/sign-out`; S2b). No browser opens. Every sign-in sends `max_age=0`, so WorkOS asks again even when the browser still holds a WorkOS session.

States: `loading`, then `signedOut`, `signedIn`, `restoredOffline` (refresh token present, no network at launch or a connection lost mid-session: read the cache, no writes), `sessionEnded` (refresh rejected; device cleared), `notInvited`. A 401 triggers one shared refresh and one retry; a second 401 or a rejected refresh ends the session; a network failure does not. A new refresh token is saved before the new access token is used.

### 5.3 Transport and privacy

- HTTPS only in release builds; plain HTTP only to named local hosts in development and e2e builds. `src/config.ts` stops with "This build is misconfigured" on bad values.
- CI searches the production bundle for secrets, mock tokens, local addresses, the fixture address and dev-only routes.
- No tokens, balances or profile fields in release logs. Sentry as approved (round 3, item 7): no replay, no personal data.
- Privacy mode hides amounts; the app switcher shows a covered screen; device lock (Face ID, fingerprint) is optional and never a way to sign in.

### 5.4 Backend tickets

- **B-A (small, not blocking S1 to S3):** a 30 second clock tolerance in the verifier, with tests either side. The client policy route is already built.
- **B-B (only if S2a shows it is needed):** a refresh route holding the secret.

---

## 6. Accessibility and the theme on native

- Target WCAG 2.2 AA, read for apps as in WCAG2ICT.
- `ThemeProvider` reads `@flump/tokens/native` light and dark sets, follows the system scheme by default, remembers a three-way choice (System, Light, Dark) and the header button cycles the three (S9). No flash of the wrong theme on launch: the stored choice is read before the first screen renders.
- Token contrast is already tested on the generated values. The S1b components draw only pairs the shared matrix already checks (each button label on its fill, text and status text on every surface, the muted label on the disabled fill); the mobile-only pairs (placeholder, tab icon states) arrive with the input and the tab bar that use them.
- Each slice's acceptance: 200% text and 320 points wide with nothing clipped; VoiceOver and TalkBack reach and name every control in order; Reduce Motion removes slides and shimmer; nothing needs dragging.
- Recalculated results are announced without moving focus; in a scenario the announcement starts with "Illustration:".
- The dev gallery renders every component in light, dark and 200% text from `X.states.ts`. It and the engine check screen are left out of production builds, proved by the bundle search.
- Full audits on real devices in S18.

---

## 7. Testing and CI

### 7.1 Layers

| Layer | Tool | Runs where | Paid minutes |
| --- | --- | --- | --- |
| Shared logic | Vitest in the packages (exists) | CI, Linux | None |
| Components, screens, session machine, check-in flow | Jest with `jest-expo` (needs Jest 30 from SDK 58, CONFIRMED docs.expo.dev) and React Native Testing Library | CI `mobile-checks`, Linux | None |
| Bundle | `expo export` for iOS and Android, then the bundle search | CI `mobile-checks`, Linux | None |
| Project health | `expo-doctor` | CI `mobile-checks` | Same-version duplicates; a minor or patch version behind the SDK warns, and fails only the weekly `expo-sdk-age.yml` once 14 days late (24 December 2026) |
| Engine on device | Dev-only engine check screen plus a Maestro flow | Android emulator in CI; iOS simulator by hand | None |
| End to end | Maestro CLI (free, open source) against the fixture server | Android emulator on a GitHub Linux runner, on PRs touching `apps/mobile` or the shared packages; iOS by hand on a Mac | None [U] |
| Accessibility | Per-screen assertions, token contrast matrix, manual pass per slice, audits in S18 | CI and by hand | None |

Maestro Cloud costs $250 per device per month and its official GitHub Action needs it (CONFIRMED, maestro.dev/pricing), so it is not used. Running Maestro on an Android emulator on a free GitHub runner is described only in a Maestro article, not the docs [U]: S2c proves it, three green runs in a row, or falls back to a manual Android pass recorded in each PR. Standard GitHub-hosted runners are free for public repositories [U, check docs.github.com billing before S2c].

The fixture server serves canned `/v1` responses built and checked with the contract schemas, and a WorkOS stand-in that issues test tokens, including expired and rejected ones. An `e2e` build profile points at it; the sign-in code has no test branch.

### 7.2 Builds without paid minutes

- **CI never runs EAS Build.** Every PR check above runs on GitHub's Linux runners. The e2e Android app is built in the job with Gradle (`expo prebuild` and a debug build) [U, S2c proves the time fits].
- **EAS free plan** (CONFIRMED, expo.dev/pricing and docs.expo.dev/billing/plans): 15 Android and 15 iOS builds a month at low priority, at most 1 macOS build at a time. Enough for internal test builds by hand or on a tag. The next plan is $19 a month with $45 of build credit and high priority.
- **Local builds:** `eas build --local` runs on macOS or Linux (iOS needs a Mac with Xcode, fastlane and CocoaPods), one platform at a time, with no caching and no secret environment variables (CONFIRMED, docs.expo.dev/build-reference/local-builds). The docs do not state that local builds use no credits [U].

---

## 8. Store and signing

- **Profiles.** `development`, `e2e`, `preview` (internal), `production` (store).
- **Distribution.** iOS through TestFlight and Android through Play internal testing first. A personal Play account created after 13 November 2023 must run a closed test with at least 12 testers opted in for 14 days in a row before production (CONFIRMED, Play Console help 14151465). An organisation account does not have this rule [U].
- **Apple.** Apps that let people create an account must let them delete it in the app (Guideline 5.1.1(v), CONFIRMED). The Developer Program costs US$99 a year; organisation enrolment needs a D-U-N-S number (CONFIRMED, developer.apple.com). A login needs a reviewer account with sample data. Money management apps are expected to come from the organisation that provides the service, which is why an organisation account is on record (round 3).
- **Google.** US$25 once. Every app completes the Financial features declaration, even with none; budgeting and net worth trackers are not named in its categories, so "no financial features" looks likely [U] (CONFIRMED that the form is required, Play Console help 13849271).
- **Signing.** EAS can hold the iOS certificates and the Android upload key. Who holds the keys is an owner step (OS6). The Play app signing key is held by Google after enrolment [U].
- **Identifier.** `io.flump.app` in both stores (owner, 24 December 2026, [decision](./decisions/2026-12-24-app-id.md)). It cannot change after a listing exists (OS2).
- **Versioning.** `apps/mobile` joins `release-please-config.json`. A release PR does not publish a build; a tag or a manual run does.
- **Gates before any store submission.** The privacy notice and terms are hosted (E19, 25 November); before submission the privacy notice, the cookies page and `docs/legal/data-map.md` gain the app: the sign-in tokens in the secure store, the encrypted 7-day cache, and what the stores and Expo collect [U: whether PECR treats the cache as strictly necessary]; in-app deletion working end to end; privacy labels and the Play data safety form matching what the app collects, and saying the data is stored on Flump's servers (O5); no bank or encryption claims beyond the O5 marketing list; the S18 audits passed.

---

## 9. Slices

Each slice is one PR. Sizes are rough agent-days. "Depends on" names slices, backend tickets (B-), owner steps (OS, section 11) and prerequisites (P).

### 9.1 The list

| Slice | What it delivers | Depends on | Size |
| --- | --- | --- | --- |
| **S1a** | Project skeleton, Metro and Bun proof, theme provider, shared packages proved on Hermes, CI `mobile-checks`, spike notes | Nothing | 3 |
| S1b | First six components, dev gallery, law script extensions, Biome rules (raw primitives, the data door), AGENTS.md native file set | S1a | 3 |
| D1 | Value map field for "server must read" (O5 seam 3), filled for the values S1 to S9 touch | Nothing | 1 |
| B-A | Backend: clock tolerance in the verifier | Nothing | 1 |
| P5 | `packages/copy` with the check-in words moved from web; web-only PR | Nothing | 1 |
| S2a | WorkOS spike answers (dev-only sign-in check) plus sign-in: PKCE, token store, session machine with refresh, sign-in, Not invited and session-ended screens, five Maestro flows; B-B raised if needed. Widened by the coordinator on 25 November 2026 | S1a, S2c, OS1 | 4 |
| S2b | What S2a left: update-required screen, `ErrorState` and `ConfirmDialog`, the iOS Keychain wipe after a reinstall, the hand checks on real phones (acceptance 8); `security-reviewer` on `src/auth` | S2a, S1b | 2 |
| S2c | Fixture server with WorkOS stand-in, four Maestro flows, CI `mobile-e2e-android` | S1a | 3 |
| **S3** | Monthly check-in | S2b, S2c, P5 | 6 |
| S4 | App shell: tab bar, More list, header menu and theme toggle, deep links (the update-required screen was built in S2b) | S3 | 4 |
| S5 | Home: net worth hero under the user's choices, key figures, check-in row when due, setup row | S4, P4 | 4 |
| S5b | Home's two-figure strip ("Left over each month", "What you owe" or "Pension pots") through a narrow engine entry (9.8b) | S5 | 2 |
| S6 | Accounts list, account detail with joint share line, net worth history | S5 | 6 |
| S7 | Offline reading: encrypted cache (AES-256-GCM sealed file; SQLCipher until the owner's change of decision on 27 November 2026), age labels, `restoredOffline`, backup exclusion (O5 seam 4) | S6 | 5 |
| S8 | Add, edit and delete an account, including kind, credit limit and joint marker | S6 | 4 |
| S9 | Settings: profile, net worth choices, theme, app lock, export, delete account, links to the four legal pages | S5 | 8 (hide amounts moved to S18, 27 November 2026) |
| S10 | Budget | S6 | 6 |
| S11 | Debt and mortgage | S8 | 8 |
| S12 | Pension and savings | S8 | 7 |
| S13 | Pay (take-home) and self assessment | S5 | 7 |
| S14 | Free calculators (the web's tools catalogue) | S4 | 5 |
| S15 | Onboarding | S8, S10 | 4 |
| S16 | Connect AI: token list, create, revoke | S9 | 3 |
| S17 | Signed-out calculators from the sign-in screen (9.10k; no sandbox or sample households, owner, 6 December 2026) | S5 | 3 |
| S18 | Hardening: VoiceOver and TalkBack audits, performance, `security-reviewer` on `src/auth` and `src/data`, offline edge cases; hide amounts on both platforms with the Android app switcher cover (`FLAG_SECURE`), moved from S9 on 27 November 2026 | S9 | 8 |
| S19 | Release: profiles, store assets, privacy labels, reviewer account, TestFlight and Play | S18, OS2 to OS8, OS12 to OS16 | 6 |
| S21 | Retirement (9.10f) | S12 | 5 (6.5 as specified) |
| S22 | Mortgage estimates (affordability) | S11 | 4 |
| S23 | Invoicing (9.10m): web's work log and invoicing page, and the web nav item it never had (owner, 8 December 2026) | S9 | 6.5 |

Totals: about 67 agent-days to the first store release (S1a to S9 with D1, B-A and P5, then S18 and S19) and about 125 for everything listed.

**Order to start.** S1a, D1, B-A and P5 can run at the same time now; they touch separate files. S2c can start once S1a merges, while S2a waits for OS1. S3 comes before the shell (S4) because it is the owner's first priority and needs only sign-in and a way to start it. Calendar time is longer by roughly a third for review, store waits and owner steps. E34 slice C7 (household on mobile) is planned with E34, after its C4 lands on web.

After S6 the page slices touch separate folders and can run two or three at a time.

### 9.2 Prerequisites outside `apps/mobile`

| Id | What | Needed by | State |
| --- | --- | --- | --- |
| P1 | WorkOS redirect address and test user | S2a | Owner step OS1 |
| P2 | Web check-in walk-through merged | S3 | **Done** (#709, #727) |
| P3 | Check-in rules in the engine | S3 | **Done** (`check-in.ts`) |
| P4 | Feature inventory rewritten from the web app as it is | S5 | Open |
| P5 | Shared flow copy in `packages/copy` | S3 onward | Open; the check-in move is its own web-only PR, startable now |

### 9.3 S1a. Project skeleton and CI (startable now)

**Goal.** An empty Flump app that builds, themes itself from the shared tokens, proves the shared packages run on Hermes, and is covered by CI. No sign-in, no data, no components beyond what the placeholder screen needs. It answers risks R1 and R2 first.

**Files**

- `apps/mobile/package.json` (`@flump/mobile`), `app.config.ts`, `eas.json` (`development` profile), `tsconfig.json`, `metro.config.js`, `babel.config.js` if the SDK still needs one, `jest.config.js`, `.gitignore` (`ios`, `android`, `.expo`).
- `app/_layout.tsx`, `app/index.tsx` (logo and the tagline), `app/(dev)/engine-check.tsx`.
- `src/config.ts` and test; `src/theme/ThemeProvider/`.
- `e2e/flows/engine-check.yaml`.
- `packages/typescript-config/expo.json`.
- `turbo.json` (mobile `lint`, `check-types`, `test`, `build` as `expo export`), `renovate.json` (one group for `expo`, `expo-*`, `react-native`, `react`, `react-dom` and types).
- `.github/workflows/ci-pipeline.yml`: `mobile-checks` (lint, types, Jest, export for both platforms, bundle search, `expo-doctor`). It runs on every PR, with a fast no-op pass when nothing under `apps/mobile` or the shared packages changed, so it can be required without blocking other PRs. It is added to `.github/required-checks.json` in the same PR; the owner adds it to the branch rules afterwards (OS9).
- `docs/audit/plans/E12-spike-notes.md`.

**Acceptance**

1. `rtk bun install` leaves web, backend and marketing green; the CI Docker job passes with the new workspace.
2. The app starts on an iOS simulator and an Android emulator in light and dark, following the system, with no flash of the wrong theme (iOS checked by hand on a Mac, recorded in the PR).
3. The engine check screen runs the engine's exported tax vectors on Hermes and shows "All vectors pass"; the Maestro flow asserts it on Android locally. The `@flump/format` fixture gives the expected strings on both platforms, or the difference is recorded and a fallback added.
4. A Jest test imports `@flump/finance-engine`, `@flump/format`, `@flump/api-contract`, `@flump/api-client` and `@flump/tokens/native`.
5. One React version in the repo; `scripts/check-dependency-versions.ts` and `expo-doctor` pass.
6. `src/config.ts` throws a named error for a missing address, a non-HTTPS address in a release build, and plain HTTP outside named local hosts.
7. The production export contains no dev route.
8. The spike notes record: SDK, React Native and React versions; the Bun linker and any Metro setting needed; the export condition Metro picked; the TypeScript compiler used; the Hermes formatting result; each [U] in 4.1 answered.

**Known risks.** Metro with Bun's workspace links; React patch mismatch with the SDK; TypeScript 7 with Expo's config. If React must differ, stop and ask the coordinator before any exception to AGENTS.md section 9.

### 9.4 S1b. Components and law checks

**Files.** `src/components/{Text,Pressable,Button,Screen,Card,FlumpLogo}/`, five files each; `app/(dev)/gallery.tsx`; `src/copy/`; `src/data/` (an empty door); `biome.json` (forbid raw React Native `Text`, `Pressable`, `TextInput` outside `src/components`; forbid `fetch` and `@flump/api-client` imports outside `src/data`); `scripts/check-design-tokens.ts`, `check-tabular-nums.ts`, `check-style-literals.ts`, `check-no-mock-auth.sh` extended to `apps/mobile`; a new check for tax threshold literals outside the engine; `AGENTS.md` section 1, the native file set (10.3).

**Acceptance**

1. The law checks fail on fixtures with a hex colour, an untabulated figure, a tax threshold literal, a mock token, and a `fetch` outside `src/data` under `apps/mobile`, and pass on the real tree.
2. `Pressable` enforces 48 by 48 and needs a label when it has no text child. Each component renders at 200% text without clipping, tested from its `X.states.ts`.
3. The gallery shows every component in light, dark and 200% text, and the production export does not contain it.
4. The PR states its seam cost (the data door rule).

**Built (S1b, 25 November 2026).** The tax threshold literal check is the existing one tax engine guard, which already scans `apps/mobile` for the four thresholds and the rate fields; S1b adds a mobile fixture test instead of a second check. `Button` takes its words as a `label` prop, so the mobile overrides only add rules and relax none (coordinator condition, 25 November 2026). Jest has no layout engine, so "200% text without clipping" is checked structurally (sizes and line heights double, no fixed height around text, nothing truncates unless asked, system text size never turned off); the look at 200% on a phone is a hand check. `Card` has the `none` and `resting` elevations; `interactive` and `floating` need native shadow tokens and come with the first screen that uses them.

### 9.5 S2a, S2b and S2c. Sign-in

**Goal.** A person signs in with their Flump account through WorkOS, stays signed in across launches, and can sign out leaving nothing behind. Nothing is mocked.

**S2a, the spike (needs OS1).** A throwaway script and screen answer the [U] items in 5.1 against the WorkOS test environment, including whether a native PKCE sign-in on web's client id gives a token the backend verifier accepts, and call one protected `/v1` route with it. Answers go in the spike notes and correct this plan in the same PR. No app code is kept. If refresh without a secret is refused, stop and raise B-B.

**S2b, auth.** Files: `src/auth/` (`sessionMachine`, `pkce`, `authorizeUrl`, `exchangeCode`, `tokenStore`, `tokenManager`, `classifyRefreshFailure`, `signOut`, `SessionProvider`, each tested); `src/data/apiClient.ts`; `screens/{SignIn,SessionEnded,NotInvited}/`; `components/{ErrorState,InlineAlert,ConfirmDialog}/`; routes `(auth)/sign-in.tsx`, `(app)/_layout.tsx` (the gate), `(app)/index.tsx` (a signed-in placeholder: "You are signed in" and "Sign out"). The `security-reviewer` agent reviews `src/auth` and `src/data` in this PR, as well as the usual review.

**S2c, the e2e harness (needs only S1a).** Files: `e2e/fixture-server/` and its tests (canned `/v1` built from the contract schemas, and a WorkOS stand-in issuing test tokens, including expired and rejected ones); the `e2e` profile in `eas.json`; CI `mobile-e2e-android` (path-filtered as `mobile-checks` is, added to `required-checks.json` once it has passed three runs in a row). CI never uses a real WorkOS user; the test user in OS1 is for the S2a spike and the hand checks only. The four flows (`signed-out-shows-sign-in`, `sign-in-happy-path`, `session-ended`, `sign-out-clears-device`) land with S2b against this harness.

**Acceptance (S2b, with S2c for the flows)**

1. The sign-in screen shows the logo, the tagline "Flump: finance without the fog", "Sign in", "Create account", and links to the privacy notice (`/privacy`) and terms (`/terms`) on the marketing site.
2. Sign-in opens the system browser sheet. A `state` mismatch is refused before any exchange. Cancelling returns to the screen with no error. A failed exchange shows a plain message with no WorkOS text.
3. After sign-in, `GET /v1/user-profile` succeeds against a real backend (recorded by hand in the PR) and against the fixture server (in CI).
4. The refresh token is in the secure store ("when unlocked, this device only") and nowhere else; the access token is never written to disk; neither appears in any log or error message.
5. Every transition in 5.2 has a test. A network failure during refresh never leads to `sessionEnded`. A rejected refresh clears the device once.
6. Ten requests that all get a 401 cause one refresh; each is retried once with the new token. A second 401 ends the session.
7. A person who is not on the beta list sees the `NotInvited` screen with a way to sign out, not an error.
8. Sign-out works with no network, empties the secure store, preferences and memory, and the next launch shows the sign-in screen. On a real iPhone and a real Android phone, signing in after signing out asks for the password again (by hand, recorded in the PR; needs OS17).
9. The three screens pass the per-slice accessibility checks in section 6.
10. The four Maestro flows pass three runs in a row in the Android CI job, or the fallback in 7.1 is recorded. The production bundle contains no fixture address.

**Built (S2c, 25 November 2026).** Built before S2a and S2b because S2a waits for OS1. `e2e/fixture-server/` is one Node server on port 8787 (built-ins only, no new dependency), listening on loopback only, with its signing key, ids and tokens made at runtime. The WorkOS stand-in takes PKCE with S256 only and a state, refuses an unregistered redirect, a client secret and a reused or expired code, and replaces each refresh token on use (the strict answer to a 5.1 [U]; S2a records what real WorkOS does). Scenarios: not invited, sign-in denied, refresh rejected or unavailable, short-lived tokens, a revoke, a minimum version. The canned `/v1` serves the client policy and the profile, each parsed with its contract schema, and 404 for anything else. Biome stops `app/` and `src/` importing `e2e/`; the bundle check fails on the fixture address or `__fixture`. CI `🤖 Mobile e2e (Android)` builds a debug APK with Gradle, starts the fixture server and Metro, boots an API 34 emulator and runs the flows in light and dark with screenshots: today only `engine-check.yaml`, which proves Hermes on Android (iOS stays by hand). No retries; read-only permissions; no secrets; Maestro analytics off; Maestro pinned with a committed SHA-256 and not tracked by Renovate. It joins `required-checks.json` after three green runs (OS9). The `e2e` profile in `eas.json` documents the same build. Still blocked: S2a needs OS1 done and the owner signing in once with the test user while the spike runs (agents never type a password into WorkOS); S2b needs S2a's answers. **Narrowed (26 November 2026, owner: "Yes, do all three").** The job took about 21 minutes on every app or shared-package change. Now: pull requests run light only; a pull request that changes only shared packages runs the smoke set (`engine-check`, `sign-in`); push to `main` and a nightly run (02:23 UTC) run every flow in light and dark; the debug APK is restored from the cache when `scripts/android-apk-cache-key.ts` gives the same key (the nightly run always builds). Measured on PR #953: smoke about 4.5 minutes, every flow in light about 9.5 minutes with the APK cached and about 21 minutes when it is built (12 flows since S2b). The job still reports on every pull request.

**Built (S2a, 25 November 2026).** The coordinator widened S2a from a throwaway spike to the sign-in half of S2b, built against the fixture server, with the spike kept as a development-only screen. `src/auth/`: `pkce` (RFC 7636 S256, checked against the RFC's example), `authorizeUrl` (authorize and logout addresses, and the redirect read state first), `sessionMachine` (the states in 5.2 as a pure reducer that ignores events that do not apply), `session` (sign-in, restore on launch, one shared refresh, sign-out), `tokenStore` (the refresh token only, in expo-secure-store as "when unlocked, this device only"), `claims`, `authDeps` (expo-crypto, expo-secure-store, expo-web-browser) and `SessionProvider`. `src/data/`: `workos` (the code exchange and the refresh, no client secret, failures only `rejected` or `unavailable`), `apiClient` (the app's `@flump/api-client`, whose 401 handling calls the session's refresh) and `account` (`GET /v1/user-profile`). Screens: the gate on `/`, `SignIn`, `Home` (the signed-in placeholder), `NotInvited` (web's wording), `SessionEnded`, `Offline`, `Misconfigured` and `Loading`; component `InlineAlert`. Config gains `EXPO_PUBLIC_WORKOS_CLIENT_ID`, the optional `EXPO_PUBLIC_WORKOS_API_URL` (the fixture server in e2e) and `EXPO_PUBLIC_MARKETING_URL` for the legal links; a bad value shows "This build is misconfigured". iOS opens the sheet as a private session, so sign-out opens the WorkOS logout page on Android only. Expo Go cannot take the `flump://` redirect (it handles only `exp://`), so the real sign-in needs a development build. The spike's questions are answered by the dev-only `sign-in-check` screen after the owner signs in; answers are in the spike notes. Why the plan changed: the e2e harness (S2c) was ready before OS1, so the sign-in could be built and proved against the fixture server first, and the spike then needs one real sign-in instead of a throwaway app. The 401 single-flight refresh and retry came with it, tested, because `@flump/api-client` already does the retry and only needed the session's refresh. Sign-out racing a refresh is closed by an epoch: a WorkOS answer that lands after the device is cleared is dropped unsaved. A read the secure store refuses (an iPhone still locked) keeps the session instead of deleting it. A WorkOS address override is refused in a release build. Android backup exclusion is proved from the prebuild output by `scripts/check-android-backup.ts` in the e2e job. Development build: route A (approved 25 November 2026) is the label-triggered workflow `mobile-device-apk.yml`, which builds an arm64 debug APK with `expo-dev-client` and no JavaScript, client id or fixture value in it (checked by `scripts/check-device-apk.sh`), kept 3 days with its SHA-256 in the job summary; ordinary builds leave the launcher out (`expo.autolinking.exclude`). Route B is Android Studio on the owner's computer. Left for S2b: the update-required screen, `ErrorState` and `ConfirmDialog`, wiping the iOS Keychain on the first launch after a reinstall (a Keychain item survives an uninstall), and the hand checks on real phones (acceptance 8, OS17). Seam cost 0: the code follows the existing data door rule.

**Built (S2b, 26 November 2026).** Started from the owner's real sign-in on both simulators (spike notes, "The owner's real sign-in (S2b)"). Sign-out: the Android logout page stuck on the marketing site because `flump://auth/callback` is not a WorkOS Sign-out URI, and expo-web-browser cannot close a Custom Tab, so the next sign-in showed the stale tab. A Fable decider chose to drop the browser from sign-out on both platforms: the app clears the device, then `POST /v1/session/sign-out` (new backend route, `session.signOut` in the contract) revokes the token's own `sid` with WorkOS, best effort, with one in-memory refresh if the access token has expired. Every authorize address sends `max_age=0`. Sign out asks first in a `ConfirmDialog` whose words say what it does on each platform (on Android, a Google account in the browser can still sign in with one tap). Refresh token reuse: WorkOS's documented 30 second grace period, judged acceptable for the beta by the decider; the dev Sign-in check now waits 65 seconds and tries again. Also: the update-required screen ("Update Flump to carry on", on launch and on return to the foreground, failing open; no store link until a listing exists in S19), `ErrorState` (used by the check-in's load failure) and `ConfirmDialog`, the iOS Keychain wipe on the first launch after a reinstall (`src/auth/reinstall.ts`), the first screen's title "Flump" (the iOS back button read "(app)/index"), `apps/mobile/.env.example`, and fixture scenarios and Maestro flows for sign-out, sign-in after sign-out and update required. The fixture's WorkOS stand-in now keeps the 30 second grace period as real WorkOS does. After the coordinator's device check: the sign-in account check reads only the status (version skew, Fable decider), a check-in read the app cannot parse says "did not understand Flump's answer" rather than "check your connection", and WorkOS accepting an old refresh token after 65 seconds is an open risk that blocks public launch (spike notes). Not in S2b: B-A (the clock tolerance) is its own backend slice; the hand checks of acceptance 8 are owner re-checks listed in the PR. Seam cost 0.

### 9.6 S3. Monthly check-in

**Goal.** Once a month a person confirms each balance in under two minutes, matching the web walk-through as built (#709, #727).

**The flow.** As on web: a row on the signed-in screen when the month is due; one card per account in web's order with name, type, last recorded balance and month, and a position ("Account 2 of 6"); **Update** or **No change**; "No change to the rest" ends the walk-through keeping the remaining balances (owner, 20 November); a mortgage or loan with a saved rate and payment, whose saved balance equals the latest recorded month, shows the engine's `calculateCheckInBalance` figure with a "Calculated" badge; accounts left out of net worth say so; the summary shows what changed and net worth against last month from a fresh `GET /v1/portfolio-snapshot`, in plain words.

**How it saves.** `PUT /v1/snapshots/:month` with the engine's payload builder, sent with `checkIn: true` (the engine's `checkInPayload` sets it), so the server stores the month as started and finishing marks it done. The row on the signed-in screen reads `latestStartedMonth` from `GET /v1/snapshots/check-ins` and says "Continue check-in" when `selectCheckInPartDone` is true, "Start monthly check-in" otherwise. Saving needs a connection; without one the action is disabled and says why.

**Files.** `src/data/{queryClient,queryKeys,useDelayedLoading}.ts`; `src/features/check-in/{useCheckInData,checkInFlow,useSaveCheckIn}.ts`; `screens/{CheckIn,CheckInDone}/`; components `CurrencyInput`, `FormField`, `Money`, `StatusBadge`, `Skeleton`, `HeroFigure`, `Toast`; route `(app)/check-in.tsx` and the check-in row on `(app)/index.tsx`; fixture routes for `GET /v1/accounts`, `GET /v1/account-details`, `GET /v1/user-profile`, `GET /v1/portfolio-snapshot`, `PUT /v1/snapshots/:month`; flows `check-in-walkthrough.yaml` and `check-in-backend-down.yaml`. Words come from `packages/copy` (P5).

**Acceptance**

1. With six accounts in the fixture, the walk-through shows six cards in web's order and ends with one `PUT` whose body passes the contract's snapshot request schema and is built by the engine's payload builder.
2. "No change" sends the last recorded balance; "Update" sends the typed one; "No change to the rest" keeps every remaining balance; a skipped card sends nothing. A blank input is never sent as 0.
3. A mortgage with a saved rate and payment, whose saved balance equals the latest recorded month, shows `calculateCheckInBalance`'s figure with the "Calculated" badge; the figure equals the engine's output for the same inputs (the function is observed, the app does no arithmetic). Overriding sends the typed figure. Otherwise no calculated figure is shown.
4. The app imports the steps, calculated figure, answers, payloads and summary from `packages/finance-engine/src/check-in.ts` and has no copy of them.
5. Loading: nothing for the first 200ms; a skeleton that appears stays at least 400ms; moving between cards never shows a skeleton; under Reduce Motion nothing shimmers or slides. Each is a timed test with a fake clock.
6. A failed load shows the error state with "Try again", never "no accounts". A successful empty list shows one sentence and one button to add an account, which links to the website until S8.
7. A failed save keeps every answer on screen and offers to try again. A double tap sends one request.
8. Amounts are whole pounds where read and accept pence where typed; every figure uses tabular numerals; a debt is shown without red.
9. Nothing in the flow mentions a missed month, a streak or a target.
10. The summary's change figure matches web for the renting and home-owning households in `apps/e2e/support/personas.ts`, checked by hand and recorded in the PR.
11. Accessibility: each card is one group with a spoken summary ("Current account, £1,204, recorded in October, account 2 of 6"); both actions are at least 48 by 48; the position change is announced; the flow works at 200% text, 320 points wide, with VoiceOver and with TalkBack.
12. Both Maestro flows pass three runs in a row in the Android CI job, or the fallback in 7.1 is recorded.
13. Every check-in save sends `checkIn: true`; with a started month and some accounts still to do, the row says "Continue check-in", taken from `selectCheckInPartDone`, never worked out in the app.
14. The PR adds its row to the parity log and states the result of the CROSS-PLATFORM section 7 checklist.

**Built (S3, 25 November 2026).** `packages/copy` (P5) is not on main, so the words are in one module, `src/copy/checkIn.ts`, copied from web's `snapshotCopy.ts` and `CheckInRow.tsx`. Data: `src/data/{queryClient,queryKeys,useDelayedLoading,checkIn,problems,ApiProvider}`, TanStack Query 5 (reads retried twice on `unavailable` and `server` only; the cache is cleared whenever nobody is signed in). Flow: `src/features/check-in/{useCheckInData,checkInFlow,useSaveCheckIn}.ts` follow web's `useCheckIn`: each answer is one `PUT /v1/snapshots/:month` built by `checkInPayload` (so `checkIn: true`, and `complete` on the last), one save at a time, a synchronous guard against a double tap. The app imports the engine from a new narrow entry, `@flump/finance-engine/check-in`: the package root reaches the tax vector catalogue through `tax-year-verification.ts`, and Metro keeps every export, so the bundle search failed on it. Three changes from the text above: (1) `GET /v1/portfolio-snapshot` does not exist; the summary's net worth and change come from the engine's `buildCheckInSummary` over the data read when the check-in opened, as on web. (2) The row shows when there are no accounts yet, so the empty state (one sentence, a link to the website) is reachable until S5's setup row. (3) Saving offline: the screen knows only the session's `restoredOffline` state (no network listener yet); then saving is off and says why, and a failed save keeps the answer with "Try again". The 403 `terms_not_accepted` answer (PR #939, merged during S3) is handled: the account check turns it into a `termsRequired` session state, and a check-in read that gets it mid-session shows the same `TermsRequired` screen, which sends the person to the website to agree, then Try again checks again. The app does not record the agreement itself (still open in the parity log); the fixture server has a `terms` scenario and the flow `terms-required.yaml`. Seam cost 0. Mobile logo: the logo body uses `primary.mark` lit by `primary.markLit`, teal in light, as web (owner, 25 November).

### 9.7 S4. Tabs and the More list

**Goal.** A signed-in person moves between Home, Accounts, Budget, Pay and More as on web's phone layout, and every destination says honestly what it is today.

**Decisions (10.3, small and reversible).**

- **Tab bar:** the JavaScript tab bar (expo-router `Tabs` with our own `TabBar` through the `tabBar` prop). Native tabs cannot be measured in Jest, and our `Text` never caps the font scale, so the bar must adapt to large text, which only our own bar can prove.
- **Menu button and More tab:** both stay, as the 14 November ruling and web as built (`Header.tsx`). The button sits on the right of the header and opens the More tab. Review at S18.
- **One source:** mirror, not move. `navConfig.ts` imports lucide-react and web's `AppPageKey`, and the drawer's footer rows are JSX, so a shared package means a new workspace and several changed web files. Mobile keeps plain data in `src/navigation/navItems.ts`. A Vitest test in `apps/web` pins it, because `mobile-checks` does not run on web-only PRs.
- **Icons:** the lucide shapes web uses, copied as SVG paths into one `Icon` component (ISC licence noted), no new dependency.
- **Switched-off pages:** the shared filter comes in S9. Until then More leaves out the rows that depend on a per-person switch and lead to a page that is off until switched on: Self Assessment (opt-in). The other switchable pages are on by default and still open on web when switched off, so they stay. The parity test names the exception, so a new conditional row cannot appear by accident (coordinator, 26 November 2026). S4 reads no profile field for this.
- **Kept:** tabs, More list, header with title and menu button, placeholders, `flump://` links to each tab, the More pages and the check-in. A link opened signed out shows sign-in and lands on its screen afterwards.
- **Deferred:** the header theme toggle goes to S9 with the stored three-way choice (`ThemeProvider` follows the system only today), approved by the coordinator on 26 November 2026. Universal and app links go to S19.

**The flow.** `SessionGate` moves from the first route into `(app)/_layout.tsx` and wraps the shell.

- `loading`, `signingOut`, `signedOut`, `signingIn`, `sessionEnded`, `notInvited` and `termsRequired` **replace** the shell, as now. Nobody can use a tab in those states. The update gate stays above everything.
- `restoredOffline` **sits within** it: the tab bar and More stay, and Home, the one tab that reads data, shows `Offline` with Try again; the placeholders need no data. S7 turns it into cached reading.
- A terms refusal met mid-session shows `TermsRequired` in the tab's body, as Home does now.

Home keeps the "You are signed in" heading, the check-in row with its empty state, and the dev links, until S5. Accounts, Budget and Pay show `ComingSoon`: the page name, one sentence ("Accounts is not in the app yet. You can use it on the Flump website."), and a link to the same web page. No figures.

More lists, in web's drawer order: Savings, Pension, Retirement, Cards and loans, Mortgage, Settings, Connect AI, Calculators, then Sign out (with the existing confirmation). Sign out also stays on the offline, terms and Not invited screens. Each page row opens `ComingSoon` for its page. The Home sign-out button goes.

**Files.**

- Routes: `app/_layout.tsx` (one `(app)` entry); new `app/(app)/_layout.tsx`, `(app)/(tabs)/{_layout,index,accounts,budget,pay,more}.tsx`, `(app)/page/[key].tsx`.
- Data and words: `src/navigation/navItems.ts` (plain data, no imports); `src/copy/navigation.ts`.
- Components, five files each: `TabBar`, `AppHeader`, `ListRow`, `Icon` (shapes in `src/navigation/iconShapes.ts`).
- Screens: `screens/{More,ComingSoon}/`; `SessionGate` (takes children, offers sign-out through context); `Home`.
- Config: `src/config.ts` gains an optional `webAppOrigin` from `EXPO_PUBLIC_WEB_APP_URL`, checked as the marketing address is. When it is unset the placeholder links to the marketing home page, so no existing build breaks. `eas.json`, the CI e2e env, README.
- Web, small: export `withoutBarPages` from `MobileNavDrawer.tsx`; lift the three footer routes into `DRAWER_FOOTER_ROUTES` in `navConfig.ts`; new `apps/web/app/components/navigation/mobileNavParity.test.tsx`.
- End to end: `e2e/flows/tabs.yaml`; `e2e/subflows/sign-out.yaml` (through More); the screenshot list in `e2e/run-android-flows.sh` and its test; gallery entries.
- Docs: 4.2 and 4.4 corrected; 10.3 filled in; parity log.

**Acceptance**

1. The parity test fails if mobile's tabs differ from `BOTTOM_BAR_TABS` plus More in key, order, label, route or icon, or if the More rows differ from `withoutBarPages(AUTH_NAV_ROUTES)`, less a named exception list (Self Assessment until S9), plus `DRAWER_FOOTER_ROUTES`. Labels equal `apps/web/public/locales/en/common.json`.
2. Every placeholder names its page, shows no figure, and its link opens `webAppOrigin` plus that row's web route (Connect AI: `CONNECT_AI_ROUTE`).
3. Home shows the check-in row, "Continue check-in" and the empty state exactly as in S3. Its tests pass unchanged apart from sign-out.
4. Session states: a Jest test per state proves which replace the shell and that `restoredOffline` keeps the tab bar, with Try again on Home. The existing terms, session-ended and sign-out flows still pass.
5. Each tab has role `tab` inside a `tablist`, announces selected, and is at least 48 by 48. The current tab and current More row are marked without colour alone.
6. At 320 points wide and 200% text no label is clipped, shortened or broken mid-word: at large text the icons go and, when the sum of estimated label widths exceeds the bar width, the bar keeps one horizontally scrollable row of content-sized cells with an edge fade cue and scrolls the active tab into view rather than wrapping to multiple rows. Proved in Jest at 320 points and 200% text, in light and dark; the fit is checked on a device.
7. The colour pairs the bar draws (label and icon, selected and not) are pairs the shared contrast matrix already checks, or join it (section 6).
8. `flump://accounts`, `flump://more` and `flump://page/pension` open their screens. Signed out they show sign-in, then the screen. An unknown key shows not found with one way back. No link performs a write.
9. `tabs.yaml` signs in, visits each tab, opens More and one More page, with a screenshot of each, in light and dark. The runner settles the app first, with no retries.
10. The gallery shows `TabBar`, `AppHeader`, `ListRow` and `Icon` in light, dark and 200% text. Dev screens stay out of the production bundle.
11. Lint, types, `check:laws` and the mobile and web tests pass, including the mobile law checks for the new directories.
12. The parity log marks the navigation rows done or part done and records the theme toggle and the filter deferred to S9. The PR states the CROSS-PLATFORM section 7 result.

**Built (S4, 26 November 2026).** As above, with these details. `SessionGate` wraps `app/(app)/_layout.tsx` and gives the tabs a shell context (`src/navigation/shell.ts`: offline, sign out, Try again, the two websites). The tab bar lays its tabs out from the sum of each label's estimated width (`tabLayout` in `TabBar.styles.ts`): five equal flex cells on one row at the normal size on 320 points, icons gone from 1.5 times, and when the sum exceeds the bar width (device check, 27 November 2026) one horizontally scrollable row of content-sized cells with an edge fade cue and the active tab scrolled into view rather than wrapping onto multiple rows; the real fit is a device check. The More list is a pushed page per row (`page/[key]`), so the tab bar hides there and Back returns to More. The web test also pins each icon's shapes to lucide-react's. `EXPO_PUBLIC_WEB_APP_URL` is optional (coordinator, 26 November 2026); without it placeholder links open the marketing site's home page; links open in the system browser, never an in-app sheet. The tabs are the `(app)` stack's initial route, so a page opened cold by a link has Back to them. `app/+native-intent.ts` ignores Android's copy of the sign-in redirect while the app is open, so a link opened signed out lands on its screen after sign-in. Expo Router's route tests (`src/navigation/routes.test.tsx`) needed `standard-navigation` added to Jest's transform list. After the coordinator's device check: any unknown link (`flump://nope`) lands on `app/(app)/+not-found.tsx`, inside the gate, with one way back to Home, instead of Expo Router's own page; the router plugin's `sitemap: false` removes the development-build route list. After the full device check (26 November 2026): the tab bar is one View per row of equal flex cells, because Android rounded five 20% cells up and wrapped the fifth at normal text; stacked pages draw the same header with Back; icons grow with the text size up to double; the header button says "Open More"; More's last group is headed "Settings and tools"; placeholders say "This page is not in the app yet" and, with no web app address, "Open the Flump website"; Pay uses lucide's banknote, not web's calculator, which Calculators keeps (the parity test's one icon exception; web follows when its phone screenshots are redone); the check-in reads only the profile fields it uses, so a person with no profile yet or with setup unfinished is sent to the website to set up instead of seeing a load error; and the theme reads the system setting again when the app returns to the front.

### 9.8 S5. Net worth on Home

**Goal.** Home answers "what is my net worth today" with the same figure, label and change as web's Home (`apps/web/app/routes/_index.tsx`, `HomeDashboard.tsx`), under the person's stored net worth choices.

**Seam check (26 November 2026).** No backend service works out net worth. There is no net worth route; web's Home loader builds the figure with the engine's `loadFinancialPicture` (`apps/web/app/services/backend-client.server.ts:548`), whose `buildFinancialPicture` calls `selectNetWorth` with `netWorthBasisFromProfile` (`packages/finance-engine/src/picture/build.ts:136`, `:233`); the backend's AI tools use the same loader (`apps/backend/src/modules/agent/financial-picture.service.ts:85`). The backend stores the two choices only (`user-profile.service.ts:333`). `netWorthImpactGbp` in `banking/providers/provider.interface.ts:44` is one imported account's sign, not a total. One hero figure was worked out outside the engine, on web: the change since the last recorded month (the loader picks the month at `routes/_index.tsx:183`, and `features/dashboard/netWorthDelta.ts` subtracts). It moves to the engine in this slice, with no change to any figure.

**What web has, and where each part lands.**

- **S5:** the hero (label, figure, the one change line, trend bars) and the line under it saying what the figure leaves out; the check-in row; every state below.
- **S6:** the Accounts section card, account rows, history. The hero's bars link nowhere until then.
- **S9:** the two net worth switches. S5 reads `netWorthCountsProperty` and `netWorthCountsStudentLoan` and shows their effect; "Change what counts" opens the website's settings (`/app/profile?tab=profile#net-worth`) until S9. "Choose what shows here" and the section order move to S10 with the section cards.
- **S10 and later:** the two-figure strip ("Left over each month", then "What you owe" or "Pension pots"), the other section cards and the notice at their foot. Left over and breathing room do not share the hero on web: left over is in the strip, breathing room on the Budget card. Both need the whole financial picture, which reaches the tax vector catalogue (`picture/build.ts` to `debt-payoff.ts` to `uk-tax.ts` to `tax-year-verification.ts`).
- **S15:** the setup checklist row. The no-profile state from S4 stays.

**The flow.** Home, top to bottom: the hero; the leaves-out line when it applies; the check-in row when due. The "You are signed in" heading goes (the hero is the heading). The dev links move to the foot of the More list, still behind `__DEV__`.

- **Hero label:** "Net worth", or "Net worth, including your home estimate" when a home estimate is counted (web's `homeCounted` rule).
- **Figure:** whole pounds; a minus is spoken as "minus".
- **Change:** today against the latest recorded month before this one, under the same choices: "£320 since October" with an arrow and a spoken direction, or "Same as October". None when no earlier month is recorded. A fall has no colour of its own.
- **Trend bars:** the last seven recorded months from `selectNetWorthTrend`, under the figure, latest solid, others outlined, a break as an empty slot; nothing below three recorded months or when every month is equal. Drawn with plain views from the engine's percentages.
- **Leaves-out line:** "Not counting your property, mortgage or student loan." with "Change what counts"; or "Your home's value is not counted until you add an estimate." with "Add an estimate" (website until S8). One line at most.

**States.**

- **Loading:** nothing for 200 ms, then a skeleton the size of the hero that stays at least 400 ms; the hero replaces it with no jump. A refetch never shows it.
- **No accounts:** the hero shows "Add an account to see your net worth." and "Add an account" (website until S8), never £0. The check-in row keeps its S3 empty state.
- **No profile or setup unfinished:** `NotSetUp`, as S4.
- **Out of step** (`bad-response`): the check-in's out-of-step words, with Try again; never "check your connection".
- **Offline** (`restoredOffline`): `Offline` with Try again, tab bar kept, as S4. **Unavailable** (`unavailable`, `server`, after two retries): `ErrorState` with Try again. **Terms:** `TermsRequired` in the tab body.
- **Refused figure:** net worth is never refused (`selectNetWorth` reads account rows only, no tax rates). Web's refusals on Home sit in the strip, the cards and the rates banner, none of which S5 draws, so S5 calls no tax-year function. They arrive with the figures they belong to (S10, S13).

**How it reads data.** No new endpoint. Web builds Home from `/user-profile`, `/accounts`, `/budget-entries`, `/tax-records` and `/snapshots/check-ins` through the engine's `loadFinancialPicture`, and its hero uses only accounts, their monthly rows and the two profile choices. Mobile reads the four queries S3 already has (`src/data/checkIn.ts`: accounts, account details, profile, check-ins), shared with the check-in row by query key, so Home makes no second request.

Figures, all from a new narrow entry `@flump/finance-engine/net-worth` (the root pulls in the vector catalogue):

- today: `selectNetWorth(new PortfolioSnapshot(accounts, details), netWorthBasisFromProfile(profile))`, as `buildFinancialPicture` does;
- series: `selectSavedNetWorthSeries(accounts, details, londonMonth, basis)`; bars: `selectNetWorthTrend(series)`;
- change: the new engine selector `selectNetWorthChange` in `packages/finance-engine/src/net-worth-change.ts` (since month and whole-pound change); web's loader and `netWorthDelta` keep only the words and call it;
- leaves-out words: `joinNetWorthLeftOut`.

**Older and newer backends.** Home's reads parse picks of the contract schemas that ignore unknown fields and allow the fields Home can live without to be absent (S3's `CheckInProfile` pattern). A missing net worth choice falls back inside `netWorthBasisFromProfile`, never in the app. Only a missing `id`, `type` or `balance` is out of step.

**Files.**

- Engine: `src/net-worth-change.ts` and test; `src/net-worth-entry.ts` with a reach test as `check-in-entry.test.ts`; `package.json` export; the value map gains the change as a shared figure (law 16).
- Web, small: `netWorthDelta.ts` and the loader in `routes/_index.tsx` call the new selector; a Vitest test pins mobile's Home strings to web's.
- Mobile data: `src/features/home/useHomeData.ts` (one state: loading, notSetUp, error with problem, ready); `src/copy/home.ts`; `SIGNED_IN_HEADING` removed.
- Mobile components, five files each: `HeroFigure` gains the change, an empty prompt with action, and a slot under the figure; new `NetWorthTrendBars`, `NetWorthBasisLine`. Tokens only.
- Screens: `screens/Home/`, `screens/More/` (dev links).
- Fixture server: new `data` values `owner` and `renter` built from `apps/e2e/support/personas.ts` with recorded months, and `malformed` (an account with no balance). Each body is parsed with its contract schema.
- End to end: `e2e/flows/home-with-data.yaml`, `home-empty.yaml`; flows that asserted "You are signed in" assert the `home` test id; the screenshot list and its test; gallery entries.
- Docs: parity log; this section's Built paragraph.

**Acceptance**

1. For the renting and home-owning households in `apps/e2e/support/personas.ts`, the hero's label, figure, change line and each trend bar's month and figure equal web's Home, checked by hand and recorded in the PR.
2. **Seam (O5 seam 1):** every hero figure (today, change, each bar, the leaves-out list) comes from an engine selector that web and mobile both call. No subtraction or sum of money in `apps/mobile/src` or in web's `netWorthDelta.ts`, and no backend service computes any of them. The PR states "Seam cost".
3. The `net-worth` entry reaches no `test-vectors` module and not `tax-year-verification.ts`; the bundle search still passes.
4. Stored choices: with property not counted, the figure, change and bars leave out the home and its mortgage and the line says so; the same for the student loan. Home has no control that changes a choice.
5. Loading: nothing before 200 ms; a skeleton shown stays 400 ms; the hero's frame equals the skeleton's. Timed tests with a fake clock; no shimmer under Reduce Motion.
6. A failed read never shows "Add an account" or £0. One Jest test per state: no accounts, not set up, out of step, unavailable, offline, terms. Out of step never mentions the connection.
7. Everything S4 put on Home still passes: check-in row, "Continue check-in", its empty state, not set up, offline with Try again, terms.
8. An older backend (fields missing) and a newer one (unknown fields) each still show the hero; `malformed` shows out of step.
9. Accessibility: the hero is one group, spoken as "Net worth, £52,100, up £320 since October"; the bars are hidden from the reader and the months are read from a list, as web. Tabular numerals, whole pounds. At 200% text and 320 points wide nothing is clipped and the bars sit under the figure.
10. A negative net worth and a fall use the hero's ordinary text colour: no red, warning icon or praise for a rise. The wording is the same up or down. The renter's hero is the same component with the plain label.
11. Colour pairs drawn are in the shared contrast matrix or join it, in both themes.
12. `home-with-data.yaml` and `home-empty.yaml` assert by test id, settle the app first, use no retries, take light and dark screenshots.
13. The React Navigation dev warning "configured linking in multiple places" has its cause recorded. If the root or a navigation container mounts twice, it is fixed; if it comes from the library alone, the PR says so with the evidence.
14. The gallery shows the hero (figure, change, empty, with bars), `NetWorthTrendBars` and `NetWorthBasisLine` in light, dark and 200% text.
15. Lint, types, `check:laws` and the engine, web and mobile tests pass.
16. The parity log marks the Home hero rows and records the strip, cards, rates banner and checklist as waiting. The PR states the CROSS-PLATFORM section 7 result.

**Decided by the coordinator (26 November 2026).** Moving the change into the engine is a shared money code move with no figure change: characterisation tests (`apps/web/app/features/dashboard/heroChange.characterisation.test.ts`) were run against the old web code first and pass unchanged against the selector; web's old code is deleted. No tax rates banner on Home until a rates-based figure is shown. "Change what counts" opens the website's settings until S9, saying so, with S4's fallback. The setup checklist waits for S15. The dev links move to the foot of More under `__DEV__`, kept out of production bundles; the sign-in check stays reachable by its deep link.

**The two-figure strip need not wait for S10.** "Left over each month" and "What you owe" come from `picture.budget` and `picture.debtSummary`, and the whole picture reaches the tax vector catalogue through the take-home figure that a linked budget row reads (`uk-take-home.ts` to `tax-year-verification.ts`) and through `debt-payoff.ts`. A narrow engine entry for those two figures, as S3 and S5 did for theirs, would bring the strip to Home earlier. Cost: about 2 agent-days. Most of it is cutting the vector check out of the take-home import path without changing a figure (characterisation tests first, as here); the rest is two more reads (`/budget-entries`, `/tax-records`), the stale-rates and unpublished-year refusals the strip carries on web, and their states.

**Built (S5, 26 November 2026).** As above, built to the recommendations in the open questions, with these details. `useHomeData` (`src/features/home`) wraps `useCheckInData`, so Home and the check-in row share one state and four requests; the hero is `selectNetWorth`, `selectSavedNetWorthSeries`, `selectNetWorthChange` and `selectNetWorthTrend` from `@flump/finance-engine/net-worth`, and `homeCounted` is web's rule over the engine's `homeEstimate` and `leftOut`. Older and newer backends: the accounts, account details and check-in reads now parse loose picks of the contract (unknown fields ignored, everything but `id`, `type` and `balance` on an account, and `accountId`, `year`, `month` and `value` on a row, allowed to be absent), so the check-in gains the same tolerance; `fakeApi` now turns a schema failure into `bad-response`, as the real client does. Words are in `src/copy/home.ts`, pinned to web's by `apps/web/app/features/dashboard/homeCopyParity.test.tsx` (labels, the empty prompt, the basis line, the change line through `netWorthDelta`, the bars' spoken list, the website routes and the three arrow icons). The website links say so: "Add an account on the website", "Change what counts on the website", "Add an estimate on the website", and "Open the Flump website" when the build has no web app address. The hero's loading state is `HeroFigure` with `loading`: one block each for the label, figure and change line, each one line of that text high, and one block the height of the trend bars, so the hero takes the same frame (a hero with no change line is one line shorter, and one under three recorded months has no bars, so it is that much shorter). The trend bars are one accessible element whose label is web's hidden list, with the drawing inside hidden. A failed read shows `ErrorState` above the check-in row, which keeps offering the check-in. The dev links sit at the foot of More; the sign-in check keeps its own route for deep links. Fixture server: `data` gains `owner`, `renter` (copied from `personas.ts`, which imports Playwright; `home-data.test.ts` pins every figure) and `malformed`. Flows that waited for "You are signed in" use `subflows/sign-in-to-home.yaml` (the `home` test id). Acceptance 1, by hand from `personas.ts`: the renter £11,700, up £465 since October; the home owner £231,400 under "Net worth, including your home estimate", up £2,575 since October; bars as `home-data.test.ts` pins. Acceptance 13: the root is not set up twice (one `expo-router/entry`, no `NavigationContainer` or linking config of ours). The warning comes from Expo Router 58's own copy of the linking hook (`expo-router/build/fork/useLinking.native.js`), which logs at once whenever a second linking handler mounts before the first has unmounted. React Navigation's own hook waits one second for that case, and names Android recreating the screen as the cause. Android recreates the screen on a density, font scale or smallest-width change, since Expo's default `configChanges` leaves those out, and the new root mounts before the old one's clean-up runs; a development build's first launch does the same once. Harmless: the check is off in production, and the old root's handler is removed when it unmounts. Not changed, so S4's large-text handling is untouched; a device check that a link opened after a font size change opens once is asked for in the PR. Left for the device run: 200% text and 320 points wide.

### 9.8b S5b. The two-figure strip on Home

Specified 27 November 2026 by a fable planner; the choices marked "Decided" were made by the lane under the coordinator's rules and are called out in the PR.

**Goal.** Under the hero, Home shows web's strip (`apps/web/app/features/dashboard/components/DashboardKpiStrip/DashboardKpiStrip.tsx`, wired at `HomeDashboard.tsx:434`) with the same figures, words and refusals.

**Seam check.** No backend service works out either figure: web builds both in `buildFinancialPicture` (`packages/finance-engine/src/picture/build.ts:133`, `:150`). Three rules sit in web, outside the engine, and move into it first with no figure change: `hasSpending` (`routes/_index.tsx:247-254`), `monthlySurplus: hasIncome ? surplus : null` (`:259`) and `incomeOnly` (`HomeDashboard.tsx:194-197`). Neither figure reads tax records (only `selectEstimatedTaxDue` does, `build.ts:145`), so mobile does not read `/tax-records`.

**What web shows.**

- **First cell.** With income and spending in the budget: "Left over each month", or "Short each month" when the surplus is below zero, with `budget.surplus` in whole pounds and the caption "From your budget" (or the take-home leaves-out notice in its place). With income and no spending: "Income in your budget" with `budget.income` and the link "Add your spending to see what is left over each month". No budget, no income row, or a linked line not set: unset.
- **Second cell.** "What you owe" with "Cards, loans and overdrafts" when consumer debt is above zero; otherwise "Pension pots" with "From your accounts" when the person has a pension account; otherwise none.
- **One prompt.** When half or more cells are unset, the strip is replaced by "Add your budget to see what is left over each month" with "Add your budget" (`packages/ui/src/patterns/KpiStrip/KpiStrip.tsx:89-100`). So an unset first cell always gives the prompt and hides "What you owe" too. Decided: mobile copies this, for parity.
- **Colour.** A shortfall keeps the ordinary text colour; only the label changes.
- **Employee and self-employed.** The same strip; employment matters only when an income row is linked to take-home (`picture/selectors/take-home.ts:157-169`).
- **Words.** Constants in `DashboardKpiStrip.tsx`; mobile's go in `src/copy/home.ts`, pinned by new cases in `homeCopyParity.test.tsx`.

**Refusals and states.**

- **Scottish rates not published** (`take-home.ts:143-144`): a linked take-home row reads not set and the budget is unknown. Web's strip shows the budget prompt and explains on the Budget card, which mobile does not have yet. Decided: mobile shows the refusal's notice in the first cell in place of the figure, never £0 and never "Add your budget", so the refusal is carried over rather than dropped. Recorded in the parity log as a difference until S10 brings the Budget card.
- **Student loan threshold not published** (`take-home.ts:152-153`): the figure stands and the notice replaces the caption, as web.
- **Unsupported year** (`take-home.ts:133`): the budget is unknown, shown as web shows it.
- **Stale or provisional rates:** no refusal; `resolveUkTaxYear` falls back to the latest supported year. Web says so with `TaxRatesStatusBanner`. Mobile shows the same sentence above the strip, from `getUkTaxYearContext`, whenever the budget counts a worked-out take-home line (S5's "no banner until a rates-based figure is shown").
- **Loading, out of step, offline, unavailable, terms, not set up:** Home's one state, as S5. A failed `/budget-entries` read is Home's error, never the budget prompt.

**The engine cut.** The vector check is a label on this path, not a gate: `computeUkTakeHome` writes `getTaxFeatureVerification`'s result to the breakdown's `verification` field (`uk-take-home.ts:434-438`), `calculateUkTax` never reads it (its one reader is `uk-what-if.ts:239`), and every refusal above comes from `uk-tax-year.ts` and `uk-tax-year-calendar.ts`, which import no vectors. So:

1. New `src/uk-take-home-core.ts` holds `uk-take-home.ts` less the `tax-year-verification.js` import, its cache and `featureVerification`; `computeUkTakeHomeCore` returns the breakdown without `verification`.
2. `uk-take-home.ts` re-exports the core's names; its `computeUkTakeHome` calls the core and adds `verification` exactly as now. Every existing import path (`index.ts`, `uk-what-if.ts`, `uk-tax-thresholds.ts`, `marginal-rate.ts`) is unchanged, so web and the backend keep the same check from the same vectors.
3. `uk-tax.ts` imports the core.
4. `selectConsumerDebtTotal(snapshot)` in `picture/selectors/portfolio-totals.ts` holds the rule at `debt-summary.ts:37-39`; `selectDebtSummary` calls it, so the entry carries no `debt-payoff.ts`.
5. `selectHomeStrip` in `src/home-strip.ts` returns the first cell (left over, short, income only, unset or refused, with figure, leaves-out and notice) and the second (owed, pension or none). Web's loader and `HomeDashboard` call it.
6. `src/home-strip-entry.ts`, exported as `@flump/finance-engine/home-strip`, with what mobile needs to build the budget from rows (`budgetEntryFromRow` and `profileFactsFromProfile` move out of `build.ts` if they live there, re-exported from it).

Signed by a fable decider on 27 November 2026 (`docs/testing/mutation-triage.md`, S5b): no figure change, and mobile loses nothing for the strip by leaving out the vector sign-off, since the strip's take-home never carried it on web. Condition for later slices: a mobile screen that shows what-if, marginal-rate, HICBC, pension-effect or tax card figures needs the sign-off status by another route, such as a generated per-year, per-feature table checked by a test.

Characterisation tests come first and pass against today's code: `home-strip.characterisation.test.ts` pins `picture.budget`, `picture.takeHome` and `debtSummary.totalDebt` from `buildFinancialPicture` (employee with a linked take-home row, self-employed, typed take-home, no budget, income only, short, no debts, overdraft only, pension and no debt, Scotland with no Scottish rates, Plan 1 in 2027/28, unsupported year, a date after the latest supported year); `uk-take-home.characterisation.test.ts` pins whole `computeUkTakeHome` breakdowns, `verification` included, and `calculateUkTax` results. The reach test `home-strip-entry.test.ts` keeps out `test-vectors`, `tax-year-verification.ts` and `debt-payoff.ts`, and asserts `uk-take-home.ts` still reaches the check.

**How it reads data.** One new read, `GET /budget-entries`, parsed with a loose pick of `BudgetEntryListResponse` (`packages/api-contract/src/domains/budget.ts:97`). The profile pick gains the optional fields `profileFactsFromProfile` reads. Accounts, details and profile are S3's queries; `useHomeData` gains `strip` on its ready state. No tax-year endpoint: the rates are in the engine.

**Files.** Engine: `uk-take-home-core.ts`, `home-strip.ts`, `home-strip-entry.ts`, their tests, the export, the value map. Web: `_index.tsx`, `HomeDashboard.tsx`, the parity test. Mobile: `src/data/budget.ts`, `useHomeData.ts`, `copy/home.ts`, components `KpiStrip` and `TaxRatesStatusBanner`, `screens/Home/`. Fixture server: `/budget-entries` for `owner` and `renter`, new `data` values `renter-linked`, `scottish-refused`, `no-budget`, `pension-only`. Flow `e2e/flows/home-strip.yaml`. Gallery: `KpiStrip` (two figures, short, income only, prompt, refused, pension) and `TaxRatesStatusBanner`.

**Acceptance**

1. Renter, by hand (`apps/e2e/support/personas.ts:152-165`, rows not linked): income £2,085; essentials 950 + 115 + 80 + 40 + 250 + 120 + 60 = £1,615; other spending 90 + 25 + 80 = £195; savings £150; left over 2,085 - 1,615 - 195 - 150 = £125, "From your budget"; what you owe £1,800 (the credit card; the student loan is left out, and the pension is not shown because there is debt). Both equal web's, recorded in the PR.
2. `renter-linked` shows the left over web shows, with the rates notice only when web's banner would show.
3. The characterisation tests pass before and after the split with no expected value edited.
4. The entry reaches no `test-vectors` module, `tax-year-verification.ts` or `debt-payoff.ts`; `uk-take-home.ts` still reaches the check; the bundle search passes.
5. Seam: no sum, subtraction or comparison of money in `apps/mobile/src`; web and mobile both call `selectHomeStrip`. The PR states "Seam cost".
6. One Jest test per case: left over, short, income only, no budget, no income row, pension with no debt, neither, refused, leaves-out caption, fallback year.
7. A refused figure shows its notice: never £0, never "Add your budget", never dropped.
8. "Short each month" uses the ordinary text colour, with no warning icon.
9. A failed or malformed `/budget-entries` shows Home's error or out of step; older and newer backends still show the strip.
10. Each cell is one spoken group; whole pounds, tabular numerals; at 200% text and 320 points wide the cells stack.
11. Copy parity test, contrast matrix, gallery in light, dark and 200% text.
12. `home-strip.yaml` asserts by test id, with no retries, in light and dark.
13. Lint, types, `check:laws` and the engine, web and mobile tests pass; the parity log is updated; the PR states the CROSS-PLATFORM section 7 result.

**Built (S5b, 27 November 2026).** As above, with these details. `src/data/budget.ts` reads `GET /budget-entries` under `queryKeys.budgetEntries()` with a loose pick of `BudgetEntryDto` (unknown fields ignored; `category`, `amount`, `frequency` and `isIncome` required, since the engine would read a missing one as another figure; the share and link columns allowed to be absent, which the contract reads as sole and unlinked). The check-in's profile pick is unchanged; the ten facts `profileFactsFromProfile` reads are parsed separately from the same cached answer (`parseStripProfile`), so a value only they hold (a region a newer backend adds) puts only the strip out of step, with Try again, and the hero and check-in row stay. `useHomeData` adds the budget read to Home's one state: loading until it answers, its failure Home's error (a bad body is out of step, terms not agreed the terms screen), never the budget prompt; not set up wins over a failed budget read, and one Try again reads again every read that failed; the check-in row keeps its S5 behaviour, and Home now makes five requests. `strip` on the ready state is `selectHomeStripFromRows` over the same rows, with the London date read once per screen, so the app does no sum or comparison of money. Components, named as the CROSS-PLATFORM matrix names them: `KpiStrip` (each cell one spoken group, "Left over each month, £125, From your budget"; the figure in Money's new `kpi` size, heading.md, tabular; a shortfall changes the label only; a refused cell shows its notice with no figure; the income-only link and the prompt's link are their own controls; each card's group carries its kind as a test id (`kpi-strip-owed`, `kpi-strip-pension` and so on); the two cards sit side by side at any phone width, 320 points included (STYLE-GUIDE section 12), and stack from 150% text, a recorded difference from web; the engine's `collapsed` gives the one prompt) and `TaxRatesStatusBanner` (web's `TaxRatesStatusBanner` sentence, info colours when provisional and warning colours otherwise, not dismissible). Home draws the rates sentence above the hero, where web's dashboard puts its banner, and the strip under the hero and basis line and above the check-in row; their blocks share the hero's `useDelayedLoading` timer, two cells of label, figure and caption lines at the current text size. The links say "Add your budget on the website" and "Add your spending on the website to see what is left over each month" (web's sentence around the words), or "Open the Flump website" with no web app address. No new colour pair: the cells are cards with the ordinary text colours, and the notice's status text on status fill pairs are in the matrix. Words in `src/copy/home.ts` (`STRIP`, `ratesNoticeSentence`), pinned by new cases in `homeCopyParity.test.tsx`. Fixture server: `/budget-entries` (none for the canned data, 503 when unavailable), the persona budgets and profile answers copied from `personas.ts` and pinned to it, and `data` gains `renter-linked`, `scottish-refused`, `no-budget` and `pension-only`. Acceptance 1, by hand: the renter £125 left over and £1,800 owed; the home owner £135 (3,450 - 2,675 - 340 - 300) and £9,600 (car loan and card); `renter-linked` £127 in 2026/27 (take-home 25,044.25 a year, 2,087 a month) and the same with the provisional notice in 2027/28; `pension-only` £125 and £9,000. The refusal and the rates notice follow the device's date, so `home-strip.yaml` covers the renter, `pension-only` and `no-budget`, and Jest covers the refusal, the leaves-out caption and both notices with a fixed clock. Left for the device run: 200% text and 320 points wide, and the flow itself.

### 9.9 S6. Accounts, account detail and net worth history

**Goal.** The Accounts tab answers "what do I own and owe, account by account", an account's page answers "what is this balance and how has it moved", and history answers "how has my net worth changed", each with the figures web shows (`apps/web/app/routes/app.accounts._index.tsx`, `app.accounts.$account.tsx`, `app.accounts.history.tsx`). Read only: adding, editing and back-fill stay on the website until S8.

**Seam check (26 November 2026).** The three loaders ask the backend for rows only; no backend figure is shown. Figure by figure:

- **List, from the engine:** net worth, "Total you own" and "Total you owe" are `picture.netWorth`, which is `selectNetWorth` (`picture/selectors/portfolio-totals.ts`). The percentage in "Joint, 50%" is `resolveAccountSharePercent`; the words are web's (`AccountsGroupList.tsx`). Which group is left out reads the engine's `leftOut`.
- **List, outside the engine:** each row's balance was `summariseAccountBalance` (`apps/web/app/features/accounts/accountRows.ts`): the saved balance, else the latest recorded month, at the person's share, a debt as the amount owed. An overdrawn account was moved to "What you owe" and made positive in the component.
- **Detail, outside the engine:** the hero was the row balance, except that with a future-month row it took the latest month's whole value with no share applied (`AccountDetailContainer.tsx`). The balance chart's points were `accountChartRows` (`AccountDetails.tsx`), whole values, never at the share. Its summary subtracted in web. The goal's progress line subtracts in web too (`AccountGoalSection.tsx`); the recorded return is the engine's `estimateRecordedReturn` over rows web filters.
- **History, from the engine:** every series point is `selectSavedNetWorthSeries`, the hero's change is `selectRecordedMonthComparison`, each account's change is `selectAccountDeltas`, the next check-in date is the engine's.
- **History, outside the engine:** the chart summary "Up £15,450 since May 2026" subtracted and rounded in web (`changeSinceSentence`, `snapshotModel.ts`); "Effect on net worth" flipped the sign for a debt in web.

**Decided by the coordinator (26 November 2026).** The row balance, groups and overdrawn rule, the account's balance series and the change since the first month move into a new engine module `packages/finance-engine/src/account-balance.ts` (`selectAccountBalance`, `selectAccountGroups`, `selectAccountBalanceSeries`, `selectSeriesChange`) behind a narrow entry `@flump/finance-engine/accounts`. As S5: characterisation tests of today's web results, run against the old code and committed first, pass unchanged after the move; web's copies are deleted; Stryker on the new file with survivors triaged. The future-month joint hero is a figure change: proved by a test on the old code, pinned at today's value in the move, fixed in its own commit that changes that one expectation, signed by a `fable-decider` subagent against E34 C1's share rule. Goal progress and the recorded return stay on web for now (parity log, waiting). A future-month row is refused by every writer today (`snapshot-rules.ts`, the imports, the snapshots migration's clean-up), so it is not a normal state; validation is not changed here.

**Joint figures on the account page (`fable-decider`, 26 November 2026).** The rule is owner decision 9, option A (`DECISIONS.md`, 19 November): totals and headline figures show the person's share; an account's own page shows the whole with the share beside it. The future-month hero at the whole value is a fault, fixed to the share (joint 50%, £1,000 whole: £1,000 before, £500 after; a joint 40% mortgage of £200,000: £200,000 owed before, £80,000 after). The balance chart at the whole value is deliberate, but nothing said so, which is a fault of wording. For a joint account only, web and mobile both show the hero subline "Your 50% share. The whole balance is £1,000." ("The whole amount owed is" for a debt) and the chart description "The whole balance each month, as recorded. Your share is 50% of it." ("The whole amount owed each month"). Net worth history, Home, the check-in and the backend AI tools already use the share; the export carries stored rows with their ownership and share, by design. Follow-up, not in S6: the hero shows the share first where decision 9 says whole first; it stays, because the list, goal progress and net worth tie to it.

**What web has, and where each part lands.**

- **S6:** the list (net worth, the leaves-out line, groups with totals, the joint line, the not-counted group, the student loan footnote); the account page (hero, date line, not counted, balance history with its chart and month list); history (the change hero, the chart from three recorded months, its month list, changes by account, the next check-in date); every state below; Home's trend bars link to history.
- **S8:** add, edit and delete an account, the quick balance update with its "This is the whole balance" hint, the goal section, "Add earlier months". Until then each is one link that says "on the website".
- **S9:** the net worth switches ("Change what counts on the website", as S5).
- **S11, S12:** "See your mortgage", "See your debts", "See your ISA allowance" and the recorded return. Left out until their pages exist.
- **Not on mobile in S6:** sorting and filtering the month lists; recorded as waiting.

**The flow.**

- **Accounts tab** (`flump://accounts`): the hero "Total of the accounts listed" with the leaves-out line and "See how it has changed" (opens history); "Start monthly check-in" (opens S3's check-in); then "What you own", "What you owe" and "Not counted in net worth", in web's type order, each row a name, a type line and one balance. A total shows only for a group of two or more. A joint row reads "Mortgage · Joint, 50%" and shows the balance at the person's share, exactly as web. A debt is the amount owed, with no red. Under the groups: "Add an account on the website".
- **Account page** (`flump://accounts/<id>`): the header carries the name; the hero is "Current balance" or "Amount owed" with "As of October", "Calculated for November" or nothing, then "Not counted in your net worth." when that applies; "Balance history" with the chart, its one-sentence summary and the month list; "Edit this account on the website". An id that is not in the list shows "We cannot find that account." with "Back to accounts".
- **History** (`flump://accounts/history`): "Net worth change" with its months and, while this month's check-in is not done, the check-in prompt; "Net worth over time" with the line chart and summary, or below three recorded months web's sentence; the month list; changes by account; "Add earlier months on the website". No field edits a month.
- **Home:** touching the trend bars opens history, and a text link under them, "See how it has changed", is what a screen reader meets. Web's Home has no such link; the parity log records it.

**States.**

- **Loading:** S5's rule on all three screens: nothing for 200 ms, then a skeleton for at least 400 ms, replaced with no jump. A refetch and a move between the three screens never show it.
- **Empty:** the list shows "No accounts yet" with web's sentence and "Add an account on the website", never £0 and no empty groups. History with no recorded month shows web's empty words with "Start monthly check-in". An account with no months shows "No balance history yet".
- **Error:** `unavailable` or `server` after two retries shows `ErrorState` with "Try again". Never an empty list, "No accounts yet" or £0.
- **Out of step** (`bad-response`): the check-in's out-of-step words with "Try again"; never the connection.
- **Offline** (`restoredOffline`): `Offline` with "Try again", tab bar kept, as S4. **Terms:** `TermsRequired` in the body. **Not set up:** `NotSetUp`.
- **Unknown account type:** the row keeps its name and balance (section 4.9).

**How it reads data.** No new endpoint and no new request. All three screens read the four queries of `apps/mobile/src/data/checkIn.ts` through `useCheckInData`, shared with Home by query key; the account page finds its account and months in the cached lists, where web makes its own request for one account. Figures come from `@flump/finance-engine/accounts`, with a reach test as `net-worth-entry.test.ts`:

- totals and leaves-out: `selectNetWorth`, `netWorthBasisFromProfile`, `netWorthChoicesAvailable`;
- rows and groups: `selectAccountGroups` over `selectAccountBalance`;
- an account's months: `selectAccountBalanceSeries`;
- history: `selectSavedNetWorthSeries`, `selectRecordedMonthComparison`, `selectAccountDeltas`, `selectSeriesChange`;
- each chart's point heights as fractions from the engine, as `selectNetWorthTrend` gives bars, so the app draws with no arithmetic on money.

**Older and newer backends.** As S5: the loose picks in `src/data/checkIn.ts`. `name`, `accountSubtype`, `ownership`, `sharePercent` and a row's `source` may be absent; a missing share falls back inside the engine, never in the app. Only a missing `id`, `type` or `balance`, or a row without its account, month or value, is out of step.

**Files.**

- Engine: `src/account-balance.ts`, `src/accounts-entry.ts` with its reach test, the `package.json` export, hand-worked tests (law 14), Stryker (law 17), value map entries (law 16).
- Web: characterisation tests in `apps/web/app/features/accounts/`, written first; then web calls the selectors. A copy parity test pins every mobile string to web's (most are constants in components, not `locales/en/common.json`).
- Mobile routes: `app/(app)/(tabs)/accounts.tsx` (the list replaces `ComingSoon`), new `app/(app)/accounts/[id].tsx` and `app/(app)/accounts/history.tsx`, `src/navigation/routes.test.tsx`. `navItems.ts` is untouched, so the navigation parity test is unaffected.
- Mobile data and words: `src/features/accounts/`; `src/copy/accounts.ts`.
- Mobile components, five files each, tokens only: new ones for a group, an empty state and the line chart (`react-native-svg`); `ListRow` and `HeroFigure` gain what the rows and heroes need.
- Screens: `screens/{Accounts,AccountDetail,NetWorthHistory}/`; `screens/Home/` (the bars link).
- Fixture server: `data` gains `joint` (a joint mortgage at 50% and an overdrawn current account) and `twoMonths`; a test pins every figure.
- End to end: `e2e/flows/accounts-list.yaml`, `account-detail.yaml`, `net-worth-history.yaml`; the screenshot list and its test; gallery entries.
- Docs: parity log rows; this section's Built paragraph.

**Acceptance**

1. For the two households in `apps/e2e/support/personas.ts` the list equals web. By hand: home owner, own 3,400 + 7,600 + 10,000 + 310,000 + 96,000 = £427,000, owe 186,000 + 8,400 + 1,200 = £195,600, net worth £231,400; renter, own £13,500, owe £1,800, net worth £11,700, with the £38,500 student loan under "Not counted in net worth".
2. History for the same households: "Net worth change" +£2,575 (home owner) and +£465 (renter) between the last two recorded months, and the summary since the first recorded month. Recorded in the PR.
3. **Seam (O5 seam 1):** every figure on the three screens comes from an engine selector that web also calls. No sum, subtraction, sign flip or share of money in `apps/mobile/src`. The characterisation tests pass unchanged apart from the one ruled fix. The PR states "Seam cost".
4. The `accounts` entry reaches no `test-vectors` module and not `tax-year-verification.ts`; the bundle search still passes.
5. One balance per account: a row and its account page's hero agree for every fixture account.
6. With `joint`, the mortgage row reads "Joint, 50%" with half the balance, the totals count half, and the wording equals web's.
7. An overdrawn current account sits under "What you owe" as a positive amount.
8. No chart below three recorded months on history (`twoMonths` shows the sentence).
9. Nothing on the three screens writes. Every add, edit and back-fill action is a link whose text ends "on the website", or "Open the Flump website" when no web app address is set.
10. Loading: nothing before 200 ms; a skeleton shown stays 400 ms; timed tests with a fake clock.
11. One Jest test per state per screen: empty, unavailable, out of step, offline, terms, not set up, unknown id. A failed read never shows "No accounts yet", an empty list or £0; out of step never mentions the connection.
12. An older backend (fields missing) and a newer one (unknown fields) still show all three screens; `malformed` shows out of step.
13. `flump://accounts/<id>` and `flump://accounts/history` open their screens with Back; signed out they show sign-in, then the screen; an unknown id shows not found with "Back to accounts".
14. Home's bars open history; the text link has role link; S5's Home tests pass otherwise unchanged.
15. Accessibility: each row is one element; each chart is hidden from the reader, which hears the summary and the month list, as web; every target is at least 48 by 48; at 200% text and 320 points wide nothing is clipped. Tabular numerals.
16. No shaming: a fall, a debt and a negative net worth use ordinary text colour; the same words up or down; the renter's screens are the same components.
17. Colour pairs drawn are in the shared contrast matrix or join it, in both themes.
18. The three flows assert by test id, settle the app first, use no retries and take light and dark screenshots.
19. The gallery shows the new and changed components in light, dark and 200% text.
20. Lint, types, `check:laws` and the engine, web and mobile tests pass. The parity log marks the accounts and history rows and records what waits. The PR states the CROSS-PLATFORM section 7 result.

**Small decisions (lane, 26 November 2026).** No goal on mobile in S6 (S8 with editing). Recorded return waits for S12. No chart library: straight segments from the engine's fractions. The account chart draws from two points, as web; three is the rule for net worth history. Month lists in web's order with no sort or filter. A new entry rather than widening `net-worth`, so each entry stays as small as its screen.

**Built (S6, 27 November 2026).** As above, with these details. Engine: `account-balance.ts` (`selectAccountBalance` with the hero and its whole, `selectAccountBalanceSeries`, `selectSeriesChange`, `selectAccountChangeEffect`, `selectAccountGroups`), `chart-fractions.ts` (`selectChartFractions`: each point's height as a fraction, so the app draws with no arithmetic on money), and `accounts-entry.ts`, which also carries the history selectors mobile reads; web's characterisation tests (`apps/web/app/features/accounts/*.characterisation.test.tsx`) passed unchanged across the move, apart from the one ruled fix in its own commit. Mobile: the three screens read `src/features/accounts/useAccountsData.ts` over the check-in's four queries (the profile pick gains `homeValue`, optional), with `accountsModel.ts` shaping engine results into rows and words; new components `AccountRow`, `AccountGroup`, `FigureList` (the month lists), `MonthLineChart` (`react-native-svg`; after the device check, one image named by web's title and summary, with its end label), `Disclosure` (changes by account) and `EmptyState`. Words in `src/copy/accounts.ts`, pinned to web's by `apps/web/app/features/accounts/accountsCopyParity.test.tsx`. Website links: "Add an account on the website", "Edit this account on the website", "Add earlier months on the website", or "Open the Flump website" without a web app address. `EXPO_PUBLIC_WEB_APP_URL` is now required in a release build and optional in development (coordinator, 27 November 2026), changing S4's decision that it is optional, so no release build sends its website links to the marketing home page. Fixture data `joint` and `twoMonths`; flows `accounts-list.yaml`, `account-detail.yaml`, `net-worth-history.yaml`. Folded in from the coordinator's S5 device check: the loaded hero was read out as busy on Android because the loading and loaded views shared one native view (now keyed apart, busy false); pull to refresh through one `onRefresh` on `Screen`, on Home and the three screens, keeping the figures during and after a failed refresh; Home's first test paid the cold module load on a slow runner, now taken by a warm render in `beforeAll`, as CheckIn, with no test's timeout raised. Acceptance 1 and 2 by hand from `personas.ts`: home owner own £427,000, owe £195,600, total £231,400, history +£2,575 from September to October and "Up £15,450 since May 2026"; renter own £13,500, owe £1,800, total £11,700 with the £38,500 student loan not counted, history +£465 and up £2,790 since May. Left for the device run: 200% text at 320 points, the Maestro flows, TalkBack and VoiceOver.

### 9.9b S8. Add, edit and delete an account

Specified by the S8 lane on 27 November 2026 from web as it is on `main` at `0b291c6e` (`AddEditAccountsDialog.tsx`, `accountFieldSet.ts`, `accountFormBody.ts`, `QuickBalanceUpdate.tsx`, the two accounts route actions) and the parity log rows of 14, 17, 19, 21 and 22 November.

**Goal.** From the Accounts tab and an account's page, a person adds an account, changes its details or balance, and deletes it, with the same fields, rules and words as web, and the list, the account page, Home's hero and the two-figure strip show the change at once.

**In S8.**

- **Add** (`flump://accounts/new`): "Add an account" under the groups and in the empty state, and "Add an estimate" on the leaves-out line, which opens the form as web does with the type Property, the kind Home and the name "Home (your estimate)".
- **Edit** (`flump://accounts/<id>/edit`): "Edit" on the account page. Delete sits inside edit, as web (parity log, 17 November): the platform's `ConfirmDialog` with "Delete {name}?", "Its balance history will be deleted too. This cannot be undone.", Cancel and "Delete {name}". After a delete the app returns to the Accounts tab.
- **The quick balance update** on the account page: web's "Update balance" or "Update amount owed", one field ("New balance" or "Amount owed now") with the joint "whole balance" hint, Save and Cancel; a debt below £0 is refused with web's words.
- **The fields, by type,** from one shared field set: name, account type (web's eleven, in web's order), kind, repayment plan (Student Loan, required: "Choose a repayment plan"), balance or amount owed, interest rate and monthly amount with the type's label, ownership and share where the engine allows a joint account and either Partner mode is on or the account is already joint, the joint debt notice, the whole-balance hint, the note when a type change turns a debt into something owned, the note when a joint account becomes an ISA or pension, the mortgage fields (how it is repaid, years and months left, fixed rate end, which property it is on, or what the home is worth when there is no property to link, which adds both through `POST /accounts/mortgage-with-property`), and the credit limit and 0% end date for a card or overdraft.
- **What is sent:** an add sends the fields its type shows; an edit sends only what changed, so a rename leaves the check-in due (parity log, 19 November); a debt is typed as a positive amount owed and sent by the shared sign rule; each opening of the add form has one idempotency key, so a retry after a timeout never adds twice; an edit sends `If-Match` with the version read, and a 412 reads the accounts again and shows web's conflict words, keeping what was typed.

**Waiting, each still a link "on the website":** the goal section and its progress (moving goal progress into the engine first, about 1 agent-day, with the joint follow-up from S6), the Partner mode switch (Settings on the website, as S9), the home equity line under "What your home is worth" (web only for now), and adding a property for a mortgage from its page (S11).

**Shared logic (S5 method).** The field set, the subtype options, the form state and its values, the changed-fields rule, the sign rule, the share rule and the body builder move from `apps/web/app/features/accounts/` and the dialog into `packages/finance-engine/src/account-form.ts` behind a narrow entry `@flump/finance-engine/account-form`, with a reach test. Web's existing tests of these (`accountFieldSet.test.ts`, `accountFormBody.test.ts`, the dialog's payload tests) and a new characterisation test of the dialog's save body, committed first, pass unchanged after the move; web's copies are deleted; Stryker on the new file with survivors triaged. No figure changes. Request bodies are parsed with the contract's `CreateAccountRequest`, `UpdateAccountRequest` and `CreateMortgageWithPropertyRequest` before they are sent; answers with `CreateAccountResponse`, `UpdateAccountResponse`, `CreateMortgageWithPropertyResponse` and `DeleteAccountResponse`, read loosely as S6 does.

**Controls with no new native module.** A choice from a list (type, kind, plan, how it is repaid, which property, ownership) is a `SelectField`: a row with its label and the chosen value that opens a sheet holding an `OptionList`. A date is a `DateField`: day, month and year boxes on the number pad, the GOV.UK pattern, sent as `YYYY-MM-DD`, with "Clear" for an optional date. Percentages and whole numbers use `PercentInput` and `WholeNumberInput`, with web's bounds (rate 0 to 100, share 1 to 99, years 0 to 50, months 0 to 11).

**States and errors.** Saving shows busy on the button and keeps the form; a failure shows web's action words (`route-error.server.ts`) in an `InlineAlert` and keeps what was typed; a field the contract or web's bounds refuse says so under the field in plain words and nothing is sent. Offline (`restoredOffline`), the forms are not offered. A saved change invalidates the accounts and account-details queries, so the list, the account page, Home's hero and the strip read again.

**Acceptance.**

1. For each of the eleven types the form shows exactly web's fields with web's labels; a test walks every type against the shared field set.
2. An edit that changes only the name sends only the name; a balance typed as "1200" against a saved 1200.00 is not sent.
3. A debt's amount owed of £500 is sent as -500; £0 as 0. A joint account's share is sent with its ownership; a sole one sends no share.
4. The add form's retry after a timeout reuses the idempotency key; an edit carries `If-Match`; a 412 shows the conflict words and keeps the typed values.
5. A student loan without a plan is refused with "Choose a repayment plan" and nothing is sent.
6. Delete asks first with the consequence, and a cancelled delete sends nothing.
7. After add, edit, quick update and delete the list, the account page and Home show the new figures with no pull to refresh.
8. Every control is one element for a screen reader with its label, value and error; the form scrolls clear of the keyboard on a 320 point phone at 200% text; both themes; targets at least 48 by 48.
9. Web's tests pass unchanged across the move; the copy parity test pins every new mobile string to web's.
10. Maestro: `account-add.yaml`, `account-edit.yaml` and `account-delete.yaml` against the fixture server, light and dark screenshots.

**Built (S8, 27 November 2026).** As above, with these details. Engine: `account-form.ts` behind `@flump/finance-engine/account-form` (the field set, the subtype and plan options, `accountFormFromSaved`, `newAccountForm`, `accountFormValues`, `changedFields`, `accountBalanceShown` and `accountBalanceStored`, `resolveSharePercent`, `mortgageLinkChoices`, `accountFormToSend`, `accountFormNeedsPlan`, `accountFieldsFromValues`, `accountRequestFrom` and `propertyPrefillFor`), with a reach test; web's dialog and both accounts actions call it. Characterisation tests of the dialog's save body and the action's create, pair and update bodies were committed first and passed unchanged after the move; Stryker on `account-form.ts` 95.8%, the 26 equivalent survivors in `docs/testing/mutation-triage.md`. No figure changed. Mobile: `src/data/accountWrites.ts` (the four writes, each body parsed by the contract first, answers read loosely, a 412 read as a conflict that reads the accounts again), `src/features/accounts/accountFormModel.ts` and `useAccountForm.ts`, the `AccountForm` screen at `accounts/new` and `accounts/[id]/edit`, and `QuickBalanceUpdate` on the account page. New controls with no native module: `SelectField`, `DateField`, `PercentInput`, `WholeNumberInput` (CROSS-PLATFORM exception, 27 November 2026). `CurrencyInput` gains `allowNegative` (an overdrawn current account, as web's balance field takes) and passes the typed text with its value; `Screen` gains `keyboardAware`. Partner mode is read loosely from the profile, so S9's profile pick is unchanged. The mortgage-not-linked notice after "Add an estimate" shows on the Accounts list. Words in `src/copy/accountForms.ts`, pinned by `apps/web/app/features/accounts/accountFormCopyParity.test.ts`. The fixture server applies the four writes (`account-writes.ts`). Left for the device run: the Maestro flows, the sheet and keyboard at 200% text on a 320 point phone, TalkBack and VoiceOver on the sheet, the date boxes and the alert.

### 9.10 S9. Settings

Written by a Fable planner on 26 November 2026 from web's settings as they are now. Decisions: accepted on 27 November 2026 (coordinator), as below; where this section's earlier text disagrees, these win.

**Decided by the coordinator (27 November 2026).**

1. **App lock:** **Superseded on 23 December 2026:** always on, with no switch ([decision](decisions/2026-12-23-app-lock-always-on.md)). As built: `expo-local-authentication`, off by default, on a cold start and after 60 seconds away; a failed unlock stays locked with Sign out; unavailable, with a plain sentence saying why, when the phone has no lock. It is a screen gate only and is never described as encryption or as protecting the account. The lock screen shows no figures and the app switcher snapshot is covered while locked. Tests for the timer, for sign-out from the lock screen clearing everything, and for the flag cleared on sign-out and deletion. The Face ID sentence is neutral en-GB.
2. **Export:** share sheet only, never a silent write to shared storage. The temporary file lives in the cache folder (out of backups), is deleted when the share sheet closes whether or not it was shared, and is swept on launch, sign-out and deletion, each with a test. One sentence before sharing says the file holds all their figures and leaves Flump's protection once shared. The backend's audit row still comes first.
3. **Recent sign-in:** `reauthenticate()` as below. A different `sub` drops the new tokens, keeps the current session and says plainly that a different account signed in (tested). The person presses delete again; re-authentication deletes nothing.
4. **Hide amounts is not in S9.** Web has no privacy mode, so it is mobile-only; it moves whole to S18 with Android's `FLAG_SECURE`, so both platforms get it together. S9 keeps only the app switcher cover while the app lock is on. No `flump.privacy-mode` key. Text below about hide amounts is superseded.
5. **Theme:** three-way System, Light, Dark matching web's cycle, on the device only, kept through sign-out. Not sensitive: it sits in the secure store only because that is the one store the app has.
6. **Profile:** as below. "Change password" opens the browser; the app never shows or takes a password. Email is read only.
7. **Not invited and Terms screens** offer export and delete too: data rights do not depend on accepting new terms. The backend allows both routes there (`@AllowUninvited`, `@AllowWithoutTerms` on `GET /user-profile/export` and `DELETE /user-profile`, checked 27 November 2026).
8. **JSON only, as web.** No CSV on mobile in S9; the backend's CSV route is unused by both, logged as a question for later.
9. **Page filter:** mirrored, exhaustive parity test, exception list emptied.

**Stored on the device by S9** (for the app's storage notice): `flump.device-lock` (secure store, cleared on sign-out, session end and deletion), `flump.theme` (secure store, kept through sign-out), and the temporary export file (cache folder, deleted when the share sheet closes and swept on launch, sign-out and deletion). New native modules: `expo-local-authentication` 58.0.3, `expo-sharing` 58.0.23, `expo-file-system` 58.0.14 declared (each over 7 days old on 27 November 2026), so the APK cache key changes and development builds need rebuilding.

**Three facts that correct earlier text.** Web has no privacy mode: nothing under `apps/web/app`, `packages/ui` or the profile contract hides amounts, so "hide amounts" is a mobile addition, not a mirror. Web's phone header theme control cycles System, Light and Dark in one button (`Header.tsx:74`, `ThemeToggle.tsx:49`), not a light and dark toggle. Web's Settings offers the JSON export only (`DataExportSection.tsx:53`); the CSV route exists on the backend but no web page calls it.

**Goal.** A signed-in person changes what web's Settings lets them change that the app can honour today, chooses how the app looks and guards itself on this phone, takes a copy of their data and deletes their account, all without the website.

**Decisions (10.3, small and reversible).**

- **Shape:** web has three tabs (Profile, Security, Data: `settings-tabs.ts:4`). Mobile has no tabs component, so Settings is a list of four rows, each a pushed page: Profile, This phone, Security, Data. Same names and order as web, plus the one mobile-only group.
- **Typed phrase:** the platform alert cannot hold a text field, so "Delete your account" is a pushed page whose typed `DELETE` and danger button are the confirmation. No second alert.
- **Saves:** every Profile change saves at once with a "Saved" toast and goes back with web's words when it fails, as `ProfileTab.tsx:141`.
- **Switched-off pages:** mirror, not move, as S4. `src/navigation/pageSwitches.ts` copies `isPageEnabled`, the opt-in list and the following-page rule from `apps/web/app/utils/pageConfig.ts`; web's parity test runs both over every combination, including web's collapse of a group left with one row (`navConfig.ts:161`).
- **Re-authentication** keeps the session: a new `reauthenticate()` on the session controller, never sign-out then sign-in.
- **Deferred, with web's page linked ("on the website"):** profile picture, "Your age and pay", tax region and student loan plan (S13), Partner mode (S6 and S8), "Questions after a check-in" (with the questions), "Delete your financial data" (S15: the app has no onboarding to return to), invites, Household, Connect AI (S16), imports. "Choose what shows here" moves to S10 with the section cards.

**What web has, and where each part lands.**

- **Profile** (`ProfileTab.tsx`): first and last name; "What counts in your net worth", two switches shown by `netWorthChoicesAvailable`, both when accounts cannot be read; "Monthly check-in", check-in day 1st to 31st; "Sections you use", Self Assessment (it drives the filter). The rest is deferred as above.
- **Security** (`SecurityTab.tsx`): account email, read only, and "Change password", which emails a link.
- **Data** (`DataTab.tsx`): "Download your data", "Delete your account", the four legal pages from `LEGAL_PAGES`, in the system browser as `SignIn.tsx`. Web's browser storage switch has no counterpart.
- **This phone** (mobile only, CROSS-PLATFORM X9): colour theme, hide amounts, app lock.
- **Header:** mobile's `AppHeader` gains web's one button that cycles System, Light, Dark, with web's label.

**The flow.**

- More's Settings row and `flump://page/settings` open the Settings list. Home's and the Accounts list's "Change what counts" open Profile at the net worth group and drop "on the website" (the Accounts list since S6 joined main).
- **Net worth switches:** a change patches the profile, writes the answer into the profile query, and Home's figure, change line, bars and leaves-out line follow with no second request.
- **Theme:** three radio rows (System, Light, Dark). The header button and the rows write one stored choice. `Appearance.setColorScheme` is set too, so alerts and the keyboard match. The choice stays through sign-out, as web's `flump-theme`.
- **Hide amounts:** a switch. While on, `Money`, `HeroFigure` and the trend bars draw a fixed mask, spoken as "Hidden". The check-in and any field being edited stay readable, and the switch's hint says so.
- **App lock:** **Superseded on 23 December 2026:** always on, with no switch ([decision](decisions/2026-12-23-app-lock-always-on.md)). As built: a switch, off by default. Turning it on or off asks the phone to confirm first. While on, the signed-in shell is covered by a `Locked` screen on a cold start and on return after 60 seconds in the background. Unlock asks for the phone's biometrics or passcode; a failed or cancelled prompt stays on `Locked` with Unlock and Sign out. If the phone has no screen lock the switch is disabled and says why. It is never a way to sign in and guards nothing on the server.
- **Download:** the file is fetched to the app's cache folder, handed to the system share sheet, then deleted. Nothing is written to shared storage.
- **Delete:** the page lists what goes (web's list, `DeleteAccountSection.tsx:101`), takes the typed phrase and sends the request. On `deleted` the device is wiped as at sign-out and `AccountDeleted` replaces the shell. On `identity_pending` `FinishDeletion` replaces it (web's `FinishDeletionPanel` words) and repeats the same request. On `recent_login_required` it shows web's sentence with "Sign in again": the system browser opens the usual PKCE address, which always carries `max_age=0`; the new tokens are adopted only if their `sub` equals the current one; the person then presses delete again. Nothing is deleted without that press.

**States.**

- **Loading:** 200 ms and 400 ms as S5. **No profile or setup unfinished:** Profile shows `NotSetUp`; This phone, Security and Data still work.
- **Offline** (`restoredOffline`): This phone works; Profile shows `Offline`; the Security and Data actions are disabled with one line saying they need a connection.
- **Save failed:** the control goes back and the group says so, with Try again. **412:** web's "changed somewhere else" words, the profile is read again, the control shows the saved value.
- **Export:** preparing, shared, rate limited (429), failed. A failure names no connection unless there is none.
- **Delete:** sending (up to 30 seconds, as web's `DELETE_TIMEOUT_MS`), recent sign-in needed, rate limited, unavailable (503 `account_deletion_unavailable`: nothing changed), failed, a different account signed in (the new tokens are dropped, the session is kept). A time-out claims nothing.
- **Erased account:** any read answering 410 `account_deleted` shows `FinishDeletion`, never `Offline`. Today `createAccountCheck` turns it into `unavailable` (`src/data/account.ts`).
- **Terms:** `TermsRequired` in the page body, as S4.

**How it reads and writes data.** No new endpoint and no backend change. Contract schemas in `packages/api-contract/src/domains/profile.ts`, routes in `manifest.ts`.

- `GET /v1/user-profile`: the one profile query. Its loose pick grows by `firstName`, `lastName`, `email`, `enabledPages`, `dashboardWidgets` and `updatedAt`.
- `PATCH /v1/user-profile`: the body is parsed with the strict `UpdateProfileRequest` before sending. `If-Match` is `etagFor(updatedAt)` from the contract, as web; none when `updatedAt` is absent. The answer is parsed with the loose pick and written to the query.
- `POST /v1/user-profile/send-password-reset`: no body, credential rate limit.
- `GET /v1/user-profile/export` (and `/export/csv` if CSV is kept): streamed attachments, 10 an hour, open to an uninvited person and one who has not agreed the terms. `@flump/api-client` parses JSON only, so `src/data/exportData.ts` downloads with the bearer token and on a 401 runs the session's one shared refresh and tries once more.
- `DELETE /v1/user-profile`: `{ confirmation: "DELETE" }`. Guards as built (`user-profile.controller.ts`): typed phrase, then `assertRecentLogin` (the token's `auth_time` within 15 minutes, `auth/recent-login.ts`), 10 an hour, allowed for erased, uninvited and terms-refusing accounts. The app reads `BackendError.code`.
- `POST /v1/session/sign-out`: best effort on the old session after a re-authentication. Not called after `deleted`, since the login is gone.
- Engine: `netWorthChoicesAvailable` and `CHECK_IN_DAYS` through the narrow entries. No money maths in the app (seam cost 0).

**Older and newer backends.** The profile pick ignores unknown fields and lets every field be absent. A missing `enabledPages` reads as the default set (Self Assessment off). A missing net worth choice falls back inside `netWorthBasisFromProfile`. A missing `updatedAt` sends no `If-Match`. An unknown `status` from deletion is treated as failed, never as deleted.

**Files.** Routes `app/(app)/settings/*`; auth `session.ts` (`reauthenticate`, deletion wipe), `sessionMachine.ts` (`accountDeleted`, `deletionPending`), `reinstall.ts`, `deviceLock.ts`; data `src/data/{profile,exportData,deleteAccount}.ts`, `account.ts` (410); device `src/device/preferences.ts`, `ThemeProvider` (stored choice), `PrivacyProvider`; components `Switch`, `TextField`, `OptionList`, `ThemeCycleButton`, with `Money`, `HeroFigure`, `NetWorthTrendBars`, `AppHeader` changed; screens `Settings*`, `DeleteAccount`, `FinishDeletion`, `AccountDeleted`, `Locked`, `More`; `navItems.ts`, `pageSwitches.ts`, `src/copy/settings.ts`; web `mobileNavParity.test.tsx` (exception list emptied) and a strings parity test; fixture server routes for the profile patch, export and deletion; Maestro flows for the switches, theme, export and delete; value map, functionality map, parity log, CROSS-PLATFORM.

**Acceptance**

1. Each net worth switch saves at once. Home's figure, change, bars and leaves-out line then follow, with no reload. A failed save leaves the switch and Home unchanged.
2. "Change what counts" opens the app's setting and no browser. The group is hidden when the person has no property, mortgage or student loan account, and both switches show when accounts cannot be read.
3. Names save on leaving the field only when changed. The check-in day lists 1st to 31st with web's hint, and Home's check-in row follows the new day.
4. Every `PATCH` sends `If-Match` when the profile has `updatedAt`. A 412 shows web's words, reads the profile again and saves nothing.
5. The parity test fails if More's rows differ from web's filtered drawer for every combination of switchable pages, empty and missing lists included. The exception list is empty.
6. Theme: the stored choice applies on the first frame; header button and Settings rows agree; System follows the phone live; the choice survives sign-out.
7. Hide amounts: with it on, Home holds no digit of the figure and the reader hears "Hidden". The check-in still shows its figures. Sign-out switches it off.
8. App lock: a Jest test each for cold start, return before and after 60 seconds, cancelled unlock, failed unlock, no screen lock, and a screen lock removed while on. No path clears the token except Sign out.
9. Export: the request carries the bearer token; the share sheet gets the server's file name; the file is gone after sharing, on the next launch and on sign-out. Nothing is written outside the app's cache folder.
10. Delete: the button is disabled until the phrase matches. `deleted` leaves no token, cached query, person preference or export file, and shows `AccountDeleted`. `identity_pending` and any 410 show `FinishDeletion`, and repeating succeeds.
11. Recent sign-in: a 403 `recent_login_required` offers "Sign in again". A cancelled browser changes nothing. A different `sub` is refused and the first session kept. No deletion is sent without a press.
12. 503 `account_deletion_unavailable` and a time-out each leave the person signed in with data shown.
13. Offline: This phone works; Profile, Security and Data send no request and say why.
14. Older and newer backends still show Settings.
15. The legal rows equal `LEGAL_PAGES` in title, order and path, and open in the system browser.
16. Accessibility: switches have role, state and hint; option lists are radio groups; targets 48 by 48; 200% text at 320 points clips nothing.
17. The net worth labels are web's, word for word.
18. The gallery shows the new components in light, dark and 200% text; the bundle search passes.
19. Lint, types, `check:laws`, and the web and mobile tests pass. The PR lists "Guard changes" and states "Seam cost: 0".
20. The parity log marks the rows built and records what is deferred. The PR states the CROSS-PLATFORM section 7 result.

**Built (S9, 27 November 2026).** To the coordinator's decisions, with these details. Settings is a list of four pushed pages under `app/(app)/settings/`, plus `data` and `delete-account`. The profile is one query (`src/data/profile.ts`); a change is a `PATCH` with `If-Match` from `etagFor(updatedAt)`, written into the cache, so Home follows a net worth switch with no second request. The theme choice is read from the secure store with the synchronous `getItem` before the first frame (`src/device/themePreference.ts`); `ThemeCycleButton` in `AppHeader` and the This phone rows write it. `pageSwitches.ts` mirrors web's filter; turning Self Assessment on with an empty stored list starts from the default set, where web would save `["tax"]` alone (parity log, proposed web fix). Re-authentication (`session.reauthenticate`) takes the refresh slot, adopts only the same `sub`, and revokes the old session only when its `sid` differs. Any read answering 410 `account_deleted` moves the session to `deletionPending`. The export re-checks the session after the download and shares nothing after sign-out; a refresh mid-download fails safe. The deletion answer is read loosely, so a newer backend's extra field still wipes the device. `Switch` is React Native's own inside a whole-row pressable. The check-in day is a 31-row radio list, recorded as a CROSS-PLATFORM section 5 exception (a native picker needs a new dependency); revisit at S18. After the coordinator's device check (27 November 2026, Android 17 emulator): while locked, the Locked screen replaces the signed-in shell instead of covering it, because a native stack's screens ignore a parent's accessibility flags and a screen reader could read Home's figures behind the cover. Each switch row is one accessible control; a busy button keeps its label; with no email on the sign-in token Security says the email cannot be shown here (web too); names stay empty until edited, as web stores them only from Settings. Not verified on a device: biometrics, a real share, signing in again, deletion itself, saving name edits, TalkBack speech. **For S18:** changing the system text size while the app is open recreates the Android activity and returns to Home, losing the route (Expo's default `configChanges`; see S5's Built paragraph). Also for S18, from the security re-check (coordinator, 27 November 2026): while the sign-in or re-authentication browser is open and the app is unlocked, nothing covers the app switcher snapshot (existing design);. **After the second emulator check (27 November 2026):** while app lock is on, the lock calls expo-screen-capture's `preventScreenCaptureAsync` on Android only (FLAG_SECURE: a blank recents card, no screenshots), set from the lock's own phase so from a cold start too, and `allowScreenCaptureAsync` when it is turned off or cleared (sign-out, session end, deletion); This phone says so on Android. While unlocked, a system sheet or prompt no longer unmounts the shell: iOS puts an opaque cover over it while the app is away, Android has FLAG_SECURE, so an export finishes on Data; after a real lock, Unlock replaces back to the last pathname shown (its search parameters are not kept), and each switch row's native switch takes no touches of its own.

### 9.10b S10. Budget

Specified 27 November 2026 by the S10 lane, with the scope decided by a fable decider at the coordinator's delegation (`fable-decider`). One change by the lane: Home's Budget card moves with the other section cards (below), since a card that "Choose what shows here" cannot hide would be a new difference from web.

**Goal.** The Budget tab shows web's Budget page (`apps/web/app/containers/budget/BudgetContainer.tsx`) for the same rows: the same figures, order, words and empty, not-set and refused states, with a narrow editing core.

**In S10**

- **Engine moves first** (the S5 method): the sums and rules web's Budget page works out outside the engine move into `packages/finance-engine` behind `@flump/finance-engine/budget`: "Going out each month" (`BudgetOverview.tsx`), the ranked category totals (`rankCategories`), the page rows (`pageBudgetEntries`), the breathing room basis count, and the runway scenario's pool, kept income, spending and outcome (`RunwayCalculator.tsx`). Characterisation tests pin web's old code first and pass unchanged after the move; web's copies are deleted and web calls the engine. No figure changes; a change would be its own commit signed by a fable decider.
- **Overview:** the hero ("Left over each month" or "Short each month"), the safe-to-spend subline or its prompts, what the budget leaves out, the not-set and refused prompts (never £0), "Money in each month" and "Going out each month", and the equation line. The rates sentence (`TaxRatesStatusBanner`) as web shows it.
- **Where your money goes:** the ranked categories, one figure a row, each opening its entries; housing one row naming the tenure; linked rows from the engine with web's source line.
- **Breathing room:** the saved figure, its source line and the basis drawer, whose switches save each entry's essential flag.
- **Breathing room scenario zone** in full (accounts counted, other income kept, a one-off sum, a monthly cut), starting closed with its summary; reset shows only when an input differs; no input saves or sends anything (9.11).
- **Editing core:** add, edit and delete the person's own sole, unlinked entries (name, amount, frequency, an existing category, essential), with toasts, `If-Match` and a confirmed removal. Web's words.
- The debt help line web shows to everyone.

**Deferred, with web's page linked "on the website"**: editing linked or joint entries and the link offers (with S11 and S12, where those accounts live); ownership and Partner mode controls (after S8); housing details and the mortgage holder's housing row link (S11); adding and removing categories (S11 on); the setup wizard, "Add common budget items" and the empty budget's start (S15).

**Separate slice, after S12:** Home's section cards (Budget with breathing room among them), "Choose what shows here", the section order and the notice at their foot.

**Data.** `GET /budget-entries` (S5b's read), plus `POST`, `PATCH` (with `If-Match`) and `DELETE /budget-entries/:id` through `src/data/`, each answer parsed by a loose pick of the contract; a write updates the one cached list. Accounts, details and profile are the check-in's queries.

**Acceptance**

1. Phone equals web: the same engine function builds every figure for both, and a test feeds the persona rows and the staging-like sample through web's and mobile's paths and compares each figure.
2. Characterisation tests pass before and after the move with no expected value edited; Stryker on the moved code, survivors killed or triaged.
3. No sum, subtraction or comparison of money in `apps/mobile/src`; the entry reaches no tax vector, `tax-year-verification.ts` or `debt-payoff.ts`.
4. Not set and refused never show £0; a failed read is an error, never "No budget yet".
5. A scenario input sends no request and changes no saved figure.
6. Linked and joint entries are read-only on the phone, with the website link.
7. Tabular numerals, semantic tokens, both themes, 200% text, one accessible control per row, targets 48 by 48.

**Built (S10, 27 November 2026).** The mobile half, on the engine half above. `src/data/budget.ts` adds `POST`, `PATCH` (with `If-Match` from the row's `updatedAt`, now in the loose pick) and `DELETE /budget-entries/:id`, each body parsed with the contract's strict request schema first, so `isPrimaryIncome`, `isDefault` and `contractEndDate` can never go out; each answer updates the one cached list (`queryKeys.budgetEntries()`), and a 412 reads it again. `parseBudgetProfile` adds `customBudgetCategories` to the strip's facts. `useBudgetData` is Home's one state (loading, not set up, error with Try again, terms, out of step, ready); a failed read is never "No budget yet". Ready is `selectBudgetPageFromRows` over the same rows, and web's empty rule moved into the engine as `isBudgetEmpty` (no change on web; Stryker: one equivalent survivor, triaged). The screen (`src/screens/Budget/`) follows web's order: title and subtitle, `TaxRatesStatusBanner`, `HeroFigure` with the safe-to-spend line or its prompts (not set and refused never £0), `KpiStrip` (new `items` mode) and the equation line, `BudgetCategoryList`, `BreathingRoom` (figure, source line, the basis drawer whose switches PATCH `isEssential`), the runway `ScenarioZone` (closed with its summary; reset only when modified; no input sends a request, tested by counting calls) and `DebtHelpLink`. "Edit budget" opens `BudgetEditor` in place, as web's: Money in first, each section's own sole, unlinked entries open `BudgetEntryForm` in a native sheet (no slide under Reduce Motion), with web's labels, "Saved", "Entry deleted", web's failure and conflict words, and deletion through `ConfirmDialog`; linked and joint entries are one link each to web's Budget page. New components, each with the colocated set and a gallery entry: `ScenarioZone`, `ProjectionNotice`, `DebtHelpLink`, `BudgetCategoryList`, `BreathingRoom`, `BudgetEntryForm`, `BudgetEditor`. Words in `src/copy/budget.ts`, pinned by `apps/web/app/features/budget/budgetCopyParity.test.tsx`. Phone equals web, by hand in `Budget.test.tsx`: the renter shows £125 left over, £2,085 in, £1,960 out and categories £950, £565, £295, £150, as `budget-page.parity.test.ts`. Fixture server: budget rows keep their ids until a reset and take the three writes (`budgetWrites` in the stats); flow `e2e/flows/budget.yaml`. Shared files touched: `shell.ts` (`SALARY_WEB_ROUTE`), `KpiStrip`, the gallery list, `routes.test.tsx`, `tabs.yaml` and the runner's screenshot list. Left for the device run: the flow itself, the sheet on both platforms, 200% text and 320 points wide. **After S7 merged (27 November 2026):** the tab sits inside `OfflineReading` like Home and Accounts, so restored offline it shows the saved budget (the `budgetEntries` read S7 already seals) under the age notice, with no Edit budget, no editor sheet and the Breathing room switches disabled, as the account page hides its writes; the what-if zone stays, since it sends nothing. Every request goes through the one API client and its `noStoreFetch`. Pinned in `SessionGate.offline.test.tsx`.

### 9.10c S11. Debt and mortgage

Specified 2 December 2026 by a Fable planning agent; not started. Decisions: open (the questions at the end go to the coordinator, who may pass them to a fable decider). Its own PR, separate from the redesign restyle (coordinator).

**Goal.** More's "Cards and loans" and "Mortgage" rows show web's Debt and Mortgage pages (`apps/web/app/containers/debt/DebtContainer.tsx`, `apps/web/app/containers/mortgage/MortgageContainer.tsx`) for the same rows: the same figures, order, words and states. Facts only, no recommendation (advice boundary policy).

**Fixed by the coordinator**

- Built with the redesign's component APIs behind today's theme, so the restyle is a token and component change: `Card` gains `grain` and `variant`, `Icon` gains `stamp`, a new `IconTile` (teal for mortgage, apricot for debt), and list rows take a leading tile. Prop names copy web's W1 (`docs/design/app-redesign/PRODUCTION-PLAN.md`).
- Layout target: the approved prototype's 390px Debt and empty Debt captures. **There is no Mortgage capture.** Proposed: Mortgage follows web's `/app/mortgage` order, in the Debt capture's pattern (tile header, hero card, strip, details card, closed zone); the prototype lane adds a 390px Mortgage capture before the restyle, and any deviation needs the owner's yes.
- No shaming: debt in apricot, never red; no warning icon; amounts owed shown positive; the same components for a renter, whose Mortgage screen is the neutral "No mortgage added".
- Headline figures on saved data; each what-if in a `ScenarioZone` that starts closed underneath; saved figures and scenario inputs never share state.
- Every figure from the engine or the API, none worked out on the device; web's strings. No tax or rate figure is new or changed: the 24.9% assumed APR after a 0% deal (`ASSUMED_PROMO_REVERT_APR_PCT` in `debt-payoff.ts`) and the 1 point rate change are web's. Any change found during the moves is its own commit, signed by a fable decider through the coordinator.

**Scope**

| In S11 | Linked "on the website" | Out |
| --- | --- | --- |
| Debt: header, hero, strip, "Your debts", pay-extra what-if, help line, empty state with the overdrawn sentence | "UK debt calculators" drawer; "Compare paying off early with saving" (S14) | Web's `AddDebtDialog` and `MortgageEditDialog` as separate forms |
| Mortgage: empty, partial and complete states, fixed rate line, "Your details" with equity, Overpay and Rate change what-ifs, cost details | "Overpay or save"; buy to let yields (need tax records, S13); "Mortgage estimates" (S22) | Page illustrations (redesign Q7); two-line charts (question 3) |
| Add, edit and delete through S8's account form | Partner mode (Settings, as S9) | Stamp duty (S22); loan to value milestones (web no longer shows them, 9.10h) |

**Engine moves first (S5 method).** Characterisation tests pin web's results and pass unchanged after the move; web's copies are deleted; Stryker on the new files.

- `packages/finance-engine/src/debt-page.ts` (`selectDebtPageFromRows`) takes the sums and rules in `DebtContainer.tsx` (payoff balance, minimum total, missing rate and estimated minimum flags, overdrawn count, headline), `interestInFirstYear` and `formatPayoffDuration` (`features/debt/utils/payoffFormat.ts`), and months sooner, interest less and the yearly rows (`PayExtraTool.tsx`).
- `mortgage-page.ts` (`selectMortgagePageFromRows`) takes `savedMortgageFigures`, `firstResidentialFigures`, `propertyForMortgage`, the buy to let loan to value division, the missing-details list, hero choice, subline and "Last updated" (`MortgageContainer.tsx`), the zero-rate guard (`utils/mortgagePayment.ts`), `mortgageFormat.ts`, `fixedRateEndSentence` (`MortgageAlerts.tsx`) and the rounding in `RateChangeTool.tsx`.
- Narrow entries `@flump/finance-engine/debt` and `/mortgage`, each with a reach test as `budget-entry.test.ts`. `debt-payoff.ts` stays one file, student loan estimates included, so the debt entry reaches them: a split that kept them out cost the marketing site 150 bytes gzipped in its shared Header chunk by reordering code (measured 2 December 2026) and was undone (coordinator, same day). The entry still reaches no vector catalogue.
- Existing calls reused: `PortfolioSnapshot.toDebtItems`, `selectConsumerDebtTotal`, `selectLoanToValue`, `estimateHomeEquity`, `pickHomeProperty`, `fixedRateEnd`, `calculateMortgagePayment`, `calculateMortgageCostSummary`, `simulateMortgageOverpayment`, `compareMortgageRates`, `estimateMortgageAtFixEnd` (`mortgage.ts`, `home-equity.ts`, `picture/selectors/`).

**Screens**

- **Debt** (`flump://page/debt`): title "Cards and loans" with its description; hero "Total you owe", "Across 3 debts"; strip of two, "Debt-free date" ("Estimate", or "Not paid off") and "Paying each month"; with a rate missing, the one prompt and "Add a rate"; the assumed-rate line; "Your debts", each row a leading apricot tile, name, type and balance ("Rate not added" where so), one control opening S8's edit form (delete inside it); "Add a debt" opens S8's add form; "Model a change to your debts" with a typed extra payment, the order choice and web's results, "Interest this year" hidden as web hides it; `DebtHelpLink`. Empty: "No debts added", plus web's overdrawn sentence from `consumerDebtTotal`.
- **Mortgage** (`flump://page/mortgage`): title "Your mortgage"; Residential and Buy to let tabs only with both. Empty: web's three wordings. Partial: at most two plain figures, one prompt, "Add mortgage details". Complete: hero "Monthly payment" when one is saved, else "Remaining balance"; strip of three (the other of those two, "Interest rate", "Loan to value" with web's reasons when left out), stacked at 390; the fixed rate sentence with "Model a rate change"; "Your details" with "Your equity"; "Model a change to your mortgage" (Overpay, Rate change, "Starting figures"); "What your mortgage costs" in the page, above the what-if.
- **States, both:** skeleton after 200ms (`useDelayedLoading`), empty, error with Try again (never the empty state), terms, out of step; inside `OfflineReading` under `SavedFiguresFrame`, with add and edit hidden and the zones kept. Labels read label, figure and caption as one; targets 48 by 48 (44pt minimum); AA in both themes; 200% text; 320 points.

**Data.** No new endpoint or contract change. Reads: `/accounts`, `/account-details`, `/user-profile`, `/budget-entries` (the what-if's "left over each month"), all already sealed by S7. Writes: S8's `src/data/accountWrites.ts` (`If-Match`, idempotency key). New `src/features/debt/useDebtData.ts` and `src/features/mortgage/useMortgageData.ts`, as `src/features/budget/useBudgetData.ts`.

**Components.** New, each with the colocated set and a gallery entry: `IconTile`, `DebtList`, `PayExtraTool`, `MortgageDetails`, `MortgageWhatIf`, and screens `src/screens/Debt/` and `src/screens/Mortgage/`. Changed: `Card`, `Icon`, `ListRow` and `AccountRow` (leading tile), `KpiStrip` (three items, text values). Reused: `HeroFigure`, `ScenarioZone`, `ProjectionNotice`, `DataList`, `CollapsibleDrawer`, `EmptyState`, `ErrorState`, `InfoTip`, `CurrencyInput`, `PercentInput`, `OptionList`, `DebtHelpLink`, `AccountForm`. Wiring: `app/(app)/page/[key].tsx` renders the two screens in place of `ComingSoon`; `ownerPageFor` links open them in the app (`src/copy/accounts.ts`, `AccountDetail.tsx`); `app/(app)/accounts/new.tsx` takes a starting type; `shell.ts` says S12 for debts and is corrected. Laws: colocated components, semantic tokens, `KpiStrip`, no money arithmetic in `apps/mobile/src`.

**Copy.** `src/copy/debt.ts` and `src/copy/mortgage.ts`, word for word from the two containers and the `features/debt` and `features/mortgage` components, pinned by `debtCopyParity.test.tsx` and `mortgageCopyParity.test.tsx` beside `budgetCopyParity.test.tsx`. Fixed notices from `disclaimers.ts`.

**Tests**

1. Engine: characterisation before and after with no expected value edited; reach tests; Stryker survivors triaged.
2. Phone equals web: the homeowner and renter fixtures through both paths, each figure compared, with by-hand figures in `Debt.test.tsx` and `Mortgage.test.tsx`.
3. Jest per state; a scenario input sends no request (counted) and changes no saved figure; offline hides writes; no red token and no warning icon on either screen.
4. Maestro: **two flows, about 3 minutes on the Android light leg (33 to about 36 of 45)**. `debt.yaml`: hero, open the what-if, type an amount, result shown, hero unchanged, open a row's edit form. `mortgage.yaml`: hero, strip, Rate change, details. Empty and error states stay in Jest. Above 38 minutes, merge into one flow.
5. Lint, types, `check:laws`, knip and the changed packages' tests.

**Parity log.** Close or update the rows of 13 Nov (scenario zone), 14 Nov (debt and mortgage figures), 15 Nov (#737 "Interest this year"; the title row, since web now reads "Cards and loans"), 17 Nov (#766 limit and 0% date), 19 Nov (zones closed; area colours), 21 Nov (`RateChangeTool` done, estimates S22), 22 Nov, 27 Nov (overdrawn sentence). New row: S11 on mobile, edits through the account form, with the linked list above.

**Open questions**

1. Mortgage layout with no capture. Recommend the proposal above.
2. Edit through S8's form instead of web's two dialogs. Recommend yes: the same field set (parity log, 19 November).
3. Two-line charts (debt balance, overpayment). Recommend S11 ships web's yearly table and summary sentence; the charts come with the restyle. In S11 they cost about 1 agent-day (`ChartFigure` takes one series).
4. "Overpay or save" and buy to let yields. Recommend the website until S13 and S22.
5. Two or more mortgages of a kind. Recommend a `SelectField` above the hero, shown only then; the choice is not stored.
6. Splitting `debt-payoff.ts`. Recommend yes, with no figure change.
7. Typed inputs in place of web's sliders. Recommend yes.

**Estimate.** 8 agent-days: engine 3, mobile 5. 9 with the charts.

**Built (S11, 2 December 2026).** The coordinator's rulings settled the open questions: the Mortgage layout follows the owner-approved prototype capture added since (`reference-mortgage`); edits go through S8's account form, whose add route takes a starting type (`?type=`); web's yearly tables and summary sentences stand in for the charts; "Overpay or save" and buy to let yields are linked on the website; a picker shows above the hero only with two or more mortgages of a kind, and the choice is not stored; `debt-payoff.ts` stays as it was (a split was undone for the marketing site's weight); typed amounts replace the sliders. Four sums web still did inline moved into the engine with web calling them and no figure change: `payExtraLeftOver`, `scenarioMonthlyPayment`, `selectOverpayment` (the overpay table's rows and the payment with the extra) and `roundEstimate`. New components: `IconTile`, `DebtList`, `PayExtraTool`, `MortgageDetails`, `MortgageWhatIf`; changed: `Card` (`variant`, `grain`, drawn as today), `Icon` (`stamp`, drawn as today; domain colours), `ListRow` and `AccountRow` (leading tile; `AccountRow` reads offline as a plain row), `KpiStrip` (figures in words, explanations, empty actions, three items stacked), `ScenarioZone` (held open by the screen, a notice lead) and `ProjectionNotice` (`lead`). Words in `src/copy/debt.ts` and `src/copy/mortgage.ts`, pinned by web's `debtCopyParity.test.tsx` and `mortgageCopyParity.test.tsx`; the one mobile-only sentence is the what-if prompt, which names the typed amount. An account's "See your mortgage" and "See your debts" open the app's screens. Maestro: `debt.yaml` and `mortgage.yaml` on the fixture's `owner` household. Left for the device run: both flows, 200% text and 320 points.

### 9.10d S13. Pay and Self Assessment

Specified 4 December 2026 by a Fable planning agent; Pay built (below). Scope questions ruled the same day by a fable decider (`fable-decider`), recorded under Decisions. Every tax figure, working and legal sentence below is signed by an independent fable decider before its PR merges.

**Goal.** The Pay tab shows web's Take-home pay page (`apps/web/app/containers/takeHome/TakeHomeContainer.tsx`) and More's Self Assessment row shows web's Self Assessment pages (`apps/web/app/containers/tax/TaxContainer.tsx`, `TaxSourceContainer.tsx`) for the same rows: the same figures, workings, order, words, notices and refused states, with a narrow editing core. Facts only, no recommendation.

**Fixed**

- The Pay tab is Take-home pay: web's `taxAndPay` tab opens `/app/take-home`. Self Assessment is `flump://page/tax`, in More only when switched on. `navItems.ts` and `pageSwitches.ts` do not change; `shell.ts` gains constants at its end only (S12 edits the same files).
- Every figure and working comes from the engine call web uses. No money arithmetic in `apps/mobile/src`.
- "Unverified estimate" shows wherever web shows it: inside both heroes, in the pay what-if's notice, and at the foot of Self Assessment when an estimate shows. Web's label does not read the vector sign-off, so neither entry reaches `tax-year-verification.ts`.
- A refused or unknown figure shows web's line and action, never £0.
- Built on the M1 and M2 components; M3 swaps glyphs with no API change. Tax in violet, no red, no warning icon.
- Scenario inputs change no saved figure and send no request (9.11).

**Scope**

| In S13 | Linked "on the website" | Out |
| --- | --- | --- |
| Pay: prompts, typed take-home state, hero with its working, strip of three with workings, "Show details", "A pay rise" what-if | "The next £1,000" (S14); "Model this in savings" (after S12) | Marginal rate curve chart |
| Pay details form: salary, employment type, tax region, student loan plan, employee pension contribution and pension method (`selectTakeHome` refuses without them) | Year of birth and the other pension fields (S12) | Profile picture |
| Self Assessment: off state with "Turn on Self Assessment", year picker, rates sentence, empty state, hero, strip of three, "How the estimate is worked out" with payment dates, income sources, Making Tax Digital notice, records by source, the foot notice | Allowance comparison; "Year by year"; "Figures to check"; copy from last year; delete a whole year | Receipts (web only) |
| Source page: income and expenses, records, add, edit and delete a record | Linking a record to an account (an existing link is kept and shown) | Buy to let yields on Mortgage (follow-up) |

**Engine moves first (S5 method).** Characterisation tests pin web's results and pass unchanged after the move; web's copies are deleted and web calls the engine; Stryker on the new files. No figure changes; a change is its own commit signed by a fable decider.

- `packages/finance-engine/src/pay-page.ts` (`selectPayPage`, `selectPayRise`) takes, from `TakeHomeCalculator.tsx`: the state choice (no salary, other facts missing with `MISSING_LABELS` and `listWords`, refused, typed, worked out), the strip's card choice and third card label, the left-out student loan line, `shareNotTakenHome` and `payAfterPension`, the pay rise difference and `DEFAULT_RAISE`; from `PayRiseTool.tsx`, `PAY_RISE_MAX` and `PAY_RISE_STEP`. It calls `selectTakeHome` (`picture/selectors/take-home.ts`), whose `monthlyParts` and `workings` are used as they are.
- `self-assessment-page.ts` (`selectSelfAssessmentPage`, `selectSelfAssessmentSource`) takes: the per-year loop over `estimateInputsFor` and `calculateEstimatedTax` (`TaxContainer.tsx`); `availableTaxYears` and `resolveSelectedTaxYear` (`features/tax/hooks/taxYears.ts`); the bill rounding, income after expenses, `billDueDate` and the flags behind `allowanceLine` (`TaxHeadline.tsx`); each source's net and count (`TaxIncomeSectionCard.tsx`); the workings rows, the savings and dividends sum and the taper note thresholds (`TaxReservePanel.tsx`); the rounding and July date (`PaymentsOnAccountCard.tsx`); `rentalShareNotice` and `rentalShareLines` (`features/tax/linkedAccounts.ts`); the source totals and their fallback ledger (`TaxSourceContainer.tsx`); `taxYearToParam` and `taxYearFromParam` (`source-pages.ts`).
- Narrow entries `@flump/finance-engine/pay` and `/self-assessment`, each with a reach test as `budget-entry.test.ts`: no `test-vectors`, no `tax-year-verification.ts`, no `uk-take-home.ts`, no `uk-what-if.ts`, no `debt-payoff.ts`.
- Existing calls reused: `selectTakeHome`, `profileFactsFromProfile`, `getUkTaxYearContext`, `ratesContextForYear`, `studentLoanThresholdNotPublishedNotice`, `estimateInputsFor`, `calculateEstimatedTax`, `incomeOutsidePaye`, `calculateSelfAssessmentPayments`, `class4AnnualMaximumNote`, `recordedTotalsForTaxYear`, `isRecordActiveInTaxYear`, `getTaxYearForRecordDate`, `getCategoriesForSource`, `mtdIncomeTaxPosition`, `rentalSharesFromAccounts`.

**Screens**

- **Pay** (the tab): title "Take-home pay" with web's description. No salary: the hero's prompt and "Add salary". Other facts missing: "Add your ... to see an estimate of your take-home pay." and "Add your details", the saved salary beneath. Refused: the engine's line. Typed take-home: "The take-home pay you entered", two "Not set" cards and one prompt. Worked out: rates sentence, hero "Monthly take-home pay" with "Unverified estimate" and its working, strip of three stacked at 390 each with its working, "Show details" (parts table, the two detail figures, "Estimate for 2026/27, based on the figures you entered", assumptions), "Model a change to your pay" closed with its summary, a typed pay rise and "Change in take-home pay". "Edit pay details" opens the form.
- **Self Assessment** (`flump://page/tax`): off state; year picker; rates sentence (hidden on a refused year); empty state; hero "Estimated bill" with "Unverified estimate" and the allowance line; strip "Income outside PAYE", "Income after expenses" (or "No expenses recorded" and "Add an expense"), "Bill due"; "How the estimate is worked out" (web's lines read-only, its notes, "Payment dates"); "Income sources" rows opening the source page; the Making Tax Digital notice; "Records" by source with "Other dates"; the foot notice with the Scottish and rental share sentences when they apply.
- **Source page** (new route `app/(app)/self-assessment/[source].tsx`, `?year=2026-27`): title, description, "Income" and "Expenses", records, "Add income" and "Add expense".
- **States, all:** skeleton after 200ms, empty, error with Try again (never the empty state), terms, out of step. Pay sits inside `OfflineReading` under `SavedFiguresFrame` with the form hidden and the what-if kept. Self Assessment offline: question 5. Labels read label, figure and caption as one; targets 48 by 48; AA in both themes; 200% text; 320 points.

**Data.** No new endpoint or contract change. Reads: `GET /user-profile` (pay facts picked loosely, as `StripProfile` in `src/data/budget.ts`), `GET /tax-records` (every page, following `X-Next-Cursor`; a partial list is an error), `GET /accounts` for rental shares. Writes: `PATCH /user-profile` with `If-Match` through `patchProfile` (`src/data/profile.ts`); `POST /tax-records` with an idempotency key, `PATCH /tax-records/:id` with `If-Match`, `DELETE /tax-records/:id`, each body parsed by the contract's strict request schema. `CreateTaxRecordFields` accepts `accountId` and the receipt fields as optional, so the phone's body builder never includes those keys and a test asserts their absence on POST and PATCH (on PATCH `accountId` is omitted, since null clears the link). New `src/data/taxRecords.ts`, `src/features/pay/usePayData.ts`, `src/features/tax/useSelfAssessmentData.ts`.

**Components.** New, each with the colocated set and a gallery entry: `PayRiseTool`, `PayDetailsForm`, `TaxWorkings`, `PaymentDates`, `MtdNotice`, `TaxRecordList`, `TaxRecordForm`, and screens `src/screens/Pay/`, `SelfAssessment/`, `SelfAssessmentSource/`. Changed: `HeroFigure` gains `estimateLabel`. Reused: `KpiStrip`, `FigureWorking`, `ScenarioZone`, `ProjectionNotice`, `TaxRatesStatusBanner`, `CollapsibleDrawer`, `DataList`, `EmptyState`, `ErrorState`, `CurrencyInput`, `SelectField`, `DateField`, `OptionList`, `ConfirmDialog`, `IconTile`. Laws: colocated components, semantic tokens, `KpiStrip`, saved and scenario apart.

**Copy.** `src/copy/pay.ts` and `src/copy/selfAssessment.ts`, word for word from the web files above, `tax-labels.ts`, `mtdNotice.ts` and `DELTA_PANEL_COPY`, pinned by `payCopyParity.test.tsx` and `selfAssessmentCopyParity.test.tsx` beside `budgetCopyParity.test.tsx`. "Estimate" for what Flump works out.

**Tests**

1. Engine: characterisation before and after with no expected value edited; by-hand values for each moved sum; reach tests; Stryker survivors triaged.
2. Phone equals web: an employed and a self-employed fixture through both paths, each figure compared, with by-hand figures in `Pay.test.tsx` and `SelfAssessment.test.tsx`.
3. Jest per state; refused and unknown never show £0; the pay rise input sends no request (counted) and moves no saved figure; offline hides writes; the notice shows in each place web shows it; no red token.
4. Maestro, run locally: `pay.yaml` (hero, a working, the what-if, hero unchanged, edit salary) and `self-assessment.yaml` (turn on, add income, hero, source page, delete). The fixture server gains the tax record routes.
5. Lint, types, `check:laws`, knip, the web build's weight check, the changed packages' tests.

**Parity log.** Close or update the rows of 13 Nov (take-home core; explorer to S14), 14 Nov (#680, #726), 15 Nov (#737 heroes), 18 Nov (Batch E: age and pay part done; allowance comparison linked), 19 Nov (#797 typed take-home), 3 and 4 Dec (workings). New row: S13 on mobile with the linked list above.

**PR split, in merge order.** (1) Engine pay page, web calls it. (2) Engine Self Assessment page, web calls it; independent of 1. (3) Mobile Pay tab, needs 1. (4) Mobile Self Assessment and source page, needs 2 and 3. Each is signed by a fable decider for the tax figures, workings and wording it adds or moves.

**Decisions (fable-decider, 4 December 2026)**

1. "The next £1,000": the website until S14 (`uk-what-if.ts` reaches `uk-take-home.ts` and `tax-year-verification.ts`).
2. "Model this in savings": left out, no link, until S12's forecast exists.
3. Pay details are edited in a sheet on the Pay tab, including the employee pension contribution and method, which `selectTakeHome` needs.
4. Web's unsaved salary field (`TaxReservePanel.tsx` "Your figures") is not carried: the phone shows the saved line with a link to its own pay details sheet. A deliberate difference from web, logged, since it mixes a saved figure with a scenario input.
5. Self Assessment offline shows `Offline`; sealing `/tax-records` is decided in S18 with the security review. Pay works offline from the sealed profile.
6. Account links on records are read-only on the phone. A rental record added on the phone is unlinked; where `rentalSharesFromAccounts` counts it in full ("shares-differ"), web's rental share notice shows with the website link, and the signing decider checks that fixture. Superseded by [the phone matches the website on Self Assessment](decisions/2026-12-24-phone-self-assessment-matches-web.md).
7. Buy to let yields: a 1-day follow-up after S13 (`btlYield.ts` needs its own engine move).
8. Allowance comparison, "Year by year", "Figures to check", copy from last year and delete a year: the website. "Figures to check" is first in if the owner asks. Superseded by [the phone matches the website on Self Assessment](decisions/2026-12-24-phone-self-assessment-matches-web.md).

**Built (S13 Pay, 4 December 2026).** PR 3, on the engine's `selectPayPage` and `selectPayRise` (`@flump/finance-engine/pay`). `src/data/pay.ts` picks the pay facts loosely from `GET /user-profile`; `usePayData` is the tab's one state (loading, not set up, error with Try again, terms, out of step, ready) with `getUkTaxYearContext` read once. The screen (`src/screens/Pay/`) follows web's order: description, the rates sentence (worked out only), the hero with its working and "Unverified estimate" inside it (`HeroFigure` gains `estimateLabel`: an outlined pill in the hero's ink, read after the label), the strip of three with their workings, "Show details" (the parts as a list, the figures and web's estimate note) and "Model a change to your pay" (`ScenarioZone`, closed, `basis` now optional) with a typed pay rise (`PayRiseTool`) that sends no request, counted in `Pay.test.tsx`; "The next £1,000" is a website link in the zone's foot and "Model this in savings" is left out. Each prompt's action and "Edit pay details" open `PayDetailsForm` in a native sheet (salary, employment type, tax region, student loan plan, employee pension % and method), saved together through `useSaveProfile` (`PATCH /user-profile` with `If-Match`, only the fields changed); year of birth and the other pension fields are website links (`TAKE_HOME_WEB_ROUTE` and `PAY_PENSION_WEB_ROUTE` at the end of `shell.ts`). The tab sits inside `OfflineReading`: offline the form and its button are hidden and the what-if stays (`SessionGate.offline.test.tsx`). Words in `src/copy/pay.ts`, pinned by `apps/web/app/features/take-home/payCopyParity.test.tsx`; mobile-only words are the button, the sheet's title, Save, the loading and error lines, the website sentence and links. By hand: £32,000 at 5% in England is £2,107 a month, strip £2,667, £427 and £133, a £5,000 rise adds £283. Fixture server: the PATCH answer keeps the household's facts and counts `profileWrites`; flow `e2e/flows/pay.yaml`. Shared files touched: `shell.ts` (end only), `HeroFigure`, `ScenarioZone`, the gallery list (appended), `routes.test.tsx`, `tabs.yaml` and the runner's screenshot list. Left for the device run: the flow, the sheet on both platforms, 200% text and 320 points.

**Built (S13 Self Assessment, 4 December 2026).** PR 4, on the engine's `selectSelfAssessmentPage`, `selectSelfAssessmentSource` and `mtdIncomeTaxPosition` (`@flump/finance-engine/self-assessment`, which now also exports `MTD_INCOME_TAX_GOV_UK_LINKS`, `rentalSharesFromAccounts`, `SUPPORTED_UK_TAX_YEARS` and `getUkCalendarDate`; no figure changed). `@flump/api-client` gains `requestPage` (one list page and its `X-Next-Cursor`); `src/data/taxRecords.ts` reads every page of `GET /tax-records` (a failed page fails the read, never a smaller bill), and writes with an idempotency key (`POST`), `If-Match` (`PATCH`, a 412 reads again and the open form starts from the fresh record) and `DELETE`, each body parsed by the contract's strict schema and never naming `accountId` or a receipt field. `useSelfAssessmentData` is both pages' one state (loading, not set up, error, terms, out of step, off, ready). The list page (`flump://page/tax`, one branch in `page/[key].tsx`) and the source page (`app/(app)/self-assessment/[source].tsx`, `?year=2026-27`) follow web's order; records are added, edited and deleted in `TaxRecordForm` in a native sheet with `ConfirmDialog`. Decision 4: the workings show the saved salary and "Edit pay details on the Pay tab". Decision 5: offline shows `Offline`. Decision 6: an existing link is shown read only; "shares-differ" shows web's notice with the website link. Website links: `selfAssessmentWebRoute` and `saAllowanceComparisonWebRoute` at the end of `shell.ts`. Words in `src/copy/selfAssessment.ts`, pinned by `apps/web/app/features/tax/selfAssessmentCopyParity.test.tsx`. By hand: £24,000 of trading income is a bill of £2,712, January £4,068, July £1,356; shares differ £6,240. Fixture server: tax records one row a page with `X-Next-Cursor` and their writes (`tax-records.ts`), the `self-employed` household; flow `e2e/flows/self-assessment.yaml`. Left for the device run: the flow, the sheet on both platforms, 200% text and 320 points.

**Estimate.** 7 to 7.5 agent-days: engine 2.5, Pay 1.5 to 2, Self Assessment 3.

### 9.10e S12. Pension and savings

Specified 4 December 2026 by a Fable planning agent. The thread building it took the recommended answer to each open question the same day (rulings at the end). Three PRs, none stacked on an open one.

**Goal.** More's "Savings" and "Pension" rows show web's pages (`apps/web/app/containers/savings/SavingsContainer.tsx`, `apps/web/app/containers/pension/PensionContainer.tsx`) for the same rows: the same figures, order, words and states. Facts only, no recommendation (advice boundary policy).

**Fixed**

- The M1/M2 look: `Card` `variant` and `grain`, `IconTile`, `Icon` `stamp`, `HeroFigure`, `KpiStrip`, `ScenarioZone`. Area colours as web: savings sage, pension sky (parity log, 19 November). Layout target: the prototype's 390px Savings and Pension captures (`docs/design/app-redesign/reference/README.md`; the images are in the lanes' `reference-final/`, not the repository).
- Headline figures on saved data; each what-if in a `ScenarioZone` that starts closed; no input saves or sends anything.
- Every figure from the engine or the API. No tax figure is new or changed; a change found during the moves is its own commit, signed by a fable decider.
- Each calculated figure shows "How this is worked out" from the same engine call as the figure, through mobile's `FigureWorking` (`apps/mobile/src/components/FigureWorking/`), taken by `HeroFigure` and `KpiStrip` through `working`. Web's `FigureWorkingGroup` needs no mobile twin (it is keyboard roving).
- Breathing room (PR 1050) is not on either page. S12 changes nothing there.
- Navigation edits stay inside `app/(app)/page/[key].tsx`, `shell.ts` and `ownerPageFor`. `navItems.ts`, `Icon`, `IconTile` glyphs and `TabBar` are untouched (M3, S13).

**Scope**

| In S12 | Linked "on the website" | Out |
| --- | --- | --- |
| Savings: header, rates sentence, hero, strip of up to three, "Your accounts", "Recorded returns", what-if with "How it could grow" and "Time to a target", empty state | "See mortgage estimates" (S22); Partner mode ownership controls (Settings) | Web's `AddSavingsAccountDialog` and `AddPensionAccountDialog` as separate forms |
| Pension: empty state, hero, "Going in each month", retirement line, "Your details" (pots, salary and contributions, editable), "UK pension rules", contribution what-if with take-home effect, the £100,000 line with "Model this contribution" | "Open your retirement plan" (S21); "Set your region" (Settings) | The pay rise handed over from Take-home pay (with S13); the forecast chart's goal line; page illustrations |
| Add, edit and delete through S8's account form | | `AnnualAllowancePill` (rendered on neither page) |

**Engine moves first (S5 method).** Characterisation tests pin web's results and pass unchanged after; web's copies are deleted and web calls the engine; Stryker on the new files.

`packages/finance-engine/src/savings-page.ts` (`selectSavingsPageFromRows`) takes:

- `SavingsContainer.tsx:59` and `:122-128` (which accounts count, balance at the person's share), `:138-155` (the saved set), `:168` (seed rate rounded to one place), `:234` (has an ISA), `:271-275` (which summary line).
- `SavingsSummaryCards.tsx:29-30` (`isReal`), `:41-45` (`shownParts`: rounding and total less ISA), `:47-57`, `:79`, `:94`, `:110` (which cards show), `:85`, `:101` (rounding).
- `SavingsForecast/savingsForecast.utils.ts:10` (inflation in percent), `:51-54` (`effectiveRateOf`), `:57-70` (`projectSavings`), `:78-91` (`monthsToGoal`), `:99-110` (`formatDuration`), `:112-118`.
- `SavingsForecast.tsx:111-118` and `:201-209` (monthly plus pay rise), `:217` (months to years).
- `DepositTimeline.tsx:46-47` (`defaultDepositTarget`), `:80-97` (`outcomeOf`, with `stillToSave` at `:95`), `:118-119` (`reachedByMonth`).
- `InvestmentReturns.tsx:33-39`, `:49-65` (which accounts, their rows) and `recordedReturnBalances` from `~/components/accounts/RecordedReturn`.
- `SavingsAccountsList.tsx:90` (rounding).
- `PayRiseScenario.tsx:21` (times 12) moves too, so S13 finds it there.

`pension-page.ts` (`selectPensionPageFromRows`, `selectContributionChange`) takes:

- `PensionContainer.tsx:75-96` (pots, current or past), `:105-109` (payments into pots summed), `:112-136` (saved salary, rates, method), `:162-187` (facts for take-home), `:193`, `:293` (empty rule), `:244-265` (region, the Scottish refusal fallback, the alert band), `:272-274` (the seeded percentage, rounded up to a half), `:319`, `:322`, `:356` (yearly paid in), `:200-216` (what a save sends: clamps, two places).
- `PensionRules.tsx:34` (rounding), `:30` (which year's rules).
- `PensionContributionScenario.tsx:76-86` (`pensionZoneSummary`), `:106` (pounds a year from the percentage change), `:163` (input ceiling).
- `PensionTakeHomeEffect.tsx:75-103` (`computePensionTakeHomeEffect`, rounding at `:81`), `:105-106`, `:219-221` (monthly change, what reaches the pension, relief), `:222` (rows shown), `:264` (relief floor).
- `features/pension/contribution.ts:7` (`MAX_CONTRIBUTION_PERCENT`), `:20-21` (`savedPensionRate`), `:42-88` (the four contribution phrases).

Narrow entries `@flump/finance-engine/savings` and `/pension`, each with a reach test as `debt-entry.test.ts`, and both added to `apps/web/app/features/explainedFiguresCopyParity.test.ts`. The savings entry reaches no take-home, vector or sign-off file; `calculateRealRate` and the inflation rate come out of `retirement.ts` into a small file so the entry does not reach the retirement engine. The pension entry: question 1. For S21 the pension entry exports the pot list, saved contribution facts, `selectContributionChange` and the contribution phrases as separate functions, since web's Retirement planner shares `contribution.ts` today.

Existing calls reused: `selectSavingsTotals`, `totalMonthlySavingWithWorking`, `estimateSavingsInterestNext12Months`, `balanceWeightedRate`, `selectIsaAllowanceDetails`, `projectCompoundSavings`, `calculateMonthsToSavingsGoal`, `monthsToTarget`, `estimateRecordedReturn`, `selectPensionPotsTotal`, `selectPensionMonthlyGoingIn`, `contributionMonthlyFromPercent`, `whatIfSacrificeChange`, `calculate100kTaxTrap`, `isInTaxTrapAlertBand`, `getUkTaxYearRules`, `getUkTaxYearContext`.

**Screens**

- **Savings** (`flump://page/savings`): title "Your savings" with its description; `TaxRatesStatusBanner`; hero "Total savings", "Across 3 savings and investment accounts"; strip of "Saved each month", "Interest over the next 12 months" (with web's before-tax and ISA sentences) and "Paid into ISAs this tax year" (or "None"), each hidden as web hides it, or the one prompt; each with its working. "Your accounts": a sage tile, name, kind and balance, one control opening S8's edit form. "Recorded returns" per investment account. "Model a change to your savings", closed with web's summary; tabs "How it could grow" (typed monthly amount, rate, years, today's money, goal) and "Time to a target". Empty: "No savings accounts yet", "Add an account".
- **Pension** (`flump://page/pension`): title "Your pension"; hero "Total in your pots", "In 2 pension pots"; one cell "Going in each month" with web's caption, or web's two prompts ("Add your rates", "Add your salary"), never £0; the retirement line; "Your details" with "Your pots" ("Current pot" or "Past pot") and "Salary and contributions" ("Not set" where unanswered) with its edit form; "UK pension rules" drawer; "Model a change to your contribution" (typed percentage in half steps; result "Change in take-home pay", what reaches the pension, the relief sentence, the tax year badge, "Show details"; the no-salary prompt; the refusal line in place of a figure); the £100,000 line only in the alert band.
- **States, both:** as S11: skeleton after 200ms, empty, error with Try again (never the empty state), terms, out of step; inside `OfflineReading` under `SavedFiguresFrame`, with add, edit and the details form hidden and the zones kept. 48 by 48 targets, AA in both themes, 200% text, 320 points.

**Data.** No new endpoint or contract change. Reads: `/accounts`, `/account-details`, `/user-profile` (all sealed by S7). Writes: S8's `accountWrites.ts`; the details form through `useSaveProfile` (`src/data/profile.ts:138`, `If-Match`). `AppProfile` picks no salary or pension fields today; follow `parseBudgetProfile` in `src/data/budget.ts`. New `src/features/savings/useSavingsData.ts` and `src/features/pension/usePensionData.ts`, as `useDebtData.ts`.

**Components.** New, each with the colocated set and a gallery entry: `SavingsList`, `RecordedReturns`, `SavingsWhatIf`, `PotList`, `PensionDetails`, `PensionRules`, `ContributionWhatIf` (takes the engine's result as props, so S21 reuses it with `PotList`), screens `src/screens/Savings/` and `src/screens/Pension/`. Changed: `IconTile` (sage and sky tones), `KpiStrip` only if a one-cell strip needs it. Reused: `HeroFigure`, `KpiStrip`, `FigureWorking`, `ScenarioZone`, `ProjectionNotice`, `TaxRatesStatusBanner`, `ChartFigure` (one series), `DataList`, `CollapsibleDrawer`, `OptionList`, `CurrencyInput`, `PercentInput`, `WholeNumberInput`, `Switch`, `StatusBadge`, `InfoTip`, `EmptyState`, `ErrorState`, `AccountForm`. Laws: colocated components, semantic tokens, `KpiStrip`, no money arithmetic in `apps/mobile/src`.

**Copy.** `src/copy/savings.ts` and `src/copy/pension.ts`, word for word from web, pinned by new `savingsCopyParity.test.tsx` and `pensionCopyParity.test.tsx`. Fixed notices from `disclaimers.ts`. Typed inputs say "ballpark figures"; what Flump works out is an "estimate".

**Tests**

1. Engine: characterisation before and after with no expected value edited; by-hand values for each moved sum; reach tests; Stryker survivors triaged.
2. Phone equals web: the owner, renter and `pension-only` fixtures through both paths, each figure compared, with by-hand figures in `Savings.test.tsx` and `Pension.test.tsx`.
3. Jest per state; a scenario input sends no request (counted) and changes no saved figure; an unset rate shows "Not set" and never 0; the refusal shows no figure; offline hides writes.
4. Maestro, local only (`bun run test:e2e:android`): two flows, about 3 minutes. `savings.yaml`: hero, open a working, open the what-if, type an amount, result shown, hero unchanged, open a row's edit form. `pension.yaml`: hero, "Going in each month", open the zone, type a percentage, result shown, rules drawer.
5. Lint, types, `check:laws`, knip, web's visual run for PR A (expect no changed shot).

**Parity log.** Close or update the rows of 13 Nov (scenario zone), 14 Nov (#687, #714), 17 Nov (RD6), 19 Nov (zones closed; slice 6 "Not set"; area colours), 22 Nov (#885 rates banner kind), 3 Dec (explained figures). New rows: the engine moves (no web change), then each screen with its linked list.

**Open questions, with the rulings taken (4 December 2026)**

1. The pension what-if reaches `uk-take-home.ts`. S13's Pay entry avoids it, so S13 does not solve it. Ruling: after main's PR 1062, `uk-take-home.ts` and `tax-year-verification.ts` read only the generated sign-off table (`tax-signoff-table.generated.ts`) and no vector catalogue, so the pension entry calls `whatIfSacrificeChange` as web does; its reach test pins no `test-vectors`.
2. S8's form has no "Current pot" answer (`isCurrent` is absent from `account-form.ts`). Ruling: add the field to the engine's field set in PR C, web's words.
3. "Salary and contributions" editing. Ruling: in S12, through the existing profile save.
4. The forecast chart. Ruling: the one-series `ChartFigure` with web's outcome sentences, the goal as a sentence only.
5. Typed inputs in place of sliders. Ruling: yes, as S11.
6. The "£100,000", "8%" and "3%" literals in web's sentences. Ruling: the engine hands mobile the finished sentences, so no threshold is typed in `apps/mobile`.

**Tax sign-off.** No figure is new or changed. An independent fable decider confirms the values each screen shows before its PR merges: the ISA allowance used (`selectIsaAllowanceDetails`, `ISA_ALLOWANCE`), interest before tax (`estimateSavingsInterestNext12Months`), the rates sentence (`getUkTaxYearContext`), "Going in each month" with employer NI passed on (`selectPensionMonthlyGoingIn`, `calculateEmployerNISavings`), the annual and lump sum allowances and the full new State Pension (`uk-tax-year.ts`), the auto-enrolment 8% and 3%, the contribution what-if rows (`whatIfSacrificeChange`), the refusal and "Unverified estimate" lead, the £100,000 line (`calculate100kTaxTrap`, `isInTaxTrapAlertBand`) and today's money at 2% (an assumption, not a tax value).

**PR split and estimate.** 8 agent-days (the list said 7; the extra day is the profile form).

- **PR A, engine moves (3 days):** `savings-page.ts`, `pension-page.ts`, both entries, reach and characterisation tests, web calling them, and this section. No mobile file.
- **PR B, Savings screen (2 days)** and **PR C, Pension screen (3 days)**: each opens after A merges, on main, in parallel. They share only `page/[key].tsx`, the gallery list and `IconTile`; whichever merges second rebases.

### 9.10f S21. Retirement

Specified 4 December 2026 by a Fable planning agent. The thread building it took the recommended ruling for each open question the same day (rulings at the end). Three PRs, none stacked on an open one.

**Goal.** More's "Retirement" row shows web's Retirement plan page (`apps/web/app/routes/app.retirement.tsx`, `apps/web/app/features/retirement/**`) for the same rows: the same figures, order, words and states. Facts only, no recommendation (advice boundary policy).

**Fixed**

- The M1/M2 look, in the pension area's sky (`orbArea.ts:11` already maps `retirement` to `pension`). The prototype reference has no 390px Retirement capture, so the layout follows S12's Pension screen.
- The hero and strip are built on saved data only (`RetirementPlanner.tsx:462`). The what-if sits in one `ScenarioZone` that starts closed; no input there saves or sends anything (9.11).
- Every figure comes from `calculateRetirementPlan` over `buildRetirementPlanInput`, as web. No money arithmetic in `apps/mobile/src`. No tax figure is new or changed; a change found during the moves is its own commit, signed by a fable decider.
- "Unverified estimate" shows where web shows it: inside the hero (`:798`) and as the zone's notice lead (`:825`). Web types the label and reads no sign-off, so the entry reaches no `tax-year-verification.ts`.
- An unknown or refused figure shows web's line and action, never £0: the missing-facts prompt (`:643`), "Not included yet" (`:679`), and the Scottish refusal with before-tax figures (`:805-809`).
- Web's page has no two-person view. E33's S9 names "mobile parity and the two-person view (E34)" (`E33-retirement-plan.md:134`); S21 is the first half only. The two-person view is out until web ships it (E34 C4 and C7; C3 household is built but switched off). Joint lines showing the person's share are on web's page today (E34 C1, `RetirementPlanner.tsx:1122-1132`), so they are in.
- Web's page shows no pot list, no "Your details", no "UK pension rules" and no take-home effect, so S12's `PotList`, `PensionDetails`, `PensionRules` and `ContributionWhatIf` are not on this screen. Their doc comments saying S21 uses them are corrected in PR B. What S21 reuses from S12 is the contribution input's rules and words (below).
- Navigation edits stay inside `app/(app)/page/[key].tsx` and the end of `shell.ts`. `navItems.ts:154`, `pageSwitches.ts` (`retirement` follows `pension`, `:26-28`) and `ownerPageFor` do not change.

**Scope**

| In S21 | Linked "on the website" | Out |
| --- | --- | --- |
| Header line, hero with its prompts and `explain`, the refusal line, strip of four | "Add your year of birth" (web's Profile, `SALARY_WEB_ROUTE`) | The two-person view (E34) |
| What-if: retirement age, plan to age, contribution (percentage with the pay-that-counts switch, or extra pounds a month), growth case, tax-free cash; the result with its note and State Pension age row | | Sorting on the three tables (fixed order: lower, middle, higher; age order) |
| "Pot each year" as a one-series chart with its sentence and "Show data" | | The stacked "Paid in" and "Growth" areas, axes, tooltip and "Retirement" chip (the two series stay in "Show data") |
| "Counted towards retirement" line; "Assumptions, pots and year by year" drawer with the case list and the year list | | Housing override, cash savings rate and rent growth (no control on web either; never sent) |
| "What happens to unused pension savings"; "Pensions when you are self-employed" (self-employed only); the MoneyHelper line | | A "changes" budget line status (no control on web; a saved one is kept and sent back) |
| "Your plan details": the whole form, joint lines at the person's share, accounts that count, "Save plan" | | |
| Pension's "Open your retirement plan" opens this page; this page's two Pension links open the app's Pension page | | |

**Engine moves first (S5 method).** Characterisation tests pin web's results and pass unchanged after; web's copies are deleted and web calls the engine; Stryker on the new files. `RetirementPlanner.test.tsx` (52 cases) and `retirementInput.test.ts` stay green with no expected value edited.

`packages/finance-engine/src/retirement-page.ts` (`retirementArgsFromRows`, `selectRetirementPage`, `selectRetirementScenario`, `retirementPlanSaveBody`, the two rule line builders) takes:

- `retirementInput.ts:33`, `:39-55`, `:58-72`, `:79-93`, `:96-98`: the whole file (employment type narrowing, the whole-number birth year rule at `:84-87`, the self-employed flag). Web keeps a thin re-export.
- `app.retirement.tsx:83-85` (budget rows through `budgetEntryFromRow`), `:36` (the version), `:102-112` (which save message shows).
- `RetirementPlanner.tsx`, formatting and selection:
  - `:129-141` whole pounds, the minus sign, "£0" never "~£0"; `:137`, `:283`, `:356`, `:426` percentage text; `:269-281` month name; `:307-310` tax year words; `:347-353` signed estimate.
  - `:146-147` after tax or before tax; `:435-445` build then calculate, failing soft.
  - `:464-470` growth and inflation fallbacks and the case label.
- `RetirementPlanner.tsx`, the saved figures:
  - `:633-661` hero label, the missing-facts sentence (`:372-383`), which action, the target subline.
  - `:668-713` the strip: the tax word, the State Pension age chosen (`:671`), which amount (`:678`, `:689`), `Math.ceil` on the mortgage end age (`:709`), the housing subtext (`:364-370`, `:708-712`).
  - `:789-791` subtitle; `:802` the `explain` sentence.
  - `:568-571`, `:781`, `:974-978` the counted series and its line.
- `RetirementPlanner.tsx`, the what-if:
  - `:475-492` the seed; `:499-511` the overrides, with plan-to-age clamped to retirement age plus one (`:501`, `:779`) and which contribution applies (`:503-508`).
  - `:775-777`, `:833-834`, `:842-843`, `:857-858`, `:886-888` input bounds and steps.
  - `:720-733` which income, difference, State Pension age figure, tax and lump sum.
  - `:736-740` change from the saved plan, hidden when it rounds to £0.
  - `:741-743` the annual allowance comparison. It reads the wall clock through `resolveUkTaxYear()`; the move passes `now`, which gives the same value.
  - `:745-771` the five note sentences; `:815-822` basis and summary; `:941-951` result label and row.
  - `:956` the chart shows from three points.
- `RetirementPlanner.tsx`, the drawer: `:150-187`, `:190-267` rows and which columns show (`:167`, `:195-197`, the `?? 0` fallbacks at `:203-205`, `:252`, `:257`); `:290-304` `workplaceNote`; `:321-341` `incomeTaxNotes` with `:312-314`; `:991-994`, `:1003-1005`, `:1010-1016` sentences and the link label; `:878` the pay-that-counts sentence.
- `RetirementPlanner.tsx`, the form:
  - `:516-553` seeds (status defaults to "continues" at `:538`, rates times 100 at `:544-550`).
  - `:385-408` parsing; `:586-600` the four checks and their sentences.
  - `:603-628` the body (divide by 100 at `:610-614`, the target choice at `:616-627`).
  - `:563-566`, `:1113-1132` budget lines at the person's share with the share words; `:1246-1259` the accounts list, label and hint; `:1279-1295` which message shows.
- `RetirementPotChart.tsx:73-86` (`potChartRows`; growth never below £0 at `:84`), `:133-136` (today's row exact, later years estimates), `:226-230` (the summary sentence), `:54-61` (words). `evenTicks` and `zeroBasedAxis` (`:92-131`) are axis drawing and stay in web.
- `UnusedPensionSavings.tsx:34-41`, `:44-58`, `:61-63`, `:66-96` (every line; `Math.round(rate * 100)` at `:82`), `:113-114` and `:124-129` (which notice).
- `SelfEmployedPensions.tsx:30-33`, `:36`, `:39-56` (every line; the £80 example through `reliefAtSourceGross`).
- `WorkplaceSalaryNotSet.tsx:8` (the sentence).
- `apps/web/app/utils/roundEstimate.ts:11-12` (`formatEstimate`). A sentence that carries a figure takes the caller's pound formatter, as `contributionSliderHelper` does (`pension-page.ts:115`).

One web wording fault was carried unchanged by the move (`:994` said "after income tax" even when income tax is refused), and is now fixed on web and phone together (ruling 6, done in S21 PR C).

Narrow entry `@flump/finance-engine/retirement` (`retirement-entry.ts`, an `exports` row in `package.json` as `./pension`), with `retirement-entry.test.ts` as `debt-entry.test.ts`. Measured on 4 December 2026, `retirement.ts`, `retirement-input.ts` and `retirement-tax.ts` reach no `test-vectors`, `tax-year-verification.ts`, `uk-take-home.ts`, `uk-what-if.ts`, `pension-page.ts`, `picture/build.ts` or `health-score.ts`. The test pins all seven. The page's own rules are not re-exported from the package root, so web's shared engine chunk, which every route loads, does not carry them (re-exporting them added 6.7 KB to Net worth history's first load); web's Retirement files import the entry, and `formatEstimate` sits in `round-estimate.ts` for web's shared `roundEstimate.ts`. To keep `pension-page.ts` out, `MAX_CONTRIBUTION_PERCENT`, `contributionInputMax`, `contributionMonthlyHint` and `contributionSliderHelper` (`pension-page.ts:79-129`) move to a small `contribution-phrases.ts` that `pension-page.ts` re-exports, as `real-rate.ts` was split for S12. The page is added to `apps/web/app/features/explainedFiguresCopyParity.test.ts` only if a working is added; web's hero uses `explain`, not a working.

Existing calls reused: `buildRetirementPlanInput`, `calculateRetirementPlan`, `retirementBudgetLines`, `doesAccountCountTowardsRetirement`, `selectRetirementCountedSeries`, `toSnapshotRows`, `budgetEntryFromRow`, `applyBudgetEntryShare`, `resolveBudgetEntrySharePercent`, `workplacePensionFromProfile`, `workplaceSalaryNotSet`, `contributionMonthlyFromPercent`, `getUkTaxYearRules`, `resolveUkTaxYear`, `UK_QUALIFYING_EARNINGS_LOWER` and `UPPER`, `UK_PENSION_INHERITANCE_RULES`, `arePensionInheritanceRulesInForce`, `UK_SELF_EMPLOYED_PENSION_RULES`, `reliefAtSourceGross`, `getUkPensionAllowances`, `getUkStatePensionRules`, `roundEstimate`, `selectChartFractions` (`@flump/finance-engine/accounts`).

**Screens**

- **Retirement** (`flump://page/retirement`), in web's order. The header title is "Retirement plan" (web's page title; More's row stays "Retirement").
  1. "Estimates in today's prices, after income tax." (or "before tax.").
  2. Hero "Estimated yearly income from age 67" with "Unverified estimate", the target subline and `explain`. Otherwise "To see an estimate, add ..." with "Add your year of birth" (website) or "Add your plan details" (scrolls to the form), or the cannot-be-worked-out line.
  3. The refusal line when income tax is refused.
  4. Strip of four, stacked at 390: "State Pension" (or "Not included yet"), "From pensions", "From ISAs and savings", "Housing in retirement".
  5. "Show what-if: change your plan", closed with web's summary. Typed "Retirement age" and "How long should your money last?" (with the "Until age" prefix and no helper line). Then "Your contribution" as a typed percentage in half steps with the helper and the "Base contributions on pay that counts for your pension" switch and its tip; or, with no saved salary, "Extra monthly contribution". "Growth case" and "Tax-free cash" as `OptionList`. The result with its note sentences and the "From State Pension age (67)" row. "Pot each year". "Counted towards retirement". The drawer "Assumptions, pots and year by year".
  6. "What happens to unused pension savings" (closed).
  7. "Pensions when you are self-employed" (closed, self-employed only).
  8. The MoneyHelper line.
  9. "Your plan details" with web's description, fields, helper lines and the GOV.UK link, then "Save plan".
- **Pension** (S12): `links.retirement` becomes `onOpenRetirement`, which navigates to `/page/retirement`. The label is `RETIREMENT.link` (`copy/pension.ts:60`); `linkOnWebsite` and `RETIREMENT_WEB_ROUTE` (`page/[key].tsx:33`) are removed.
- **States:** as S12: skeleton after 200ms, error with Try again (never the prompt state), terms, out of step. The page has no empty state of its own: the hero's prompts are it. The page sits inside `OfflineReading` under `SavedFiguresFrame`; offline, "Save plan" and the form's controls are hidden (the saved values read as a list) and the what-if stays. Offline with no sealed plan: `Offline` (ruling 1). 48 by 48 targets, AA in both themes, 200% text, 320 points.

**Data.** No new endpoint or contract change.

- **Reads.** `/accounts`, `/account-details`, `/user-profile`, `/budget-entries` (all sealed by S7), and new `GET /retirement-plan`. A person with no saved plan gets the default plan with a null `updatedAt` and no ETag (`retirement.controller.ts:22-25`).
- **New `src/data/retirementPlan.ts`.** `AppRetirementPlan` is a loose pick of `RetirementPlanDto` without `userId` (the cache holds no id of the person, `offlineCache.ts:23`); `queryKeys.retirementPlan()`; `useRetirementPlan`; `useSaveRetirementPlan`.
- **The save.** `PUT /retirement-plan`, the body from the engine's `retirementPlanSaveBody`, parsed by the strict `UpsertRetirementPlanRequest` before sending. `If-Match` comes from `ifMatchFor(plan.updatedAt)` (`profile.ts:94`) and is left off for a first save. One save at a time, as `useSaveProfile` (`profile.ts:166`).
  - A 412 reads the plan again; the form restarts from the fresh plan with the out-of-step line and nothing is saved.
  - On success the answer goes into the query and the query is invalidated, so the sealed copy follows. A hand-set value can be sealed, beside the next read's save, but each save first parses every read through its own schema (`CACHED_READS[name].schema`) and leaves out one that fails, so a hand-set plan is sealed only as `AppRetirementPlan` (no `userId`).
  - The body never names `housingOverride`, `cashSavingsNominalRate` or `realRentGrowthRate`: web sends none, and the server keeps what is saved (`retirement.service.ts:94`). A test asserts their absence.
  - A saved "changes" status goes back unchanged, as web (`:538`, `:625`).
- **Profile.** `PensionProfile` (`profile.ts:49`) lacks `birthYear`, `housingStatus` and `monthlyHousingCost`. A `RetirementProfile` pick beside it adds them, as `parsePensionProfile` does.
- **Hook.** New `src/features/retirement/useRetirementData.ts`, as `usePensionData.ts`, with `now` read once per screen.
- **Offline cache.** Ruling 1. The plan's saved time stays its own: the shared oldest time and the 7-day check that wipes the cache are the five required reads' alone. The Retirement page judges its plan (`OfflineReading`'s `ownSavedAt`): its notice gives the older of the plan and the five, and past 7 days the plan is dropped and this page alone shows `Offline`, the five staying.

**Components.** New, each with the colocated set and a gallery entry:

- `RetirementWhatIf` (inputs and result; takes the engine's scenario as props).
- `RetirementPotChart` (one-series `ChartFigure` of the engine's pot by age through `selectChartFractions`, web's summary sentence, the end label, then "Show data" as a `DataList` of age, "Estimated pot", "Paid in", "Growth", as `SavingsWhatIf.tsx:226-248`).
- `RetirementYearList` (the case list and the year list).
- `RetirementPlanForm`, `RetirementBudgetLines`, `RulesDrawer` (finished lines, headings and links; serves both rule drawers), `MoneyHelperGuidance`.
- Screen `src/screens/Retirement/`.

Changed: `HeroFigure` gains `explain` (it has none today, `HeroFigure.tsx:36-71`; ruling 3). Reused: `HeroFigure`, `KpiStrip`, `ScenarioZone`, `ProjectionNotice`, `ChartFigure`, `CollapsibleDrawer`, `DataList`, `OptionList`, `Switch`, `InfoTip`, `WholeNumberInput`, `PercentInput`, `CurrencyInput`, `FormField`, `InlineAlert`, `ErrorState`, `SavedFiguresFrame`. Laws: colocated components, semantic tokens, `KpiStrip`, saved and scenario apart, no money arithmetic in `apps/mobile/src`. Web keeps `SimulatorSplitLayout`; the phone stacks controls over the result inside `ScenarioZone`, as S12.

**Copy.** `src/copy/retirement.ts`, word for word from the web files above and `MoneyHelperGuidance`, pinned by a new `apps/web/app/features/retirement/retirementCopyParity.test.tsx` beside `pensionCopyParity.test.tsx`. Sentences the engine now builds are compared through the engine on both sides. en-GB, no em dashes. Typed inputs are "ballpark figures"; what Flump works out is an "estimate". Mobile-only words: the loading, error and out-of-step lines, the website link names, and the read-only form's heading offline.

**Tests**

1. Engine: characterisation before and after with no expected value edited; by-hand values for each moved sum (the plan-to-age clamp, growth never below £0, the hidden £0 change, the mortgage end age rounded up, rates divided by 100, a joint line at 50%); the reach test; Stryker survivors triaged.
2. Phone equals web: the owner, renter and `pension-only` fixtures and a self-employed one through both paths, each figure compared, with by-hand figures in `Retirement.test.tsx`.
3. Jest per state. A what-if input sends no request (counted) and moves no hero or strip figure. "Not included yet" and the refusal never show £0. Offline hides the save. A 412 saves nothing. The PUT body's omitted keys. A first save sends no `If-Match`.
4. Cache: an envelope without the plan still restores the five; a stale or unparseable plan drops only the plan; `userId` is never in the file.
5. Maestro, local only: `retirement.yaml` (hero, open the zone, type a retirement age, result shown, hero unchanged, a rules drawer, change the plan-to-age, save, hero updated). The fixture server gains `GET` and `PUT /retirement-plan` with the version check. `pension.yaml` follows the link into the app.
6. Lint, types, `check:laws`, knip, web's visual run for PR A (expect no changed shot), the functionality map if a mobile section is listed.

**Parity log.** Close or update the rows of 14 Nov (#714, rounding), 17 Nov (RD6, the link to the retirement plan), 19 Nov (zones closed; one housing figure in Retirement), 20 Nov (`MoneyHelperGuidance`), 4 Dec (S12 PR C, the website link). New rows: the engine moves (no web change), then the screen with its linked and out lists and the one-series chart.

**Open questions, with the rulings taken (4 December 2026)**

1. Does the plan join the sealed cache? The cache is all or nothing (`offlineCache.ts:20-21`, `:104-108`) and only Home starts the five reads (`useHomeData.ts:25-26`), so a required sixth read that only this page fetches would make every page show `Offline` after any session in which Retirement was not opened. Ruling: yes, as an optional sixth read. `CACHED_READS` gains `optional`; a missing, stale or unparseable optional read is skipped, not fatal; the shell fetches the plan quietly once Home's reads succeed; offline without it, this page alone shows `Offline`. `security-reviewer` reads the change, since the plan holds ages and a State Pension forecast.
2. Sliders. Ruling: typed inputs with web's bounds (S11, S12). Ages are whole numbers; the percentage keeps half steps up to `contributionInputMax`; the extra monthly amount is whole pounds from £0 to £2,000 with no £50 step. Out of bounds shows a line and no figure.
3. The hero's `explain` sentence. Ruling: `HeroFigure` gains `explain`, an `InfoTip` beside the label, as `KpiStrip` has (`KpiStrip.tsx:42`).
4. The year-by-year table (six columns, about forty rows). Ruling: one block per age inside the closed drawer: the age as heading, then web's column names as label and figure pairs; the tax columns are left out when refused, as web.
5. Which contribution helpers the entry carries. Ruling: the four move to `contribution-phrases.ts` (above), so the retirement entry does not reach the take-home what-if.
6. `:994` says "after income tax" when tax is refused. Ruling: PR A moves it unchanged. A separate commit, signed by a fable decider, makes the sentence follow the refusal on web and phone together, with a parity log row.
7. A body the contract refuses that web's four checks let through (a retirement age of 12: web shows the server's error). Ruling: the phone shows its own save-failed line and sends nothing. A deliberate difference, logged.
8. Links to the Pension page ("Change them on the Pension page", "Add your salary on the Pension page"). Ruling: they open the app's Pension page; web's `#pension-details` anchor has no twin, so the page opens at its top.

**Tax sign-off.** No figure is new or changed. An independent fable decider confirms the values the screen shows before each PR merges:

- Income tax in retirement on one tax year's allowances and bands (`retirementYearIncomeTax`, `resolveUkTaxYear`); the Scottish refusal and its before-tax fallback.
- The 25% tax-free part and the lump sum allowance (`ufplsTaxFreePart`, `taxFreeLumpSum`, `lumpSumAllowanceGbp`).
- The State Pension amount, tax year and minimum qualifying years (`calculateRetirementStatePension`, `getUkStatePensionRules`).
- The annual allowance sentence (`pensionAnnualAllowance`); the qualifying earnings band; the employer National Insurance sentence (`workplaceNote`, `passEmployerNi`).
- Every line of the inheritance rules (`UK_PENSION_INHERITANCE_RULES`: status, dates, 40%, both thresholds, the taper, age 75, the lump sum and death benefit allowance, `checkedOn`).
- Every line of the self-employed rules (the £80 example, `basicAmountGbp`, the Class 2 threshold and weekly rate).
- The "Unverified estimate" lead in both places.
- The growth cases and inflation defaults (`DEFAULT_RETIREMENT_GROWTH_CASES`, `DEFAULT_RETIREMENT_INFLATION_RATE`): assumptions, not tax values.

**PR split and estimate.** 6.5 agent-days (the list said 5; the extra is the engine move of a 1,300-line planner and the cache change).

- **PR A, engine moves (2.5 days):** `retirement-page.ts`, `contribution-phrases.ts`, the entry, reach and characterisation tests, web calling them, and this section. No mobile file and no visible web change.
- **PR B, the page read-only (2.5 days):** the plan read, the optional sealed read, the screen through the MoneyHelper line, "Your plan details" as a read-only list, the Pension link, the fixture route, the flow's first half. Opens after A merges.
- **PR C, the form and save (1.5 days):** `RetirementPlanForm`, `useSaveRetirementPlan`, conflict handling, the flow's second half. Opens after B merges; it shares `src/screens/Retirement/` with B, so it is not run in parallel.

### 9.10g S14. Calculators

Specified 4 December 2026 by a Fable planning agent. The thread building it took the recommended answer to each open question the same day (rulings at the end). Every tax figure and legal sentence below is signed by an independent fable decider before its PR merges.

**Goal.** More's "Calculators" row shows web's catalogue (`apps/web/app/routes/tools._index.tsx`, `tools.$slug.tsx`, `packages/ui/src/tools/toolCatalog.ts`) as native screens: the same eight tools, names, order, figures, words and refusals. Facts only, no recommendation; neither side of a comparison is named the better one.

**Fixed**

- One column, the outcome above the inputs (parity log, #673). One headline and at most two supporting figures; workings behind closed drawers (#703).
- Every figure, clamp, limit, starting value and state choice comes from the engine. No money arithmetic and no tax threshold in `apps/mobile/src`.
- Nothing is read, saved or sent: no request, no onboarding seed (`persistOnboardingSeed` is web only). Starting values are web's examples, never saved figures, except the one hand-over from Pay (ruling 6).
- "Unverified estimate" and each refusal line show where web shows them, never £0.
- Debt in apricot, tax in violet, no red, no warning icon; a cash loss shows a minus sign in the default ink (`Section24Calculator.tsx:144-146`).
- `navItems.ts` does not change: the row stays `tools`, "Calculators" (`navItems.ts:178`).

**Scope**

| In S14 | Linked "on the website" | Out |
| --- | --- | --- |
| The list: eight tiles in `TOOL_SLUGS` order with web's titles, descriptions, domain colours and icons | Each tool's guide and common questions (`toolGuides.ts`), at `/tools/<slug>` | "Interactive preview" button, breadcrumbs, meta titles, slug aliases and redirects |
| All eight tools, each with its drawers and notice | The pay rise curve chart (ruling 5) | Marketing's short forms (`shortForm`) |
| Debt's "Compare paying off early with saving" and Mortgage's "Overpay or save" open the app's tool | Debt's "UK debt calculators" drawer (`DebtContainer.tsx:399`) | Signed-out use (S17, built in 9.10k) |
| Pay's "The next £1,000" link opens the pay rise tool, started from saved pay | | The explorer as a tab inside Pay's zone |

**Engine moves first (S5 method).** Characterisation tests pin web's results and pass unchanged after; web's copies are deleted and the web components call the engine with no figure or pixel change; Stryker on the new file. New `packages/finance-engine/src/calculator-tools.ts`, one function per tool that takes the typed values (empty allowed) and returns limits, cleaned inputs, state and figures. It takes, from `packages/ui/src/calculators/`:

- **Debt methods** (`DebtSnowballCalculator.tsx`): `formatPayoffDuration` `:122-130` (a second copy of `debt-page.ts`'s; one stays); limits `:132-134`; `STARTING_DEBTS` `:150-153`; `amount` `:157`; the rows sent to the engine with the 100% rate cap `:259-270`; `bothPaidOff` `:277`; the total `:279` and `nothingOwed` `:280`; the earlier date and which caption `:300-316`; the card choice in `methodCard`; the announcement's branches `:97-116`.
- **0% deal** (`ZeroPercentCliffCalculator.tsx`): limits `:69-72`, `clampMonths` `:74-75`, the floors `:111-113`, `minimumClears` `:119`, `nothingOwed` `:120`, the hidden third card.
- **Overdraft** (`OverdraftCostCalculator.tsx`): limits `:53-54`, floors `:87-88`.
- **Mortgage or ISA** (`MortgageVsIsaCalculator.tsx`): limits `:76-81`, `clampTerm` `:83`, floors `:132-136`, the size of the difference (`Math.abs`, `:233`), `showSooner` `:237`, which caption (balance or extra at zero).
- **Student loan** (`StudentLoanCalculator.tsx`): limits `:78-79`, floors `:123-124`, known, no repayment due or refused `:135-143`, `nothingOwed` `:145`, `repaid` `:146`, the worded outcome and reason `:147-156`, the rate rounded whole `:34`.
- **Section 24** (`Section24Calculator.tsx`): limits `:74-78`, `clamp` `:106`, the fixed 100% ownership share `:136`, the carried forward rule `:251`.
- **Income above £100,000** (`TaxTrapCalculator.tsx`): limits `:91-92`; `CHILDCARE_LIMIT` `:93` and the taper start read from the rules `:174` (the engine hands over the finished sentences); `NEXT` `:94`; the year and banner choice `:132-136`; the contribution cap `:138-139`; the Scottish refusal and fallback region `:148-155`; tax plus NI `:168`; the sign flip `:171`; the 50p rules `:172-173`; `childcareOver` `:176`; `pctDigits` `:101`.
- **Pay rise** (`MarginalRateExplorer.tsx`): defaults `:103-116`; `DELTA_GROSS`, `CURVE_MAX`, `EXTRA_PENSION_START` `:118-120`; `parseStudentLoanPlans` `:131-134`; `explorerScenario` with its floors and the children rounding `:140-155`; the refusal and worked region; `loanLeftOut` `:313`; the threshold filter `:326`; `inRange` `:345`; pence or none `:346`. From `patterns/TakeHomeDeltaPanel/TakeHomeDeltaPanel.tsx`: `hasPence` `:81`, the pence rule, rows above zero. From `apps/web/app/features/take-home/components/NextPoundExplorer/NextPoundExplorer.tsx:36-49`: `nextPoundSavedValues`, with the pension pounds from the percentage (`:45`).

Narrow entry `@flump/finance-engine/calculators` with a reach test as `pension-entry.test.ts`: it may reach `debt-payoff.ts`, `mortgage.ts`, `section24.ts`, `uk-what-if.ts`, `uk-take-home.ts` and `tax-signoff-table.generated.ts`; no `test-vectors`, no `retirement.ts`, no `picture/build.ts`. The S13 blocker is gone: `tax-year-verification.ts` reads only the generated table (PR 1062), as S12's ruling 1 found.

Existing calls reused: `compareAvalancheAndSnowball`, `calculateZeroPercentCliff`, `calculateOverdraftCost`, `evaluateUkStudentLoanOrRefusal`, `calculateMortgageVsIsa`, `calculateSection24LandlordTax`, `whatIfGrossChange`, `whatIfSacrificeChange`, `scenarioWithPublishedRates`, `scottishRatesRefusal`, `availableStudentLoanPlans`, `studentLoanThresholdNotPublishedNotice`, `getUkTaxYearContext`, `ratesContextForYear`.

**Screens**

- **Calculators** (`flump://page/tools`): web's title and line, without "No account needed" (ruling 1); eight rows, each an `IconTile` in its domain colour, title and description, one control.
- **A tool** (new route `app/(app)/calculators/[slug].tsx`; an unknown slug shows the not-found page): title and description once; the outcome block; the inputs; the closed drawers; the one `ProjectionNotice` (Section 24, pay rise and income above £100,000 with the "Unverified estimate" lead; the last two with `TaxRatesStatusBanner`); "Guide and common questions on the website".
- Per tool, web's cards: debt methods (date, two interest figures, "Show details" as a list; up to six debts, added, edited and removed in place); 0% deal (payment, left after minimums, first-year interest, hidden when minimums clear it); overdraft (a year's interest, the monthly line as caption); mortgage or ISA (the difference under its one fixed label, then both sides); student loan (the worded outcome, the monthly repayment, or the engine's line alone); Section 24 (tax, cash left, share, the carried forward sentence); income above £100,000 (web's three cards, the before and after facts in "Show details", the childcare line); pay rise (take-home from the next £1,000, the deductions list, the extra pension sentence, the left-out loan line).
- **States:** no loading, empty or error state, since nothing is read. The result is announced once inputs settle, in web's words (`*Announcement`). Offline: ruling 7. 48 by 48 targets, AA in both themes, 200% text, 320 points.

**Data.** No endpoint, contract change, query or cache entry. The Pay hand-over passes the saved pay facts the Pay screen already holds.

**Components.** New, each with the colocated set and a gallery entry: `ToolList`, `ToolOutcome` (headline, up to two supporting figures, text or money), `ToolInputs` (a field per engine limit), `DebtRowsEditor`, `DeductionsList`, and screens `src/screens/Calculators/` and `src/screens/Calculator/`. Reused: `IconTile`, `CurrencyInput`, `PercentInput`, `WholeNumberInput`, `SelectField`, `OptionList`, `Switch`, `CollapsibleDrawer`, `DataList`, `ProjectionNotice`, `TaxRatesStatusBanner`, `StatusBadge`. Not used: `HeroFigure` and `KpiStrip`, which are for saved figures (web uses plain outcome cards for the same reason). Wiring: `page/[key].tsx` renders the list for `tools`; Debt, Mortgage and Pay links become in-app. New `src/navigation/toolItems.ts`, plain data as `navItems.ts`, since the app does not depend on `@repo/ui`. Laws: colocated components, semantic tokens, saved and scenario apart, one tax engine.

**Copy.** `src/copy/calculators.ts`, word for word from each tool's `*_COPY`, `TaxTrapCalculator/copy.ts`, `EXPLORER_COPY` and `DELTA_PANEL_COPY`, pinned by a new `calculatorsCopyParity.test.tsx` in `apps/web`. Mobile-only words: the website link and the Pay hand-over line. Typed inputs are "ballpark figures"; what Flump works out is an "estimate".

**Tests**

1. Engine: characterisation before and after with no expected value edited; by-hand values for each moved rule, each clamp on its edge; reach test; Stryker survivors triaged.
2. Slug match: a web Vitest test compares `toolItems.ts` with `TOOL_CATALOGUE` (slug, title, description, order, domain, icon), as `mobileNavParity.test.tsx`.
3. Phone equals web: each tool's example values through both paths, with by-hand figures in each screen test.
4. Jest: no request sent by any tool (counted); refusals show no figure; at most three figures in the first view; no red token; the Pay hand-over changes no saved figure.
5. Maestro, local only (`bun run test:e2e:android`): one flow `calculators.yaml` (list order, open overdraft, type a balance, result changes, open pay rise, drawer).
6. Lint, types, `check:laws`, knip, the mobile bundle check, web's visual run for PR A (expect no changed shot).

**Parity log.** Close the rows of 13 Nov (explorer and public tool), 14 Nov (#673, #689, #703: reworded, since web's button is now "Interactive preview" and the app has none). Update S11's and S13's linked lists. New rows: the engine move, then each screens PR with its linked list and the chart difference.

**Open questions, with the rulings taken (4 December 2026)**

1. Signed in only? Ruling: yes; S17 is the signed-out part, and may reuse these screens.
2. What replaces the "Interactive preview" button? Ruling: nothing, the reader is already signed in. No invite or preview link.
3. Guides and common questions. Ruling: the website, one link per tool; about 250 lines of text stay out of the app.
4. All eight in S14? Ruling: yes; seven are thin over one engine call each.
5. The pay rise curve chart (`ChartFigure` has no axes, thresholds or zones). Ruling: no chart in S14, with "See the chart on the website"; a native chart is about 1.5 agent-days and goes to the owner as a design call.
6. Starting values. Ruling: web's examples everywhere, and saved pay only when opened from Pay, as web's `nextPoundSavedValues`; a deliberate difference from web's in-zone tab, logged.
7. Offline. Ruling: the tools work with no connection and without `SavedFiguresFrame`, since they show no saved figure.
8. Sliders. Ruling: typed fields with the engine's limits; a value above the limit is held at the limit, as S11 and S12.
9. Pinning. Ruling: the outcome stays in view while inputs scroll only when it takes under a third of the screen; at 200% text it scrolls.

**Tax sign-off.** No figure is new or changed. A fable decider confirms: student loan thresholds, rates and write-off years per plan, and both refusal lines; Section 24's 20% credit, its cap, the £1,000 property allowance and the sole-owner, England rates assumption; the taper start, the Personal Allowance before and after, the £100,000 childcare line and the £60,000 contribution input ceiling (whether it is a tax value); the pay rise parts (Income Tax, NI, student loan, Child Benefit charge) and the Scottish refusal; the 0% tool's minimum of 2% or £25; the example rates (39.9% EAR, 24.9% APR, 7% ISA growth) as assumptions; each "Unverified estimate" lead.

**PR split and estimate.** 5 agent-days. One implementer at a time, so one PR at a time, each on main after the last merges.

- **PR A, engine (1.5 days):** `calculator-tools.ts`, the entry, tests, web's components calling it, this section. No mobile file.
- **PR B (1.5 days):** the list, the route, shared components, and the four debt and mortgage tools; Debt and Mortgage links.
- **PR C (1 day):** student loan, Section 24, income above £100,000.
- **PR D (1 day):** pay rise and the Pay hand-over.

### 9.10h S22. Mortgage estimates

Specified 5 December 2026 by a Fable planning agent. Decisions: settled the same day by an independent fable decider (rulings under "Open questions"). The stamp duty figures and every legal sentence below are signed by an independent fable decider before their PR merges.

**Goal.** "Mortgage estimates" on the Mortgage screen and "See mortgage estimates" on Savings open a native screen that shows web's `/app/mortgage-estimates` (`apps/web/app/containers/mortgage/MortgageEstimatesContainer.tsx`) for the same rows: the same figures, order, words and states. Facts only, no recommendation. Nothing on the screen says what a person can afford or should borrow, and it reads the same for a renter as for an owner.

**Fixed**

- The saved figure ("Left each month before housing") sits above; the tools sit in one `ScenarioZone` underneath. Scenario inputs are never stored, send no request and change no saved figure (9.11).
- Every figure, default, fallback, limit, rounding and state choice comes from the engine. No money arithmetic, rate band or tax band in `apps/mobile/src`.
- Stamp duty comes from `calculatePropertyTransactionTax` through the solver only. The place is never prefilled (E39 MA7). The zone's notice leads with "Unverified estimate." while a tax figure shows.
- No tax figure, rate band or multiple is new or changed. The November 2026 loan to value bands, the 4 to 4.5 multiples, the 25-year default term and the 1 point change are web's.
- The word "affordable" appears nowhere (`MortgageEstimatesContainer.test.tsx:76`). Renting is never worded as lesser: "Current rent" is a plain fact beside the figure.
- No red and no warning icon; a negative "left each month" shows a minus sign in the default ink.
- One column, the outcome above the inputs (parity log, #673); typed fields in place of sliders, as S11, S12 and S14.

**Scope**

| In S22 | Linked "on the website" | Out |
| --- | --- | --- |
| Hero, strip of three, "Your details" with the two switches and the current housing fact | Buy to let yields while offline (tax records are not sealed) | Page illustration (redesign Q7) |
| "Model a mortgage": From a monthly payment, From income, If rates change | | Loan to value milestones: web's Mortgage page no longer shows them (`LtvMilestones` is imported by nothing; `MortgageContainer.test.tsx:390,402,1355` assert the drawer is absent) |
| "Stamp duty estimate", closed, with the tool's price or a typed one | | Web's sliders and their moving maximums |
| Mortgage's and Savings' links open the app's screen; buy to let yields on Mortgage (PR D) | | A More row: web has no nav item for this page |

**Engine moves first (S5 method).** Characterisation tests pin web's results before and after with no expected value edited. Web's copies are deleted and web calls the moved code with no figure, word or pixel change. Stryker runs on the new file. New `packages/finance-engine/src/mortgage-estimates-page.ts`, not re-exported from the engine root (web's first-load weight). It takes:

- **Container:** `toNumber`; the housing room for the two switches; the residential mortgage pick, as it is (question 6); `savedSalary`; saved balance, rate and term in months; `defaultMonthlyPayment` and its rounding; the `savedScenario` defaults; `budgetInput` with the term rounded to months; `incomeInput`; `stampDutyFromEstimate` per active tool; the rate change loan and rate fallbacks; `showsStampDuty`; the hero and strip rounding.
- **Stamp duty** (`StampDutyEstimate.tsx`): `asksFirstTimeBuyerQuestion`, `stampDutyTaxAnswers`, `solutionTax`, `estimateStampDuty`, `stampDutyFromEstimateFigures`, `formatLongDate`, `formatTax`, `taxLabel`; which prompt, the figure or range and which short-deposit note.
- **From a monthly payment** (`LoanFromPaymentTool.tsx`): the rate table's month label; whether the deposit panel starts open; the band in use, the above 90% state and the stale flag; which rate helper line; the figure or range; the deposit row with loan to value rounded whole; which prompt; the field limits (rate 0 to 12, term 5 to 40).
- **From income** (`IncomeMultipleTool.tsx`): the 0 to 10 multiple rule; `hasIncome`; the figure or range; the deposit row; the note's parts.
- **If rates change** (`RateChangeTool.tsx`): `formatMonthYear` (a second copy of `formatIsoMonthYear`; one stays); "point" or "points"; which note; the 0.25 to 5 limits.
- **Housing room** (`HousingRoomSummary.tsx`): which housing label, and the estimate flag.

One call, `selectMortgageEstimatesFromRows`, builds the saved half from the four reads through `selectBudgetFigures`, as `selectBudgetPageFromRows` does. Web builds its figure through `buildWorkspacePicture`, which no mobile entry may reach, so a test holds the two equal for every sample household.

Narrow entry `@flump/finance-engine/mortgage-estimates` (`mortgage-estimates-entry.ts`) with a reach test as `budget-entry.test.ts`. It may reach `mortgage-affordability.ts`, `property-price-solver.ts`, the property transaction tax, `mortgage-rate-assumptions.ts`, `mortgage.ts` and the budget figures and housing room selectors. It may not reach `test-vectors`, `tax-year-verification.ts`, `uk-take-home.ts`, `health-score.ts` or `picture/build.ts`.

Existing calls reused: `selectHousingRoom`, `calculateBudgetLoanEstimate`, `calculateIncomeMultipleRange`, `resolveEstimateTermMonths`, `solvePropertyPrice`, `calculatePropertyTransactionTax`, `isMortgageRateTableStale`, `roundEstimate`, `MORTGAGE_ESTIMATE_STANDALONE_NOTICE`.

**Screens**

- **Mortgage estimates** (`flump://page/mortgage-estimates`, through `app/(app)/page/[key].tsx`; mapped to the mortgage area as web's `areaFor.ts`): title and description once.
- **Saved figures:** hero "Left each month before housing" with its explanation; a strip of three ("Take-home pay", "Essentials without housing", "Debt payments"), stacked at 390. "Your details" has "Subtract planned savings" and "Subtract other spending", each with its amount a month, and the current rent, mortgage payment or housing payment with "(estimate)" where the engine flags it.
- **"Model a mortgage":** web's standing notice, then one `ProjectionNotice`. A choice of three tools:
  - **From a monthly payment:** "Estimated loan for this payment", the note and the deposit row; inputs are payment, rate with its helper and the stale-rates line, term, and "Deposit and buying costs" closed.
  - **From income:** "Estimated borrowing range" with its note and row; two incomes, the two multiples with the assumption line, and the same deposit drawer.
  - **If rates change:** web's new-loan mode. Loan and rate fields start from the engine's fallbacks; the result and the higher and lower rows.
- **"Stamp duty estimate":** closed, under the tools. The basis line or a "Property price" field; "Where is the property?"; the first-time buyer question where the regime has a relief; the figure or range; the short-deposit note; the two dates; the not-included sentence.
- **States:** skeleton after 200ms, error with Try again (never the empty state), terms, out of step. Salary or essentials missing: the hero's prompt and "Your details" with its two buttons (question 3); the zone still works from typed figures. Offline: inside `OfflineReading` under `SavedFiguresFrame`; all four reads are sealed by S7, so the screen and its tools work offline. The result is announced once inputs settle, in web's words. 48 by 48 targets, AA in both themes, 200% text, 320 points.

**Data.** No endpoint, contract change or write. Reads `/accounts`, `/account-details`, `/user-profile` and `/budget-entries` through a new `src/features/mortgage/useMortgageEstimatesData.ts` shaped as `useMortgageData.ts`.

**Components.** New, each with the colocated set and a gallery entry: `HousingRoomDetails`, `MortgageEstimateTools`, `StampDutyEstimate`, `RateChangeTool` (question 4), and the screen `src/screens/MortgageEstimates/`. Reused: `HeroFigure`, `KpiStrip`, `ScenarioZone`, `ProjectionNotice` (`lead`), `ToolInputs` and `ToolOutcome` (S14), `OptionList`, `Switch`, `CurrencyInput`, `PercentInput`, `WholeNumberInput`, `CollapsibleDrawer`, `ErrorState`, `Skeleton`. Wiring: the `links.estimates` and `links.mortgageEstimates` props in `page/[key].tsx` become in-app handlers; `MORTGAGE.estimatesOnWebsite` and `ZONE.estimatesOnWebsite` go.

**Copy.** `src/copy/mortgageEstimates.ts`, word for word from the container and the five components, pinned by a new `mortgageEstimatesCopyParity.test.tsx` beside `mortgageCopyParity.test.tsx`. Typed figures are "ballpark figures" in any mobile-only hint, never "rough"; what Flump works out is an "estimate". The one mobile-only wording is question 3's.

**Tests**

1. Engine: characterisation before and after with no expected value edited; by-hand values for each default, fallback and limit on its edge; the rows path equal to the picture path; reach test; Stryker survivors triaged.
2. Phone equals web: the owner, renter and no-salary fixtures through both paths, with by-hand figures in `MortgageEstimates.test.tsx`.
3. Jest: each state; a scenario input sends no request (counted) and leaves the hero unchanged; the switches change the hero and send nothing; the place is never prefilled; the "Unverified estimate." lead shows only with a tax figure; Scotland and Wales show the tax's own name; no figure where the engine refuses; "affordable" is absent; no red token; the tools work offline.
4. Maestro, local only (`bun run test:e2e:android`): one flow, `mortgage-estimates.yaml`, about 1.5 minutes on the Android light leg: open from Mortgage, check the hero, open the zone, type a payment, check the result and that the hero is unchanged, open stamp duty and choose a place. The last total is S11's "about 36 of 45, merge above 38"; measure first, and if the leg is over 38 minutes the steps go into `mortgage.yaml` instead.
5. Lint, types, `check:laws`, knip, the mobile bundle check, and web's visual run for PR A (expect no changed shot).

**Parity log.** Close the rows of 21 Nov (#869, #871, the estimates screen), 22 Nov (stamp duty) and 14 Nov (#648: the deposit timeline has been on mobile Savings since S12, so the "S22" tag goes). Update the linked lists in the rows of 2 Dec (S11) and 4 Dec (S12: "See mortgage estimates" opens the app). New rows: the engine move, each screens PR, the "Open Pay" difference and the residential mortgage pick (question 6).

**Open questions and rulings (fable decider, 5 December 2026)**

1. Buy to let yields on Mortgage (the S13 follow-up). **Taken, as the last and droppable PR D** (about 1 agent-day). `btlPropertyYields` and `rentForPropertyInYear` (web's `features/mortgage/btlYield.ts`) move to the engine, exported from `@flump/finance-engine/self-assessment`; `BtlOverview`'s words are copied. Tax records are never sealed, so offline the section keeps today's website link and shows no yield.
2. Loan to value milestones. **Out**: web does not show them. S11's scope row naming them for S22 is corrected.
3. Web's "Add your salary in Settings" and "Open Settings". **Amended**: on mobile salary is saved on Pay, so the sentence and the button say Pay and the button opens Pay; logged as one wording difference. "Open Budget" opens Budget.
4. The rate change panel. **Taken**: lifted out of `MortgageWhatIf` into `RateChangeTool` with web's two modes; the Mortgage screen's output and tests are unchanged.
5. The tool choice. **Taken**: an `OptionList` of three, as `MortgageWhatIf`; the choice is not stored.
6. The page picks the first mortgage not marked buy to let, while `residentialMortgage.ts` prefers the one linked to the home. **Taken**: the move keeps today's behaviour; a parity log row records the difference, and any change is its own commit, signed by a fable decider, on web and mobile together.
7. Deep link. **Amended**: `flump://page/mortgage-estimates`, the app's convention, with no More row.
8. Maestro. **Taken**: one new flow, measured first.

**Tax sign-off.** No figure is new or changed. A fable decider confirms the three regimes' names and that figures come only from the engine; the first-time buyer question and its hint; the rates-effective and sources-checked dates; the not-included sentence; the "Unverified estimate." lead; and the November 2026 rate bands, the 4 to 4.5 multiples and the 25-year default, each labelled as an assumption.

**PR split and estimate.** 4 agent-days; 5 with PR D. One PR at a time, each on main after the last merges.

- **PR A, engine (1.5 days):** `mortgage-estimates-page.ts`, the entry, tests, web calling it, this section. No mobile file.
- **PR B (1.5 days):** the screen, the data hook, saved figures, "Your details", From a monthly payment and From income; the Mortgage and Savings links.
- **PR C (1 day):** `StampDutyEstimate`, If rates change with the `RateChangeTool` lift, the Maestro flow.
- **PR D (1 day, droppable):** buy to let yields on Mortgage.

### 9.10i S15. Onboarding

Specified 6 December 2026 from web's onboarding (`apps/web/app/routes/app.onboarding.tsx`, `apps/web/app/features/onboarding/**`), Home setup checklist (`SetupChecklist.tsx`), Budget setup wizard (`BudgetSetupWizard.tsx`), and Settings data reset (`DataTab.tsx`) as they are on `origin/main`.

**Goal.** A person who has not finished setting up completes onboarding on the phone in the same four steps and same order as web, with "Save and exit", live take-home summary, "Your equity", skipped steps reading "Skipped", finishing into Home or "Add common budget items" (adding only missing items), Home's setup checklist row, Budget's setup wizard, and Settings "Delete your financial data" returning to onboarding. A finished user never lands on onboarding, and Terms acceptance always stays before setup.

**Fixed**

- Same four steps in the same order: `You and income`, `Housing and spending`, `Savings and debt`, `Review`.
- Every derived figure, eligibility rule, module default, draft mapping, seed job, checklist step list, home equity, and budget wizard calculation comes from `@flump/finance-engine/onboarding` and `@flump/finance-engine/budget` (O5 seam 1). No money maths or tax thresholds in `apps/mobile/src`, and the engine root never re-exports a page entry.
- Terms acceptance stays before setup: 403 `terms_not_accepted` always shows `TermsRequired` before onboarding or any tab.
- A finished user (`onboardingCompleted: true`) never stays on onboarding: opening `/onboarding` or `flump://onboarding` redirects to Home (`/`).
- Onboarding saves per finish (and `"Save and exit"` saves a partial profile draft without `onboardingCompleted`), never storing balances on the profile except as account and budget rows created on Finish, with idempotency keys and existing-row deduplication so retries never duplicate records.
- Take-home mode saves `monthlyTakeHome` with `annualSalary: null`; salary mode saves `annualSalary` with `monthlyTakeHome: null`; a blank pension field is never saved as 0.
- Rent is stored as the whole rent for the home; housing seed budget entries are created linked (`linkKind: "housing"`, `amount: 0`, `isEssential: true`).
- Destructive financial data reset in Settings > Data goes through `PhraseConfirm` (`"RESET"`) and `ConfirmDialog`, handles `403 recent_login_required` via `reauthenticate()`, wipes the offline cache and financial queries, and returns to `/onboarding`.
- No exclamation marks, no em dashes, no ampersands in new copy, no judging wording, `"ballpark figures"` for user-typed inputs and `"estimate"` for computed outputs.

**Scope**

| In S15 | Linked "on the website" / Deliberate differences | Out |
| --- | --- | --- |
| Onboarding flow (`app/(app)/onboarding.tsx`): 4 steps, live summary, `"Your equity"`, `"Save and exit"`, finish to Home or Budget common items, finished-user guard | Error/note wording says `"on this phone"` in place of `"in this browser tab"` (deliberate platform difference) | `SeedBanner` / `useSeedHydration` (web-only signed-out calculator handoff; mobile has no signed-out calculators until S17) |
| `NotSetUp` updated to open `/onboarding` in the app; `SET_UP_WEB_ROUTE` and website setup links removed everywhere | | `BudgetEditor` deferred items outside the wizard (editing linked/joint rows, custom categories, `BudgetLinkNotice`, `AccountLinkNotice`, `HousingDetails` form) |
| Home `SetupChecklist` row above `CheckInRow`: `ProgressRing`, collapsed next-step link, expanded list filtered by `enabledPages`, `"Not for me"` (`PATCH /v1/user-profile/checklist`), hide saved on profile (`setupChecklistDismissed`), one-visit `"Setup finished"` suppressed when `checkInShows` | Finished state uses `IconTile` + `CircleCheck` in `status.positive.text` (the semantic positive status token in the Midnight and mint themes, ruled 6 Dec 2026) instead of `budgetSproutShapes` (`budgetSproutShapes` is outside `@repo/ui/illustration-data`, CROSS-PLATFORM X2). No deviation on the `tax` step (ruled 6 Dec 2026): it completes exactly as on web, by `setupChecklistCompletedSteps`, `"Not for me"`, or tax records active in the current UK tax year (`deriveSetupChecklistFlagsFromRows` with `currentTaxYearRecordsCount`) | |
| Budget `BudgetSetupWizard`: empty budget `"Add common budget items"` (`setup` mode), non-empty budget `"Add common budget items"` (`add` mode when missing items exist), `?setup=common` handoff from onboarding finish, adds only missing items, linked housing/savings/debt rows, marks `"budget"` checklist step | | |
| Settings > Data `"Delete your financial data"` (`/settings/reset-data`): `PhraseConfirm` (`"RESET"`) + `ConfirmDialog` -> `POST /v1/user-profile/reset-financial-data` -> re-auth on 403 -> wipe offline cache and navigate to `/onboarding` | | |

**Engine moves first (S5 method).** Characterisation tests (`onboarding.characterisation.test.ts` and `budgetWizard.characterisation.test.ts`) pin web's results before and after with no expected value edited; web's copies become thin re-exports or call the engine; Stryker / hand-worked tests cover the moved code.

- New `packages/finance-engine/src/onboarding.ts` and `packages/finance-engine/src/setup-checklist.ts`, exported from `@flump/finance-engine/onboarding` (`onboarding-entry.ts`) alongside `estimateHomeEquity` and `getUkTaxYearContext`:
  - `OnboardingValues`, `INITIAL_VALUES`, `STEP_IDS`, `STEP_LABELS`, `REVIEW_STEP`, `HOUSING_STATUSES`, `ownsHome`.
  - `AGE_MIN`, `AGE_MAX`, `AGE_ERROR`, `birthYearFromAge`, `isInvalidAge`.
  - `onboardingTakeHomeFacts`, `deriveOnboardingSummary`, `inferModules`, `MODULE_LABELS`.
  - `draftFromValues`, `valuesFromProfile`, `onboardingProfileUpdate`, `buildOnboardingSeedJobs`.
  - `stepperStates`, `stepHasEntries`, `applyHousingStatusChange`.
  - `buildSetupChecklistSteps`, `selectSetupChecklistSteps`, `deriveSetupChecklistFlagsFromRows`.
- New `packages/finance-engine/src/budget-wizard.ts`, exported from `@flump/finance-engine/budget` (`budget-entry.ts`):
  - `CommonEntryKey`, `isSameCommonEntry`, `hasCommonEntry`, `WIZARD_COMMON_ITEMS`, `missingWizardCommonItems`, `buildWizardCommonEntryPayload`, `selectBudgetWizardTotals`, `selectWizardAccountChoices`.
- Deliberate tightening: `draftFromValues` and `onboardingProfileUpdate` save a student loan plan only when it is one of `PLAN_1`, `PLAN_2`, `PLAN_4`, `PLAN_5` or `POSTGRAD`, where web's old code sent any string other than `"NONE"`. The UI offers only those five and the backend accepts only those five, so no value the UI can produce changes; an unknown string is dropped, pinned by a unit test in `onboarding.test.ts`.
- Reach test `onboarding-entry.test.ts`: reaches `onboarding.ts`, `setup-checklist.ts`, `home-equity.ts`, `uk-take-home-core.ts`; reaches no `test-vectors`, no `tax-year-verification.ts`, no `uk-take-home.ts`, no `debt-payoff.ts`, no `health-score.ts`, no `picture/build.ts`.

**States**

- **Loading:** 200 ms delay and 400 ms minimum skeleton, no jump.
- **Offline:** `NotSetUp` disables `"Finish setting up"` with `"Setting up Flump needs a connection. Try again once you are back online."`; `/onboarding` shows `Offline` with Try again; `SetupChecklist` shows its saved state while `SavedFiguresFrame` keeps Home readable, and `"Not for me"` and closing the checklist are unavailable with the app's usual `"Changes need a connection."` message, as other writes (S7), with nothing queued or hidden locally (ruled 6 Dec 2026); Budget hides `"Add common budget items"` offline; Settings > Data disables `"Delete your financial data"` offline and `/settings/reset-data` disables confirmation with the offline notice.
- **Error:** `ErrorState` with Try again (out-of-step wording on `bad-response`, never blaming the connection); partial finish vs unconfirmed finish notes on Review; 412 conflict on profile/budget writes; 403 `recent_login_required` on financial data reset triggers `"Sign in again"` (`reauthenticate()`); 403 `terms_not_accepted` always renders `TermsRequired`.

**Data.** No new backend route or contract change. Uses existing `/v1` routes through `apps/mobile/src/data/`:

- `GET` and `PATCH /user-profile` (`profile.ts`), `PATCH /user-profile/checklist` (unconditional update, updates `setupChecklistCompletedSteps` / `setupChecklistDismissed`).
- `POST /accounts`, `POST /accounts/mortgage-with-property`, `POST /budget-entries` (`onboarding.ts` idempotent finish).
- `POST /user-profile/reset-financial-data` (`resetFinancialData.ts`, 30 s timeout via `deletionApi`).

**Components.** New, 5 colocated files each + Gallery entries: `ProgressRing`, `HomeEquityLine`, `SetupChecklist`, `OnboardingStepper`, `OnboardingLiveSummary`, `BudgetSetupWizard`; screens `Onboarding`, `ResetFinancialData`; updated `NotSetUp`, `Home`, `Budget`, `DataSettings`.

**Copy & Parity.** `apps/mobile/src/copy/onboarding.ts`, updates to `checkIn.ts`, `budget.ts`, `accountData.ts`; pinned by `onboardingCopyParity.test.tsx`, `budgetCopyParity.test.tsx`, `accountDataCopyParity.test.ts`. Maestro flows `not-set-up.yaml` (updated) and `onboarding.yaml` (new).

**Built (S15, 6 December 2026).** Started by Antigravity, finished by Claude. Built as specified, with these corrections against web and these deferrals:

- The wizard has web's welcome and common items steps only (`setup`: welcome, then common entries or blank; `add`: common items only), each item added one at a time with a key kept per item for the wizard's life; then the budget editor opens for the amounts. Web's later steps (income, essentials, savings, debt, expenses, summary) are the existing editor's job on mobile; linked savings and debt rows from the wizard are deferred.
- The wizard's housing item is linked and named for the kind of housing payment only when the page already has its linked housing line. An empty budget has none (`withLinkedBudgetRows` builds no linked rows for an empty budget), so the item is added as web's unlinked "Rent / Mortgage". Closed 22 December 2026: the page gives its `housingPayment`, so the item is linked, as on web.
- Finish reads "Finish and open Home", on web too since 22 Dec 2026 (fix 12.3); pinned by `onboardingCopyParity.test.tsx`. "Details saved" is announced (`announceForAccessibility`) and not shown as a toast, as Home has no toast.
- The stepper is the compact summary (`Setup progress. Step 2 of 4: Housing and spending`) with web's step states, not web's art panel.
- Opened offline, `/onboarding` shows `"Setting up Flump needs a connection. Try again once you are back online."` in place of `Offline`, as `NotSetUp` says it. Offline on Home, the checklist shows its saved state with "Not for me" and Hide disabled under `SavedFiguresFrame`'s "Changes need a connection."; nothing is queued (ruled 6 Dec 2026).
- The tax step counts tax records active in the current UK tax year (`currentTaxYearRecordsCount`, ruled 6 Dec 2026); the records are not read offline.
- The example salaries are a segmented option list, so their labels are not set in tabular figures; every typed and derived figure is.
- Maestro: `not-set-up.yaml` now expects the app's own setup button, and `onboarding.yaml` goes from not set up through Finish to Home. The fixture server keeps a not-set-up profile unfinished until setup saves `onboardingCompleted`.

### 9.10j S16. Connect AI

Specified 6 December 2026 from web's `apps/web/app/features/ai-connections/` (`useMcpTokens.ts`, `McpConnectionCard.tsx`), `SecurityTab.tsx` and `app.profile.tsx` as they are on `origin/main` today.

**Goal.** More's "Connect AI" row, Settings → Security's "Connect AI" row and `flump://page/connectAi` open a native screen where a signed-in person lists their AI connection tokens, creates a new expiring token (shown once and copied through Expo's clipboard), disconnects a token after confirming through `ConfirmDialog`, reads the setup steps and copies the server address, and copies a plain summary of their figures to paste into any AI assistant.

**Fixed**

- **One-time token secrecy (9.11):** a newly created plaintext `rawToken` is shown once in local component state only. It never reaches the sealed offline cache (`offlineCache.ts` / `cacheStore.ts`), React Query's query or mutation cache, logs, Sentry breadcrumbs, or the clipboard beyond the person's own press of Copy. Leaving the screen (unmount or navigation blur) drops it from memory immediately.
- **No replay key on token creation:** `POST /mcp-tokens` passes `idempotencyKey: false`, matching web (`useMcpTokens.ts:40`), so the plaintext token is never cached for replay. When a create fails with an unknown outcome (network drop, timeout, 5xx or unreadable 2xx), the screen refreshes the list so any minted token appears and can be disconnected.
- **Anonymised tokens only:** every created token sends `anonymizeInstitutions: true`, a deliberate choice. Web's hook takes the flag as an argument (`useMcpTokens.ts:126`), but its card passes `true` too (`McpConnectionCard.tsx:203`, the API refuses un-anonymised tokens until step-up exists, E20-N16), so the app offers no way to turn it off. Web's only names switch is the summary's "Hide bank and provider names in the summary", which the app has as well (default on). If web ever lets a person create un-anonymised tokens, the app stays stricter until a slice decides otherwise.
- **The one-time token and the background:** the raw token is dropped on blur, on unmount, and when a create answers after the person left the screen, but not when the app goes to the background. Covering the app switcher (the recents card) is S18's work.
- **Destructive action confirmation:** disconnecting an active token goes through `ConfirmDialog` (`Disconnect <name>?`), never immediately.
- **Facts only and plain en-GB copy:** every shared label, fact, step, badge and safe error matches web's `McpConnectionCard` and `SecurityTab` word for word, pinned by a web copy parity test (`connectAiCopyParity.test.tsx`). No raw server error messages are shown.
- **No money maths:** seam cost 0. No engine move is needed.

**Scope**

| In S16 | Linked "on the website" | Out |
| --- | --- | --- |
| **AI connections (preview)** section: four facts, Create token form (name, expiry 7/30/90/365 days, opt-in "Let this connection prepare imports for you to review" switch), one-time token banner with Copy, token list (status, masked prefix, badges, last-used date, request count, Disconnect via `ConfirmDialog`) | "AI connections on the Flump website" guide link inside "How to connect" (`${marketingOrigin}/features/ai-connection#setup`) | Token activity history (`GET /mcp-tokens/:id/activity`: not shown on web's Security tab) |
| Closed "How to connect" drawer with web's four steps, MCP server address (`${apiBaseUrl}/mcp`) with Copy, and guide link | **Imports** section ("Review imports" at `/app/imports`) when any token holds the `write:stage` scope | Un-anonymised connection tokens (rejected by the backend) |
| **Export a summary for an AI assistant** section (rendered in web's same `McpConnectionCard`): "Hide bank and provider names in the summary" switch (default on) and "Copy summary" via `expo-clipboard` | Downloading the summary as Markdown or JSON files (notes that file downloads are on the Flump website) | Offline token management or cached token lists (`ConnectAi` is never wrapped in `OfflineReading`) |
| More's Connect AI row, Settings → Security's Connect AI row (`settings-row-connect-ai`), and `flump://page/connectAi` deep link (`orbAreaFor` mapped to `settings`) | | |

**Screens**

- **Connect AI** (`flump://page/connectAi` via `app/(app)/page/[key].tsx`, NOT wrapped in `OfflineReading`):
  - **AI connections (preview)** (`SectionHeader` with `bot` tile, `Card`): four facts, inline error alert when an action fails, one-time `McpTokenBanner` when a token was just created, `"Create token"` button opening `McpTokenForm`, `McpTokenList` when one or more tokens exist (hidden when empty, matching web), and closed `McpSetupSteps` drawer (`"How to connect"` / `"Hide how to connect"`).
  - **Imports** (`SectionHeader` with `inbox` tile, `Card`): shown only when at least one token in the list includes `write:stage`, linking to `/app/imports` on the website.
  - **Export a summary for an AI assistant** (`SectionHeader` with `clipboard-copy` tile, `Card`): anonymise switch, `"Copy summary"` / `"Copied"` button, and a short note that Markdown and JSON downloads are on the Flump website.
  - **Toast overlay** for `"Token copied"`, `"Address copied"`, `"Token disconnected"` and `"Summary copied"`.
- **Settings, Security** (`SettingsSecurity.tsx`, `app/(app)/settings/security.tsx`): adds a `"Connect AI"` row (`settings-row-connect-ai`) opening `/page/connectAi`. **Settings, Profile** (`PROFILE.moreOnWebsite`) drops "Connect AI" from the list of website-only items.

**States.**

- **Loading:** skeleton after 200ms (`useDelayedLoading`) whenever the list is not yet known and no problem is shown, including coming back online and Try again (never an empty list). Create, Disconnect and Copy summary each ignore a second press while their request is in flight.
- **Offline** (`restoredOffline`): renders `Offline` (Try again, Sign out) and sends no request; nothing is read from or written to the offline cache.
- **Errors:** `terms_not_accepted` renders `TermsRequired`; `outOfStep` renders `ErrorState`; a failed initial token list load renders `ErrorState` with Try again (never an empty list); 404 on token routes shows `TOKENS_UNAVAILABLE` and 429 shows `RATE_LIMITED`; create/revoke/export errors keep current tokens intact and show safe fixed messages.
- **Empty:** no token list is rendered when `tokens` is empty; facts, Create token and How to connect remain available.
- **Accessibility & layout:** 48 by 48 targets, AA contrast in light and dark, 200% text at 320 points wide, tabular numerals on request counts and dates, every pressable labelled and roled, Reduce Motion honoured.

**Data and clipboard.**

- `src/device/clipboard.ts`: thin `ClipboardWriter` wrapping `expo-clipboard` (`setStringAsync`) via `requireOptionalNativeModule("ExpoClipboard")` so missing native modules fail safely without crashing.
- `src/data/mcpTokens.ts`: small, auditable functions over `ApiClient`: `listMcpTokens` (`GET /mcp-tokens`, cursor-paginated via `requestPage`), `createMcpToken` (`POST /mcp-tokens` validated by `CreateMcpTokenRequest` with `idempotencyKey: false`), `revokeMcpToken` (`DELETE /mcp-tokens/:id` with `allowEmpty: true`), `fetchContextPack` (`GET /mcp-tokens/context-pack?anonymize=...`). Not added to `offlineCache.ts` (`CACHED_READS`) or `queryKeys.ts`, and `createMcpToken` never runs through React Query's mutation cache.
- `apiBaseUrl` exposed on `AppSession` and `Shell` so `page/[key].tsx` passes `${apiBaseUrl}/mcp` as `serverUrl` and `${marketingOrigin}/features/ai-connection#setup` as `guideUrl`.

**Components & copy.**

- New colocated components under `src/components/`, each with gallery states: `McpTokenBanner`, `McpTokenForm`, `McpTokenList`, `McpSetupSteps`.
- New screen under `src/screens/ConnectAi/`.
- New copy module `src/copy/connectAi.ts`, pinned by `apps/web/app/features/ai-connections/connectAiCopyParity.test.tsx`. Uses `formatDate` from `@flump/format` for `lastUsedAt` and `Intl.NumberFormat("en-GB")` with a plain `n === 1` rule for request counts (Hermes-safe without `Intl.PluralRules`).

**Tests**

1. `clipboard.test.ts`: `createDeviceClipboard` with `ExpoClipboard` present and absent (expo mocked), and failing writes. `useConnectAi.test.tsx`: double calls of create, revoke and exportSummary send one request each.
2. `mcpTokens.test.ts`: cursor pagination, `CreateMcpTokenRequest` validation, `anonymizeInstitutions: true`, `idempotencyKey: false`, `mayHaveCreatedMcpToken`, URL-encoded revoke, context-pack anonymise query, and assertion that `CACHED_READS` holds no MCP token key.
3. Component Jest tests (`McpTokenBanner`, `McpTokenForm`, `McpTokenList`, `McpSetupSteps`), each with `expectHoldsAtDoubleText` over its states and a check that the token, prefix and server address wrap; the banner announces its title through `AccessibilityInfo`; plus `Gallery.test.tsx` light/dark/200% text.
4. `ConnectAi.test.tsx`: all web behaviours (facts, create, unknown-outcome refresh, safe errors, revoke via `ConfirmDialog` confirm/cancel/error, setup drawer & server URL copy, summary copy anonymise toggle, Imports visibility), offline/error/terms states, the skeleton on coming back online, 200% text and a 320 point phone, and security assertions that `rawToken` never reaches `queryClient` query/mutation caches, console logs, or the clipboard without an explicit Copy press (the sealed cache check there is a smoke check: the guard is `mcpTokens.test.ts`), and is cleared on a real React Navigation blur (an expo-router Stack), on unmount, and when a create answers after blur.
5. `SettingsSecurity.test.tsx`, `SettingsProfile.test.tsx`, `orbArea.test.ts`, `routes.test.tsx`.
6. Web parity: `connectAiCopyParity.test.tsx`, `settingsCopyParity.test.tsx`, `mobileNavParity.test.tsx`.
7. Fixture server & Maestro: `/v1/mcp-tokens*` routes in `e2e/fixture-server/server.ts` with `mcp-tokens.test.ts`, new `e2e/flows/connect-ai.yaml`, and flow-count updates in `run-android-flows.*`.
### 9.10k S17. Signed-out calculators

Specified 6 December 2026 under the owner's ruling of 6 December 2026: no sandbox and no sample households on the phone; instead, people who are signed out can use the calculators from the sign-in screen. Decisions: accepted on 6 December 2026 (S14 ruling 1 in 9.10g and the owner's 6 December 2026 ruling).

**Goal.** On the `SignIn` screen (`apps/mobile/src/screens/SignIn`), a third, quieter action below "Sign in" and "Create account" opens web's public `/tools` catalogue (`apps/web/app/routes/tools._index.tsx` and `tools.$slug.tsx`, inside `SignedOutPage`) in a signed-out route group outside `(app)` and outside `SessionGate`, reusing S14's `Calculators` and `Calculator` screens without forking them.

**Fixed**

- No sandbox and no sample households on mobile (owner, 6 December 2026).
- Reuse S14's `Calculators` and `Calculator` screens and their components in place; do not fork them.
- **Privacy and data:** nothing in the signed-out route group (`app/(signed-out)/`), `SignedOutAccountPrompt`, `signedOutReturn.ts` or `webLink.ts` may import `apiClient`, `ApiProvider`, `SessionProvider`, `session`, `offlineCache`, `shell.ts`, `payRiseHandOver`, `expo-secure-store`, `device/themePreference`, `device/motionPreference`, `device/storageKeys` or `expo-file-system`, call any authenticated API, or write to the secure store or preferences. Calculator inputs stay in memory only.
- **Saved figures never leak:** `app/(signed-out)/tools/[slug].tsx` never imports `payRiseHandOver` and never passes `fromPay`, so the pay rise tool always starts from web's examples (`payRiseExampleValues`) with no `pay-rise-from-pay` line.
- **`TaxRatesStatusBanner` verified pure:** `apps/mobile/src/components/TaxRatesStatusBanner/TaxRatesStatusBanner.tsx` takes only bundled engine `RatesContext` (`taxTrapTool`, `payRiseTool`) and makes zero network requests; it stays rendered when signed out, matching web.
- **Starting values and notices:** verified against `apps/web/app/routes/tools._index.tsx`, `tools.$slug.tsx` and `packages/ui/src/calculators/`: web's full signed-out `/tools` and `/tools/:slug` pages do not show `SampleDataNote` (only marketing short forms label starting debts "Example"). Each tool uses the engine's `*_EXAMPLE` starting values and carries the one `ProjectionNotice` (plus `TaxRatesStatusBanner` and `"Unverified estimate."` lead on tax tools where web shows them).
- **`flump://` deep links unchanged:** links such as `flump://page/tools`, `flump://calculators/<slug>` and `flump://accounts/<id>` remain inside `(app)` / `SessionGate` and keep showing `SignIn` first when signed out. The signed-out group opens only from `SignIn`: a system link to `flump://tools` or `flump://tools/<slug>` is sent by `redirectSystemPath` (`src/navigation/nativeIntent.ts`) to `/page/tools` or `/calculators/<slug>`, so it too shows `SignIn` first when signed out and lands on the tool after sign-in.

**Scope**

| In S17 | Linked "on the website" | Out |
| --- | --- | --- |
| `SignIn` third quieter action ("Use calculators") with note ("No account needed. Nothing you type is saved or sent.") | Each tool's guide and common questions (`/tools/<slug>`), when `EXPO_PUBLIC_WEB_APP_URL` or `EXPO_PUBLIC_MARKETING_URL` is set | Sandbox and sample households (owner ruling, 6 December 2026) |
| Signed-out route group `app/(signed-out)/` (`/tools` and `/tools/[slug]`) outside `(app)` and `SessionGate` | | Forking S14's `Calculators` or `Calculator` screens |
| All eight tools with web's signed-out example starting values | | Reading saved pay or calling any API when signed out |
| Way back to sign in or create an account (`SignedOutAccountPrompt` and header Back) | | Guides, FAQs, curve chart, slug aliases (as S14) |
| Unknown signed-out slug `PageNotFound` returning to `/tools` ("Go to calculators") | | |

**Engine moves.** None: S14 already moved all eight calculators, limits and example starting values into `@flump/finance-engine/calculators`.

**Screens**

- **`SignIn`** (`apps/mobile/src/screens/SignIn`): below "Sign in" and "Create account" inside the card, a ghost button "Use calculators" (`testID="sign-in-calculators"`, disabled while signing in) and the centred note "No account needed. Nothing you type is saved or sent." (`testID="sign-in-calculators-note"`).
- **Signed-out Calculators** (`app/(signed-out)/tools/index.tsx`): header title `CALCULATORS.title` with Back returning to `/` (`SignIn`); `Calculators` with `signedOut` showing "Free during the beta. No account needed." and `SignedOutAccountPrompt` as a row at the end (redesigned 23 Dec 2026, [decision](./decisions/2026-12-23-phone-calculators-page.md)).
- **Signed-out Calculator** (`app/(signed-out)/tools/[slug].tsx`): header title `tool.title` with Back returning to `/tools`; `Calculator` without `fromPay`, with `guide` from `loadSiteConfig()` + `webLink()` (not `shell`), or `null` when the build has no site address (the prop is required, `WebLink | null`, so a signed-in caller cannot drop it), and `SignedOutAccountPrompt` as footer. An unknown slug shows `PageNotFound` (`way="calculators"`, body "The link may be old. Go to calculators to find what you need.", button "Go to calculators" replacing to `/tools`).
- **States:** no loading, empty or error state, since nothing is read; works offline. 48 by 48 targets, AA in both themes, 200% text, 320 points.

**Data.** None. Pure helpers: `loadSiteConfig()` in `src/config.ts`, `webLink.ts` extracted from `shell.ts`, `useReturnToSignIn()` in `src/navigation/signedOutReturn.ts`. "Go to sign in", the header's Back on the list and Android's Back all pop the whole `(signed-out)` group off the root stack, so a pending `flump://` link that sign-in was showing over is kept; opened cold at `/tools`, with nothing beneath, it replaces the group with `/`.

**Components.** New colocated component (with `.tsx`, `.styles.ts`, `.test.tsx`, `.states.ts`, `index.ts` and `galleryEntries.ts` entry): `SignedOutAccountPrompt` ("Sign in or create an account to save your own figures." + secondary button "Go to sign in"). Reused without forking: `SignIn`, `Calculators`, `Calculator`, `PageNotFound`, `AppHeader`, `Card`, `Button`, `Text`.

**Copy.** In `src/copy/auth.ts`: `USE_CALCULATORS`, `SIGN_IN_CALCULATORS_NOTE`. In `src/copy/calculators.ts`: `CALCULATORS.signedOutDescription` (the phone's own line since 23 Dec 2026, no longer web's `TOOLS_INDEX_DESCRIPTION`), `CALCULATORS.signedOutAccountNote`, `CALCULATORS.goToSignIn`. In `src/copy/navigation.ts`: `CALCULATOR_NOT_FOUND_BODY`, `ALL_CALCULATORS`.

**Tests**

1. Unit: `SignIn.test.tsx`, `SessionGate.test.tsx`, `Calculators.test.tsx`, `PageNotFound.test.tsx`, `SignedOutAccountPrompt.test.tsx`, `Gallery.test.tsx`, `calculatorsCopyParity.test.tsx`.
2. Signed-out routes (`src/navigation/signedOutCalculators.test.tsx`): SignIn to `/tools` to `/tools/<slug>`, way back to sign in from both list and tool, header Back, every way back (both buttons, header Back, `router.back()` for Android's Back) keeping a pending `/accounts/some-id` link, unknown slug `PageNotFound`, `flump://` deep links still showing `SignIn` when signed out, signed-out pay rise ignoring `payRiseHandOver` (starts at £39,000 / £720), S14 no-request check across all 8 signed-out tools, typing into every field, with a `fetch` spy and a counting `XMLHttpRequest`, zero writes to `SecureStore` or theme/motion stores, static import isolation across signed-out files, and a walk of every file the signed-out routes reach through value imports: nothing under `src/data` (bar the pure `useDelayedLoading`), `src/auth` or `src/features`, no `shell.ts` or `payRiseHandOver.ts`, no `fetch(`, and the secure store reached only through the root's theme and Reduce motion stores, which the signed-out screens never write. `nativeIntent.test.ts` pins the `flump://tools` mapping. `expectHoldsAtDoubleText` on `SignIn`, `SignedOutAccountPrompt`, signed-out `Calculators`, `Calculator` with a footer and no website link, and `PageNotFound` (calculators).
3. Maestro, local only (`bun run test:e2e:android`): `apps/mobile/e2e/flows/signed-out-calculators.yaml` (from `SignIn` via "Use calculators" to list, open overdraft, type 1000, assert £399, Android `back` to the list and again to `SignIn`, reopen the tool, tap "Go to sign in" back to `SignIn`), plus flow-count guard updates in `e2e/run-android-flows.*`.
4. `bun run lint`, `bunx turbo check-types --continue --filter=@flump/mobile --filter=@flump/web`, `bun run check:laws`, `bunx knip`.

**Parity log.** Update the `2026-11-16` `/sandbox` row to "No sandbox on mobile (owner, 6 Dec 2026); signed-out calculators built from the sign-in screen", and add a `2026-12-06` S17 row.

### 9.10l S18. Hardening

Specified 7 December 2026 from the code on `origin/main` and from what S5, S9, S13, S14, S16, S21 and S22 left for this slice. Scope rulings by a Fable decider. Decisions: three owner questions below; the slice is built to the recommended answers, and only PR 4 and the cover rule in PR 3 depend on them.

**Goal.** Before the first release, the app never shows a wrong or empty figure for a failure or for words it cannot read, keeps what a person typed when the connection drops, reads correctly at the largest text sizes and with VoiceOver and TalkBack, keeps figures out of the app switcher, and gives the person a switch that hides amounts on this phone.

**Owner questions (recommended answer in force until answered).**

1. What hide amounts covers: Home and the Accounts list, complete there. Other pages still show figures and the hint says so.
2. Whether it lasts after the app closes: yes, until switched off or signed out.
3. App switcher: iOS always covered while signed in. Android blank only while app lock or hide amounts is on, since FLAG_SECURE also blocks screenshots.

**Rulings.**

1. **Hide amounts** is a switch on This phone, off by default, mobile only (web has no privacy mode). While on, Home and the Accounts list draw a fixed mask in place of every amount, the same length whatever the figure, read as "Hidden". Change lines and their arrows are not shown. The trend bars draw level and their summary says "Hidden". The check-in, every field being edited and every other page stay readable. Note: money reaches Home and Accounts through more than `Money`/`HeroFigure`/bars: spoken labels in `AccountRow.tsx`, `AccountGroup.tsx`, `KpiStrip.tsx`, `copy/home.ts` trend summary, `HeroFigure` change/caption props, `NetWorthBasisLine`, `HomeEquityLine`. All must mask.
2. **Where it is kept:** `flump.hide-amounts` in the secure store, "on" or absent, read before the first signed-in frame so no figure flashes. Cleared on sign-out, session end, deletion and the reinstall wipe (`storageKeys.ts`, `deviceKeys.ts`, value map, law 16). A store that cannot be read counts as on for that run and writes nothing. Replaces S9 ruling 4's "no `flump.privacy-mode` key".
3. **Signed-out calculators are untouched.** The provider sits inside `app/(app)`; `Money` and other components read a pure context with no store behind it. The S17 isolation test's allow-list (`signedOutCalculators.test.tsx`) does not change.
4. **Screen capture** is one guard with named reasons (`src/auth/screenCaptureGuard.ts`): app lock, hide amounts, a one-time token on screen. Counting in our own code; Android sets FLAG_SECURE while any reason holds and clears it with the last; refused prevent retried on foreground. iOS never blocks capture; its cover handles the switcher.
5. **Connect AI:** while a new raw token is on screen the guard holds a reason. The token is still not dropped when the app goes to the background (9.10j).
6. **Sign-in and re-auth browser** no longer exempts the cover; the phone's own prompt still does. If a device check shows a remount, the exemption returns and the gap is recorded as accepted.
7. **Words a field cannot read are never a figure.** Every what-if keeps its last readable figure and shows the field's error, as `ToolInputs` (`cannotRead`, `unreadableError`) does: `PayExtraTool`, `SavingsWhatIf`, `PayRiseTool`, `MortgageWhatIf`, `RateChangeTool`, `ContributionWhatIf`, `RetirementWhatIf` and the `?? 0` in their screens. Blank stays blank. Except `ContributionWhatIf` (25 December 2026): an amount outside the limit or words it cannot read shows the error with no helper line and no result, and blank counts as the saved contribution. See `decisions/2026-12-24-pension-page-self-employed.md`. `RetirementWhatIf` follows the same rule from the same day. See `decisions/2026-12-25-retirement-what-if-refused-figures.md`.
8. **A form in progress survives the connection dropping.** `SelfAssessment.tsx` returns `Offline` above the state holding the sheet and Modal; move the offline branch so the record sheet stays open with what was typed; Save sends nothing offline and says why; back online Save sends once with the same idempotency key.
9. **Self Assessment offline** stays `Offline`: `/tax-records` is not sealed (names and notes, paged read, opt-in page), confirmed with the security review.
10. **Android text size changes** no longer restart the activity (`fontScale` in MainActivity `configChanges` via an inline config plugin in `app.config.ts`, with a manifest check), so the route is kept and the "configured linking in multiple places" LogBox goes. Proved on a device; fallback is restoring the route after the restart.
11. **Large text fixes:** More rows and footer tiles use `Text`'s `wholeWords` (`ListRow.tsx`, `More.tsx`); `WholeNumberInput` affix keeps the box the same height as a plain input at the largest size (never a `lineHeight` on a single-line input); `Calculator.tsx` keeps the pinned outcome in one place in the tree when pinning flips (no remount, announcement once).
12. **Maestro portable to iOS:** shared `e2e/subflows/hide-keyboard.yaml` and `confirm-alert.yaml` with platform conditions; no flow count change.
13. **Kept as they are:** the menu button with the More tab, and the check-in day as a 31-row list. Reviewed in the device audit.
14. **Out:** Sentry (OS10, owner), hiding amounts beyond ruling 1, an Android recents cover that leaves screenshots working, an iOS Maestro runner, store gates (S19).

**The flow.** This phone gains "Hide amounts" between the theme and app lock. Hint: "Hides the figures on Home and Accounts on this phone. The check-in and anything you are editing stay readable." On Android a second line: "While this is on, screenshots are off and the app switcher shows a blank card." Turning it on masks Home and Accounts at once, with no request. Signing out turns it off. Offline, the switch works and saved figures are masked the same way.

**PRs (in order).**
1. Figures never wrong or lost: rulings 7, 8, plus `src/screens/failedReadNeverZero.test.tsx` (each read screen with each read failing shows its error state and no "£0").
2. Large text and screen reader fixes: rulings 10, 11.
3. Screen capture guard and switcher cover: rulings 4 to 6.
4. Hide amounts: rulings 1 to 3, one new Maestro flow `settings-hide-amounts.yaml` (pinned counts 39 to 40 and 78 to 80, guard change), value map, parity log, CROSS-PLATFORM X9. With FLAG_SECURE on, Maestro screenshots are black: assert by id/text.
5. iOS-portable Maestro flows: ruling 12.
6. Security review (`security-reviewer`) of `src/auth`, `src/data`, the cache, the capture guard, the new flag, clipboard, export, deep links, logs, backups, bundle; fixes.
7. Device check (no PR unless faults): VoiceOver and TalkBack on each screen; hide amounts on Home/Accounts, recents and screenshots; Connect AI token and switcher; browser open then switcher; Android text and display size change on a pushed page; iOS largest size on Retirement, More, a calculator pinning under VoiceOver; 200% at 320pt on each tab; Reduce Motion; offline with record sheet open, mid-save, cold start with cache, cache older than 7 days; performance (cold start, Accounts scroll, history chart, calculator typing); menu button and check-in day list review; Maestro Android set and portable flows on iOS.

**Acceptance.** Each ruling has a test seen to fail first. Lint, types, `check:laws`, knip, mobile tests, `expo export` and `check:bundle` pass. Each PR lists Guard changes ("None" except PR 4's two flow counts).

**Built (S18, 7 December 2026).** PR 1113: figures are never £0 when a read fails, and the record sheet survives going offline. PR 1112: large text fixes, the pinned calculator outcome no longer remounts, and `fontScale` is in MainActivity `configChanges`. PR 1118: the shared screen capture guard, and the iOS switcher cover whenever signed in. PR 1119: hide amounts on Home and Accounts (`flump.hide-amounts`). PR 1115: iOS-portable Maestro subflows. The security PR: `SheetModal` draws the iOS switcher cover inside every sheet (a test bans any other `Modal` import); the guard applies FLAG_SECURE again on each return to the front and blocks again after a late `allow`; `check:bundle` fails on secret-shaped strings; the no-console scan covers all of `src` and `app`; Connect AI holds its token in a layout effect; ruling 9 is pinned in `offlineCache.test.ts`. Ruling 9 confirmed by `security-reviewer` (free-text records, paged read). The sign is now hidden too (owner, 9 December 2026): while amounts are hidden the strip's "Left over" or "Short" is one neutral "Balance each month", drawn and spoken, and the Accounts list leaves out the below-zero note; no colour, arrow or icon on Home or Accounts follows the sign. Accepted: account kind labels ("What you owe", "Pension pots") stay readable while amounts are hidden, and Android shows figures in recents when app lock and hide amounts are both off. Open: the clipboard sensitive flag (owner), and the device check, not yet run (VoiceOver and TalkBack, sheets under the iOS cover, FLAG_SECURE after a display size change, the route kept on a `fontScale` change, both Maestro sets).

### 9.10m S23. Invoicing

Specified 8 December 2026 by a Fable planning agent. Decisions: settled the same day by an independent fable decider (rulings under "Open questions"). The Self Assessment amount, the VAT sum, the tax year grouping, the empty rate field and every legal sentence below are signed by an independent fable decider before their PR merges.

**Goal.** A "Work log and invoicing" row in More opens a native screen that shows web's `/app/invoicing` (`apps/web/app/routes/app.invoicing.tsx`, `apps/web/app/features/invoicing/components/InvoicingWorkspace/InvoicingWorkspace.tsx`) for the same rows: the same figures, order, words and states. Web gains the matching nav item in the same slice, since no page links to `/app/invoicing` today (owner, 8 December 2026). Facts only: nothing says whether to register for VAT, which rate applies or what to charge (see question 8).

**Fixed**

- Every figure comes from the engine or the server: line amount, totals, VAT, the next invoice number, the four strip figures, the tax year. No money arithmetic in `apps/mobile/src`.
- A VAT rate is typed by the person and never prefilled or suggested (E37 section 10). Empty means no VAT. An hourly rate is never suggested either: with none saved the field starts empty and the live line amount shows "Not set", not £0 (question 8).
- Adding a paid invoice to Self Assessment is always the person's own tap. It sends the subtotal before VAT (`invoicing.service.ts:1046-1065`).
- No tax figure, rate or rounding is new or changed.
- Writes go online only, with no queued writes (S7). Offline hides every write.
- A billed entry is locked: it shows "Billed" and "Locked on invoice" with no edit or delete control, as web (`InvoicingWorkspace.tsx:477-479, 543-544`).
- A refused or failed read never shows as "no invoices yet" or £0.
- No typed value is dropped silently. A VAT rate over 100 or not a number, an empty description, or unreadable hours or rate show a field line and send nothing (question 7). Fields validate against the contract: a draft takes at most 200 entries (`CreateInvoiceRequest`), hours at most 10,000 with two decimals, payment terms 0 to 365 and a prefix up to 20 characters. The selection stops at 200.
- No red and no warning icon on an unpaid invoice. "Outstanding invoices" is a plain figure.
- A stale `If-Match` answers 412 (`apps/web/app/services/conflict.ts`, `CONFLICT_STATUS`); 409 is a state rule (a billed entry, a wrong invoice status, entries already on an invoice).
- Tabs, `navItems.ts` and `pageSwitches.ts` change only as the nav item needs. `shell.ts` gains constants at its end only.

**Scope**

| In S23 | Linked "on the website" | Out |
| --- | --- | --- |
| Strip of four, the Making Tax Digital notice, the three sections (Work log, Invoices, Invoicing settings) | "Print / Save as PDF": `expo-print` is not a dependency (`apps/mobile/package.json`) and web has no address for one invoice's print view, so the invoice card links to `/app/invoicing` with a label that says the printing is done on the website (question 3) | Sending an invoice to a client: web does not do it |
| Work log: add, edit, delete, filter, search, select entries | | Reading invoices offline (question 6) |
| Create a draft invoice from selected entries, with the live totals | | Queued writes (S7) |
| Invoices: edit draft, issue, mark as paid, void, delete draft, "Add to Self Assessment", "View in Self Assessment" | | Web's table layout and its "first 8, then a drawer" as pixels: the rule moves to the engine, the phone draws rows |
| Invoicing settings form | | The fields web's page does not edit: entry notes, due date, client email on a saved draft, and an entry's date and client after it is saved |
| Both CSV exports, through the system share sheet (question 4) | | Printing or PDF on the phone (a follow-up for the owner) |
| The nav item on web and the More row on mobile (question 1) | | |

**Engine moves first (S5 method).** Characterisation tests pin web's results before and after with no expected value edited. Web's copies are deleted and web calls the moved code with no figure, word or pixel change. Stryker runs on the new file. New `packages/finance-engine/src/invoicing/page.ts` takes, from `InvoicingWorkspace.tsx`:

- **Typing:** `parseNonNegativeDecimal` (104-114); the VAT bound of 0 to 100 (241-242, 368-375, 398-403); the whole-pounds rule behind `money` (116-118) as a flag for `@flump/format`.
- **Defaults:** hours "1" and the rate prefill, including the 65 used when no default rate is saved (148-151). PR A moves it unchanged; the first commit of PR B makes the engine default empty (question 8). The settings fallbacks "INV-", 1 and 30 (423-425).
- **Work log:** `liveEntryAmount` (206-213); the billed filter and search (215-232); the selected unbilled entries (234-238); the "first 8, then show all" split (764-776); billed means locked.
- **Draft invoice:** the preview totals (240-250); the next invoice number (252-255); whether the VAT number row shows (897-908).
- **Invoices:** which actions each status has (1068-1189); the meta line's parts (976-978); the notes fallback (1065); the strip's four labels, values and captions (1489-1509).
- **Request bodies:** the five builders (327-334, 351-358, 369-377, 398-406, 416-427). The `If-Match` value comes from the contract's `etagFor`, replacing the hand-built `"${updatedAt}"`.
- **CSV:** the row mapping and the two file names (268-302).
- **Print:** the print sheet's model and its "Self-employed invoice" fallback (1397). Web uses it now; the phone uses it if question 3 is ever reopened.

One call, `selectInvoicingPage`, builds the screen's saved half from settings, entries, invoices and today's Europe/London date.

Narrow entry `@flump/finance-engine/invoicing` (`invoicing-entry.ts`, added to the `exports` map in `packages/finance-engine/package.json`) with a reach test as `budget-entry.test.ts`. It may reach `invoicing/index.ts`, `invoicing/page.ts` and `uk-tax-year-calendar.ts`. It may not reach `test-vectors`, `tax-year-verification.ts`, `uk-tax-year.ts`, `tax-rules.ts`, `uk-take-home.ts`, `health-score.ts` or `picture/build.ts`. Today `invoicing/index.ts:8` imports `getUkTaxYearForDate` from `../uk-tax-year.js`, which pulls in the tax tables in `tax-rules.ts`; the function lives in `uk-tax-year-calendar.ts:47`, so PR A changes that import to the calendar file.

The root line, `export * from "./invoicing/index.js"` at `packages/finance-engine/src/index.ts:26`, is removed in PR A so each name has one home. It saves no weight: `snapshot-csv.ts:4` imports `sanitizeCsvCell` from `./invoicing/index.js` and keeps that relative import. The only importers of the invoicing names from the root are `InvoicingWorkspace.tsx:12-20` and `apps/backend/src/modules/invoicing/invoicing.service.ts:14-20`; both move to the subpath. `getUkTaxYearForDate` and `SELF_EMPLOYED_INCOME_CATEGORY` stay on the root through other files. The backend subpath is unproven: no production backend file imports an engine subpath, and the `exports` map has types, import and default with no require. The removal is its own commit in PR A, and the backend build and integration suite run on it. If the subpath does not resolve in the compiled backend, the root line stays and the backend stays on the root; only the new `page.ts` must stay off the root.

Existing calls reused, from the invoicing entry: `calculateWorkLogAmount`, `calculateInvoiceTotals`, `formatInvoiceNumber`, `summarizeInvoicingKpis`, `formatWorkLogsCsv`, `formatInvoicesCsv`, `getUkTaxYearForDate`. From `@flump/finance-engine/self-assessment`, not the invoicing entry: `getUkCalendarDate` and `mtdIncomeTaxPosition`.

**Navigation (web and mobile together).** `AUTH_NAV_ROUTES` (`apps/web/app/components/navigation/navConfig.ts`) gains a third child of `taxAndPay`: key `invoicing`, label "Work log and invoicing", route `/app/invoicing`, icon `clipboard-list` (question 13), with new label and description locale keys whose wording the lane drafts. Invoicing is not a switchable page (`AppPageKey`), so `NavRouteItem` gains a `showWhen: "selfEmployed"` field and `filterNavRoutes` takes that fact beside the enabled pages. `filterNavRoutes` is called from `buildNavManifest.tsx:82` and `MobileNavDrawer.tsx:95`; `Header.tsx` (`components/structure/header/Header.tsx:47`) reaches it through `buildNavManifest`, so `NavManifestOptions` takes the fact too. Both already hold the profile, so no new read is needed. The sandbox branch passes `AUTH_NAV_ROUTES` unfiltered (`MobileNavDrawer.tsx:96-97`) and must drop `showWhen` items, so the signed-out drawer never shows it. For a self-employed person without Self Assessment, "Pay" stops being a direct link on web and becomes a group. Mobile mirrors it: a `MORE_GROUPS` page in `src/navigation/navItems.ts`, the same condition in `moreEntries` (`pageSwitches.ts`), `employmentType` passed from `app/(app)/(tabs)/more.tsx`, and in that case More gains a "Pay" group with the one row. `mobileNavParity.test.tsx` runs every page combination with the fact on and off. The fact is question 1's.

**Screens**

- **Work log and invoicing** (`flump://page/invoicing`, one branch in `app/(app)/page/[key].tsx`): title and web's description once. No `HeroFigure`: web's page has none (question 2). Header area: `areaFor` returns `other` for `/app/invoicing` today. PR B adds it to `pay` on web, which changes the page's orbs (expect changed web shots in PR B), and adds `invoicing: "pay"` to `PAGE_AREAS` in `apps/mobile/src/navigation/orbArea.ts`.
- **Strip of four:** "Unbilled hours", "Unbilled amount", "Outstanding invoices", "Paid in 2026/27", each with web's caption, stacked at 390.
- **Notice:** the existing `MtdNotice` under the strip, from the same position web works out. Web builds it in its server loader (`mtdNotice.server.ts`); mobile builds it in `src/features/tax/useSelfAssessmentData.ts:172`, which is lifted into a shared hook rather than copied. If its reads fail there is no line and the screen still loads, as web.
- **Section choice:** an `OptionList` of three, "Work log", "Invoices (n)", "Invoicing settings", as S22's tool choice. The choice is not stored.
- **Work log:** "Log billable work" opens `WorkLogEntryForm` in a native sheet (date, description, client, hours, rate with the default rate line, the live "Line amount", "Income source: Self-employed"). "Recorded work log entries" has the filter, the search, and rows showing date, description, client or "Not set", hours, rate, amount and "Billed" or "Unbilled". An unbilled row has a select control, Edit (description, hours and rate in a sheet of three fields, as web, `InvoicingWorkspace.tsx:338-358`) and Delete. "Create draft invoice (INV-0001)" shows the count selected with hours, the six fields, the totals and "Payment terms: 30 days"; after a save the Invoices section opens, as web.
- **Invoices:** one card per invoice with web's title, meta line, status and totals, then the status's actions. The meta line shows "Issued" on a draft too, and the card's tax year is `invoice.taxYear`: the tax year of the paid date, or of the issue date until paid (`invoicing.service.ts:184, 197`). Draft: "Edit draft" (client name, VAT rate, notes, in a sheet), "Issue invoice", "Void invoice", "Delete draft". Issued: "Mark as paid" (today's Europe/London date, as web), "Void invoice". Paid: "Add to Self Assessment" with its helper sentence, or "Added to Self Assessment" and "View in Self Assessment", which opens `flump://page/tax`.
- **Dates:** rows, cards and the meta line show dates through `formatDate` from `@flump/format`, as mobile's Self Assessment rows (`TaxRecordList.tsx:45`), and web does the same in PR B (question 11). Form values, CSV cells and request bodies stay ISO.
- **Invoicing settings:** web's eight fields, the "Next invoice will be formatted as" line and "Save invoicing settings".
- **States:** skeleton after 200ms, error with Try again (never the empty state), terms, out of step, each empty line in web's words. Offline: `Offline`, as Self Assessment, and an open sheet keeps what was typed when the connection drops (question 6). 48 by 48 targets, AA in both themes, 200% text, 320 points.
- **Confirming:** delete an entry, delete a draft, void and "Mark as paid" go through `ConfirmDialog` (section 2). "Mark as paid" cannot be undone (`invoicing.service.ts:948, 984`) and stamps today's date, so its dialog names the invoice and the date. "Issue invoice" and "Add to Self Assessment" have no dialog. Web has no confirmation, so the words are mobile-only (question 5).
- **Conflicts:** a 412 reads the lists again, keeps what was typed and shows web's `CONFLICT_MESSAGE`. Web's page renders no message today, and `key={loaderData.settingsEtag}` (`app.invoicing.tsx:235`) remounts the workspace and discards typed text after a settings change, so keeping typed values is a mobile difference. A 409 or 400 shows one plain line in mobile's own words, never the server's text, and reads again (question 7).

**Data.** No new endpoint and no contract change. Reads: `GET /invoicing/settings`, `GET /work-logs`, `GET /invoices`, every page following `X-Next-Cursor` as `src/data/taxRecords.ts` does (a partial list is an error). Both lists return `{ entries | invoices, nextCursor }` plus the header, not a bare array, so the page reader needs an adapter; the lane confirms the shape before estimating. `/tax-records`, `/user-profile` and `/accounts` are read for the notice only. Writes: `PATCH /invoicing/settings`, `POST /work-logs`, `PATCH` and `DELETE /work-logs/:id`, `POST /invoices`, `PATCH` and `DELETE /invoices/:id`, and `POST /invoices/:id/issue`, `/mark-paid`, `/void` and `/sync-to-tax`. Each `PATCH` and transition sends `If-Match`; each create sends an idempotency key; each body is parsed by the contract's strict request schema. After a write the affected keys are read again: creating, voiding or deleting an invoice refreshes entries and settings; a sync refreshes `taxRecords`. New `src/data/invoicing.ts`, `src/features/invoicing/useInvoicingData.ts`, and keys `invoicingSettings`, `workLogs` and `invoices` in `queryKeys.ts`. The invoicing reads do not join the sealed offline cache: they hold other people's names, emails and addresses, and `/tax-records` is not sealed either (S13 decision 5, S18).

**CSV.** New `src/data/invoicingExport.ts`: the engine's CSV text is written to the `exports` folder in the app's cache, handed to the share sheet and deleted when the sheet closes, as `exportData.ts`. The work log file holds the filtered list, as web (`InvoicingWorkspace.tsx:268-281`). `deviceFiles.ts` gains one `writeText` call. Only `src/data` may import the file and sharing modules. The existing sweep on launch, sign-out and deletion covers the folder. The file holds nothing the existing data download does not already hold, so it is no new kind of storage.

**Components.** New, each with the colocated set and a gallery entry: `WorkLogEntryForm`, `WorkLogList`, `DraftInvoiceForm`, `InvoiceCard`, `InvoiceEditForm`, `InvoicingSettingsForm`, and the screen `src/screens/Invoicing/`. Reused: `KpiStrip`, `MtdNotice`, `OptionList`, `SheetModal`, `TextField`, `CurrencyInput`, `PercentInput`, `WholeNumberInput`, `DateField`, `SelectField`, `StatusBadge`, `DataList`, `ListRow`, `CollapsibleDrawer`, `ConfirmDialog`, `InlineAlert`, `EmptyState`, `ErrorState`, `Skeleton`, `Money`, `Button`.

**Copy.** `src/copy/invoicing.ts`, word for word from `InvoicingWorkspace.tsx` after PR B's web commits ("finalised", question 9), pinned by a new `apps/web/app/features/invoicing/invoicingCopyParity.test.tsx` beside `selfAssessmentCopyParity.test.tsx`. What Flump works out is an "estimate"; any mobile-only hint about typed figures says "ballpark figures", never "rough". Mobile-only words: the confirm dialogs, the refusal line, the field lines, the share and website link labels, the loading and error lines, and the empty Invoices line, since web's says "in the Work log tab" and the phone has sections.

**Tests**

1. Engine: characterisation before and after with no expected value edited; by-hand values for each default, fallback and bound on its edge; reach test; Stryker survivors triaged.
2. Phone equals web: a self-employed fixture with a draft, an issued, a paid and a void invoice, with and without VAT, through both paths, with by-hand figures in `Invoicing.test.tsx`. Voiding unlinks the entries, so the void card shows 0 items and the stored figures; the test states this by hand.
3. Jest: each state; a failed read never shows the empty line or £0; the VAT and rate fields start empty, and the line amount shows "Not set" with no rate; a billed row has no edit or delete; each destructive action and "Mark as paid" waits for `ConfirmDialog`; an out-of-bounds or unreadable value shows a field line and sends nothing; the selection stops at 200; 412 keeps the typed values and reads again; 409 shows the line; `If-Match` on every conditional write; one idempotency key per add; offline shows no write and an open sheet keeps its values; the sync sends nothing until tapped; the CSV file is removed after the sheet closes; no red token.
4. Maestro, local only (`bun run test:e2e:android`): one flow, `invoicing.yaml`: open from More, add an entry, select it, create a draft, issue it, mark it paid, add it to Self Assessment, check the strip. The fixture server gains the invoicing routes on the `self-employed` household, and they hold state across the flow's writes, which S22's did not need. Measure the Android leg first, as S22, and fold the steps into `self-assessment.yaml` if it goes over S22's limit.
5. Lint, types, `check:laws`, knip, the mobile bundle check, `mobileNavParity`, and web's visual run. PR A expects no changed shot; PR B expects changed shots for the page's orbs and the nav.

**Parity log.** New rows: the engine move; the nav item on web and mobile; each screens PR; no hero on this screen, an exception to section 2 (question 2); printing on the website; CSV through the share sheet; the confirm dialogs, including "Mark as paid"; a section choice in place of tabs; the empty Invoices line's wording; the refusal and field lines, on both from PR B (question 7); keeping typed values after a conflict, which web does not do; every page of the lists read (question 10).

**Tax sign-off.** No figure is new or changed. A fable decider confirms:

- the sync sends the subtotal before VAT as one-off self-employed income, dated the paid date (the issue date if none), and the helper sentence says so; E37 section 10's note that this is not verified for every VAT scheme still stands and nothing on the phone claims otherwise;
- VAT is subtotal times the typed rate, rounded to the nearest penny with half a penny up, never prefilled; "Leave empty for no VAT." is the only VAT guidance;
- "Paid in 2026/27" groups by paid date on the UK tax year from `getUkTaxYearForDate`, and "today" is the Europe/London date;
- the "Paid in 2026/27" headline includes VAT, while the before-VAT sum is only in the caption (`InvoicingWorkspace.tsx:1505-1508`) and Self Assessment receives the subtotal; the signer confirms the label does not read as taxable income;
- the paid date is always today: "Mark as paid" sends today's London date with no choice and no undo, so an invoice paid on 3 April and marked on 7 April lands in the next tax year. S23 matches web and shows the date in the dialog; choosing the date is a follow-up on both;
- dating income by paid date is cash basis; it is not verified for every accounting basis and nothing on the phone claims otherwise;
- the card and CSV tax year follow the paid date, or the issue date until paid;
- "Added to Self Assessment" reads `taxRecordId`; the sync returns the existing record instead of adding twice (`invoicing.service.ts:1034-1044`), and deleting the record clears the link (`ON DELETE SET NULL`), so the button returns;
- the Making Tax Digital notice is S13's, unchanged.

**Advice boundary.** Under ruling 8, a fable decider signs the first commit of PR B, which makes the hourly rate field empty on web and in the engine default, since a suggested rate is "what to charge".

**Legal wording.** `docs/compliance/drafts/invoicing-client-data-privacy-wording.md` is the superseded draft; the published wording is in `/privacy` ("Details about your clients"), `/terms` ("Client details you add for invoicing") and `docs/legal/ropa.md`, and `docs/legal/data-map.md` is checked too. The phone changes two facts: client details are shown on a phone but not kept on it (not sealed), and a CSV holding client names sits in the app's cache until the share sheet closes, then goes wherever the person sends it. A fable decider confirms the published wording covers both or writes the added line, and also confirms:

- `data-map.md`'s idempotency row (line 46) says the stored create response can hold "account names and amounts"; for invoice creates it also holds client details for 24 hours. This gap exists today and is not opened by S23;
- after a sync the tax record's name contains the client's name (`Invoice <number> - <client>`), and the phone reads tax records without keeping them;
- client names are on screen, so the app switcher cover applies to this screen;
- where "shown on a phone, not kept on it" belongs in the privacy notice.

Nothing is sent to a client, and the AI connection tools still do not read invoices.

**PR split and estimate.** About 6.5 agent-days. One PR at a time, each on main after the last merges.

- **PR A, engine (1.5 days):** `invoicing/page.ts`, the entry, the reach test, the calendar import in `invoicing/index.ts`, web and backend on the subpath, the root line removed as its own commit with the backend build and integration suite, this section. No mobile file.
- **PR B (about 2.5 days):** opens with web commits in this order: the empty rate field (signed), "finalised", the refusal and conflict lines with field validation, every page read, dates through `formatDate`, the nav item and the `pay` area. Then the nav item on mobile with the parity test, the Self Assessment source page link on web and mobile, `src/data/invoicing.ts`, the shared notice hook, the screen, the strip, the notice, the Work log section with add, edit and delete.
- **PR C (1.5 days):** `DraftInvoiceForm`, the Invoices section with every action, the Self Assessment sync.
- **PR D (1 day):** Invoicing settings, both CSV exports, the Maestro flow.

**Open questions and rulings (fable decider, 8 December 2026)**

1. **What "has self-employed income" reads.** **Amended:** (a), `employmentType === "self-employed"`, the same fact the Making Tax Digital notice already reads (`mtdNotice.server.ts:32`). A missing profile or a null value hides the item, and the signed-out sandbox drawer never shows it. PR B also adds a "Work log and invoicing" link on the Self Assessment self-employed source page on web and mobile, so an employed person with side income still reaches it. **Amended 10 Dec 2026 (owner):** Marc, who has a salary and self-employed work on the side, could not find the page and asked for it in the Pay menu. The item now shows for `employmentType === "self-employed"` or Self Assessment switched on (`isSelfEmployedWorkVisible` on web and mobile, `showWhen: "selfEmployedWork"`).
2. **No hero.** **Taken:** web's page has no headline figure, so the phone has none. One parity log row records the exception to section 2.
3. **Printing.** **Amended:** website link now, with no `expo-print`. Web has no address that opens an invoice's print view, so the link opens `/app/invoicing` and its label says the printing is done on the website. Printing on the phone is recorded as the first follow-up for the owner.
4. **CSV.** **Taken:** share sheet through the existing export path. The file is written locally to the `exports` cache folder, removed when the sheet closes, and swept on launch, sign-out and deletion. It holds nothing the existing data download does not already hold, so it is no new kind of storage. The work log file holds the filtered list, as web (`InvoicingWorkspace.tsx:268-281`).
5. **Confirm dialogs.** **Amended:** `ConfirmDialog` on delete entry, delete draft, void and "Mark as paid". "Mark as paid" is included because it cannot be undone (`invoicing.service.ts:948, 984`) and stamps today's date; its dialog names the invoice and the date. No dialog on "Issue invoice" or "Add to Self Assessment": the first can be voided and the second is undone by deleting the record in Self Assessment, which brings the button back. Raise the "Mark as paid" dialog for web as a follow-up.
6. **Offline.** **Taken:** not sealed; the screen shows `Offline`, as Self Assessment, and an open sheet keeps what was typed when the connection drops. Revisited in S18 with `/tax-records`.
7. **Refused writes on web.** **Amended:** mobile shows one plain line in its own words, never the server's text, and reads again. Web gains the same line and its `CONFLICT_MESSAGE` in PR B as its own commit; today it shows neither (`app.invoicing.tsx:211-262` never reads `fetcher.data`). Mobile also never drops a typed value silently: a VAT rate over 100 or not a number, an empty description, or unreadable hours or rate show a field line and send nothing. Web does this silently today (`InvoicingWorkspace.tsx:242, 324, 375, 403`) and follows in the same commit.
8. **The £65 prefill.** **Amended:** PR A moves it unchanged. The first commit of PR B makes the field empty on web and in the engine default, signed by a fable decider as an advice-boundary point (a suggested rate is "what to charge"), so the phone never ships it. With no rate the live line amount shows "Not set", not £0 (section 2).
9. **"finalized"** **Taken:** "finalised" on web in PR B, and the phone copies that.
10. **Lists over 500 rows.** **Taken:** mobile reads every page and treats a partial list as an error; web follows in PR B as its own commit. Both lists return `{ entries | invoices, nextCursor }` plus the header, not a bare array, so the page readers need an adapter. The lane confirms the shape before estimating.
11. **Dates.** **Amended:** rows, cards and the meta line show dates through `formatDate` from `@flump/format` on web and mobile, in PR B as its own web commit. Mobile's Self Assessment rows already do this (`TaxRecordList.tsx:45`). Form values, CSV cells and request bodies stay ISO.
12. **Section choice.** **Taken:** an `OptionList` of three, as S22; the choice is not stored, and saving a draft opens Invoices, as web.
13. **Nav icon.** **Taken:** `clipboard-list`. It is in web's set (`packages/icons/src/web.generated.ts:212`) and in mobile's `StampIconName`, and no other nav row uses it.
14. **Maestro.** **Taken:** one new flow, measured first, folded into `self-assessment.yaml` if the Android leg goes over S22's limit. The fixture server's invoicing routes must hold state across the flow's writes, which S22's did not need.

**Follow-ups for the owner** (not blockers): printing or PDF on the phone (ruling 3); choosing the paid date on web and mobile; a "Mark as paid" confirmation on web.

#### Follow-ups (9 December 2026)

Ruled by an independent fable decider on 9 December 2026; they settle the three follow-ups above.

1. **Paid date.** **Taken; the tax point is signed.** One engine check, `validatePaidDate` in `invoicing/page.ts` (with `checkPaidDate` and `paidDateTaxYearLine`, on the invoicing subpath), used by web, mobile and the backend. `markInvoicePaid` works out today in Europe/London itself and refuses (400) a date that is not a real date, is before the issue date or is after today; the contract is unchanged and clients show their own lines (ruling 7). Lines: "Enter a valid paid date.", "The paid date cannot be before the issue date, {date}." and "The paid date cannot be after today."; under a valid date, "It will count as paid in the {tax year} tax year."
2. **Confirm on both platforms.** **Taken.** Web opens a dialog with a date input; mobile opens a sheet holding `DateField`, since `ConfirmDialog` (a native alert) cannot hold a field. No new dependency. The same words on both, pinned in `invoicingCopyParity.test.tsx`: "Mark {number} as paid?", "Paid date", "The date the money reached you.", "This cannot be undone, and the paid date cannot be changed afterwards.", "Mark as paid" and "Cancel". Void and delete keep their dialogs.
3. **PDF on the phone.** **Taken with `expo-print`; the guard change is signed.** The PDF holds exactly web's print sheet from `buildInvoicePrintModel`, every typed value escaped, no scripts or remote resources, money and dates through `@flump/format`, the file name built by the engine and pattern-checked, and the file deleted when the share sheet closes and covered by the launch, sign-out and deletion sweep. Only `src/data` may import `expo-print`. The website print link goes; the button reads "Share as PDF".
4. **Privacy.** **Signed, on condition** that the PDF ships in the same PR with tests proving the removal, the sweep and that invoicing query keys are never persisted. `/privacy` ("Details about your clients") gains one item saying client details are shown on the phone but not kept, and that a shared PDF or CSV is deleted from the app when the share menu closes; `docs/legal/data-map.md` gains "Phone app storage" with the invoicing reads and the CSV and PDF files.

Settled in the lane, within the rulings: `expo-print` 58.0.9 writes to `<cache>/Print/<uuid>.pdf` on both platforms, so `sweepExports` now removes that folder with `exports`; the PDF is A4 and named `invoice-{number}.pdf` by the engine (`invoicePdfFileName`, anything but ASCII letters and digits becomes a hyphen); a failed PDF shows "We could not prepare that PDF. Try again." on that invoice's card; the screen's website link prop and `INVOICING_WEB_ROUTE` went with the print link; privacy notice 0.6 is dated 10 December 2026 (review round 13).

Arguments against, weighed: a deposit paid before the issue date is refused (rare, and the bound stops typos); a new native module and a dev build for one button. Replacing the app on the shared devices needs the owner's yes.

Signed: fable decider, 9 December 2026.

### 9.11 Later slices

Each is specified in full when the slice before it merges, from the web page as it then is and the parity log. Fixed now:

- **S5:** specified in 9.8. `GET /v1/portfolio-snapshot` does not exist; the hero is built by engine selectors over the reads S3 already makes, and the one figure web worked out outside the engine (the change since the last recorded month) moves into the engine first (O5 seam 1).
- **S6:** specified in 9.9.
- **S7 (as first written; changed by the owner on 27 November 2026 to an encrypted file, see Built below):** SQLCipher with the key check; the database out of iCloud and Android backups; a test that a cold start with no network keeps saved data; a test that a restored backup without the key shows no cached data and asks to sign in.
- **Built (S7, 27 November 2026).** The store is an AES-256-GCM sealed file rather than SQLCipher (4.6). It holds the last good answers of the five reads Home, Accounts, an account and the history are built from (`/accounts`, `/account-details`, `/user-profile`, `/snapshots/check-ins`, `/budget-entries`), saved after each successful read while signed in and online, each with the time Flump sent it. Restored offline, and only while the signed-in shell shows (never behind the app lock or the iOS switcher cover), they are parsed with the live reads' own schemas through `parseResponse`, all or nothing and at most 7 days old, and shown under `SavedFiguresFrame` ("You are offline. These figures were last updated 2 hours ago.", "Changes need a connection.", Try again); with none, `Offline` as before. `restoredOffline` gained a quiet reconnect (`Session.reconnect`): a read with no token, Try again, every 30 seconds and a return to the front each try one refresh and account check with the figures kept on screen, and back online every read is fetched again. The cache is wiped with its key on sign-out, session end, deletion, before every sign-in, when a re-sign-in brings back someone else, on a launch with no stored session and by the iOS reinstall wipe. Writes keep their existing offline messages; none is queued. Tests: `cacheStore.test.ts`, `offlineCache.test.ts`, `sessionOffline.test.ts`, `offlineWipe.test.ts`, `SessionGate.offline.test.tsx`.
- **S9:** specified in 9.10. Web has no privacy mode and offers the JSON export only: hide amounts moved to S18, CSV is a question for later. Re-authentication keeps the session and checks the same person signed in.
- **S10 to S13, S21, S22:** saved versus scenario: changing a scenario input changes no saved figure and sends no request.
- **S16:** a new token is shown once and never cached.
- **S18:** `security-reviewer` again on `apps/mobile/src/auth`, `src/data`, the cache and any backend route added for mobile (the first review is in S2b).
- **S19:** with the production build profile, a build-time check in `apps/mobile/app.config.ts` that refuses a release build without `EXPO_PUBLIC_WEB_APP_URL` (the runtime check from S6 stays), so a build that would send website links to the marketing home page never ships (coordinator, 27 November 2026).

---

## 10. Decisions

### 10.1 Decisions

| # | Decision | State | Blocks |
| --- | --- | --- | --- |
| O1 | Framework and build service | **Decided 25 November 2026 (owner):** Expo for iOS and Android, EAS on the free plan to start | Nothing now |
| O2 | Apple and Google developer accounts | Default on record (round 3, items 10, 15, 16): organisation accounts after incorporation and the hardening milestone. Paying and enrolling are owner steps (section 11) | S19 |
| O3 | Push notifications | Default on record (round 2, D8-A): none at launch. A check-in reminder is the first candidate after release, as its own plan | Nothing |
| O4 | Offline policy | Default on record (round 2, D4-A), confirmed by O5: encrypted read-only cache, 7 days, writes online | Nothing now |
| O5 | Where mobile data lives | **Decided 25 November 2026 (Fable decider, owner's delegation):** option (d), server as the one home, with four seams for a later opt-in encrypted mode (4.6) | Nothing |

### 10.2 On record from earlier rounds

Adopted in `DECISIONS.md` round 2 (reversible defaults) or round 3, updated where noted.

| Old id | Subject | Position |
| --- | --- | --- |
| D1 | Platforms | iOS and Android together to internal testing |
| D3 | WorkOS setup | Custom scheme redirect first, a web link later; secret-free refresh unless S2a shows otherwise |
| D5 | Deleting the old app | **Done** (#827) |
| D6, D19 | Bank connection on mobile | Superseded by ruling R2. Parked |
| D7 | Error tracking | Sentry, EU region, no replay, no personal data (round 3, item 7) |
| D9 | Account deletion | At once and for good after a typed phrase; built on the backend |
| D10, D11 | Certificate pinning, over-the-air updates | No pinning; updates on the preview channel only |
| D13 | How e2e signs in | Fixture server with a WorkOS stand-in |
| D14 | Tablets | Phone, portrait, first. Superseded 11 December 2026: one universal app with tablet layouts (owner pick); phones stay portrait, tablets turn; piece 1 centres one column on tablets |
| D15 | Currencies | UK and pounds only, as web |
| D16 | AGENTS.md native file set | Adopted in principle; wording approved in S1b (10.3) |
| D17 | Signed-out wealth check | Not ported |
| D20 | Privacy policy and deletion page | Release gates. The four legal pages are live (E19, 25 November 2026), written and approved by Fable at the owner's delegation; S19 adds the app to them |
| D21 | Sign-in methods | Email and password, and magic link |
| D22 | Language | en-GB only |
| D2, D24 | Store fees | After incorporation and the hardening milestone (round 3, item 16); paying is an owner step |
| D18 | Legal entity | Sole trader now; incorporate about 8 weeks before Apple enrolment (round 3, item 15) |
| D25 | Store compliance forms | Positions in round 3, item 10, filed by the owner at S19; the bank line falls away under R2 |
| D26 | Data protection duties | Sequence in round 3, item 15 |
| D27 | Disclaimer and sign-in policy | The web's approved notice text; email verification required |

### 10.3 Smaller decisions taken in the slices

- **S1b:** the AGENTS.md section 1 wording for the native file set. Approved by the coordinator on 25 November 2026 and added verbatim: "**`apps/mobile`**: every component lives in its own PascalCase directory with `ComponentName.tsx`, `ComponentName.styles.ts` (a StyleSheet factory that takes the theme), `ComponentName.test.tsx`, `ComponentName.states.ts` (named prop sets, shown by the dev gallery and used by the tests, in place of a Storybook file) and `index.ts`." The coordinator approves it (round 2 adopted it in principle).
- **S2a and S2b:** whether B-B is needed (no: refresh needs no secret); whether iOS uses a private browser session (yes). S2b, by a Fable decider on 26 November 2026: refresh token reuse within WorkOS's 30 second grace period is acceptable for the beta; sign-out opens no browser and revokes on the server (`POST /v1/session/sign-out`); every sign-in sends `max_age=0`, always, with no "signed out on purpose" marker. Suggested to the owner, not required: in the WorkOS dashboard's Sessions tab, an inactivity timeout (14 days) and a maximum session length (30 days).
- **S3:** the shape of `packages/copy` (one module per flow, re-exported by web).
- **S4:** the JavaScript tab bar, not native tabs; the header menu button and the More tab both stay (9.7, by a Fable planner on 26 November 2026).
- **S6:** `EXPO_PUBLIC_WEB_APP_URL` is required at runtime in release builds (a missing value shows the misconfigured screen through `MobileConfigError`) and stays optional in development builds, replacing S4's "optional" decision: without it every website link silently opened the marketing home page. CI's e2e env and the `eas.json` e2e profile use `https://app.flump.example`. Approved by the coordinator on 27 November 2026; the build-time check waits for S19.

---

## 11. Owner-only steps and costs

Agents never do these. Each is listed with when it is needed.

| # | Step | Needed by | Cost |
| --- | --- | --- | --- |
| OS1 | WorkOS dashboard: register the redirect `flump://auth/callback` for the existing client in the test environment, and create a test user for the S2a spike and the hand checks (CI uses the stand-in, not a real user). During the S2a spike, sign in once with that test user in the browser sheet the spike opens: agents never type a password into WorkOS. Best done now | S2a | None expected; whether native sign-in changes the WorkOS bill [U] |
| OS2 | Done 24 December 2026: the app identifier is `io.flump.app` ([decision](./decisions/2026-12-24-app-id.md)). Permanent once a listing exists | S19 | None, or a domain |
| OS3 | Create an Expo account and an EAS project for the app; decide whether to move to the $19 a month plan if 15 builds a platform a month run out | First EAS build (S19, or earlier for internal test builds) | Free; $19 a month if needed |
| OS4 | Apple Developer Program enrolment, as an organisation after incorporation (round 3), with a D-U-N-S number | S19 | US$99 a year; D-U-N-S free [U] |
| OS5 | Google Play developer registration, as an organisation; if personal, recruit 12 testers for a 14-day closed test | S19 | US$25 once |
| OS6 | Signing: create or approve the iOS distribution certificate and the Android upload key, and decide whether EAS holds them | S19 | None |
| OS7 | Store listings, privacy labels, the Play data safety form and the Financial features declaration, filed under the positions on record (round 3, item 10) and O5 | S19 | None |
| OS8 | A reviewer account with sample data for Apple and Google | S19 | None |
| OS9 | Add `mobile-checks` and `mobile-e2e-android` to the branch rules on GitHub, each after its PR has merged with the job in `required-checks.json` (both are in `required-checks.json`; since 26 November 2026 the e2e job runs light only on pull requests, the smoke set when only shared packages change, and every flow in light and dark on `main` and nightly, so it still reports on every pull request) | After S1a and S2c | None |
| OS10 | Sentry: a mobile project and its key, after the scrubber tests | S18 | Free tier |
| OS11 | Incorporation, if not done, about 8 weeks before Apple enrolment (round 3, item 15) | Before OS4 | Varies |
| OS12 | Submission keys for EAS Submit: an App Store Connect API key (steps: `docs/runbooks/testflight.md`), and a Google Play service account with access to the app (steps: `docs/runbooks/google-play.md`) | S19 | None |
| OS13 | The first Android upload may need to be made by hand in the Play Console before EAS Submit can upload [U] | S19 | None |
| OS14 | An `EXPO_TOKEN` secret in the `google-play` environment, for the "Play release" workflow (`docs/runbooks/google-play.md`) | S19, if used | None |
| OS15 | WorkOS production environment: register the app's redirect there too, before a store build points at it | S19 | None |
| OS16 | Store answers: Apple's export compliance question, now that the offline cache is sealed with AES-256-GCM through the platform's own crypto (CryptoKit, javax.crypto; changed from SQLCipher by the owner on 27 November 2026). Round 3 set `ITSAppUsesNonExemptEncryption=false`; whether that still holds is [U]. The account deletion web address Play asks for | S19 | None |
| OS17 | A real iPhone and a real Android phone for the hand checks from S2b on, and a Mac with Xcode for iOS simulator checks | S1a (Mac), S2b (phones) | Owner's own devices |
| OS18 | A domain, if universal and app links are wanted, and its association files | After the first release | Domain cost |

Other costs: GitHub Actions for Android e2e on a public repository, expected free [U]; Maestro CLI free, Maestro Cloud not used ($250 per device a month).

---

## 12. Risks

| # | Risk | Likelihood | Impact | What reduces it |
| --- | --- | --- | --- | --- |
| R1 | Metro, Bun workspaces and the shared packages do not resolve, or React is duplicated | Medium | High | S1a is the proof; Expo's monorepo support since SDK 52 |
| R2 | SDK 58 wants React 19.3.0 while the repo has 19.3.1 | Medium | Medium | `expo-doctor` in S1a; ask before any version exception |
| R3 | WorkOS refuses refresh without a secret | Medium | High | S2a spike; B-B |
| R4 | Android e2e on free runners is too slow or flaky | Medium | Medium | S2c proves it; manual fallback recorded per PR |
| R5 | The web app keeps changing, so parity moves | High | Medium | Parity log; slices specified late; tests that compare nav and tools lists |
| R6 | A store refuses the app | Medium | High | Organisation account; reviewer account; privacy pages; claims within the O5 list |
| R7 | A failure or old cached data shown as empty or zero | Medium | High | Tests in S3, S5, S7; S18 audit |
| R8 | Maths written again in the app, or a figure only the server computes | Medium | High | Literal check; O5 seam 1 |
| R9 | A token or the cache leaks through logs, backups or the bundle | Low | High | 5.3; 4.6 backup exclusion; bundle search; S18 |
| R10 | A phone clock running fast causes sign-outs | Medium | Medium | B-A |
| R11 | Marketing over-claims privacy | Medium | High | The O5 list in `DECISIONS.md`; claims register |
