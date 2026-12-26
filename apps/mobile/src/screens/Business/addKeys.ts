import * as Crypto from "expo-crypto";

/** The forms that add something new. */
export type BusinessAdd = "add-cost" | "add-payment" | "add-date" | "add-money-in" | "add-person";

const keys = new Map<BusinessAdd, string>();

/**
 * The key the next new cost, payment, date, money in or person is sent with. It is kept from one form and
 * one page of the business to the next until an answer says what became of it, so an add whose
 * answer was lost is never saved twice. The server keeps each person's keys apart.
 */
export function addKey(add: BusinessAdd): string {
  const key = keys.get(add) ?? Crypto.randomUUID();
  keys.set(add, key);
  return key;
}

/** Once it is known that the key was used: the next add takes a new one. */
export function forgetAddKey(add: BusinessAdd): void {
  keys.delete(add);
}
