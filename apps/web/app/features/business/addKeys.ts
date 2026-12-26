/** The forms that add something new. */
const BUSINESS_ADD_INTENTS = [
  "add-cost",
  "add-payment",
  "add-date",
  "add-money-in",
  "add-person",
] as const;
export type BusinessAdd = (typeof BUSINESS_ADD_INTENTS)[number];

/** Which of them a save is, or null when it adds nothing. */
export const businessAddOf = (intent: string): BusinessAdd | null =>
  BUSINESS_ADD_INTENTS.find((add) => add === intent) ?? null;

const keys = new Map<BusinessAdd, string>();

/**
 * The key the next new cost, payment, date, money in or person is sent with. It is kept from one form and
 * one page of the business to the next until an answer says what became of it, so an add whose
 * answer was lost is never saved twice. The server keeps each person's keys apart. Call it from an
 * event only, as the server that draws the page is shared.
 */
export function addKey(add: BusinessAdd): string {
  const key = keys.get(add) ?? crypto.randomUUID();
  keys.set(add, key);
  return key;
}

/** Once it is known that the key was used: the next add takes a new one. */
export function forgetAddKey(add: BusinessAdd): void {
  keys.delete(add);
}
