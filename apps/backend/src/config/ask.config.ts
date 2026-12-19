type Env = Record<string, string | undefined>;

/**
 * The server switch for in-app AI questions, a ceiling over the `ask` rollout flag
 * (features/env-ceilings.ts). On only when ASK_ENABLED is exactly `true` (trimmed, any case) and an
 * ANTHROPIC_API_KEY is set: without a key there is no model to ask, so the area reports itself off
 * rather than failing on every question. Unset or anything else is off, in every environment.
 */
export function isAskEnvEnabled(env: Env): boolean {
  return env.ASK_ENABLED?.trim().toLowerCase() === "true" && anthropicApiKey(env) !== null;
}

/** The Anthropic API key, or null when unset or blank. Never logged. */
export function anthropicApiKey(env: Env): string | null {
  const trimmed = env.ANTHROPIC_API_KEY?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/**
 * Today's spend cap across every person, in millionths of a US dollar (the daily spend breaker).
 * Once the cost logged in `ask_usage` since midnight in London reaches it, every question that
 * would call the model answers `busy` until the next day. ASK_DAILY_SPEND_CAP_USD, a whole number
 * of dollars; 5 dollars when unset.
 */
const DEFAULT_ASK_DAILY_SPEND_CAP_USD = 5;

export function askDailySpendCapMicroUsd(env: Env): number {
  const raw = env.ASK_DAILY_SPEND_CAP_USD?.trim() ?? "";
  const dollars = /^\d+$/.test(raw) ? Number(raw) : DEFAULT_ASK_DAILY_SPEND_CAP_USD;
  return dollars * 1_000_000;
}
