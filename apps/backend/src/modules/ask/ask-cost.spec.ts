import { describe, expect, it } from "vite-plus/test";
import {
  ASK_ANSWER_MODEL,
  ASK_QUESTION_MAX_COST_MICRO_USD,
  ASK_REVIEW_MODEL,
  ASK_WORST_CALL_USAGE,
  askCallCostMicroUsd,
} from "./ask-cost";

const usage = (
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens = 0,
  cacheWriteTokens = 0,
) => ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });

describe("askCallCostMicroUsd", () => {
  it("prices Sonnet 5.5 at $2 in, $10 out, $0.10 cache reads and $2.50 cache writes per million", () => {
    // 3,000 x 2 + 500 x 10 + 2,000 x 0.1 = 6,000 + 5,000 + 200 = 11,200 millionths of a dollar.
    expect(askCallCostMicroUsd(ASK_ANSWER_MODEL, usage(3000, 500, 2000))).toBe(11_200);
    // A cache write: 1,000 x 2.5 = 2,500.
    expect(askCallCostMicroUsd(ASK_ANSWER_MODEL, usage(0, 0, 0, 1000))).toBe(2500);
  });

  it("prices Haiku 5.5 at $0.10 in and $0.50 out per million", () => {
    // 1,000 x 0.1 + 100 x 0.5 = 100 + 50 = 150.
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, usage(1000, 100))).toBe(150);
  });

  it("rounds a part of a millionth up, but not a floating point crumb", () => {
    // 2 x 0.1 + 280 x 0.01 = 0.2 + 2.8 = 3 exactly, though JavaScript sums it to
    // 3.0000000000000004: it must cost 3, not 4.
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, usage(2, 0, 280))).toBe(3);
    // 3 x 0.1 = 0.3, rounded up to 1.
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, usage(3, 0))).toBe(1);
    // 10 x 0.1 + 2 x 0.5 = 1 + 1 = 2 exactly, not 3.
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, usage(10, 2))).toBe(2);
    // 11 x 0.1 = 1.1, rounded up to 2.
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, usage(11, 0))).toBe(2);
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, usage(0, 0))).toBe(0);
  });
});

describe("worst-case estimates", () => {
  it("prices a failed call at every input token as a cache write and every output token", () => {
    // Sonnet: 8,000 x 2.5 + 4,096 x 10 = 20,000 + 40,960 = 60,960.
    expect(askCallCostMicroUsd(ASK_ANSWER_MODEL, ASK_WORST_CALL_USAGE[ASK_ANSWER_MODEL])).toBe(
      60_960,
    );
    // Haiku: 12,000 x 0.125 + 1,024 x 0.5 = 1,500 + 512 = 2,012.
    expect(askCallCostMicroUsd(ASK_REVIEW_MODEL, ASK_WORST_CALL_USAGE[ASK_REVIEW_MODEL])).toBe(
      2012,
    );
  });

  it("holds a question at the answer and review at their worst twice, for a repair try", () => {
    // Answer 60,960 + review 2,012 = 62,972; with one repair, 2 x 62,972 = 125,944.
    expect(ASK_QUESTION_MAX_COST_MICRO_USD).toBe(125_944);
  });
});
