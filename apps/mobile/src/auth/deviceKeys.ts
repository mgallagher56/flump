/**
 * Every secure store key besides the refresh token (E12 S9): the theme and motion choices, the app
 * lock flag, since S7 the offline cache's key (and since 11 December 2026 the waiting edits' key), since S18 the hide amounts flag, and since the
 * collapsible sections the remembered open sections, and the "Count my visits" objection, cleared together by the iOS reinstall wipe
 * (`reinstall.ts`). Sign-out keeps the theme, motion, open section and visit counting choices, so it does not use
 * this.
 */
import {
  CHECK_IN_REMINDER_ID_KEY,
  CHECK_IN_REMINDER_KEY,
  DEVICE_LOCK_KEY,
  HIDE_AMOUNTS_KEY,
  MOTION_KEY,
  OFFLINE_CACHE_KEY,
  OUTBOX_KEY,
  SECTION_OPEN_KEY,
  THEME_KEY,
  VISIT_COUNTING_OFF_KEY,
} from "../device/storageKeys";
import type { Clearable } from "./reinstall";
import type { SecureStoreLike } from "./tokenStore";

export function deviceKeys(store: SecureStoreLike, accessible: number): Clearable {
  const options = { keychainAccessible: accessible };
  return {
    async clear() {
      let cleared = true;
      for (const key of [
        THEME_KEY,
        MOTION_KEY,
        DEVICE_LOCK_KEY,
        OFFLINE_CACHE_KEY,
        OUTBOX_KEY,
        HIDE_AMOUNTS_KEY,
        CHECK_IN_REMINDER_KEY,
        CHECK_IN_REMINDER_ID_KEY,
        SECTION_OPEN_KEY,
        VISIT_COUNTING_OFF_KEY,
      ]) {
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
