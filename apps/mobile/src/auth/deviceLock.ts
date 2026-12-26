/**
 * App lock (E12 S9): a screen gate on this phone, always on for whoever is signed in, as a bank's app
 * is (owner, 23 December 2026). Flump has a PIN of its own, chosen after signing in, and Face ID or a
 * fingerprint may be used in its place (owner, 25 December 2026). The signed-in shell is covered on a
 * cold start and after 60 seconds in the background, until one of them opens it. It is never a way to
 * sign in and changes nothing on the server or in how the data is stored.
 *
 * The PIN (`appPin.ts`) and the phone's biometrics (`biometrics.ts`) are injected, so every path is
 * tested on Node. Rules it keeps:
 * - Until someone confirms, the shell is hidden.
 * - A sign-in typed just now goes on to choosing a PIN (`signedInNow`), every time. A restored
 *   session needs the PIN; one with no PIN needs a new sign-in before one can be chosen.
 * - A forgotten PIN is replaced only after signing in again as the same person (`replacePin`).
 * - A failed or cancelled unlock stays locked, and biometrics still open Flump once the PIN has had
 *   too many wrong tries.
 * - Signing in again opens a browser, and that time counts as time away. The answer waits until the
 *   browser is done with (`signInAgainStarted`): a sign-in that went through counts as confirming,
 *   and anything else locks if the 60 seconds are up.
 * - Time away is measured on the wall clock and, when the app binary has the FlumpDevice module,
 *   on the phone's monotonic clock too (it cannot be set back and counts while the phone sleeps).
 *   Either clock reading 60 seconds or more, or running backwards, locks. Leaving while a PIN is
 *   being chosen counts too: coming back then asks for the PIN there is, or a new sign-in.
 * - From the first answer until sign-out it holds `"appLock"` in the shared screen capture guard
 *   (`screenCaptureGuard.ts`, Android only via `authDeps.ts`), before anyone hears of the phase.
 */
import { MAX_TRIES } from "./appPin";
import type { AppPin, PinCheck } from "./appPin";
import type { BiometricKind, Biometrics } from "./biometrics";
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { AppStateLike, NativeScreenCapture, ScreenCaptureGuard } from "./screenCaptureGuard";

/** Back after this long in the background, the app is locked again. */
export const LOCK_AFTER_MS = 60_000;

/**
 * `checking`: nobody is signed in, or the phone has not answered yet (covered, as locked).
 * `setPin`: just signed in, so choosing a PIN. `offerBiometrics`: the PIN is saved, and Face ID or a
 * fingerprint is offered. `signInNeeded`: signed in, with no PIN on this phone. `locked`: waiting for
 * the PIN or biometrics. `unlocked`: confirmed. Every phase but `unlocked` hides the shell.
 */
export type AppLockPhase =
  | "checking"
  | "setPin"
  | "offerBiometrics"
  | "signInNeeded"
  | "locked"
  | "unlocked";

export interface AppLockDetails {
  triesLeft: number;
  biometricKind: BiometricKind | null;
  biometricHardware: BiometricKind | null;
  biometricsOn: boolean;
  prompt: "none" | "open" | "closed";
}

const NO_DETAILS: AppLockDetails = {
  triesLeft: MAX_TRIES,
  biometricKind: null,
  biometricHardware: null,
  biometricsOn: false,
  prompt: "none",
};

const isSameDetails = (a: AppLockDetails, b: AppLockDetails) =>
  a.triesLeft === b.triesLeft &&
  a.biometricKind === b.biometricKind &&
  a.biometricHardware === b.biometricHardware &&
  a.biometricsOn === b.biometricsOn &&
  a.prompt === b.prompt;

const TIMED: ReadonlySet<AppLockPhase> = new Set(["unlocked", "setPin", "offerBiometrics"]);

export interface AppLockDeps {
  pin: AppPin;
  biometrics: Biometrics;
  /**
   * The shared guard (Android FLAG_SECURE) from `authDeps.ts`; SessionProvider forwards AppState
   * to it. A raw native capture is accepted for the older isolated tests only (`toCaptureGuard`).
   */
  screenCapture?: ScreenCaptureGuard | NativeScreenCapture;
  now(): number;
  /**
   * The phone's monotonic clock in milliseconds (`nativeClock.ts`), or null when it cannot be
   * read. Absent or null: the wall clock alone decides, as before.
   */
  monotonicNow?(): number | null;
}

export interface AppLock {
  getPhase: () => AppLockPhase;
  getDetails: () => AppLockDetails;
  subscribe: (listener: (phase: AppLockPhase) => void) => () => void;
  start(): Promise<void>;
  signedInNow(): Promise<void>;
  /**
   * "Sign in again" has opened its browser. Call the answer when it is over, saying whether the same
   * person signed in. Until then coming back does not lock, since signing in often takes a minute.
   */
  signInAgainStarted(): (confirmed: boolean) => void;
  /** Every AppState change: times the trips to the background. */
  appStateChanged(next: AppStateLike): void;
  unlock(): Promise<void>;
  unlockWithPin: (pin: string) => Promise<PinCheck>;
  choosePin: (pin: string) => Promise<boolean>;
  answerOffer: (use: boolean) => Promise<boolean>;
  turnOnBiometrics: () => Promise<boolean>;
  checkPin: (pin: string) => Promise<PinCheck>;
  changePin: (current: string, next: string) => Promise<boolean>;
  replacePin(signInAgain: () => Promise<boolean>): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Test-only: the app passes the shared guard, used as is. The S9 FLAG_SECURE tests pass a raw
 * `{ prevent, allow }`, which gets a private guard; as nothing else sees that guard, the lock
 * forwards the return to the foreground to it (`owned`). A shared guard hears it from
 * SessionProvider alone.
 */
function toCaptureGuard(
  capture?: ScreenCaptureGuard | NativeScreenCapture,
): { guard: ScreenCaptureGuard; owned: boolean } | undefined {
  if (!capture) {
    return undefined;
  }
  return "hold" in capture
    ? { guard: capture, owned: false }
    : { guard: createScreenCaptureGuard(capture), owned: true };
}

/** Backwards (the clock was set back) or 60 seconds or more. */
function isTimeAway(elapsed: number): boolean {
  return elapsed < 0 || elapsed >= LOCK_AFTER_MS;
}

export function createAppLock(deps: AppLockDeps): AppLock {
  let phase: AppLockPhase = "checking";
  let details = NO_DETAILS;
  // In memory only: a reboot (which also restarts the monotonic clock) ends the process, and a
  // cold start is locked anyway, so no boot id is needed.
  let leftAt: { wall: number; mono: number | null } | null = null;
  let inBackground = false;
  /** "Sign in again" is under way, so a lock that falls due waits for how it ends. */
  let signingInAgain = false;
  let lockIsDue = false;
  let isPinUnread = false;
  /** Bumped by `clear`: an answer from the phone that arrives after a sign-out changes nothing. */
  let epoch = 0;
  const capture = toCaptureGuard(deps.screenCapture);
  const captureGuard = capture?.guard;
  const listeners = new Set<(phase: AppLockPhase) => void>();

  function readMonotonic(): number | null {
    try {
      return deps.monotonicNow?.() ?? null;
    } catch {
      return null;
    }
  }

  const readClocks = () => ({ wall: deps.now(), mono: readMonotonic() });

  function set(next: AppLockPhase, changed: Partial<AppLockDetails> = {}) {
    const nextDetails = { ...details, ...changed };
    const isSame = isSameDetails(nextDetails, details);
    if (next === phase && isSame) {
      return;
    }
    if (!isSame) {
      details = nextDetails;
    }
    if (next !== phase) {
      phase = next;
      leftAt = inBackground && TIMED.has(phase) ? (leftAt ?? readClocks()) : null;
      if (phase !== "checking") {
        captureGuard?.hold("appLock");
      }
    }
    for (const listener of listeners) {
      listener(phase);
    }
  }

  const describe = (changed: Partial<AppLockDetails>) => set(phase, changed);

  async function readBiometrics(): Promise<
    Pick<AppLockDetails, "biometricKind" | "biometricHardware">
  > {
    const biometricKind = await deps.biometrics.kind();
    return {
      biometricKind,
      biometricHardware: biometricKind ?? (await deps.biometrics.hardware()),
    };
  }

  async function refreshKind(): Promise<BiometricKind | null> {
    const startedAt = epoch;
    const found = await readBiometrics();
    if (epoch === startedAt) {
      describe(found);
    }
    return found.biometricKind;
  }

  async function askPhone(): Promise<boolean> {
    if (details.prompt === "open") {
      return false;
    }
    const startedAt = epoch;
    describe({ prompt: "open" });
    const confirmed = await deps.biometrics.confirm();
    if (epoch !== startedAt) {
      return false;
    }
    describe({ prompt: "closed" });
    return confirmed;
  }

  async function readPin(): Promise<[AppLockPhase, Partial<AppLockDetails>]> {
    isPinUnread = false;
    try {
      const saved = await deps.pin.read();
      return saved
        ? ["locked", { triesLeft: saved.triesLeft, biometricsOn: saved.biometrics, prompt: "none" }]
        : ["signInNeeded", {}];
    } catch {
      isPinUnread = true;
      return ["locked", {}];
    }
  }

  async function readPinAgain() {
    const startedAt = epoch;
    const [next, changed] = await readPin();
    if (epoch === startedAt && phase === "locked") {
      set(next, { ...changed, prompt: details.prompt });
    }
  }

  async function start() {
    if (phase !== "checking") {
      return;
    }
    const startedAt = epoch;
    const [next, changed] = await readPin();
    const found = await readBiometrics();
    if (phase === "checking" && epoch === startedAt) {
      set(next, { ...changed, ...found });
    }
  }

  function lockNow() {
    if (phase === "unlocked") {
      set("locked", { prompt: "none" });
      return;
    }
    set("checking");
    void start();
  }

  function appStateChanged(next: AppStateLike) {
    if (next === "background") {
      inBackground = true;
      if (TIMED.has(phase)) {
        leftAt = readClocks();
      }
      return;
    }
    if (next !== "active") {
      return;
    }
    inBackground = false;
    if (capture?.owned) {
      capture.guard.appStateChanged(next);
    }
    const awayFrom = leftAt;
    leftAt = null;
    if (phase === "locked" || phase === "unlocked") {
      void refreshKind();
    }
    if (phase === "locked" && isPinUnread) {
      void readPinAgain();
    }
    if (!TIMED.has(phase) || awayFrom === null) {
      return;
    }
    const wallElapsed = deps.now() - awayFrom.wall;
    const monoNow = awayFrom.mono === null ? null : readMonotonic();
    const monoElapsed = awayFrom.mono === null || monoNow === null ? null : monoNow - awayFrom.mono;
    // Fail closed if either clock moved backwards while away, as well as after 60 seconds on
    // either: a wall clock set back by less than the time away is caught by the monotonic one.
    if (isTimeAway(wallElapsed) || (monoElapsed !== null && isTimeAway(monoElapsed))) {
      if (signingInAgain) {
        lockIsDue = true;
      } else {
        lockNow();
      }
    }
  }

  function signInAgainStarted() {
    const startedAt = epoch;
    signingInAgain = true;
    return (confirmed: boolean) => {
      if (epoch !== startedAt) {
        return;
      }
      signingInAgain = false;
      const due = lockIsDue;
      lockIsDue = false;
      if (confirmed) {
        // Still in the background: the time away starts again from this sign-in.
        leftAt = leftAt && readClocks();
      } else if (due) {
        lockNow();
      }
    };
  }

  async function unlock() {
    if (phase !== "locked" || !details.biometricsOn || details.prompt === "open") {
      return;
    }
    const startedAt = epoch;
    if ((await refreshKind()) === null || !(await askPhone())) {
      return;
    }
    if (epoch === startedAt && phase === "locked") {
      set("unlocked", { triesLeft: MAX_TRIES });
      await deps.pin.resetTries();
    }
  }

  async function checkPin(pin: string): Promise<PinCheck> {
    const startedAt = epoch;
    const answer = await deps.pin.check(pin);
    if (epoch !== startedAt) {
      return { result: "unavailable" };
    }
    if (answer.result !== "unavailable") {
      describe({
        triesLeft:
          answer.result === "right" ? MAX_TRIES : answer.result === "wrong" ? answer.triesLeft : 0,
      });
    }
    return answer;
  }

  async function unlockWithPin(pin: string): Promise<PinCheck> {
    if (phase === "locked" && isPinUnread) {
      await readPinAgain();
    }
    if (phase !== "locked") {
      return { result: "unavailable" };
    }
    const answer = await checkPin(pin);
    if (answer.result === "right" && phase === "locked") {
      set("unlocked");
    }
    return answer;
  }

  async function choosePin(pin: string): Promise<boolean> {
    if (phase !== "setPin") {
      return false;
    }
    const startedAt = epoch;
    if (!(await deps.pin.save(pin)) || epoch !== startedAt) {
      return false;
    }
    const found = await readBiometrics();
    if (epoch === startedAt && phase === "setPin") {
      set(found.biometricKind === null ? "unlocked" : "offerBiometrics", {
        ...found,
        biometricsOn: false,
        triesLeft: MAX_TRIES,
      });
    }
    return true;
  }

  async function turnOnBiometrics(): Promise<boolean> {
    const startedAt = epoch;
    if (!(await askPhone())) {
      return false;
    }
    if (epoch !== startedAt || !(await deps.pin.setBiometrics(true)) || epoch !== startedAt) {
      return false;
    }
    describe({ biometricsOn: true });
    return true;
  }

  async function answerOffer(use: boolean): Promise<boolean> {
    if (phase !== "offerBiometrics" || (use && !(await turnOnBiometrics()))) {
      return false;
    }
    if (phase === "offerBiometrics") {
      set("unlocked");
    }
    return true;
  }

  async function changePin(current: string, next: string): Promise<boolean> {
    const startedAt = epoch;
    if ((await checkPin(current)).result !== "right" || epoch !== startedAt) {
      return false;
    }
    return deps.pin.change(next);
  }

  async function replacePin(signInAgain: () => Promise<boolean>) {
    const startedAt = epoch;
    if ((await signInAgain()) && epoch === startedAt) {
      set("setPin");
    }
  }

  async function signedInNow() {
    epoch += 1;
    set("setPin", { ...NO_DETAILS });
    await deps.pin.clear();
  }

  function clear() {
    epoch += 1;
    leftAt = null;
    signingInAgain = false;
    lockIsDue = false;
    isPinUnread = false;
    set("checking", NO_DETAILS);
    captureGuard?.release("appLock");
    return deps.pin.clear();
  }

  return {
    getPhase: () => phase,
    getDetails: () => details,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    signedInNow,
    signInAgainStarted,
    appStateChanged,
    unlock,
    unlockWithPin,
    choosePin,
    answerOffer,
    turnOnBiometrics,
    checkPin,
    changePin,
    replacePin,
    clear,
  };
}
