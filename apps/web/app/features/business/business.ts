import type { IntentSave } from "~/hooks/useIntentSave";

/** What a form on the Business page asks the route's action to do. */
export const BUSINESS_INTENTS = [
  "save-business",
  "add-cost",
  "update-cost",
  "delete-cost",
  "add-payment",
  "update-payment",
  "delete-payment",
  "repay-payments",
  "save-balance",
  "add-date",
  "update-date",
  "delete-date",
  "add-money-in",
  "update-money-in",
  "delete-money-in",
  "add-person",
  "update-person",
  "delete-person",
  "create-invitation",
  "cancel-invitation",
  "hand-over",
  "leave-business",
  "close-business",
] as const;
export type BusinessIntent = (typeof BUSINESS_INTENTS)[number];

export type BusinessSave = IntentSave<BusinessIntent>;

/** What a form does to a payment's receipt: a new file, "remove", or null to leave it as it is. */
export type ReceiptChange = File | "remove" | null;

/** A date box can hold a year of five or six digits, which no date here can be. */
export const isFullDate = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A whole percent from 1 to 99, or null for all of it. */
export const isShare = (value: number | null): boolean =>
  value === null || (Number.isInteger(value) && value >= 1 && value <= 99);

export interface BusinessInvitationAnswer {
  success: boolean;
  error?: string;
  signInAgain?: boolean;
  link?: string;
  expiresAt?: string;
}

export const BUSINESS_JOIN_PATH = "/business/join";
