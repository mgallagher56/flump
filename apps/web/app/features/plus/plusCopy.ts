import {
  APP_COLOUR_PLUS_NOTE,
  GOAL_ORDER_PLUS_NOTE,
  HOME_CHARTS_PLUS_NOTE,
  receiptPlusNote,
  TRY_PLUS_NOTE,
} from "@flump/copy/plan";
import { FREE_INVOICES_PER_MONTH, FREE_RECEIPTS_PER_TAX_YEAR } from "./plusPlans";

/** Where Plus can be hit while using Flump: a Plus feature or a free-plan limit. */
export const PLUS_PROMPT_KINDS = [
  "appColour",
  "bankSync",
  "connectAi",
  "goalOrder",
  "homeCharts",
  "invoices",
  "receipts",
  "tryOne",
] as const;
export type PlusPromptKind = (typeof PLUS_PROMPT_KINDS)[number];

/** The short, factual note shown where Plus is needed. Never an error, never pressure. */
export const PLUS_PROMPT_MESSAGE: Readonly<Record<PlusPromptKind, string>> = {
  appColour: APP_COLOUR_PLUS_NOTE,
  bankSync: "Connecting a bank is part of Flump Plus.",
  connectAi: "Connecting an AI assistant is part of Flump Plus.",
  goalOrder: GOAL_ORDER_PLUS_NOTE,
  homeCharts: HOME_CHARTS_PLUS_NOTE,
  invoices: `You have issued ${FREE_INVOICES_PER_MONTH} invoices this month, the most on the free plan. Flump Plus has no limit.`,
  receipts: receiptPlusNote(FREE_RECEIPTS_PER_TAX_YEAR),
  tryOne: TRY_PLUS_NOTE,
};

/** Where a link to somebody's plan for two is accepted. */
export const PLUS_JOIN_PATH = "/plus/join";

export const PLUS_PAGE_PATH = "/app/plus";
/** Asks the Plus page to open at its order form. A query, because sign-in and the terms page drop a `#`. */
export const PLUS_ORDER_PATH = `${PLUS_PAGE_PATH}?order=1`;

/** Said when the Stripe subscription page did not open. */
export const PORTAL_FAILED =
  "We could not open your subscription page. Nothing has changed. Try again.";
