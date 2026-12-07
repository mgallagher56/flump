/**
 * Shared Android screen capture guard (E12 S18 ruling 4): counts independent reasons to keep
 * FLAG_SECURE active and calls the native prevent/allow module only on transitions.
 *
 * Rules it keeps:
 * - Reasons are idempotent: holding the same reason twice is one hold.
 * - On Android (an injected `{ prevent, allow }` capture is present), `prevent` runs when the
 *   first reason is held and `allow` runs when the last is released, never overlapping an
 *   in-flight native call. Outside a return to the foreground, neither runs twice in a row.
 * - Each return to the foreground (`"active"`) while a reason holds calls `prevent` again, even
 *   when already blocked: Android rebuilds the activity (a display size change) without the
 *   window's FLAG_SECURE (E12 S18 security review). With a native call in flight, it runs once that
 *   settles (at once, too, after a refused `prevent`), if a reason still holds.
 * - A refused `prevent` is retried on the next return to the foreground (`"active"`) and on a
 *   timer with backoff (1, 2, 4 seconds and so on, capped at 30), while any reason still holds;
 *   the timer stops once blocked or once every reason is released. A refused `allow` is let go.
 * - A native call that never settles is given up after 10 seconds: the guard forgets it and syncs
 *   again (a timed-out `allow` counts as refused). A timed-out `prevent` that succeeds late, with
 *   nothing else in flight, counts as blocked, so a release since then still allows. A timed-out
 *   `allow` that succeeds late after a later block counts as unblocked, so `prevent` runs again.
 * - With no capture (iOS, or a build without the module), it only counts reasons.
 */
export type ScreenCaptureReason = "appLock" | "hideAmounts" | "oneTimeToken";

/** React Native's `AppStateStatus`, without importing React Native here. */
export type AppStateLike = "active" | "background" | "inactive" | "unknown" | "extension";

/** expo-screen-capture's two native calls: Android's FLAG_SECURE on the app's window, and off again. */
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
  /** True once `prevent` has succeeded and is believed still in force. */
  let blocked = false;
  /**
   * True once any `prevent` has succeeded and no `allow` has run since: the last release allows
   * even while a foreground re-apply of `prevent` (which clears `blocked`) is refused or running.
   */
  let applied = false;
  let inFlight: "none" | "prevent" | "allow" = "none";
  /** Bumped per native call, so a call given up on cannot settle the state of a later one. */
  let callId = 0;
  let cancelCallTimeout: (() => void) | null = null;
  let cancelRetryTimer: (() => void) | null = null;
  /** Refused `prevent` calls in a row: sets the next retry delay. */
  let refusals = 0;
  /**
   * A return to the foreground came while a native call was in flight: once it settles, `prevent`
   * runs again (even when blocked, and at once after a refusal) while any reason still holds.
   */
  let reapplyPending = false;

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
        applied = false;
      }
      sync();
    }, callTimeoutMs);
    void call.then(
      () => {
        if (id !== callId) {
          // A timed-out prevent that worked after all: blocked, if nothing else is under way.
          if (kind === "prevent" && inFlight === "none" && !blocked) {
            blocked = true;
            applied = true;
            cancelRetry();
            sync();
          }
          // A timed-out allow that worked after all, over a later block: FLAG_SECURE is off again.
          if (kind === "allow" && blocked) {
            blocked = false;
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
      if (blocked && !reapplyPending) {
        return;
      }
      reapplyPending = false;
      cancelRetry();
      run(
        capture,
        "prevent",
        () => {
          blocked = true;
          applied = true;
          refusals = 0;
          // Released while prevent was in flight: allow again.
          sync();
        },
        () => {
          refusals += 1;
          if (reapplyPending) {
            // Back in front while it was refused: that return is the retry, so try again now.
            sync();
            return;
          }
          scheduleRetry();
        },
      );
      return;
    }
    cancelRetry();
    refusals = 0;
    reapplyPending = false;
    if (!applied) {
      return;
    }
    const allowed = () => {
      // A refused allow is let go; only a new hold re-blocks. Held again meanwhile: prevent again.
      blocked = false;
      applied = false;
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
      if (next !== "active") {
        return;
      }
      if (reasons.size > 0) {
        // Back in front: FLAG_SECURE may have gone with a rebuilt activity, so apply it again, now
        // or once the native call in flight settles.
        if (inFlight === "none") {
          blocked = false;
        } else {
          reapplyPending = true;
        }
      }
      sync();
    },
  };
}
