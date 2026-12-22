import type { AskSavedAnswer } from "@flump/api-contract";
import { askPackForModel, buildAskFigurePack, figureKnown } from "@flump/finance-engine";
import type { AskFigurePack, AskModelPack, FigureWorking } from "@flump/finance-engine";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  ASK_ANSWER_MODEL,
  ASK_QUESTION_MAX_COST_MICRO_USD,
  ASK_REVIEW_MODEL,
  ASK_WORST_CALL_USAGE,
} from "./ask-cost";
import type { AskModelId, AskTokenUsage } from "./ask-cost";
import {
  ASK_REPAIR_MIN_ANSWER_MS,
  ASK_REPAIR_MIN_REVIEW_MS,
  askModelAndReview,
  askUsageReason,
} from "./ask-model-run";
import type { AskBilled, AskModelEnded } from "./ask-model-run";
import { AskModelBusyError } from "./ask-model.client";
import type { AskAnswerOptions, AskModelCall, AskModelClient } from "./ask-model.client";

const NO_WORKING: FigureWorking = { kind: "formula", figureLabel: "", sentence: "" };

/** A budget with 2,534.46 in, 399.90 out (all Essential): slots `income` and `left_over`. */
function readyPack(): Extract<AskFigurePack, { status: "ready" }> {
  const pack = buildAskFigurePack("budget-improve", {
    picture: {
      budget: figureKnown({
        income: 2534.46,
        essentials: 399.9,
        savings: 0,
        discretionary: 0,
        outgoings: 399.9,
        surplus: 2134.56,
        debtPayments: 0,
        hasIncome: true,
        hasEssentials: true,
        workings: {
          surplus: NO_WORKING,
          shortfall: NO_WORKING,
          income: NO_WORKING,
          goingOut: NO_WORKING,
          outgoings: NO_WORKING,
          // No savings row above £0, so no Saved working.
          saved: null,
        },
      }),
      budgetRows: [],
      housingPayment: null,
    },
  });
  if (pack.status !== "ready") {
    throw new Error("expected a ready pack");
  }
  return pack;
}

const PACK = readyPack();
const FOR_MODEL = askPackForModel(PACK);

const para = (...pieces: Array<{ text: string } | { slot: string }>) => ({
  kind: "paragraph" as const,
  pieces,
});

const GOOD: AskSavedAnswer = {
  blocks: [
    para({ text: "You could look at what is " }, { slot: "left_over" }, { text: " each month." }),
  ],
};

/** One answer for each way the shape or `checkAskAnswer` refuses an answer. */
const BROKEN: ReadonlyArray<[string, unknown]> = [
  ["shape", { text: "hello" }],
  ["empty", { blocks: [para({ text: "  " })] }],
  ["too-long", { blocks: Array.from({ length: 9 }, () => para({ text: "You could look." })) }],
  ["unknown-slot", { blocks: [para({ text: "You could look at " }, { slot: "made_up" })] }],
  ["number-in-text", { blocks: [para({ text: "You take home 2130 a month." })] }],
  ["advice-words", { blocks: [para({ text: "We recommend tracking a category." })] }],
  ["judgement-words", { blocks: [para({ text: "That is too much each month." })] }],
  ["question-words", { blocks: [para({ text: "You could look at your loan." })] }],
];

/** Sonnet 3,000 in, 500 out: 3,000 x 2 + 500 x 10 = 11,000 millionths of a dollar. */
const ANSWER_USAGE: AskTokenUsage = {
  inputTokens: 3000,
  outputTokens: 500,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};
/** Haiku 1,000 in, 100 out: 1,000 x 0.1 + 100 x 0.5 = 150 millionths. */
const REVIEW_USAGE: AskTokenUsage = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

const call = (model: AskModelId, value: unknown, usage?: AskTokenUsage): AskModelCall => ({
  kind: "ok",
  model,
  value,
  usage: usage ?? (model === ASK_ANSWER_MODEL ? ANSWER_USAGE : REVIEW_USAGE),
});
const answer = (value: unknown, usage?: AskTokenUsage) => call(ASK_ANSWER_MODEL, value, usage);
const verdict = (v: "pass" | "veto", reason = "none", usage?: AskTokenUsage) =>
  call(ASK_REVIEW_MODEL, { verdict: v, reason }, usage);

type Step = AskModelCall | Error;

/**
 * A fake model on a fake clock: answers and reviews come from their lists in turn, and each call
 * moves the clock on by its entry in `takesMs` (0 when not given). Every call's options are kept.
 */
function fake(input: {
  answers: Array<Step>;
  reviews?: Array<Step>;
  answerTakesMs?: Array<number>;
  reviewTakesMs?: Array<number>;
}) {
  let t = 1_000_000;
  const clock = () => t;
  const answers = [...input.answers];
  const reviews = [...(input.reviews ?? [])];
  const answerTakes = [...(input.answerTakesMs ?? [])];
  const reviewTakes = [...(input.reviewTakesMs ?? [])];
  const run = (step: Step | undefined, takes: number | undefined): Promise<AskModelCall> => {
    t += takes ?? 0;
    if (step === undefined) {
      throw new Error("the fake model ran out of replies");
    }
    return step instanceof Error ? Promise.reject(step) : Promise.resolve(step);
  };
  const model = {
    answer: vi.fn((_pack: AskModelPack, _options: AskAnswerOptions) =>
      run(answers.shift(), answerTakes.shift()),
    ),
    review: vi.fn((_pack: AskModelPack, _a: AskSavedAnswer, _options: { timeoutMs: number }) =>
      run(reviews.shift() ?? verdict("pass"), reviewTakes.shift()),
    ),
  } satisfies AskModelClient;
  return { model, clock };
}

async function run(f: ReturnType<typeof fake>) {
  const calls: Array<AskBilled> = [];
  const ended = await askModelAndReview(f.model, PACK, FOR_MODEL, calls, f.clock);
  const cost = calls.reduce((n, c) => n + c.costMicroUsd, 0);
  return { ended, calls, cost, reason: askUsageReason(ended) };
}

const repairOf = (f: ReturnType<typeof fake>) => f.model.answer.mock.calls.map((c) => c[1].repair);

describe("askModelAndReview: one repair try", () => {
  it("shows a first answer that passes, with no repair", async () => {
    const f = fake({ answers: [answer(GOOD)] });
    const { ended, reason, cost } = await run(f);
    expect(ended).toEqual({ outcome: "shown", answer: GOOD, repair: null });
    expect(reason).toBe(null);
    // 11,000 + 150 = 11,150.
    expect(cost).toBe(11_150);
    expect(repairOf(f)).toEqual([null]);
  });

  it.each(BROKEN)(
    "writes an answer that broke %s again once, naming the rule, and shows the repair",
    async (rule, value) => {
      const f = fake({ answers: [answer(value), answer(GOOD)] });
      const { ended, reason, calls, cost } = await run(f);
      expect(ended).toEqual({
        outcome: "shown",
        answer: GOOD,
        repair: { kind: "tried", firstReason: rule },
      });
      expect(reason).toBe(`repaired:${rule}`);
      expect(repairOf(f)).toEqual([null, rule]);
      // The broken answer is never reviewed; the repair is, in full.
      expect(f.model.review).toHaveBeenCalledTimes(1);
      expect(f.model.review.mock.calls[0]?.[1]).toEqual(GOOD);
      // Both answers and the one review are billed: 11,000 + 11,000 + 150 = 22,150.
      expect(calls.map((c) => c.costMicroUsd)).toEqual([11_000, 11_000, 150]);
      expect(cost).toBe(22_150);
    },
  );

  it("falls back as the first try did when the repair breaks a rule too, and tries once only", async () => {
    const digits = { blocks: [para({ text: "You take home 2130 a month." })] };
    const f = fake({ answers: [answer(digits), answer({ text: "hello" }), answer(GOOD)] });
    const { ended, reason, cost } = await run(f);
    expect(ended).toEqual({
      outcome: "check_failed",
      reason: "shape",
      show: "check_failed",
      repair: { kind: "tried", firstReason: "number-in-text" },
    });
    expect(reason).toBe("repair:shape");
    // Two answers, never a third, though the third would have passed: 2 x 11,000.
    expect(f.model.answer).toHaveBeenCalledTimes(2);
    expect(f.model.review).not.toHaveBeenCalled();
    expect(cost).toBe(22_000);
  });

  it("writes a vetoed answer again, naming the veto, and shows it when the review passes", async () => {
    const f = fake({
      answers: [answer(GOOD), answer(GOOD)],
      reviews: [verdict("veto", "advice"), verdict("pass")],
    });
    const { ended, reason, cost } = await run(f);
    expect(ended).toMatchObject({
      outcome: "shown",
      repair: { kind: "tried", firstReason: "veto_advice" },
    });
    expect(reason).toBe("repaired:veto_advice");
    expect(repairOf(f)).toEqual([null, "veto_advice"]);
    expect(f.model.review).toHaveBeenCalledTimes(2);
    // Two answers and two reviews: 2 x 11,150 = 22,300.
    expect(cost).toBe(22_300);
  });

  it("falls back when the repair is vetoed too, and never reviews a third time", async () => {
    const f = fake({
      answers: [answer(GOOD), answer(GOOD)],
      reviews: [verdict("veto", "judgement"), verdict("veto", "off_topic"), verdict("pass")],
    });
    const { ended, reason } = await run(f);
    expect(ended).toMatchObject({ outcome: "check_failed", show: "check_failed" });
    expect(reason).toBe("repair:veto_off_topic");
    expect(f.model.answer).toHaveBeenCalledTimes(2);
    expect(f.model.review).toHaveBeenCalledTimes(2);
  });

  it("ends as a busy model when the repair call is busy, as a first call would", async () => {
    const f = fake({ answers: [answer({ text: "hello" }), new AskModelBusyError()] });
    const { ended, reason, cost } = await run(f);
    expect(ended).toEqual({
      outcome: "fallback",
      reason: "busy",
      show: "busy",
      repair: { kind: "tried", firstReason: "shape" },
    });
    expect(reason).toBe("repair:busy");
    // Busy is refused before the model runs: only the first answer is billed.
    expect(cost).toBe(11_000);
  });

  it("ends as a refusal when the repair is refused", async () => {
    const refused: AskModelCall = { kind: "refused", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE };
    const f = fake({ answers: [answer({ text: "hello" }), refused] });
    const { ended, reason } = await run(f);
    expect(ended).toEqual({
      outcome: "refused",
      reason: "refusal",
      show: "refused",
      repair: { kind: "tried", firstReason: "shape" },
    });
    expect(reason).toBe("repair:refusal");
  });

  it("ends as a cut-off when the repair is cut off", async () => {
    const cut: AskModelCall = { kind: "max_tokens", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE };
    const f = fake({ answers: [answer({ text: "hello" }), cut] });
    const { ended } = await run(f);
    expect(ended).toMatchObject({ outcome: "fallback", reason: "max_tokens", show: "error" });
  });

  it.each<[string, Step, string, number]>([
    ["a busy model", new AskModelBusyError(), "busy", 0],
    [
      "a timeout",
      Object.assign(new Error("t"), { name: "APIConnectionTimeoutError" }),
      "APIConnectionTimeoutError",
      60_960,
    ],
    [
      "a refusal",
      { kind: "refused", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE },
      "refusal",
      11_000,
    ],
    [
      "a cut-off",
      { kind: "max_tokens", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE },
      "max_tokens",
      11_000,
    ],
    [
      "output that is not JSON",
      { kind: "unparsable", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE },
      "unparsable",
      11_000,
    ],
  ])("makes no repair after %s", async (_what, first, expected, billed) => {
    const f = fake({ answers: [first, answer(GOOD)] });
    const { ended, reason, cost } = await run(f);
    expect(ended).toMatchObject({ reason: expected, repair: null });
    expect(reason).toBe(expected);
    expect(f.model.answer).toHaveBeenCalledTimes(1);
    // A timeout may have been billed: the answer's worst, 8,000 x 2.5 + 4,096 x 10 = 60,960.
    expect(cost).toBe(billed);
  });

  it.each<[string, Step, string]>([
    [
      "a review that timed out",
      Object.assign(new Error("t"), { name: "APIConnectionTimeoutError" }),
      "APIConnectionTimeoutError",
    ],
    [
      "a review that refused",
      { kind: "refused", model: ASK_REVIEW_MODEL, usage: REVIEW_USAGE },
      "review_refused",
    ],
    ["a review of the wrong shape", call(ASK_REVIEW_MODEL, { verdict: "maybe" }), "review_shape"],
  ])(
    "makes no repair after %s: it says nothing about the answer",
    async (_what, review, expected) => {
      const f = fake({ answers: [answer(GOOD), answer(GOOD)], reviews: [review, verdict("pass")] });
      const { ended } = await run(f);
      expect(ended).toMatchObject({ reason: expected, repair: null });
      expect(f.model.answer).toHaveBeenCalledTimes(1);
    },
  );
});

describe("askModelAndReview: the time budget", () => {
  const digits = { blocks: [para({ text: "You take home 2130 a month." })] };

  it("repairs with exactly enough time left, giving the repair what is left less the review's minimum", async () => {
    // Budget 30,000. The first answer takes 18,000: 12,000 left, less the review's minimum of
    // 4,000 is 8,000 for the repair's answer, the least it may have (ASK_REPAIR_MIN_ANSWER_MS).
    expect(ASK_REPAIR_MIN_ANSWER_MS).toBe(8000);
    expect(ASK_REPAIR_MIN_REVIEW_MS).toBe(4000);
    const f = fake({ answers: [answer(digits), answer(GOOD)], answerTakesMs: [18_000, 8000] });
    const { ended } = await run(f);
    expect(ended).toMatchObject({ outcome: "shown", repair: { kind: "tried" } });
    expect(f.model.answer.mock.calls.map((c) => c[1].timeoutMs)).toEqual([20_000, 8000]);
    // 30,000 - 18,000 - 8,000 = 4,000 left: the review gets that.
    expect(f.model.review.mock.calls[0]?.[2]).toEqual({ timeoutMs: 4000 });
  });

  it("gives the repair's answer up to its own timeout, and its review up to its own, when time is plentiful", async () => {
    // First answer 1,000: 29,000 left. Answer min(20,000, 29,000 - 4,000) = 20,000.
    const f = fake({ answers: [answer(digits), answer(GOOD)], answerTakesMs: [1000, 1000] });
    await run(f);
    expect(f.model.answer.mock.calls.map((c) => c[1].timeoutMs)).toEqual([20_000, 20_000]);
    // 30,000 - 2,000 = 28,000 left: the review gets its own 10,000.
    expect(f.model.review.mock.calls[0]?.[2]).toEqual({ timeoutMs: 10_000 });
  });

  it("cuts the repair's review to what is left when the repair's answer came back late", async () => {
    // First answer 18,000, then a repair given 8,000 that returns 5 ms past it: 30,000 -
    // 18,000 - 8,005 = 3,995 left for the review.
    const f = fake({ answers: [answer(digits), answer(GOOD)], answerTakesMs: [18_000, 8005] });
    await run(f);
    expect(f.model.review.mock.calls[0]?.[2]).toEqual({ timeoutMs: 3995 });
  });

  it("skips the repair and falls back when a millisecond less is left", async () => {
    // 30,000 - 18,001 = 11,999 left, less 4,000 for the review: 7,999, under 8,000.
    const f = fake({ answers: [answer(digits), answer(GOOD)], answerTakesMs: [18_001] });
    const { ended, reason } = await run(f);
    expect(ended).toEqual({
      outcome: "check_failed",
      reason: "number-in-text",
      show: "check_failed",
      repair: { kind: "skipped" },
    });
    expect(reason).toBe("no_repair:number-in-text");
    expect(f.model.answer).toHaveBeenCalledTimes(1);
  });

  it("counts the first review's time too", async () => {
    // Answer 14,000 and a vetoing review 4,001: 18,001 used, so no repair.
    const f = fake({
      answers: [answer(GOOD), answer(GOOD)],
      reviews: [verdict("veto", "advice")],
      answerTakesMs: [14_000],
      reviewTakesMs: [4001],
    });
    expect((await run(f)).reason).toBe("no_repair:veto_advice");
    expect(f.model.answer).toHaveBeenCalledTimes(1);
  });

  it("never gives a call time past the budget, even when every call runs to its timeout", async () => {
    // Fast first answer and veto, then a repair whose calls use all they are given.
    let t = 0;
    const ends: Array<number> = [];
    const model: AskModelClient = {
      answer: async (_p, options) => {
        ends.push(t + options.timeoutMs);
        t += options.repair === null ? 0 : options.timeoutMs;
        return answer(GOOD);
      },
      review: async (_p, _a, options) => {
        ends.push(t + options.timeoutMs);
        t += ends.length === 2 ? 0 : options.timeoutMs;
        return verdict("veto", "advice");
      },
    };
    const ended = await askModelAndReview(model, PACK, FOR_MODEL, [], () => t);
    expect(ended).toMatchObject({ outcome: "check_failed", repair: { kind: "tried" } });
    // First answer and review may end by 20,000 and 10,000; the repair's answer is given 20,000
    // (30,000 less the review's 4,000 minimum is 26,000) and its review what is left, to 30,000.
    expect(ends).toEqual([20_000, 10_000, 20_000, 30_000]);
  });
});

describe("askModelAndReview: spend with a repair", () => {
  it("bills every call of the worst path, which the question's hold covers exactly", async () => {
    // The first answer and its review billed at their worst, vetoed; the repair's answer at its
    // worst, then its review times out unreported and is logged at its worst. Answer
    // 8,000 x 2.5 + 4,096 x 10 = 60,960; review 12,000 x 0.125 + 1,024 x 0.5 = 2,012.
    // 60,960 + 2,012 + 60,960 + 2,012 = 125,944, the hold.
    const timeout = Object.assign(new Error("t"), { name: "APIConnectionTimeoutError" });
    const f = fake({
      answers: [
        answer(GOOD, ASK_WORST_CALL_USAGE[ASK_ANSWER_MODEL]),
        answer(GOOD, ASK_WORST_CALL_USAGE[ASK_ANSWER_MODEL]),
      ],
      reviews: [verdict("veto", "advice", ASK_WORST_CALL_USAGE[ASK_REVIEW_MODEL]), timeout],
    });
    const { calls, cost, reason } = await run(f);
    expect(calls.map((c) => c.costMicroUsd)).toEqual([60_960, 2012, 60_960, 2012]);
    expect(cost).toBe(125_944);
    expect(cost).toBe(ASK_QUESTION_MAX_COST_MICRO_USD);
    expect(reason).toBe("repair:APIConnectionTimeoutError");
  });
});

const stopped = (reason: string, repair: AskModelEnded["repair"]): AskModelEnded => ({
  outcome: "check_failed",
  reason,
  show: "check_failed",
  repair,
});

describe("askUsageReason", () => {
  it("keeps a reason within the 32 characters of the reason column", () => {
    // "repaired:" (9) + "veto_misreads_figures" (21) = 30.
    expect(
      askUsageReason({
        outcome: "shown",
        answer: GOOD,
        repair: { kind: "tried", firstReason: "veto_misreads_figures" },
      }),
    ).toBe("repaired:veto_misreads_figures");
    // "repair:" (7) + a 32-character error name, cut to 32.
    expect(askUsageReason(stopped("A".repeat(32), { kind: "tried", firstReason: "shape" }))).toBe(
      `repair:${"A".repeat(25)}`,
    );
    expect(askUsageReason(stopped("busy", null))).toBe("busy");
  });
});
