import { SPLIT_COST_FORM } from "@flump/copy/splitCosts";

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

/** A date box can hold a year of five or six digits, which no date here can be. */
export const dateProblem = (value: string): string | undefined =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? undefined : SPLIT_COST_FORM.dateMissing;
