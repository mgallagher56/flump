/**
 * Shared Android screen capture guard (E12 S18 ruling 4): counts independent reasons to keep
 * FLAG_SECURE active and calls the native prevent/allow module only on transitions.
 *
 * Rules it keeps:
 * - Reasons are idempotent: holding the same reason twice is one hold.
 * - On Android (an injected `{ prevent, allow }` capture is present), `prevent` runs when the
 *   first reason is held and `allow` runs when the last is released, never twice in a row for the
 *   same state, and never overlapping an in-flight native call.
 * - A refused `prevent` is retried on the next return to the foreground (`"active"`) and on a
 *   timer with backoff (1, 2, 4 seconds and so on, capped at 30), while any reason still holds;
 *   the timer stops once blocked or once every reason is released. A refused `allow` is let go.
 * - A native call that never settles is given up after 10 seconds: the guard forgets it and syncs
 *   again (a timed-out `allow` counts as refused). A timed-out `prevent` that succeeds late, with
 *   nothing else in flight, counts as blocked, so a release since then still allows.
 * - With no capture (iOS, or a build without the module), it only counts reasons.
 */
export type ScreenCaptureReason = "appLock" | "hideAmounts" | "oneTimeToken";

/** React Native's `AppStateStatus`, without importing React Native here. */
export type AppStateLike = "active" | "background" | "inactive" | "unknown" | "extension";

/** expo-screen-capture's two calls: Android's FLAG_SECURE on the app's window, and off again. */
export interface NativeScreenCapture {
  prevent(): Promise<void>;
  allow(): Promise<void>;
}

/** Runs `run` after `ms` and returns a call that cancels it; injected so tests drive the clock. */
type Schedule = (run: () => void, ms: number) => () => void;

export interface ScreenCaptureGuardOptions {
  schedule?: Schedule;
  /** First retry delay after a refused `prevent`; doubles each time. */
  retryBaseMs?: number;
  retryMaxMs?: number;
  /** How long a native call may stay unsettled before the guard gives up on it. */
  callTimeoutMs?: number;
}

const defaultSchedule: Schedule = (run, ms) => {
  const id = setTimeout(run, ms);
  return () => clearTimeout(id);
};

export interface ScreenCaptureGuard {
  hold(reason: ScreenCaptureReason): void;
  release(reason: ScreenCaptureReason): void;
  held(): ReadonlySet<ScreenCaptureReason>;
  appStateChanged(next: AppStateLike): void;
}

export function createScreenCaptureGuard(
  capture?: NativeScreenCapture,
  options: ScreenCaptureGuardOptions = {},
): ScreenCaptureGuard {
  const schedule = options.schedule ?? defaultSchedule;
  const retryBaseMs = options.retryBaseMs ?? 1000;
  const retryMaxMs = options.retryMaxMs ?? 30_000;
  const callTimeoutMs = options.callTimeoutMs ?? 10_000;
  const reasons = new Set<ScreenCaptureReason>();
  /** True once `prevent` has succeeded and no `allow` has run since. */
  let blocked = false;
  let inFlight: "none" | "prevent" | "allow" = "none";
  /** Bumped per native call, so a call given up on cannot settle the state of a later one. */
  let callId = 0;
  let cancelCallTimeout: (() => void) | null = null;
  let cancelRetryTimer: (() => void) | null = null;
  /** Refused `prevent` calls in a row: sets the next retry delay. */
  let refusals = 0;

  function cancelRetry() {
    cancelRetryTimer?.();
    cancelRetryTimer = null;
  }

  function scheduleRetry() {
    cancelRetry();
    if (reasons.size === 0 || blocked) {
      return;
    }
    const delay = Math.min(retryBaseMs * 2 ** Math.min(refusals - 1, 30), retryMaxMs);
    cancelRetryTimer = schedule(() => {
      cancelRetryTimer = null;
      sync();
    }, delay);
  }

  /** Ends the current native call: clears its timeout and the in-flight state. */
  function settle() {
    cancelCallTimeout?.();
    cancelCallTimeout = null;
    inFlight = "none";
  }

  function run(
    native: NativeScreenCapture,
    kind: "prevent" | "allow",
    onDone: () => void,
    onRefused: () => void,
  ) {
    inFlight = kind;
    const id = ++callId;
    let call: Promise<void>;
    try {
      call = kind === "prevent" ? native.prevent() : native.allow();
    } catch {
      settle();
      onRefused();
      return;
    }
    cancelCallTimeout = schedule(() => {
      cancelCallTimeout = null;
      if (id !== callId || inFlight !== kind) {
        return;
      }
      // Never settled: forget it (a later settle of this call is stale) and sync again at once.
      callId += 1;
      settle();
      if (kind === "allow") {
        blocked = false;
      }
      sync();
    }, callTimeoutMs);
    void call.then(
      () => {
        if (id !== callId) {
          // A timed-out prevent that worked after all: blocked, if nothing else is under way.
          if (kind === "prevent" && inFlight === "none" && !blocked) {
            blocked = true;
            cancelRetry();
            sync();
          }
          return;
        }
        settle();
        onDone();
      },
      () => {
        if (id !== callId) {
          return;
        }
        settle();
        onRefused();
      },
    );
  }

  function sync() {
    if (!capture || inFlight !== "none") {
      return;
    }
    if (reasons.size > 0) {
      if (blocked) {
        return;
      }
      cancelRetry();
      run(
        capture,
        "prevent",
        () => {
          blocked = true;
          refusals = 0;
          // Released while prevent was in flight: allow again.
          sync();
        },
        () => {
          refusals += 1;
          scheduleRetry();
        },
      );
      return;
    }
    cancelRetry();
    refusals = 0;
    if (!blocked) {
      return;
    }
    const allowed = () => {
      // A refused allow is let go; only a new hold re-blocks. Held again meanwhile: prevent again.
      blocked = false;
      sync();
    };
    run(capture, "allow", allowed, allowed);
  }

  return {
    hold(reason) {
      if (reasons.has(reason)) {
        return;
      }
      reasons.add(reason);
      sync();
    },
    release(reason) {
      if (!reasons.delete(reason)) {
        return;
      }
      sync();
    },
    held: () => new Set(reasons),
    appStateChanged(next) {
      if (next === "active") {
        sync();
      }
    },
  };
}
