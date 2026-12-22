import { anthropicApiKey } from "./ask.config";

type Env = Record<string, string | undefined>;

/**
 * The server switch for reading receipts with AI, a ceiling over the `receiptReading` rollout flag
 * (features/env-ceilings.ts). On only when RECEIPT_READING_ENABLED is exactly `true` (trimmed, any
 * case) and an ANTHROPIC_API_KEY is set. Its own switch, not ASK_ENABLED: this sends a person's
 * receipt files to the provider, which AI questions never do.
 */
export function isReceiptReadingEnvEnabled(env: Env): boolean {
  return (
    env.RECEIPT_READING_ENABLED?.trim().toLowerCase() === "true" && anthropicApiKey(env) !== null
  );
}

/** About 1,300 receipts at the trial's cost of US$0.0006 to 0.0008 each. */
const DEFAULT_DAILY_SPEND_CAP_USD = 1;

/**
 * Today's spend cap across every person, in millionths of a US dollar.
 * RECEIPT_READING_DAILY_SPEND_CAP_USD, a whole number of dollars; 1 dollar when unset. A receipt is
 * read only if today's cost in `receipt_reads` plus its own hold stays within it.
 */
export function receiptReadingDailySpendCapMicroUsd(env: Env): number {
  const raw = env.RECEIPT_READING_DAILY_SPEND_CAP_USD?.trim() ?? "";
  const dollars = /^\d+$/.test(raw) ? Number(raw) : DEFAULT_DAILY_SPEND_CAP_USD;
  return dollars * 1_000_000;
}
