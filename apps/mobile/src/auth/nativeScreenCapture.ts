import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type { NativeScreenCapture } from "./screenCaptureGuard";

/** expo-screen-capture's native module (58.0.6): the two calls under its JS wrappers. */
interface ExpoScreenCaptureModule {
  preventScreenCapture(): Promise<void>;
  allowScreenCapture(): Promise<void>;
}

/**
 * Android only: FLAG_SECURE on the app's window while any screen capture reason holds (app lock,
 * hide amounts, one-time token), so the recents card is blank and screenshots are refused. Not on
 * iOS, where the same call also blocks screen recording and the gate's cover handles the app
 * switcher. Absent from a build without the module.
 *
 * It calls the native module itself, not expo-screen-capture's `preventScreenCaptureAsync`: that
 * wrapper keeps a module-level set of keys and skips the native call while its key is in the set,
 * so the guard's re-apply on each return to the foreground (a rebuilt activity drops
 * FLAG_SECURE) would never reach `window.addFlags`. Nothing calls the wrapper, so its key set stays
 * empty and cannot fall out of step with this. The package stays a dependency for autolinking the
 * native module; nativeScreenCapture.package.test.ts reads its source, which also keeps knip
 * counting it as used. Looked up with `requireOptionalNativeModule`, never
 * a dynamic `import()`, which breaks check-mobile-bundle's single-install check.
 */
export function createNativeScreenCapture(): NativeScreenCapture | undefined {
  if (Platform.OS !== "android") {
    return undefined;
  }
  const native = requireOptionalNativeModule<ExpoScreenCaptureModule>("ExpoScreenCapture");
  if (!native) {
    return undefined;
  }
  return {
    prevent: () => native.preventScreenCapture(),
    allow: () => native.allowScreenCapture(),
  };
}
