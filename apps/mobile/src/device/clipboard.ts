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
import type { SetStringOptions } from "expo-clipboard";

export interface ClipboardWriter {
  copy(text: string): Promise<boolean>;
}

/**
 * The part of expo-clipboard's native module used here: `setStringAsync(text, options)`. Every
 * option is optional; none set is plain text with no expiry, as the package's wrapper sends by
 * default. (A type-only import: nothing of the package's JavaScript is bundled.)
 */
export interface ClipboardModule {
  setStringAsync(text: string, options: SetStringOptions): Promise<boolean>;
}

export function createClipboard(module: ClipboardModule | null): ClipboardWriter {
  return {
    async copy(text) {
      if (!module) {
        return false;
      }
      try {
        return await module.setStringAsync(text, {});
      } catch {
        return false;
      }
    },
  };
}

/** The phone's clipboard, when this app binary carries expo-clipboard's native module. */
export function createDeviceClipboard(): ClipboardWriter {
  return createClipboard(requireOptionalNativeModule<ClipboardModule>("ExpoClipboard"));
}
