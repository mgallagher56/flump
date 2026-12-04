/**
 * The lasting "Reduce motion" choice on this phone (app redesign A9, G6, Q2): on or off, as web's
 * `flump-motion`. Off by default, when the orbs follow the phone's own Reduce Motion setting. Kept
 * like the colour theme choice (`themePreference.ts`): under `MOTION_KEY` in expo-secure-store, read
 * synchronously so the first frame already knows, and kept through sign-out.
 */
import { MOTION_KEY } from "./storageKeys";
import { deviceSecureStore } from "./themePreference";
import type { SyncSecureStoreLike } from "./themePreference";

/** The stored value while the choice is on; absent while off. */
const REDUCE = "reduce";

export interface MotionPreferenceStore {
  /** Whether the person chose to reduce motion. Off when nothing is stored or the store cannot be read. Never throws. */
  read(): boolean;
  /** Stores the choice (off removes it). Never throws: the choice applies while the app runs. */
  write(reduce: boolean): Promise<void>;
}

/** `accessible` is expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY, as the theme store's. */
export function createMotionPreferenceStore(
  store: SyncSecureStoreLike,
  accessible: number,
): MotionPreferenceStore {
  const options = { keychainAccessible: accessible };
  return {
    read() {
      try {
        return store.getItem(MOTION_KEY, options) === REDUCE;
      } catch {
        // A locked iPhone cannot read the Keychain: follow the phone until it can.
        return false;
      }
    },
    async write(reduce) {
      try {
        if (reduce) {
          await store.setItemAsync(MOTION_KEY, REDUCE, options);
        } else {
          await store.deleteItemAsync(MOTION_KEY, options);
        }
      } catch {
        // Not stored: it still applies until the app is closed.
      }
    },
  };
}

/** A store that keeps the choice in memory only: tests, the gallery, and a host without the module. */
export function memoryMotionPreferenceStore(initial = false): MotionPreferenceStore {
  let value = initial;
  return {
    read: () => value,
    async write(reduce) {
      value = reduce;
    },
  };
}

/**
 * The app's store: expo-secure-store with the theme store's keychain option. Loaded only when asked
 * for, so a host app without the native module (Expo Go) still opens, following the phone.
 */
export function deviceMotionPreferenceStore(): MotionPreferenceStore {
  const device = deviceSecureStore();
  return device
    ? createMotionPreferenceStore(device.store, device.accessible)
    : memoryMotionPreferenceStore();
}
