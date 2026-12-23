/**
 * The secure store keys besides the refresh token (E12 S9) that the iOS reinstall wipe
 * (`reinstall.ts`) clears together: the theme and motion choices, the app lock flag, since S7 the
 * offline cache's key (and since 11 December 2026 the waiting edits' key), since S18 the hide
 * amounts flag, since the collapsible sections the remembered open sections, the mark that
 * RevenueCat knows the person, this phone's sign-in pass, and the Group expenses link last opened. Sign-out keeps
 * the theme, motion and open section choices, so it does not use this.
 *
 * Left out on purpose: the "Count my visits" objection (`VISIT_COUNTING_OFF_KEY`). Kept through a
 * reinstall on iOS, an objection stays in force; an Android uninstall still clears it, which is
 * why the privacy notice asks people to switch it off again after a reinstall.
 */
import type { SplitLinkStore } from "../device/splitLink";
import {
  CHECK_IN_REMINDER_ID_KEY,
  CHECK_IN_REMINDER_KEY,
  DATE_REMINDERS_KEY,
  DEVICE_LOCK_KEY,
  HIDE_AMOUNTS_KEY,
  MOTION_KEY,
  OFFLINE_CACHE_KEY,
  OUTBOX_KEY,
  PLUS_CUSTOMER_KEY,
  SECTION_OPEN_KEY,
  SIGN_IN_DEVICE_KEY,
  THEME_KEY,
  WIDGET_CHOICES_KEY,
} from "../device/storageKeys";
import type { Clearable } from "./reinstall";
import type { SecureStoreLike } from "./tokenStore";

export function deviceKeys(
  store: SecureStoreLike,
  accessible: number,
  /** Cleared through its own store, which may have read the link before the wipe began. */
  splitLink: Pick<SplitLinkStore, "clearSaved">,
): Clearable {
  const options = { keychainAccessible: accessible };
  return {
    async clear() {
      let cleared = await splitLink.clearSaved();
      for (const key of [
        THEME_KEY,
        MOTION_KEY,
        DEVICE_LOCK_KEY,
        OFFLINE_CACHE_KEY,
        OUTBOX_KEY,
        HIDE_AMOUNTS_KEY,
        CHECK_IN_REMINDER_KEY,
        CHECK_IN_REMINDER_ID_KEY,
        DATE_REMINDERS_KEY,
        SECTION_OPEN_KEY,
        PLUS_CUSTOMER_KEY,
        SIGN_IN_DEVICE_KEY,
        WIDGET_CHOICES_KEY,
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
