/**
 * The phone bottom bar (owner decision, 9 Dec 2026): Home and More are fixed; the person picks the
 * three tabs between them. The pick is saved on the profile as `phoneTabs` so the web phone bar and
 * the mobile app show the same three. Shared here so the backend, the web app and the mobile app
 * read one list of keys and one default.
 */

/** The pages a middle tab can open, in the order used to fill gaps. */
export const PHONE_TAB_KEYS = [
  "accounts",
  "budget",
  "takeHome",
  "tax",
  "savings",
  "pension",
  "retirement",
  "debt",
  "mortgage",
  // Work log and invoicing (owner choice, 10 Dec 2026): offered to people who work for
  // themselves; the apps decide that, not the contract.
  "invoicing",
] as const;

export type PhoneTabKey = (typeof PHONE_TAB_KEYS)[number];

/** How many middle tabs the bar has. A saved pick holds exactly this many. */
export const PHONE_TAB_COUNT = 3;

/**
 * The three middle tabs when nothing is saved (`phoneTabs` is null). Accounts left the defaults on
 * 12 December 2026 (owner decision): it is the data every area reads, reached from Home and More,
 * not an area of its own. It stays a key anyone can pick, so a saved pick keeps it.
 */
export const DEFAULT_PHONE_TABS: ReadonlyArray<PhoneTabKey> = ["budget", "takeHome", "savings"];

export function isPhoneTabKey(value: unknown): value is PhoneTabKey {
  return typeof value === "string" && (PHONE_TAB_KEYS as ReadonlyArray<string>).includes(value);
}

/**
 * The three middle tabs to show. Saved picks come first, in their order, skipping any the person
 * has switched off (or that are not known keys). Gaps are filled from the defaults, then from
 * `PHONE_TAB_KEYS` in order, skipping switched-off pages. Never repeats a key.
 *
 * Always three: if fewer than three pages are switched on, the remaining slots fall back to the
 * defaults and then the full list regardless of `isEnabled`, so the bar never has a hole.
 */
export function resolvePhoneTabs(
  phoneTabs: ReadonlyArray<string> | null | undefined,
  isEnabled: (key: PhoneTabKey) => boolean,
): Array<PhoneTabKey> {
  const picked: Array<PhoneTabKey> = [];
  const add = (key: PhoneTabKey) => {
    if (picked.length < PHONE_TAB_COUNT && !picked.includes(key)) {
      picked.push(key);
    }
  };
  for (const key of phoneTabs ?? []) {
    if (isPhoneTabKey(key) && isEnabled(key)) {
      add(key);
    }
  }
  for (const key of [...DEFAULT_PHONE_TABS, ...PHONE_TAB_KEYS]) {
    if (isEnabled(key)) {
      add(key);
    }
  }
  for (const key of [...DEFAULT_PHONE_TABS, ...PHONE_TAB_KEYS]) {
    add(key);
  }
  return picked;
}
