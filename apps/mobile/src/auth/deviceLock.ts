/**
 * App lock (E12 S9): a screen gate on this phone, always on for whoever is signed in, as a bank's app
 * is (owner, 23 December 2026; until then a switch, off by default). The signed-in shell is covered on
 * a cold start and after 60 seconds in the background, until the phone's own biometrics or passcode
 * confirm. It is never a way to sign in and changes nothing on the server or in how the data is
 * stored.
 *
 * The phone is reached through an injected authenticator (expo-local-authentication in
 * `authDeps.ts`), so every path is tested on Node. Rules it keeps:
 * - There is no flag to read or lose: until someone confirms, the shell is hidden.
 * - A sign-in typed just now counts as confirming (`signedInNow`); a restored session never does.
 * - A failed or cancelled unlock stays locked. A phone with no screen lock has nothing to confirm
 *   with, so Flump stays closed there until one is set.
 * - Signing in again opens a browser, and that time counts as time away. The answer waits until the
 *   browser is done with (`signInAgainStarted`): a sign-in that went through counts as confirming,
 *   and anything else locks if the 60 seconds are up.
 * - Time away is measured on the wall clock and, when the app binary has the FlumpDevice module,
 *   on the phone's monotonic clock too (it cannot be set back and counts while the phone sleeps).
 *   Either clock reading 60 seconds or more, or running backwards, locks.
 * - From the first answer until sign-out it holds `"appLock"` in the shared screen capture guard
 *   (`screenCaptureGuard.ts`, Android only via `authDeps.ts`), before anyone hears of the phase.
 */
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { AppStateLike, NativeScreenCapture, ScreenCaptureGuard } from "./screenCaptureGuard";

/** Back after this long in the background, the app is locked again. */
export const LOCK_AFTER_MS = 60_000;

/** expo-local-authentication's `SecurityLevel.NONE`: no passcode, pattern or biometrics. */
const SECURITY_LEVEL_NONE = 0;

/** The two expo-local-authentication calls this needs. */
export interface Authenticator {
  getEnrolledLevelAsync(): Promise<number>;
  authenticateAsync(options: {
    promptMessage: string;
    disableDeviceFallback?: boolean;
  }): Promise<{ success: boolean }>;
}

/**
 * `checking`: nobody is signed in, or the phone has not answered yet (covered, as locked).
 * `unlocked`: confirmed. `locked`: waiting for Unlock. `noScreenLock`: the phone has no screen lock to
 * confirm with; Unlock asks the phone again, for when one has been set.
 */
export type AppLockPhase = "checking" | "unlocked" | "locked" | "noScreenLock";

export interface AppLockDeps {
  auth: Authenticator;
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
  /** What the phone's prompt says. */
  prompt: string;
}

export interface AppLock {
  getPhase: () => AppLockPhase;
  subscribe: (listener: (phase: AppLockPhase) => void) => () => void;
  /** Someone's session was restored: locks, or says there is no screen lock. Nothing once answered. */
  start(): Promise<void>;
  /** Someone has just typed their sign-in: open, if the phone has a screen lock. */
  signedInNow(): Promise<void>;
  /**
   * "Sign in again" has opened its browser. Call the answer when it is over, saying whether the same
   * person signed in. Until then coming back does not lock, since signing in often takes a minute.
   */
  signInAgainStarted(): (confirmed: boolean) => void;
  /** Every AppState change: times the trips to the background. */
  appStateChanged(next: AppStateLike): void;
  unlock(): Promise<void>;
  /** Sign-out, session end and deletion: back to covered, with nothing held. */
  clear(): void;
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
  // In memory only: a reboot (which also restarts the monotonic clock) ends the process, and a
  // cold start is locked anyway, so no boot id is needed.
  let leftAt: { wall: number; mono: number | null } | null = null;
  /** "Sign in again" is under way, so a lock that falls due waits for how it ends. */
  let signingInAgain = false;
  let lockIsDue = false;
  /** An unlock is under way, so a second press asks nothing. */
  let unlocking = false;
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

  function set(next: AppLockPhase) {
    if (next === phase) {
      return;
    }
    phase = next;
    if (phase !== "checking") {
      captureGuard?.hold("appLock");
    } else {
      captureGuard?.release("appLock");
    }
    for (const listener of listeners) {
      listener(phase);
    }
  }

  async function hasScreenLock(): Promise<boolean> {
    return (await deps.auth.getEnrolledLevelAsync()) !== SECURITY_LEVEL_NONE;
  }

  /** Asks the phone. A thrown prompt (a system cancel) is a no. */
  async function confirm(): Promise<boolean> {
    try {
      // The passcode stays allowed, so a phone without biometrics can still confirm.
      const result = await deps.auth.authenticateAsync({
        promptMessage: deps.prompt,
        disableDeviceFallback: false,
      });
      return result.success === true;
    } catch {
      return false;
    }
  }

  /** What an unlock comes to: open, no screen lock to confirm with, or no change. */
  async function askToUnlock(startedAt: number): Promise<AppLockPhase | null> {
    try {
      if (!(await hasScreenLock())) {
        return "noScreenLock";
      }
    } catch {
      return null;
    }
    // One has been set since: from here it is an ordinary lock, so a cancelled prompt waits for Unlock.
    if (phase === "noScreenLock" && epoch === startedAt) {
      set("locked");
    }
    return (await confirm()) ? "unlocked" : null;
  }

  /** From `checking` to `next`, or to `noScreenLock`. A phone that cannot answer stays locked. */
  async function begin(next: "locked" | "unlocked") {
    if (phase !== "checking") {
      return;
    }
    const startedAt = epoch;
    let answer: AppLockPhase;
    try {
      answer = (await hasScreenLock()) ? next : "noScreenLock";
    } catch {
      answer = "locked";
    }
    if (phase === "checking" && epoch === startedAt) {
      set(answer);
    }
  }

  function appStateChanged(next: AppStateLike) {
    if (next === "background") {
      if (phase === "unlocked") {
        leftAt = { wall: deps.now(), mono: readMonotonic() };
      }
      return;
    }
    if (next !== "active") {
      return;
    }
    if (capture?.owned) {
      capture.guard.appStateChanged(next);
    }
    const awayFrom = leftAt;
    leftAt = null;
    if (phase === "unlocked" && awayFrom !== null) {
      const wallElapsed = deps.now() - awayFrom.wall;
      const monoNow = awayFrom.mono === null ? null : readMonotonic();
      const monoElapsed =
        awayFrom.mono === null || monoNow === null ? null : monoNow - awayFrom.mono;
      // Fail closed if either clock moved backwards while away, as well as after 60 seconds on
      // either: a wall clock set back by less than the time away is caught by the monotonic one.
      if (isTimeAway(wallElapsed) || (monoElapsed !== null && isTimeAway(monoElapsed))) {
        if (signingInAgain) {
          lockIsDue = true;
        } else {
          set("locked");
        }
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
        leftAt = leftAt && { wall: deps.now(), mono: readMonotonic() };
      } else if (due && phase === "unlocked") {
        set("locked");
      }
    };
  }

  async function unlock() {
    if ((phase !== "locked" && phase !== "noScreenLock") || unlocking) {
      return;
    }
    const startedAt = epoch;
    unlocking = true;
    const answer = await askToUnlock(startedAt);
    unlocking = false;
    if (answer !== null && epoch === startedAt) {
      set(answer);
    }
  }

  function clear() {
    epoch += 1;
    leftAt = null;
    signingInAgain = false;
    lockIsDue = false;
    set("checking");
  }

  return {
    getPhase: () => phase,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start: () => begin("locked"),
    signedInNow: () => begin("unlocked"),
    signInAgainStarted,
    appStateChanged,
    unlock,
    clear,
  };
}
