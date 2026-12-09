import { requireOptionalNativeModule } from "expo";

/** The app's own FlumpDevice module (apps/mobile/modules/flump-device). */
interface FlumpDeviceModule {
  elapsedRealtimeMs(): number;
}

/**
 * Milliseconds on a clock the user cannot set and that keeps counting while the phone sleeps:
 * Android's `SystemClock.elapsedRealtime()`, Darwin's `CLOCK_MONOTONIC_RAW`. Both start again from
 * zero on a reboot. Null in a build without the module or when the reading fails, so the caller
 * falls back to the wall clock. Looked up with `requireOptionalNativeModule`, never a dynamic
 * `import()`, as in `nativeScreenCapture.ts`.
 */
export function monotonicNow(): number | null {
  const native = requireOptionalNativeModule<FlumpDeviceModule>("FlumpDevice");
  if (!native) {
    return null;
  }
  try {
    const value = native.elapsedRealtimeMs();
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
