import { ASK_QUESTIONS } from "@flump/finance-engine";
import type { AskPage } from "@flump/finance-engine";
import type { RolloutFeatures } from "~/utils/rollout";

// Apart from the calls in `askClient.ts`, whose answers' shapes are heavy: every page's help asks
// these two, and it is in the first load.

/**
 * Whether the `ask` flag is known to be on. Unlike other areas, unknown flags (null) count as off:
 * AI questions are off by default and each one costs a call, so they wait for the list.
 */
export function askFlagOn(features: RolloutFeatures): boolean {
  return features?.includes("ask") === true;
}

/** Whether a page help's page has preset questions in finance-engine's catalogue (`AskPage`). */
export function isAskPage(page: string): page is AskPage {
  return Object.values(ASK_QUESTIONS).some((q) => q.page === page);
}
