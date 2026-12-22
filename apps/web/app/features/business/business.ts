import type { IntentSave } from "~/hooks/useIntentSave";

/** What a form on the Business page asks the route's action to do. */
export const BUSINESS_INTENTS = [
  "save-business",
  "add-cost",
  "update-cost",
  "delete-cost",
] as const;
export type BusinessIntent = (typeof BUSINESS_INTENTS)[number];

export type BusinessSave = IntentSave<BusinessIntent>;
