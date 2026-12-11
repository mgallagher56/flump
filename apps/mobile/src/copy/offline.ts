/**
 * The words around saved figures shown offline (E12 S7). Neutral, en-GB, and true: the time is
 * when Flump last sent them, never when the app opened.
 */
export const SAVED_FIGURES = {
  /** `when` from `formatRelativeTime`: "just now", "2 hours ago", "yesterday". */
  lastUpdated: (when: string) => `You are offline. These figures were last updated ${when}.`,
  changes: "Changes need a connection.",
  tryAgain: "Try again",
} as const;

/**
 * On a form left open when the connection drops (E12 S7 follow-up): what was typed stays, and Save
 * works again once Flump answers. "Reconnect", as the copy guide says it. No blame and no alarm.
 */
export const SAVE_NEEDS_CONNECTION =
  "Saving needs a connection. What you typed stays here, so you can save it once you reconnect.";

/**
 * Edits kept on the phone while offline and sent once Flump answers (11 December 2026). Never
 * "sync" (copy guide 6.2): the change is "not sent yet", then "sent".
 */
export const OFFLINE_EDITS = {
  /** In the saved figures notice, replacing "Changes need a connection." on pages that keep them. */
  someKept: "Some changes need a connection. Others are kept on this phone until you reconnect.",
  /** How many edits wait, in the same notice. */
  waiting: (count: number) =>
    count === 1
      ? "1 change is not sent yet. It is sent when you reconnect."
      : `${count} changes are not sent yet. They are sent when you reconnect.`,
  /** On a form opened offline: Save works and keeps the change here. */
  formNote:
    "You are offline. Saving keeps this change on your phone and sends it when you reconnect.",
  /** Beside a row with a change not sent yet. */
  notSent: "Not sent yet",
  /** The toast after an offline save. */
  kept: "Saved on this phone. It is sent when you reconnect.",
  /** Above the changes that need the person, online or offline. */
  checkTitle: "Changes to check",
  clash: (what: string) => `${what} was also changed on another device. Choose which to keep.`,
  onThisPhone: "On this phone",
  savedElsewhere: "Saved on another device",
  keepMine: "Keep the version on this phone",
  keepTheirs: "Keep the version from the other device",
  gone: (what: string) => `${what} was deleted on another device, so this change cannot be sent.`,
  refused: (what: string) =>
    `Flump could not save this change to ${what}. Nothing has changed. Make the change again to fix it.`,
  maybeSaved: (what: string) =>
    `We cannot tell if ${what} was added before the connection dropped. Check the list, then choose.`,
  addAgain: "Add it again",
  alreadyThere: "It is already there",
  discard: "Remove this change",
  /** Above the page: how many changes wait for the person's choice. */
  toCheck: (count: number) =>
    count === 1
      ? "1 change made on this phone needs you to choose what happens to it."
      : `${count} changes made on this phone need you to choose what happens to them.`,
  checkThem: "Choose now",
  closeCheck: "Close",
  /** What a change is to, when its row has no name on this phone. */
  thisEntry: "This budget entry",
  thisAccount: "This account",
  /** Any other field. */
  otherField: "Other details",
  none: "None",
  essential: "Essential",
  flexible: "Flexible",
  moneyIn: "Money in",
  moneyOut: "Money out",
  on: "On",
  off: "Off",
  sole: "Sole",
  joint: "Joint",
  /** The sign-out confirmation, when edits wait. */
  signOutLoses: (count: number) =>
    count === 1
      ? "1 change on this phone is not sent yet. Signing out deletes it."
      : `${count} changes on this phone are not sent yet. Signing out deletes them.`,
} as const;

/** The sign-out confirmation's words, led by what is lost when changes wait on this phone. */
/**
 * A row's short notes on one line, such as a linked source and "Not sent yet": the parts carry no
 * full stop, so they are joined by " · ", which a reader speaks as a comma. Null when none.
 */
export function rowNotes(parts: ReadonlyArray<string | null | undefined>): string | null {
  const shown = parts.filter((part): part is string => typeof part === "string" && part !== "");
  return shown.length > 0 ? shown.join(" · ") : null;
}

export const signOutWithWaiting = (waiting: number, message: string): string =>
  waiting > 0 ? `${OFFLINE_EDITS.signOutLoses(waiting)} ${message}` : message;

/** A clash's field names, as the forms name them. */
export const EDIT_FIELD_LABELS: ReadonlyMap<string, string> = new Map([
  ["name", "Name"],
  ["amount", "Amount"],
  ["frequency", "How often"],
  ["category", "Category"],
  ["isEssential", "Essential spending"],
  ["isIncome", "Money in"],
  ["notes", "Notes"],
  ["balance", "Balance"],
  ["interestRate", "Interest rate"],
  ["monthlyContribution", "Monthly payment in"],
  ["creditLimit", "Credit limit"],
  ["promoZeroPercentUntil", "0% interest period ends"],
  ["termMonths", "Months left"],
  ["fixedRateEndDate", "Fixed rate ends"],
  ["ownership", "Ownership"],
  ["sharePercent", "Your share"],
]);
