import type { SplitGroupResponse, SplitPersonDto } from "@flump/api-contract";
import { SPLIT_COST_FORM, SPLIT_GROUP_PAGE } from "@flump/copy/splitCosts";
import { formatCurrency } from "@flump/format";

export const SPLIT_COSTS_ROUTE = "/app/split-costs";

/** What a form on the Split costs pages asks the route's action to do. */
export const SPLIT_COSTS_INTENTS = [
  "create-group",
  "update-group",
  "leave-group",
  "add-person",
  "update-person",
  "remove-person",
  "add-cost",
  "update-cost",
  "delete-cost",
  "restore-cost",
  "add-payment",
  "delete-payment",
] as const;
export type SplitCostsIntent = (typeof SPLIT_COSTS_INTENTS)[number];

/**
 * Refused as it was sent: the group has moved on since it was read, a limit was met, or an earlier
 * try was saved. The page reads its data again, so what it shows is what there is.
 */
export const SPLIT_REFUSED_STATUS: ReadonlySet<number> = new Set([400, 404, 409, 422]);

export interface SplitCostsSave {
  intent: SplitCostsIntent;
  /** The cost, person or payment it is about. */
  id?: string;
  payload?: unknown;
  /** The `updatedAt` of the record as last read, for an edit. */
  version?: string;
}

/** Where the last save got to. `count` goes up by one each time a save finishes well. */
export interface SaveState {
  saving: boolean;
  error: string | null;
  /** The save was refused because the record had changed: the page now has the latest. */
  conflict: boolean;
  count: number;
}

export const nameOf = (person: Pick<SplitPersonDto, "name"> | undefined): string =>
  person?.name ?? SPLIT_GROUP_PAGE.formerMember;

/** Writes an amount in the group's own currency, pennies always shown. */
export const moneyIn =
  (currency: string) =>
  (amount: number): string =>
    formatCurrency(amount, currency, { fractionDigits: 2 });

/** The contract's ceiling for an amount. */
const AMOUNT_BELOW = 1e10;

/** What is wrong with the amount of a cost or a payment, if anything. */
export function amountProblem(value: number | null): string | undefined {
  if (value === null || value <= 0 || Math.round(value * 100) / 100 !== value) {
    return SPLIT_COST_FORM.amountMissing;
  }
  return value < AMOUNT_BELOW ? undefined : SPLIT_COST_FORM.amountTooBig;
}

/** A date box can hold a year of five or six digits, which no date here can be. */
export const dateProblem = (value: string): string | undefined =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? undefined : SPLIT_COST_FORM.dateMissing;

/** The rate last typed for a currency in this group, so it is typed once a trip. */
export function lastRate(group: Pick<SplitGroupResponse, "costs">, currency: string) {
  const withRate = group.costs
    .filter((cost) => cost.original?.currency === currency && cost.original.rate !== null)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  return withRate[0]?.original?.rate ?? null;
}
