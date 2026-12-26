---
name: verify-phone
description: Launch the real Flump phone app on an iPhone simulator or Android emulator against a disposable local backend and database, and drive it as a person would with Maestro journeys that save screenshots and API read-backs as proof. Use to prove a change to apps/mobile, or to an API the phone uses, works in the real app before claiming it done or opening a PR.
---

# Verify the Flump phone app

Proves behaviour in the real app (`apps/mobile`) the way a person meets it: signed in on a phone, tapping through pages, with the saved data read back from the backend afterwards.

The app, the backend (built, with its normal sign-in checks on) and the Postgres database are real. Only the two outside services are stood in for, by `scripts/outside.ts`: WorkOS (sign-in and email change) and Resend (email). The backend's own `fetch` is blocked from any other host, and the servers answer on this machine only. This is what the 42 flows in `apps/mobile/e2e/flows` do not do: they run against a fixture server with made-up answers. They stay the regression suite. This skill is for proof against the real server, and for things two people do.

Never drive a deployed Flump. This skill only drives devices and servers it started. For the web app use `verify-flump`.

Everything goes through one helper, run from the repo root. Below, `V` means `.claude/skills/verify-phone/scripts/verify-phone`.

## Launch

```bash
V up ios                          # iPhone 17 simulator
V up android                      # Pixel_8_3 emulator
V up ios --device "iPhone 17e"    # another one that is not running
```

`up` boots the device, builds the backend with turbo, builds the app, installs it, starts Metro, Postgres, the backend and the stand-in on free ports, seeds the starting data, then opens the app and waits until this run's Metro has served it. The last line is `[verify-phone] ready: run <id> on <device>, evidence <dir>` and stdout is the run id.

The native app is kept in `~/.cache/flump/phone-app` by its Expo fingerprint, so only a native change builds it again (several minutes). With it kept, `up` took about 40 seconds on 23 December 2026.

Needs: `bun install` done, Docker running, Xcode with CocoaPods for iOS, the Android SDK and Android Studio's Java for Android. Maestro is fetched at its pinned version if it is missing.

It refuses a device that is already running, as somebody may be using it, and refuses to start a fourth (`VERIFY_MAX_DEVICES`). One iPhone and one Android run can be live together: then pass the run id to every command.

## Doctor

```bash
V doctor [run-id]
```

Read only. Checks that the database answers, that the recorded backend and stand-in own their ports, that Alex can sign in to the backend, that this run's Metro is the one answering, that the app is installed and loads from it, and that the run was built from this checkout as it is now. Run it first when anything looks off. `FAIL the run matches the checkout` means `V down`, then `V up`. Metro runs with `CI=1` and does not watch files, so relaunching the app after a checkout keeps the old code.

## Drive

```bash
V drive split-costs [run-id]          # a journey in journeys/
V drive /abs/path/to/mine.yaml        # your own
V drive business --dark               # in the dark theme
V drive business --keep               # from the data as it stands
```

Every drive starts from the same data: the database is copied again from the seeded one and the servers restart, which also clears the rate limits. A journey takes one to three minutes.

There are two people, chosen on the sign-in page:

- **Alex** has six months of balances over three years and a budget (`scripts/seed.ts`), and has turned on Business and Group expenses.
- **Sam** has finished setup and has no accounts.

A journey is a Maestro flow. Build it from `journeys/steps/`: `sign-in-as` (WHO), `open-from-more` (ROW, PAGE), `press` (BUTTON), `fill` (FIELD, VALUE) and `scroll-to` (TARGET). Then:

- `takeScreenshot: <name>` after each action that matters.
- `runScript: scripts/read.js` with AS, READ and SAVE reads `/v1/<READ>` as that person into `output.status` and `output.body`, and keeps it as `<SAVE>.json`. `scripts/inbox.js` with ADDRESS and SAVE does the same for email, into `output.mail` and `output.code`.
- `assertTrue` on what came back. Work each expected figure out by hand and show the working in a comment.

Keep journeys you write for one change in your scratchpad, with absolute paths to the steps. Use test ids and visible words, never coordinates. `apps/mobile/e2e/flows` is the best source of current handles.

Never weaken a journey to make it pass. A journey that fails because the app is wrong is the result: report it.

### Households

Households are off on the server unless `HOUSEHOLD_ENABLED` is set, and nothing checked in may set it (`scripts/check-household-gate.ts`). Set it yourself, for that run only:

```bash
HOUSEHOLD_ENABLED=true V up ios
```

A journey whose first line has `needs: household` starts with Alex and Sam in one household. `V household` does the same to the current data. People join on the website, so the phone has no journey for that part.

### Pictures for the public

A journey whose first line has `needs: closed areas` starts with the areas that `scripts/seed.ts` opens (`AREAS`) closed again, so a picture never shows one the public does not have.

## Evidence

Kept in `~/.flump-verify/evidence/<run-id>/`, outside the checkout, so it outlives `V down`. `VERIFY_EVIDENCE_ROOT` moves it.

- `journeys/<time>-<name>-<theme>/`: the screenshots, the JSON read-backs, `maestro.log`, `result.xml`, and `maestro/` with the screen at each failed step. `problems.txt` is there only if the backend logged an error or a blocked host while the journey ran.
- `logs/`: `backend.log`, `metro.log`, `outside.log`, `seed.log` and the builds. If the app never loaded, `device.png` and, on Android, `device.log` show what the device was doing.

A drive prints `PASS` or `FAIL`, the device and the folder, and exits 0 or 1. It also fails if this run's Metro stopped on the way: the app could then have loaded another checkout's code.

A proof shows the action and the state after it, and the saved data read back. Look at the screenshots before reporting: a pass says the words were there, not that the page looks right. Report the journey, the device, the folder and anything in `problems.txt`.

## Cleanup

```bash
V down [run-id]
V list
```

`down` stops the processes this run recorded, removes its database container with its volume, puts back the simulator settings it changed and shuts down the device it started. Evidence stays. It leaves alone a process or simulator that is no longer this run's, and fails, keeping the run listed, if the database is still there afterwards. An `up` that fails or is interrupted does the same. Always run it before reporting ready.

## Helpers

- `scripts/verify-phone`: the launcher. With no arguments it prints its usage.
- `scripts/seed.ts`: the starting data, written through the backend's own API.
- `scripts/outside.ts`: the stand-in for WorkOS and Resend, and the read-backs journeys use.
- `scripts/backend-preload.ts`: sends the backend's calls for those two hosts to the stand-in and blocks the rest.
- `scripts/help-pictures.ts`: turns the `help-pictures` journey's screenshots, light and dark, into the website's help pictures.
- `scripts/loopback.mjs`: keeps the backend and Metro off the network.
- `scripts/people.ts`: who can sign in.
- `tsconfig.json`: checked by `bun run check:laws`.

## Feature map

`features/README.md` indexes the features with a recipe for each. Read it before driving, and keep it current with `/pstack:maintain-verification-skill`.
