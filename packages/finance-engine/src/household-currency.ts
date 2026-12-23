import type { HouseholdHistoryAccount } from "./picture/household.js";

/**
 * A household whose two people use different currencies (owner, 22 December 2026): each person sees
 * the household in their own currency. Every shared account is converted from the currency it is
 * kept in, to the penny, before anything is added, so the rows on a page add up to its totals and
 * two currencies are never added together.
 *
 * One day's rates are used for the whole view, past months included. A past month's own rate would
 * make the history move with the exchange rate when nobody's balance had changed.
 */
export interface HouseholdRates {
  /** The currency everything is converted into: the viewer's own. */
  currency: string;
  /** How much of `currency` one unit of each other currency buys. */
  perUnit: ReadonlyMap<string, number>;
}

/** An amount as its owner keeps it. */
export interface OriginalAmount {
  amount: number;
  currency: string;
}

const PENNY_NUDGE = 1e-9;

/** Half away from zero, so an amount owed rounds as the same amount held does. */
function toPennies(amount: number): number {
  const pennies = Math.round(Math.abs(amount) * 100 + PENNY_NUDGE) / 100;
  return amount < 0 && pennies !== 0 ? -pennies : pennies;
}

/** The rate for one currency, or null when there is none that can be used. */
function rateFor(currency: string, rates: HouseholdRates): number | null {
  if (currency === rates.currency) {
    return 1;
  }
  const rate = rates.perUnit.get(currency);
  return rate !== undefined && Number.isFinite(rate) && rate > 0 ? rate : null;
}

/** The currencies among `kept` that need a rate to be shown in `currency`, each once, in order. */
export function currenciesToConvert(kept: Iterable<string>, currency: string): Array<string> {
  return [...new Set(kept)].filter((code) => code !== currency).sort();
}

/**
 * An amount in the viewer's currency, or null when its currency has no rate. An amount already in
 * that currency is given back as it is.
 */
export function convertHouseholdAmount(
  { amount, currency }: OriginalAmount,
  rates: HouseholdRates,
): number | null {
  const rate = rateFor(currency, rates);
  if (rate === null) {
    return null;
  }
  return currency === rates.currency ? amount : toPennies(amount * rate);
}

/** The money fields of a shared account that a household figure can read. */
export type HouseholdMoneyAccount = Pick<HouseholdHistoryAccount, "history"> & {
  balance: number;
  currency: string;
  monthlyContribution: number | null;
  creditLimit: number | null;
};

/**
 * Every account in the viewer's currency, each with the balance it was converted from (null when it
 * was not). Null as a whole when any account has no rate: a total that left one out would be wrong.
 */
export function convertHouseholdAccounts<T extends HouseholdMoneyAccount>(
  accounts: ReadonlyArray<T>,
  rates: HouseholdRates,
): Array<T & { original: OriginalAmount | null }> | null {
  const converted: Array<T & { original: OriginalAmount | null }> = [];
  for (const account of accounts) {
    if (account.currency === rates.currency) {
      converted.push({ ...account, original: null });
      continue;
    }
    const rate = rateFor(account.currency, rates);
    if (rate === null) {
      return null;
    }
    const inViewers = (amount: number) => toPennies(amount * rate);
    converted.push({
      ...account,
      currency: rates.currency,
      balance: inViewers(account.balance),
      monthlyContribution:
        account.monthlyContribution === null ? null : inViewers(account.monthlyContribution),
      creditLimit: account.creditLimit === null ? null : inViewers(account.creditLimit),
      history: account.history.map((h) => ({ ...h, value: inViewers(h.value) })),
      original: { amount: account.balance, currency: account.currency },
    });
  }
  return converted;
}
