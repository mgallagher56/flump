/**
 * App lock (E12 S9, decided by the coordinator on 27 November 2026): a screen gate on this phone,
 * off by default. While on, the signed-in shell is covered on a cold start and after 60 seconds in
 * the background, until the phone's own biometrics or passcode confirm. It is never a way to sign
 * in and changes nothing on the server or in how the data is stored.
 *
 * The phone is reached through an injected authenticator (expo-local-authentication in
 * `authDeps.ts`) and the flag through an injected secure store, so every path is tested on Node.
 * Rules it keeps:
 * - Only the exact flag value "on" counts; a flag that cannot be read fails closed (locked).
 * - Turning it on or off asks the phone first; nothing is stored on a cancelled prompt.
 * - A failed or cancelled unlock stays locked. A phone whose screen lock was removed while the
 *   lock was on cannot unlock at all: only signing out (which clears the flag) leaves it.
 * - Time in the sign-in browser or in the phone's own prompt never counts as time away.
 * - Time away is measured on the wall clock and, when the app binary has the FlumpDevice module,
 *   on the phone's monotonic clock too (it cannot be set back and counts while the phone sleeps).
 *   Either clock reading 60 seconds or more, or running backwards, locks.
 * - While it is on (locked or not), it holds `"appLock"` in the shared screen capture guard
 *   (`screenCaptureGuard.ts`, Android only via `authDeps.ts`) before anyone hears of the phase,
 *   so from a cold start too, and releases it when turned off or cleared.
 */
import { DEVICE_LOCK_KEY } from "../device/storageKeys";
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { AppStateLike, NativeScreenCapture, ScreenCaptureGuard } from "./screenCaptureGuard";
import type { SecureStoreLike } from "./tokenStore";

/** Back after this long in the background, the app is locked again. */
export const LOCK_AFTER_MS = 60_000;

/** expo-local-authentication's `SecurityLevel.NONE`: no passcode, pattern or biometrics. */
const SECURITY_LEVEL_NONE = 0;
const FLAG_ON = "on";

/** The two expo-local-authentication calls this needs. */
export interface Authenticator {
  getEnrolledLevelAsync(): Promise<number>;
  authenticateAsync(options: {
    promptMessage: string;
    disableDeviceFallback?: boolean;
  }): Promise<{ success: boolean }>;
}

/**
 * `checking`: the flag is being read on a cold start (covered, as locked). `off`: no lock.
 * `unlocked`: on, and confirmed. `locked`: on, waiting for Unlock. `noScreenLock`: on, but the
 * phone has no screen lock left to confirm with, so only signing out leaves it.
 */
export type AppLockPhase = "checking" | "off" | "unlocked" | "locked" | "noScreenLock";

export interface AppLockDeps {
  auth: Authenticator;
  store: SecureStoreLike;
  /**
   * The shared guard (Android FLAG_SECURE) from `authDeps.ts`; SessionProvider forwards AppState
   * to it. A raw native capture is accepted for the older isolated tests only (`toCaptureGuard`).
   */
  screenCapture?: ScreenCaptureGuard | NativeScreenCapture;
  /** expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY, as for the refresh token. */
  accessible: number;
  now(): number;
  /**
   * The phone's monotonic clock in milliseconds (`nativeClock.ts`), or null when it cannot be
   * read. Absent or null: the wall clock alone decides, as before.
   */
  monotonicNow?(): number | null;
  /** True while the sign-in browser is open: leaving for it is not time away. */
  isExempt(): boolean;
  /** What the phone's prompt says for each action. */
  prompts: { unlock: string; turnOn: string; turnOff: string };
}

export interface AppLock {
  getPhase: () => AppLockPhase;
  subscribe: (listener: (phase: AppLockPhase) => void) => () => void;
  /** Once, on a cold start: reads the flag. */
  start(): Promise<void>;
  /** Every AppState change: times the trips to the background. */
  appStateChanged(next: AppStateLike): void;
  /**
   * True while the phone's own prompt is showing (biometrics or passcode): exempts the iOS app
   * switcher cover so the prompt stays unobstructed. Leaving for the sign-in or re-auth browser
   * still exempts the 60-second time-away timer via `deps.isExempt()`, not the cover.
   */
  isPrompting(): boolean;
  unlock(): Promise<void>;
  /** Whether the phone has a screen lock to confirm with. */
  availability(): Promise<"available" | "noScreenLock">;
  turnOn(): Promise<"on" | "cancelled" | "noScreenLock" | "failed">;
  turnOff(): Promise<"off" | "cancelled" | "failed">;
  /** Sign-out, session end and deletion: removes the flag, with no prompt. */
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
  // In memory only: a reboot (which also restarts the monotonic clock) ends the process, and a
  // cold start with the lock on is locked anyway, so no boot id is needed.
  let leftAt: { wall: number; mono: number | null } | null = null;
  let prompting = 0;
  const capture = toCaptureGuard(deps.screenCapture);
  const captureGuard = capture?.guard;
  const listeners = new Set<(phase: AppLockPhase) => void>();
  const options = { keychainAccessible: deps.accessible };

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
    if (phase !== "off" && phase !== "checking") {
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
  async function confirm(promptMessage: string): Promise<boolean> {
    prompting += 1;
    try {
      // The passcode stays allowed, so a phone without biometrics can still confirm.
      const result = await deps.auth.authenticateAsync({
        promptMessage,
        disableDeviceFallback: false,
      });
      return result.success === true;
    } catch {
      return false;
    } finally {
      prompting -= 1;
    }
  }

  async function start() {
    if (phase !== "checking") {
      return;
    }
    let flag: string | null;
    try {
      flag = await deps.store.getItemAsync(DEVICE_LOCK_KEY, options);
    } catch {
      // Fail closed: Unlock or Sign out will sort it out (unless cleared meanwhile).
      if (phase === "checking") {
        set("locked");
      }
      return;
    }
    // Cleared (signed out) while the flag was read: the flag is gone, so nothing may lock now.
    if (phase !== "checking") {
      return;
    }
    if (flag !== FLAG_ON) {
      return set("off");
    }
    let next: AppLockPhase;
    try {
      next = (await hasScreenLock()) ? "locked" : "noScreenLock";
    } catch {
      next = "locked";
    }
    if (phase === "checking") {
      set(next);
    }
  }

  function appStateChanged(next: AppStateLike) {
    if (next === "background") {
      if (phase === "unlocked" && !deps.isExempt() && prompting === 0) {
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
        set("locked");
      }
    }
  }

  async function unlock() {
    if (phase !== "locked") {
      return;
    }
    let available: boolean;
    try {
      available = await hasScreenLock();
    } catch {
      return;
    }
    if (!available) {
      return set("noScreenLock");
    }
    if (await confirm(deps.prompts.unlock)) {
      set("unlocked");
    }
  }

  async function availability(): Promise<"available" | "noScreenLock"> {
    try {
      return (await hasScreenLock()) ? "available" : "noScreenLock";
    } catch {
      return "noScreenLock";
    }
  }

  async function turnOn() {
    if ((await availability()) === "noScreenLock") {
      return "noScreenLock" as const;
    }
    if (!(await confirm(deps.prompts.turnOn))) {
      return "cancelled" as const;
    }
    try {
      await deps.store.setItemAsync(DEVICE_LOCK_KEY, FLAG_ON, options);
    } catch {
      return "failed" as const;
    }
    leftAt = null;
    set("unlocked");
    return "on" as const;
  }

  async function turnOff() {
    if (!(await confirm(deps.prompts.turnOff))) {
      return "cancelled" as const;
    }
    if (!(await removeFlag())) {
      return "failed" as const;
    }
    leftAt = null;
    set("off");
    return "off" as const;
  }

  /** Deletes the flag; if that fails, empties it, which reads as off. */
  async function removeFlag(): Promise<boolean> {
    try {
      await deps.store.deleteItemAsync(DEVICE_LOCK_KEY, options);
      return true;
    } catch {
      try {
        await deps.store.setItemAsync(DEVICE_LOCK_KEY, "", options);
        return true;
      } catch {
        return false;
      }
    }
  }

  async function clear() {
    leftAt = null;
    set("off");
    await removeFlag();
  }

  return {
    getPhase: () => phase,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    appStateChanged,
    isPrompting: () => prompting > 0,
    unlock,
    availability,
    turnOn,
    turnOff,
    clear,
  };
}
