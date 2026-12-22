import { SPLIT_COST_FORM } from "@flump/copy/splitCosts";
import type { IntentSave } from "~/hooks/useIntentSave";

export const SPLIT_COSTS_ROUTE = "/app/split-costs";
/** Where a share link lands, for anyone who has one. The link itself is `/split/<token>`. */
export const SPLIT_LINK_ROUTE = "/split";
export const SPLIT_JOIN_ROUTE = `${SPLIT_LINK_ROUTE}/join`;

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
  "turn-on-link",
  "turn-off-link",
  "end-access",
] as const;
export type SplitCostsIntent = (typeof SPLIT_COSTS_INTENTS)[number];

export type SplitCostsSave = IntentSave<SplitCostsIntent>;

/** A date box can hold a year of five or six digits, which no date here can be. */
export const dateProblem = (value: string): string | undefined =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? undefined : SPLIT_COST_FORM.dateMissing;
