/**
 * The phone quick actions (Marc, 10 Dec 2026): the round plus button above the phone bottom bar
 * opens a menu whose "Your quick actions" part holds up to four actions the person picks. The pick
 * is saved on the profile as `quickActions` so the web phone menu and the mobile app show the same
 * ones. Shared here so the backend, the web app and the mobile app read one list of keys, one
 * default and one set of labels.
 */

/** The actions a person can pick, in the order Settings lists them. */
export const QUICK_ACTION_KEYS = [
  "addAccount",
  "addExpense",
  "logWork",
  "checkIn",
  "addDebt",
  "addPensionPot",
  "addSavingsAccount",
] as const;

export type QuickActionKey = (typeof QUICK_ACTION_KEYS)[number];

/** The most quick actions the menu shows. A saved pick holds 0 up to this many. */
export const QUICK_ACTION_MAX = 4;

/** The quick actions when nothing is saved (`quickActions` is null). */
export const DEFAULT_QUICK_ACTIONS: ReadonlyArray<QuickActionKey> = [
  "addExpense",
  "addAccount",
  "checkIn",
];

/** What each quick action is called in the menu and in Settings (en-GB, sentence case). */
export const QUICK_ACTION_LABELS: Readonly<Record<QuickActionKey, string>> = {
  addAccount: "Add an account",
  addExpense: "Add a budget expense",
  logWork: "Log work",
  checkIn: "Start monthly check-in",
  addDebt: "Add a debt",
  addPensionPot: "Add a pension pot",
  addSavingsAccount: "Add a savings account",
};

export function isQuickActionKey(value: unknown): value is QuickActionKey {
  return typeof value === "string" && (QUICK_ACTION_KEYS as ReadonlyArray<string>).includes(value);
}

/**
 * The quick actions to show. Null or undefined means the defaults. Keeps the saved order, and
 * drops unknown keys, repeats and keys whose page is not available (switched off in Sections you
 * use, or not shown to this person). Shows at most four.
 *
 * Unlike `resolvePhoneTabs` it never refills: a dropped key leaves the list shorter, and an empty
 * saved pick shows no quick actions.
 */
export function resolveQuickActions(
  saved: ReadonlyArray<string> | null | undefined,
  isAvailable: (key: QuickActionKey) => boolean,
): Array<QuickActionKey> {
  const picked: Array<QuickActionKey> = [];
  for (const key of saved ?? DEFAULT_QUICK_ACTIONS) {
    if (picked.length >= QUICK_ACTION_MAX) {
      break;
    }
    if (isQuickActionKey(key) && !picked.includes(key) && isAvailable(key)) {
      picked.push(key);
    }
  }
  return picked;
}

/**
 * Settings' pickers (web and app): puts `key` in `slot` of the pick, or empties the slot when
 * `key` is null. A key already in another slot swaps with the one it replaces, as the phone tab
 * pickers do. Empty slots close up, so the saved list keeps the order shown, with no gaps. A slot
 * outside 0 to `QUICK_ACTION_MAX - 1` changes nothing.
 */
export function placeQuickAction(
  pick: ReadonlyArray<QuickActionKey>,
  slot: number,
  key: QuickActionKey | null,
): Array<QuickActionKey> {
  if (!Number.isInteger(slot) || slot < 0 || slot >= QUICK_ACTION_MAX) {
    return [...pick];
  }
  const slots: Array<QuickActionKey | null> = Array.from(
    { length: QUICK_ACTION_MAX },
    (_, index) => pick[index] ?? null,
  );
  const other = key === null ? -1 : slots.indexOf(key);
  if (other !== -1 && other !== slot) {
    slots[other] = slots[slot] ?? null;
  }
  slots[slot] = key;
  return slots.filter((value): value is QuickActionKey => value !== null);
}
