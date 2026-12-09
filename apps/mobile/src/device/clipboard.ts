/**
 * Writes text to the phone's clipboard through expo-clipboard's native module (E12 S16).
 *
 * The native module is taken straight from `requireOptionalNativeModule("ExpoClipboard")`: null in
 * a development build without it, so the copy fails safely instead of crashing. Importing the
 * `expo-clipboard` package would crash there (it calls `requireNativeModule` on import), and
 * loading it lazily needs a dynamic `import()` (which bundled a second copy of `expo`, failing
 * the mobile bundle check) or a `require()` (which the lint rules forbid here). The package stays
 * a dependency so autolinking builds its native code. Never reads the clipboard and never logs
 * what was copied.
 */
import { requireOptionalNativeModule } from "expo";
import type {
  SetStringAndroidOptions,
  SetStringIOSOptions,
  SetStringOptions,
} from "expo-clipboard";

/** Two minutes: how long a sensitive clipboard entry stays on iOS before the system clears it. */
export const SENSITIVE_CLIPBOARD_TTL_MS = 120_000;

interface ClipboardCopyOptions {
  /**
   * Protects sensitive text on the clipboard: hides Android 13+ previews and clipboard history
   * (`isSensitive`; older Android ignores it), keeps the
   * value off iOS Universal Clipboard (`localOnly`), and expires it on iOS after two minutes.
   */
  sensitive?: boolean;
}

export interface ClipboardWriter {
  copy(text: string, options?: ClipboardCopyOptions): Promise<boolean>;
}

/**
 * `setStringAsync` options as the native `ExpoClipboard` module receives them
 * (`expo-clipboard/build/ExpoClipboard.d.ts`): platform options are flattened to top-level keys
 * and `expiresAt` is a Unix timestamp in milliseconds (the package's JS wrapper flattens
 * `android`/`ios` and calls `expiresAt.getTime()` before calling the native module).
 */
type NativeSetStringOptions = Omit<SetStringOptions, "android" | "ios"> &
  SetStringAndroidOptions &
  Omit<SetStringIOSOptions, "expiresAt"> & {
    expiresAt?: number;
  };

/**
 * The part of expo-clipboard's native module used here: `setStringAsync(text, options)`. Every
 * option is optional; none set is plain text with no expiry, as the package's wrapper sends by
 * default. (A type-only import: nothing of the package's JavaScript is bundled.)
 */
export interface ClipboardModule {
  setStringAsync(text: string, options: NativeSetStringOptions): Promise<boolean>;
}

export function createClipboard(
  module: ClipboardModule | null,
  now: () => number = () => Date.now(),
): ClipboardWriter {
  return {
    async copy(text, options) {
      if (!module) {
        return false;
      }
      const nativeOptions: NativeSetStringOptions = options?.sensitive
        ? {
            isSensitive: true,
            localOnly: true,
            expiresAt: now() + SENSITIVE_CLIPBOARD_TTL_MS,
          }
        : {};
      try {
        return await module.setStringAsync(text, nativeOptions);
      } catch {
        return false;
      }
    },
  };
}

/** The phone's clipboard, when this app binary carries expo-clipboard's native module. */
export function createDeviceClipboard(now?: () => number): ClipboardWriter {
  return createClipboard(requireOptionalNativeModule<ClipboardModule>("ExpoClipboard"), now);
}
