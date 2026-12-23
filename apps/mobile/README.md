# Flump mobile (`@flump/mobile`)

The Expo app for iOS and Android (epic E12). Plan: `docs/audit/plans/E12-mobile-rebuild-plan.md`; what slice S1a found while setting it up: `docs/audit/plans/E12-spike-notes.md`.

Today it signs in (slice S2a, on top of S1a, S1b and S2c): the first screen is sign-in with WorkOS AuthKit in the system browser sheet (PKCE, no client secret), then a signed-in placeholder, or the Not invited, session-ended or offline screen. The refresh token is the only thing stored on the phone, in the secure store ("when unlocked, this device only"); the access token stays in memory; sign-out clears both first, with no network. Around that: the native theme from `@flump/tokens/native` in light and dark (it follows the phone's setting), the first six components in `src/components` (`Text`, `Pressable`, `Button`, `Screen`, `Card`, `FlumpLogo`), and two development-only screens: **Device check**, which runs the engine's tax vectors and the shared formatter fixture on the phone's JavaScript engine, and **Component gallery**, which lists every component and shows the one you tap in every named state in light, dark and 200% text. A third dev screen, **Sign-in check**, answers the WorkOS questions in plan section 5.1 after a real sign-in, showing no token values. `e2e/` holds the end-to-end harness (S2c): a fixture server standing in for WorkOS and the API, and Maestro flows that CI runs on an Android emulator; see `e2e/README.md`.

## Run it locally

You need the repo's Node (`.node-version`, for example `fnm use`) and Bun 1.4.4.

```bash
bun install
bunx turbo run build --filter=@flump/mobile^...
cd apps/mobile
bun run start
```

The second command builds the shared packages: Metro reads their built `dist` files, so run it again after changing a package.

Then, from the Expo prompt:

- **Expo Go on a phone:** install Expo Go (it must support SDK 58), scan the QR code. The phone and the computer must be on the same network.
- **iOS simulator:** press `i`. Needs a Mac with Xcode.
- **Android emulator:** press `a`. Needs Android Studio with an emulator running.

Switch the phone or simulator between light and dark to see the theme follow it. Tap **Device check** (development builds only) to see "All vectors pass" and "All formatting cases match" with the JavaScript engine named. Tap **Component gallery**, then a component, to see it in every state.

Sign-in needs four values, all public configuration, never secrets (Expo puts every `EXPO_PUBLIC_*` value in the bundle): `EXPO_PUBLIC_API_URL` (the backend), `EXPO_PUBLIC_WORKOS_CLIENT_ID` (the WorkOS client id, `client_...`; never an API key), `EXPO_PUBLIC_MARKETING_URL` (the site with the legal pages) and, for the e2e build only, `EXPO_PUBLIC_WORKOS_API_URL` (defaults to `https://api.workos.com`). A missing or unsafe value shows "This build is misconfigured". One more, `EXPO_PUBLIC_WEB_APP_URL`, is the web app, where a page or action the app does not have yet opens (S4). A release build needs it and shows "This build is misconfigured" without it (S6, 27 November 2026); a development build may leave it out, and its website links then open the marketing site's home page and say "Open the Flump website". An unsafe value is refused like the others. Two more are optional: `EXPO_PUBLIC_UMAMI_URL` and `EXPO_PUBLIC_UMAMI_APP_ID` turn on counting visits with Flump's own Umami (`docs/runbooks/umami.md`, "The phone app"). Without both, or with an invalid one, counting is off and nothing is sent; neither ever makes the build misconfigured. `EXPO_PUBLIC_HOME_WIDGETS=on`, also optional and off until launch, puts the home screen widgets in the build; it is read by `expo prebuild` too, so set it before that. Expo Go cannot finish a sign-in: it never receives the `flump://auth/callback` redirect, so a real sign-in needs a development build (`bunx expo run:android`). It must be HTTPS in a release build; a development build also accepts plain HTTP to `localhost`, `127.0.0.1`, `[::1]`, `10.0.2.2` (the Android emulator's name for your computer) or a `name.local` address.

The Maestro flow `e2e/flows/engine-check.yaml` checks the device check on a debug Android build. `bun run test:e2e:android` from the repo root runs it with the other flows on a local emulator (Android e2e is not in CI); see `e2e/README.md`.

## A real sign-in on your Android phone

Expo Go cannot finish a sign-in, so this needs a development build of Flump on the phone. Two free routes, no new account. Either way, the app's code comes from Metro on your computer, with your own settings, and nothing secret is ever typed into the app except your password, on the WorkOS page.

**Settings (both routes).** Keep `.env.local` in the main checkout's `apps/mobile`, not in a session worktree: a worktree is removed when its session ends, and the file goes with it. Check out the branch you are testing there, copy `apps/mobile/.env.example` to `apps/mobile/.env.local` (git ignores it) and fill in the four lines. To run against the fixture server instead, follow "By hand" in [`e2e/README.md`](./e2e/README.md): it stops this Metro first and starts one that cannot read `.env.local`.

```text
EXPO_PUBLIC_API_URL=<the staging backend's https address>
EXPO_PUBLIC_WORKOS_CLIENT_ID=<the staging WorkOS client id, starting client_>
EXPO_PUBLIC_MARKETING_URL=<the staging marketing site's https address>
EXPO_PUBLIC_WEB_APP_URL=<the staging web app's https address; a release build needs it>
```

The client id is public configuration. Never put the WorkOS API key (it starts `sk_`) here or anywhere in the app. Then build the shared packages:

```bash
bun install
```

```bash
bunx turbo run build --filter=@flump/mobile^...
```

**Route A: download the development APK.**

1. The PR gets the `mobile-device-apk` label. The "📲 Mobile device APK (label)" job builds the APK (about 15 minutes). Its summary shows the file's SHA-256.
2. From that run, download the `flump-dev-apk` artifact (you must be signed in to GitHub), unzip it, and check it on your computer with `shasum -a 256 app-debug.apk`. The result must equal the summary's.
3. Put `app-debug.apk` on the phone (USB, or your own cloud drive) and open it. Android asks to allow installs from that app: allow it for this install. "Flump" installs next to Expo Go.
4. On the computer, in `apps/mobile`: `bunx expo start --dev-client`. On the phone (same Wi-Fi), open Flump: it lists the server, or scan the QR code with the camera.

**Route B: build it yourself with Android Studio.** Install Android Studio (free; it brings the Android SDK). On the phone, turn on Developer options and USB debugging, and connect it by USB. Then, in `apps/mobile`: `bunx expo run:android --device` and pick the phone. Keep the cable in while you test.

**The sign-in.** Tap Sign in, sign in with the test user on the WorkOS page, and you see "You are signed in". Then open **Sign-in check**, tap "Run the sign-in check" once and read out the rows: they show no token values, email or name. It waits 65 seconds partway; do not sign out while it runs. Go back, tap Sign out and confirm (no browser opens), then tap Sign in again and note whether it asks for your password.

**Android 17 and newer: the local network permission.** A development build asks to use the local network, which it needs to reach Metro. If the prompt is denied, the app shows a red "loadJSBundleFromAssets" screen. Grant it with `adb shell pm grant app.flump.mobile android.permission.ACCESS_LOCAL_NETWORK` (or in the app's settings) and reopen the app. A release build loads no code from Metro and does not ask.

**"Open debugger to view warnings".** In a development build this banner can appear after the browser sheet. It is the development client's own "Cannot connect to Expo CLI" warning: it lost its link to Metro while the browser was in front. It is not app code and cannot appear in a release build.

**Removing it afterwards.** Long-press the Flump icon and uninstall it (this removes its stored sign-in too). In Android settings, turn off "Install unknown apps" for the app you opened the APK with (route A) or turn off USB debugging (route B). Delete the downloaded APK and, if you like, `apps/mobile/.env.local`.

With `expo-dev-client` installed, `bunx expo start` offers the development build first; press `s` to switch to Expo Go for the component gallery and the device check.

## Checks

| Command (in `apps/mobile`) | What it does                                                                                                                                                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run lint`             | Oxlint and Oxfmt (`vp check`)                                                                                                                                                                                                          |
| `bun run check-types`      | TypeScript 7 over `expo/tsconfig.base`                                                                                                                                                                                                 |
| `bun run test`             | Jest with `jest-expo`, on Node                                                                                                                                                                                                         |
| `bun run export`           | Production export for iOS and Android into `dist` (needs the shared packages built)                                                                                                                                                    |
| `bun run check:bundle`     | Fails if the export contains the device check, the gallery, the tax vectors or a secret-shaped string, if an `EXPO_PUBLIC_*` address it inlined is plain HTTP or local, or if its source maps show a package bundled from two installs |
| `bun run doctor`           | `expo-doctor`, tolerating only its same-version duplicate finding from Bun's isolated linker, and for 7 days a newly recommended SDK minor or patch release, as a warning with its due date (see `scripts/run-expo-doctor.ts`)         |

CI runs all of these in the `📱 Mobile checks` job on GitHub's Linux runners. It does not build a native app or run an emulator. The Maestro flows on an Android emulator run locally with `bun run test:e2e:android` (not in CI since 4 December 2026), and prove Hermes at runtime on Android. Nothing in CI proves Android or iOS at runtime.

## Rules

Colours, sizes and type come from `useTheme()` (never a hex or rgb value); figures come from `@flump/finance-engine` and are formatted by `@flump/format` (no money maths here). `check:laws` scans `app/` and `src/` with every UI check: raw colours, tabular numbers, style literals, icons, number inputs, tax formulas and copy. `ios/` and `android/` are generated by `expo prebuild` and never committed.

- **Components** live in `src/components/<Name>/` with four files: `Name.tsx`, `Name.styles.ts` (a StyleSheet factory that takes the theme), `Name.test.tsx` and `Name.states.ts` (named prop sets for the gallery and the tests, in place of Storybook). No `index.ts` barrel: import from `Name/Name` (AGENTS.md section 1).
- **Raw primitives:** outside `src/components`, the lint (Oxlint) refuses React Native's `Text`, `Pressable` and `TextInput`. Use the app's own: they keep text scalable, targets at least 48 points and every control named.
- **The data door:** only `src/data` may import `@flump/api-client` or call `fetch` (O5 seam 2). It holds the WorkOS token calls, the API client and the account check.
- **Home screen widgets:** expo-widgets keeps what a widget shows unsealed (Android preferences, an iOS App Group), so it holds only the names and links of the quick actions, and a figure or a name only once the person turns that on (Settings, This phone, Home screen); `src/widgets/widgetFigures.ts` is the one way a figure gets there and writes "Hidden" the moment App lock or Hide amounts goes on. It is left out of Android backups and set back to "Open Flump" (Quick add) or "Off" (the others) on sign-out, session end, deletion and any launch with nobody signed in. The expo-widgets library is linked into every build; the widget itself only with the switch on. Android tells no widget that the phone went light or dark, so its widgets are drawn again as the app starts, comes back and is left (`redrawAroundUse`), and by the phone each hour. Nor does it tell a widget's layout the phone's text size, so the app hands it over (`createTextScaling`): a new size fits once Flump is next opened. Their pictures in the phone's widget list are in `assets/android-widgets`. An Android app brought back after the phone ended it no longer opens the link that first started it (`openLinksOnce` in `app.config.ts`).
- **Tokens:** only `src/auth/tokenStore.ts` touches the secure store, and only for the refresh token. No token value goes into a log, an error message or the screen (`src/auth/noTokenLeaks.test.ts`). It is deleted on sign-out, a rejected refresh and a fresh token the API refuses. A read the store refuses (an iPhone still locked, or a value that can never be decrypted) deletes nothing: the app shows the offline screen, whose Sign out clears it (coordinator, 25 November 2026).
- **200% text:** each component's test renders every state from its `.states.ts` at a text scale of 2 and checks nothing would clip. The look on a real phone is a hand check.
