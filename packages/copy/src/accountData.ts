/**
 * The words for "Download your data", "Delete your account", the last step of a deletion, the app
 * lock and re-authentication (E12 S9, plan 9.10). Plain en-GB per docs/copy/COPY-GUIDE.md.
 *
 * The `WEB_*` groups are read by web's settings pages and the phone's screens, so an edit here
 * changes both; their names say the words began as web's. Everything else is the phone's alone:
 * web has no app lock, no share sheet and no in-place re-authentication.
 */
import { RECENT_LOGIN } from "./conflict.js";
import { thisDevice, thisDeviceStart } from "./device.js";

export const RESET_PHRASE = "RESET";

/** The contract's `DELETE_USER_CONFIRMATION`. */
export const DELETE_PHRASE = "DELETE";

export const WEB_EXPORT = {
  heading: "Download your data",
  description:
    "Get a copy of your Flump data as one JSON file, or as a spreadsheet without your receipt files.",
  button: "Download your data",
  spreadsheetButton: "Download spreadsheet",
  pending: "Preparing your file",
  rateLimited: "You have tried this a few times in a short while. Wait a little, then try again.",
  failed: "We could not prepare your download. Try again.",
} as const;

/** `DeleteAccountSection` and `account.ts`. */
export const WEB_DELETE = {
  heading: "Delete your account",
  description:
    "This deletes your Flump account and all your data. To keep a copy, download your data first.",
  trigger: "Delete account",
  confirmTitle: "Delete your account?",
  listIntro: "This deletes the following for good:",
  /** Outside the UK there are no tax records, only what was added before a move, so the line fits both. */
  list: (ukRules: boolean): ReadonlyArray<string> => [
    "Your profile and settings",
    "Your accounts and their balance history",
    ukRules ? "Your budget, savings and tax records" : "Your budget, savings and other records",
    "Your check-ins and any imports not yet finished",
    "Your AI connections and their activity log",
    "Your sign-in",
  ],
  retention:
    "We keep a short record that an account was deleted, with no personal details, for 24 months.",
  final: "This cannot be undone. You are signed out straight away.",
  /** Shown while the `plus` area is open: Flump cannot cancel a plan the stores sold. */
  storePlan:
    "If you bought Flump Plus in the App Store or Google Play, cancel it there too. Deleting your account does not cancel it.",
  confirm: "Delete my account",
  pending: "Deleting",
  rateLimited: "You have tried this a few times in a short while. Wait a little, then try again.",
  recentLogin: RECENT_LOGIN,
  failed: "We could not delete your account. Try again.",
  signInAgain: "Sign in again",
} as const;

/**
 * `DataTab`'s "Delete your financial data" section and dialog (E12 S15). Web shows any failure
 * other than a recent sign-in as `failed`; `recentLogin` is web's `RECENT_LOGIN_MESSAGE`.
 */
export const WEB_RESET = {
  heading: "Delete your financial data",
  /** Outside the UK, records added before a move go too, named without UK tax words. */
  description: (ukRules: boolean) =>
    `This deletes your accounts and balances, budget entries and ${ukRules ? "tax" : "other"} records. You then set up Flump again.`,
  trigger: "Delete financial data",
  confirmTitle: "Delete all your financial data?",
  listIntro: "This deletes the following for good:",
  list: (ukRules: boolean): ReadonlyArray<string> => [
    "All accounts and their balance history",
    "All budget entries and recurring rules",
    ukRules ? "All income and cost records by tax year" : "All income and cost records",
    "Your property, salary and savings details",
  ],
  final: "This cannot be undone. Your sign-in stays, and you set up Flump again.",
  confirm: "Delete financial data",
  pending: "Deleting",
  success: "All financial data deleted",
  recentLogin: RECENT_LOGIN,
  failed: "We could not delete your financial data. Nothing has changed. Try again.",
  signInAgain: "Sign in again",
} as const;

/** `AccountDeletedNotice`. */
export const WEB_ACCOUNT_DELETED = {
  heading: "Your account has been deleted",
  body: "Your data and your login have been removed, and you have been signed out.",
  thanks: "Thank you for using Flump.",
  /** Web. The phone has no link to the site, whose menus lead to prices (store rules). */
  homeLink: "Go to the home page",
} as const;

/** `FinishDeletionPanel` (and `AccountDeletedNotice`'s Sign out). */
export const WEB_FINISH_DELETION = {
  heading: "Finish deleting your account",
  deleted: "Your data has been deleted.",
  lastStep: "One last step remains: removing your login. After that you will be signed out.",
  confirm: "Remove my login",
  pending: "Removing",
  retry: "Try again",
  identityPending: "We still could not remove your login. Try again.",
  rateLimited: "You have tried this a few times in a short while. Wait a little, then try again.",
  failed: "We could not remove your login. Try again.",
} as const;

/** "Type DELETE to confirm", as both web panels label the field. */
export const typePhraseLabel = (phrase: string) => `Type ${phrase} to confirm`;

/** Phone. The Data page: its title, the legal links and the one offline line. */
export const DATA_PAGE = {
  title: "Data",
  legalHeading: "Legal pages",
  offline:
    "You are offline. Downloading your data, deleting your data and deleting your account need a connection.",
} as const;

/** Phone. The export words: the share sheet stands in for web's browser download. */
export const EXPORT = {
  /** Said before the file is shared (decided by the coordinator, 27 November 2026). */
  beforeSharing:
    "The file holds all your figures. Once you share it, Flump can no longer protect it.",
  /** The two files, as rows. */
  spreadsheet: { label: "Spreadsheet", detail: "Without your receipt files" },
  everything: { label: "All your data", detail: "One JSON file, with your receipt files" },
  get shared() {
    return `Flump has removed its copy of the file from ${thisDevice()}.`;
  },
} as const;

/** Phone. The reset outcome beyond web's: the request had no answer in time. */
export const RESET = {
  noAnswer:
    "We did not get an answer in time, so we cannot tell yet if your data was deleted. Try again.",
} as const;

/** Phone. The delete outcomes, beyond web's. */
export const DELETE = {
  /** 503 `account_deletion_unavailable`: the backend's sentence, and that nothing changed. */
  unavailable: "Account deletion is not available right now. Nothing has changed. Try again later.",
  /** No answer in 30 seconds, or the connection dropped: it claims nothing either way. */
  noAnswer:
    "We did not get an answer in time, so we cannot tell yet if your account was deleted. Try again.",
} as const;

/** Phone. After "Sign in again", which signs in again in place and keeps the session. */
export const REAUTH = {
  differentAccount:
    "A different account signed in, so nothing has changed. You are still signed in to this account.",
  failed: "Sign-in did not finish. Nothing has changed. Try again.",
  /** No answer, a 5xx, a 429 or a body we could not read: it names no cause. */
  unavailable: "Sign-in could not be checked just now. Nothing has changed. Try again.",
} as const;

/** The same person signed in again: the deletion still waits for their press. */
export const reauthConfirmed = (button: string) =>
  `You signed in again. Select "${button}" to finish.`;

/** The way back from the delete page where it shows in place of another screen. */
export const CANCEL = "Cancel";

/** After the deletion confirmation, on to the sign-in screen. */
export const ACCOUNT_DELETED_CLOSE = "Close";

/** Phone. App lock. A screen gate on this phone: never called encryption or account protection. */
export const APP_LOCK = {
  label: "App lock",
  hint: "Asks for your face, fingerprint or passcode when you open Flump, and after a minute away.",
  get noScreenLock() {
    return `Set a screen lock on ${thisDevice()} to use app lock.`;
  },
  /** Android only: FLAG_SECURE is set while app lock is on. */
  screenshotsOff: "Screenshots of Flump are off while app lock is on.",
  failed: "We could not change app lock. Try again.",
  promptUnlock: "Unlock Flump",
  promptTurnOn: "Turn on app lock",
  promptTurnOff: "Turn off app lock",
} as const;

/** Phone. The cover while the app is locked. It shows no figures. */
export const LOCKED = {
  heading: "Flump is locked",
  body: "Confirm it is you with your face, fingerprint or passcode to carry on.",
  unlock: "Unlock",
  get noScreenLock() {
    return `${thisDeviceStart()} no longer has a screen lock, so Flump cannot open. Sign out, then sign in again.`;
  },
} as const;

/** The iOS Face ID permission sentence (`app.config.ts`). */
export const FACE_ID_PERMISSION = "Flump uses Face ID to open the app when you turn on app lock.";
