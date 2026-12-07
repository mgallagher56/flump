/**
 * Every secure store key besides the refresh token (E12 S9): the theme and motion choices, the app
 * lock flag and, since S7, the offline cache's key, cleared together by the iOS reinstall wipe
 * (`reinstall.ts`). Since S18 the wipe clears the hide amounts flag too, after those
 * (`reinstallDeviceKeys`). Sign-out keeps the theme and motion choices, so it does not use this.
 */
import {
  DEVICE_LOCK_KEY,
  HIDE_AMOUNTS_KEY,
  MOTION_KEY,
  OFFLINE_CACHE_KEY,
  THEME_KEY,
} from "../device/storageKeys";
import type { Clearable } from "./reinstall";
import type { SecureStoreLike } from "./tokenStore";

/** The S9 and S7 keys. */
const S9_KEYS = [THEME_KEY, MOTION_KEY, DEVICE_LOCK_KEY, OFFLINE_CACHE_KEY] as const;

function clearKeys(
  store: SecureStoreLike,
  accessible: number,
  keys: ReadonlyArray<string>,
): Clearable {
  const options = { keychainAccessible: accessible };
  return {
    async clear() {
      let cleared = true;
      for (const key of keys) {
        try {
          await store.deleteItemAsync(key, options);
        } catch {
          cleared = false;
        }
      }
      return cleared;
    },
  };
}

export function deviceKeys(store: SecureStoreLike, accessible: number): Clearable {
  return clearKeys(store, accessible, S9_KEYS);
}

/** What the reinstall wipe clears: the S9 keys, then the hide amounts flag (E12 S18). */
export function reinstallDeviceKeys(store: SecureStoreLike, accessible: number): Clearable {
  return clearKeys(store, accessible, [...S9_KEYS, HIDE_AMOUNTS_KEY]);
}
