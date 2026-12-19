/** Tokens one model call used, as the API reports them. `inputTokens` excludes cached tokens. */
export interface AskTokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export const ASK_ANSWER_MODEL = "claude-sonnet-5-5";
export const ASK_REVIEW_MODEL = "claude-haiku-5-5";
export type AskModelId = typeof ASK_ANSWER_MODEL | typeof ASK_REVIEW_MODEL;

/**
 * Prices in US dollars per million tokens, which is the same number as millionths of a dollar per
 * token. Claude Sonnet 5.5: $2 in, $10 out, $0.10 cache reads. Claude Haiku 5.5: $0.10 in, $0.50
 * out, $0.01 cache reads (prompts under 100K tokens, which these always are). A five-minute cache
 * write costs 1.25 times the input price.
 */
const ASK_PRICES: Readonly<
  Record<AskModelId, { input: number; output: number; cacheRead: number; cacheWrite: number }>
> = {
  [ASK_ANSWER_MODEL]: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  [ASK_REVIEW_MODEL]: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

/** The cost of one call in millionths of a US dollar, rounded up to a whole one. */
export function askCallCostMicroUsd(model: AskModelId, usage: AskTokenUsage): number {
  const price = ASK_PRICES[model];
  const exact =
    usage.inputTokens * price.input +
    usage.outputTokens * price.output +
    usage.cacheReadTokens * price.cacheRead +
    usage.cacheWriteTokens * price.cacheWrite;
  // Round to thousandths of a millionth first (the finest price step), so 0.1 x 3 counts as 0.3
  // and not 0.30000000000000004, which would round up one too many.
  return Math.ceil(Math.round(exact * 1000) / 1000);
}
