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

/** The most output tokens each call may write (`max_tokens`), so its output cost is bounded. */
export const ASK_ANSWER_MAX_TOKENS = 4096;
export const ASK_REVIEW_MAX_TOKENS = 1024;

/**
 * The most input tokens one call is expected to read. The answer reads the system prompt (about
 * 1,700 tokens) and the pack (a few hundred, a long budget about 2,000): 8,000 leaves room. The
 * review reads its prompt, the pack and an answer of at most ASK_ANSWER_MAX_TOKENS: 12,000. Not a
 * hard limit: an input over it would cost more than the estimates below.
 */
const ASK_ANSWER_MAX_INPUT_TOKENS = 8000;
const ASK_REVIEW_MAX_INPUT_TOKENS = 12_000;

/**
 * The most one call is expected to bill, for a call that failed without reporting its usage (a
 * timeout or a dropped connection after the model started): every input token at the cache write
 * price (the highest input price) and every output token it may write.
 * Sonnet: 8,000 x 2.5 + 4,096 x 10 = 20,000 + 40,960 = 60,960 millionths of a dollar.
 * Haiku: 12,000 x 0.125 + 1,024 x 0.5 = 1,500 + 512 = 2,012.
 */
export const ASK_WORST_CALL_USAGE: Readonly<Record<AskModelId, AskTokenUsage>> = {
  [ASK_ANSWER_MODEL]: {
    inputTokens: 0,
    outputTokens: ASK_ANSWER_MAX_TOKENS,
    cacheReadTokens: 0,
    cacheWriteTokens: ASK_ANSWER_MAX_INPUT_TOKENS,
  },
  [ASK_REVIEW_MODEL]: {
    inputTokens: 0,
    outputTokens: ASK_REVIEW_MAX_TOKENS,
    cacheReadTokens: 0,
    cacheWriteTokens: ASK_REVIEW_MAX_INPUT_TOKENS,
  },
};

/**
 * What a question is held at in the spend breaker while it is being answered (the `pending` row's
 * cost): the answer and its review at their worst, twice, since an answer that fails a check gets
 * one repair try (ask-model-run.ts). 2 x (60,960 + 2,012) = 2 x 62,972 = 125,944 millionths of a
 * dollar. The repair reads the same prompt and pack plus a note of a sentence or two, well inside
 * the 8,000 input tokens the answer's worst case allows.
 */
export const ASK_QUESTION_MAX_COST_MICRO_USD =
  2 *
  (askCallCostMicroUsd(ASK_ANSWER_MODEL, ASK_WORST_CALL_USAGE[ASK_ANSWER_MODEL]) +
    askCallCostMicroUsd(ASK_REVIEW_MODEL, ASK_WORST_CALL_USAGE[ASK_REVIEW_MODEL]));
