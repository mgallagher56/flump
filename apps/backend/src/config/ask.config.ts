type Env = Record<string, string | undefined>;

/**
 * The server switch for in-app AI questions, a ceiling over the `ask` rollout flag
 * (features/env-ceilings.ts). On only when ASK_ENABLED is exactly `true` (trimmed, any case) and an
 * ANTHROPIC_API_KEY is set: without a key there is no model to ask, so the area reports itself off
 * rather than failing on every question. Unset or anything else is off, in every environment.
 *
 * Off for users since 24 December 2026 (owner). Leave it off until new versions of the terms and the
 * privacy notice describe AI answers again: 0.9 and 0.17 took them out.
 */
export function isAskEnvEnabled(env: Env): boolean {
  return env.ASK_ENABLED?.trim().toLowerCase() === "true" && anthropicApiKey(env) !== null;
}

/**
 * The Anthropic API key, or null when unset or blank. Never logged. The one place the key is read:
 * the `ask` switch above and the model client (EnvAskModelSource, modules/ask) both call it per
 * question, so the area cannot be on without a client or the other way round.
 */
export function anthropicApiKey(env: Env): string | null {
  const trimmed = env.ANTHROPIC_API_KEY?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/**
 * Today's spend cap across every person, in millionths of a US dollar (the daily spend breaker).
 * ASK_DAILY_SPEND_CAP_USD, a whole number of dollars; 5 dollars when unset.
 *
 * A question is let through only if the cost in `ask_usage` since midnight in London plus its own
 * hold (ASK_QUESTION_MAX_COST_MICRO_USD: the answer and review at their worst, twice for a repair
 * try, about 13 cents) stays within
 * the cap; otherwise it answers `busy` until the next day. A question being answered counts at its
 * hold, and the check and the hold are taken under one lock for everyone (AskStore.reserve), so
 * questions at once cannot all pass on the same total. A finished question counts at its billed
 * cost, and one that failed without reporting usage at its worst case.
 *
 * What can still go over the cap: a call whose input runs past the token estimate behind the hold
 * (ask-cost.ts, 8,000 tokens for the answer and 12,000 for the review; the output is capped by
 * max_tokens), by what that excess input costs; and a question that started before midnight in
 * London, whose cost counts against the day it started in, not the new one.
 */
const DEFAULT_ASK_DAILY_SPEND_CAP_USD = 5;

export function askDailySpendCapMicroUsd(env: Env): number {
  const raw = env.ASK_DAILY_SPEND_CAP_USD?.trim() ?? "";
  const dollars = /^\d+$/.test(raw) ? Number(raw) : DEFAULT_ASK_DAILY_SPEND_CAP_USD;
  return dollars * 1_000_000;
}
