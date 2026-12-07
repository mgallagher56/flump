/**
 * Shared Android screen capture guard (E12 S18 ruling 4): counts independent reasons to keep
 * FLAG_SECURE active and calls the native prevent/allow module only on transitions.
 *
 * Rules it keeps:
 * - Reasons are idempotent: holding the same reason twice is one hold.
 * - On Android (an injected `{ prevent, allow }` capture is present), `prevent` runs when the
 *   first reason is held and `allow` runs when the last is released, never twice in a row for the
 *   same state, and never overlapping an in-flight native call.
 * - A refused `prevent` is retried on the next return to the foreground (`"active"`) while any
 *   reason still holds; a refused `allow` is let go.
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

export interface ScreenCaptureGuard {
  hold(reason: ScreenCaptureReason): void;
  release(reason: ScreenCaptureReason): void;
  held(): ReadonlySet<ScreenCaptureReason>;
  appStateChanged(next: AppStateLike): void;
}

export function createScreenCaptureGuard(capture?: NativeScreenCapture): ScreenCaptureGuard {
  const reasons = new Set<ScreenCaptureReason>();
  /** True once `prevent` has succeeded and no `allow` has run since. */
  let blocked = false;
  let inFlight: "none" | "prevent" | "allow" = "none";

  function sync() {
    if (!capture || inFlight !== "none") {
      return;
    }
    if (reasons.size > 0) {
      if (blocked) {
        return;
      }
      inFlight = "prevent";
      let call: Promise<void>;
      try {
        call = capture.prevent();
      } catch {
        inFlight = "none";
        return;
      }
      void call.then(
        () => {
          inFlight = "none";
          blocked = true;
          // Released while prevent was in flight: allow again.
          sync();
        },
        () => {
          inFlight = "none";
        },
      );
      return;
    }
    if (!blocked) {
      return;
    }
    inFlight = "allow";
    let call: Promise<void>;
    try {
      call = capture.allow();
    } catch {
      inFlight = "none";
      blocked = false;
      sync();
      return;
    }
    void call.then(
      () => {
        inFlight = "none";
        blocked = false;
        // Held again while allow was in flight: prevent again.
        sync();
      },
      () => {
        // A refused allow is let go; only a new hold re-blocks.
        inFlight = "none";
        blocked = false;
        sync();
      },
    );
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
