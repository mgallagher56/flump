/**
 * Every key the app keeps in expo-secure-store besides the refresh token (`auth/tokenStore.ts`),
 * in one place so the reinstall wipe and the storage notice can list them (E12 S9, decided by the
 * coordinator on 27 November 2026).
 */

/** The colour theme choice: "light" or "dark", absent for System. Kept through sign-out, as web's. */
export const THEME_KEY = "flump.theme";

/**
 * The lasting "Reduce motion" choice (app redesign A9, G6; web's `flump-motion`): "reduce" while it
 * is on, absent otherwise, when the orbs follow the phone's own setting. Kept through sign-out, as
 * the theme is.
 */
export const MOTION_KEY = "flump.motion";

/** "on" while app lock is switched on. Cleared on sign-out, session end and deletion. */
export const DEVICE_LOCK_KEY = "flump.device-lock";

/**
 * "on" while Hide amounts is switched on (E12 S18): Home and the Accounts list draw a mask in place
 * of every amount. Only the exact value "on" counts; a flag that cannot be read hides for that run.
 * Cleared on sign-out, session end, deletion and by the reinstall wipe, as the app lock flag is.
 */
export const HIDE_AMOUNTS_KEY = "flump.hide-amounts";

/**
 * The offline cache's AES-256 key (E12 S7), base64. "When unlocked, this device only", so a backup
 * or a copy of the sealed file on another phone cannot be read. Cleared, with the file, on
 * sign-out, session end, deletion, every new sign-in and a launch with no session.
 */
export const OFFLINE_CACHE_KEY = "flump.offline-cache-key";

/**
 * The AES-256 key of the edits waiting to sync (`data/outbox.ts`, 11 December 2026), base64. "When
 * unlocked, this device only", as the offline cache's. Cleared, with its file, on sign-out, session
 * end, deletion, a new sign-in, a launch with no session and the reinstall wipe; kept through the
 * quiet reconnect that sends the edits.
 */
export const OUTBOX_KEY = "flump.outbox-key";

/**
 * "on" while the monthly check-in day reminder is switched on. Kept on this phone only and
 * cleared on sign-out, session end, account deletion, financial data reset and reinstall.
 */
export const CHECK_IN_REMINDER_KEY = "flump.check-in-reminder";

/**
 * Where an earlier build stored the check-in reminder's random notification identifier. Reminders
 * now use fixed identifiers (`CHECK_IN_REMINDER_IDENTIFIERS`); this key is still read once to
 * cancel an older install's reminder, then removed, and is cleared with the other device keys.
 */
export const CHECK_IN_REMINDER_ID_KEY = "flump.check-in-reminder-id";

/**
 * Which date reminders are on, and how long before each (`device/dateReminders.ts`): a JSON map of
 * fixed names, `{"fixedRate":"3m"}`, removed once none is on. Never a date, an account or an amount.
 * On this phone only, and cleared with the check-in reminder's key.
 */
export const DATE_REMINDERS_KEY = "flump.date-reminders";

/**
 * Which collapsible sections the person opened or closed on this phone (collapsible sections, owner
 * decision A, 9 December 2026), as web's `flump.section-open`: one JSON map of fixed section names
 * written in the code ("budget.money-lasts") to true or false, holding only a change from a
 * section's default, and removed once none is left. Never an id, an account name or anything typed.
 * Kept through sign-out, as the theme is; cleared by the reinstall wipe.
 */
export const SECTION_OPEN_KEY = "flump.section-open";

/**
 * "off" while the person has switched off "Count my visits" on Settings, Data (privacy notice
 * 0.11), absent otherwise: as web's `umami.disabled`, it is written only for someone who objected,
 * so nothing is stored about anyone else. Kept through sign-out, as the theme is (the objection is
 * about this phone, not an account). Not in the iOS reinstall wipe (`auth/deviceKeys.ts`), so an
 * objection outlasts a reinstall on iOS; an Android uninstall clears it.
 */
export const VISIT_COUNTING_OFF_KEY = "flump.visit-counting-off";

/**
 * A one-way hash of the signed-in person's Flump user id, never the id, once they have pressed
 * "See plans" or "Restore purchases", when RevenueCat gets the id
 * (`device/plusCustomerMark.ts`). Cleared on sign-out, session end and deletion, and by the
 * reinstall wipe.
 */
export const PLUS_CUSTOMER_KEY = "flump.plus-customer";

/**
 * The pass Flump's server gave this phone at its last sign-in with an emailed code
 * (`device/signInDevicePass.ts`): it signs nobody in, and only gives this phone its own allowance of
 * codes. Kept through sign-out, which is when it is used; cleared when the account is deleted and by
 * the reinstall wipe.
 */
export const SIGN_IN_DEVICE_KEY = "flump.sign-in-device";

/**
 * The Group expenses link last opened on this phone (`device/splitLink.ts`): a JSON object of its
 * secret, the name the person chose and when it was opened. Whoever holds the secret can look at the
 * group, so it is here and never in a route. Removed after a week, once the link stops working, on
 * joining, sign-out, session end and deletion, and by the reinstall wipe.
 */
export const SPLIT_LINK_KEY = "flump.split-link";

/**
 * What the home screen widgets may show (`widgets/widgetFigures.ts`, F4): a JSON map of whether
 * figures are on and the picks for each widget, removed when it holds nothing but the defaults. The
 * one id in it is the picked savings goal's. Never a name or an amount. Cleared with the widgets, on
 * sign-out, session end, deletion and a launch with nobody signed in, and by the reinstall wipe.
 */
export const WIDGET_CHOICES_KEY = "flump.widget-choices";
