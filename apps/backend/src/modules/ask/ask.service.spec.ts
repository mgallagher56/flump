import type { AskQuestionId, AskSavedAnswer } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { figureKnown, figureUnknown } from "@flump/finance-engine";
import type {
  AskModelPack,
  AskPackSources,
  AskPicture,
  FigureWorking,
} from "@flump/finance-engine";
import type { TakeHome } from "@flump/finance-engine/budget";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../../testing/caught";
import { AskModelBusyError } from "./ask-model.client";
import type { AskModelCall, AskModelClient } from "./ask-model.client";
import { ASK_DAILY_CAP, AskService } from "./ask.service";
import type { AskLimits, AskReservation, AskStorage, AskUsageResult, AskWindow } from "./ask.store";

const USER = "user_ask";
// 2026-12-19 12:00 in London (GMT): month 2026-12, day began 2026-12-19T00:00Z.
const NOW = new Date("2026-12-19T12:00:00.000Z");

/**
 * Take-home 2,134.56 a month; income tax 301.20 and National Insurance 98.70; no pension or
 * student loan. Pay before tax 2,134.56 + 301.20 + 98.70 = 2,534.46. Only the fields the pay pack
 * reads are set.
 */
const NO_WORKING: FigureWorking = { kind: "formula", figureLabel: "", sentence: "" };

function workedOut(takeHome: number): TakeHome {
  const parts = { takeHome, incomeTax: 301.2, nationalInsurance: 98.7, pension: 0, studentLoan: 0 };
  return {
    basis: "worked-out",
    monthly: takeHome,
    annual: takeHome * 12,
    incomeTax: parts.incomeTax * 12,
    nationalInsurance: parts.nationalInsurance * 12,
    studentLoan: 0,
    pension: 0,
    taxYear: "2026/27",
    region: "ENGLAND_NI_WALES",
    monthlyParts: parts,
    workings: {
      takeHome: NO_WORKING,
      payBeforeTax: NO_WORKING,
      secondCard: NO_WORKING,
      thirdCard: NO_WORKING,
    },
  };
}

const PICTURE: AskPicture = {
  budget: figureUnknown(["budget"]),
  budgetRows: [],
  estimatedTaxDue: figureUnknown(["untaxedIncomeRecords"]),
  loanToValue: figureUnknown(["homeValue"]),
  fixedRateEnds: [],
  takeHome: figureKnown(workedOut(2134.56)),
};

const SOURCES: AskPackSources = { picture: PICTURE, accounts: [] };

const GOOD: AskSavedAnswer = {
  blocks: [
    {
      kind: "paragraph",
      pieces: [{ text: "Your take-home pay is " }, { slot: "take_home" }, { text: " each month." }],
    },
  ],
};

const usage = (inputTokens: number, outputTokens: number) => ({
  inputTokens,
  outputTokens,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
});

const sonnet = (value: unknown): AskModelCall => ({
  kind: "ok",
  model: "claude-sonnet-5-5",
  value,
  usage: usage(3000, 500),
});
const haiku = (verdict: "pass" | "veto", reason = "none"): AskModelCall => ({
  kind: "ok",
  model: "claude-haiku-5-5",
  value: { verdict, reason },
  usage: usage(1000, 100),
});

/**
 * Sonnet 3,000 in and 500 out: 3,000 x 2 + 500 x 10 = 11,000 millionths of a dollar. Haiku 1,000
 * in and 100 out: 1,000 x 0.1 + 100 x 0.5 = 150. Both: 11,150.
 */
const BOTH_COST = 11_150;

/** In-memory storage with the same counting rules as the Postgres store. */
class FakeStore implements AskStorage {
  optedIn = new Set<string>();
  answers = new Map<string, AskSavedAnswer>();
  rows: Array<{
    id: string;
    userId: string;
    month: string;
    day: Date;
    result: AskUsageResult | null;
  }> = [];
  /** Spend by everyone else today. */
  otherSpend = 0;

  private key(userId: string, questionId: string, hash: string) {
    return `${userId}|${questionId}|${hash}`;
  }
  async isOptedIn(userId: string) {
    return this.optedIn.has(userId);
  }
  async setOptedIn(userId: string, on: boolean) {
    if (on) {
      this.optedIn.add(userId);
      return;
    }
    this.optedIn.delete(userId);
    for (const k of [...this.answers.keys()].filter((k) => k.startsWith(`${userId}|`))) {
      this.answers.delete(k);
    }
  }
  async findAnswer(userId: string, questionId: AskQuestionId, hash: string) {
    return this.answers.get(this.key(userId, questionId, hash)) ?? null;
  }
  async deleteAnswer(userId: string, questionId: AskQuestionId, hash: string) {
    this.answers.delete(this.key(userId, questionId, hash));
  }
  async saveAnswer(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    answer: AskSavedAnswer,
  ) {
    if (this.optedIn.has(userId)) {
      this.answers.set(this.key(userId, questionId, hash), answer);
    }
  }
  private counted(userId: string, month: string) {
    return this.rows.filter(
      (r) =>
        r.userId === userId &&
        r.month === month &&
        (r.result === null || r.result.outcome === "shown"),
    ).length;
  }
  async monthUsed(userId: string, window: AskWindow) {
    return this.counted(userId, window.monthKey);
  }
  async reserve(
    userId: string,
    _q: AskQuestionId,
    window: AskWindow,
    limits: AskLimits,
  ): Promise<AskReservation> {
    const used = this.counted(userId, window.monthKey);
    if (used >= limits.monthly) {
      return { kind: "monthly_limit" };
    }
    const today = this.rows.filter((r) => r.userId === userId && r.day >= window.dayStart);
    if (today.length >= limits.daily) {
      return { kind: "daily_cap" };
    }
    const spend =
      this.otherSpend + this.rows.reduce((n, r) => n + (r.result?.costMicroUsd ?? 0), 0);
    if (spend >= limits.spendMicroUsd) {
      return { kind: "spend_cap" };
    }
    const id = `row-${this.rows.length + 1}`;
    this.rows.push({ id, userId, month: window.monthKey, day: NOW, result: null });
    return { kind: "reserved", id, used };
  }
  async finish(id: string, result: AskUsageResult) {
    const row = this.rows.find((r) => r.id === id);
    if (row) {
      row.result = result;
    }
  }
}

let store: FakeStore;
/** A fake model that writes GOOD and passes it, each call recorded. */
function fakeModel() {
  return {
    answer: vi.fn(async (_pack: AskModelPack) => sonnet(GOOD)),
    review: vi.fn(async (_pack: AskModelPack, _answer: AskSavedAnswer) => haiku("pass")),
  } satisfies AskModelClient;
}

let model: ReturnType<typeof fakeModel>;
let off: Set<FeatureKey>;
let allowance: number;

function service(overrides: { model?: AskModelClient | null; sources?: AskPackSources } = {}) {
  return new AskService(
    store,
    { read: async () => overrides.sources ?? SOURCES },
    overrides.model === undefined ? model : overrides.model,
    { isEnabled: async (key: FeatureKey) => !off.has(key) },
    { allowance: async () => allowance },
  );
}

const ask = (questionId: AskQuestionId = "pay-explained") =>
  service().ask(USER, { questionId }, NOW);

beforeEach(() => {
  store = new FakeStore();
  store.optedIn.add(USER);
  model = fakeModel();
  off = new Set();
  allowance = 3;
  vi.stubEnv("ASK_DAILY_SPEND_CAP_USD", "5");
});

describe("AskService.ask", () => {
  it("shows a checked, reviewed answer with Flump's exact figure, and logs it with its cost", async () => {
    const res = await ask();
    expect(res).toEqual({
      status: "answer",
      questionId: "pay-explained",
      blocks: [
        {
          kind: "paragraph",
          pieces: [
            { text: "Your take-home pay is " },
            // The exact figure, not the 2,130 the model was sent.
            { slot: "take_home", kind: "money", value: 2134.56 },
            { text: " each month." },
          ],
        },
      ],
      saved: false,
      // 3 a month, this one used: 2 left.
      remaining: 2,
    });
    // The model saw rounded figures only: take-home to the nearest 10 (2,134.56 to 2,130) and pay
    // before tax 2,534.46 to 2,530.
    const sent = model.answer.mock.calls[0]?.[0];
    expect(sent?.slots.take_home).toEqual({ kind: "money", value: 2130 });
    expect(sent?.slots.pay_before_tax).toEqual({ kind: "money", value: 2530 });
    expect(store.rows.map((r) => r.result)).toEqual([
      {
        outcome: "shown",
        reason: null,
        inputTokens: 4000,
        outputTokens: 600,
        cacheReadTokens: 0,
        costMicroUsd: BOTH_COST,
      },
    ]);
    expect(store.answers.size).toBe(1);
  });

  it("reuses the saved answer for the same figures at no cost and without counting it", async () => {
    await ask();
    const again = await ask();
    expect(again).toMatchObject({ status: "answer", saved: true, remaining: 2 });
    expect(model.answer).toHaveBeenCalledTimes(1);
    expect(store.rows).toHaveLength(1);
  });

  it("asks again when the rounded figures change", async () => {
    await ask();
    const changed: AskPackSources = {
      ...SOURCES,
      // 2,234.56 sends as 2,230, not 2,130: a different pack.
      picture: { ...PICTURE, takeHome: figureKnown(workedOut(2234.56)) },
    };
    const res = await service({ sources: changed }).ask(USER, { questionId: "pay-explained" }, NOW);
    expect(res).toMatchObject({ status: "answer", saved: false, remaining: 1 });
    expect(model.answer).toHaveBeenCalledTimes(2);
  });

  it("stops at missing figures without calling the model or counting", async () => {
    const res = await ask("tax-estimate");
    expect(res).toEqual({
      status: "missing",
      questionId: "tax-estimate",
      missing: ["untaxedIncomeRecords"],
      notice: null,
    });
    expect(model.answer).not.toHaveBeenCalled();
    expect(store.rows).toHaveLength(0);
  });

  it("answers limit_reached with next month's first day once the allowance is used", async () => {
    allowance = 1;
    expect((await ask()).status).toBe("answer");
    store.answers.clear();
    const res = await ask();
    expect(res).toEqual({
      status: "limit_reached",
      questionId: "pay-explained",
      resetsOn: "2027-01-01",
    });
    expect(model.answer).toHaveBeenCalledTimes(1);
  });

  it("answers fallback limit at the daily cap of 10, counting answers that were not shown", async () => {
    allowance = 30;
    model.review.mockResolvedValue(haiku("veto", "advice"));
    for (let i = 0; i < ASK_DAILY_CAP; i++) {
      expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    }
    expect(await ask()).toEqual({
      status: "fallback",
      questionId: "pay-explained",
      reason: "limit",
    });
    expect(model.answer).toHaveBeenCalledTimes(10);
  });

  it("answers fallback busy once today's spend reaches the cap, and not one millionth before", async () => {
    // The cap is $5 = 5,000,000 millionths.
    store.otherSpend = 4_999_999;
    expect((await ask()).status).toBe("answer");
    store.answers.clear();
    store.otherSpend = 5_000_000 - BOTH_COST;
    expect(await ask()).toEqual({
      status: "fallback",
      questionId: "pay-explained",
      reason: "busy",
    });
    expect(model.answer).toHaveBeenCalledTimes(1);
  });

  it("answers fallback refused when the model refuses, and logs the refusal", async () => {
    model.answer.mockResolvedValue({
      kind: "refused",
      model: "claude-sonnet-5-5",
      usage: usage(3000, 10),
    });
    expect(await ask()).toEqual({
      status: "fallback",
      questionId: "pay-explained",
      reason: "refused",
    });
    expect(store.rows[0]?.result).toMatchObject({ outcome: "refused", reason: "refusal" });
    expect(model.review).not.toHaveBeenCalled();
  });

  it("answers fallback error when the answer is cut off at max tokens", async () => {
    model.answer.mockResolvedValue({
      kind: "max_tokens",
      model: "claude-sonnet-5-5",
      usage: usage(3000, 4096),
    });
    expect(await ask()).toMatchObject({ status: "fallback", reason: "error" });
    expect(store.rows[0]?.result).toMatchObject({ outcome: "fallback", reason: "max_tokens" });
  });

  it("answers check_failed when the model writes a number itself, without the review", async () => {
    model.answer.mockResolvedValue(
      sonnet({
        blocks: [{ kind: "paragraph", pieces: [{ text: "You take home 2130 a month." }] }],
      }),
    );
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "check_failed",
      reason: "number-in-text",
    });
    expect(model.review).not.toHaveBeenCalled();
    expect(store.answers.size).toBe(0);
  });

  it("answers check_failed for an answer of the wrong shape", async () => {
    model.answer.mockResolvedValue(sonnet({ text: "hello" }));
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    expect(store.rows[0]?.result).toMatchObject({ outcome: "check_failed", reason: "shape" });
  });

  it("answers check_failed when the review vetoes, and saves nothing", async () => {
    model.review.mockResolvedValue(haiku("veto", "judgement"));
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "check_failed",
      reason: "veto_judgement",
      costMicroUsd: BOTH_COST,
    });
    expect(store.answers.size).toBe(0);
  });

  it("never shows an answer whose review did not finish", async () => {
    model.review.mockResolvedValue({
      kind: "refused",
      model: "claude-haiku-5-5",
      usage: usage(1, 1),
    });
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    expect(store.rows[0]?.result).toMatchObject({ reason: "review_refused" });
  });

  it("answers busy when the model is overloaded and error for anything else, never throwing", async () => {
    model.answer.mockRejectedValueOnce(new AskModelBusyError());
    expect(await ask()).toMatchObject({ status: "fallback", reason: "busy" });
    model.answer.mockRejectedValueOnce(new TypeError("socket said: secret words"));
    expect(await ask()).toMatchObject({ status: "fallback", reason: "error" });
    // The error's name only, never its message.
    expect(store.rows[1]?.result).toMatchObject({ outcome: "fallback", reason: "TypeError" });
  });

  it("refuses a person who has not turned answers on with 403 ask_consent_required", async () => {
    store.optedIn.clear();
    const error = await caught(ask(), ForbiddenException);
    expect(error.getResponse()).toMatchObject({ code: "ask_consent_required" });
    expect(model.answer).not.toHaveBeenCalled();
  });

  it("answers 404 feature_disabled while ask is off, or the question's own area is", async () => {
    off.add("ask");
    const flagOff = await caught(ask(), NotFoundException);
    expect(flagOff.getResponse()).toMatchObject({ code: "feature_disabled" });
    off.clear();
    off.add("pay");
    expect((await caught(ask(), NotFoundException)).getStatus()).toBe(404);
    // Another question whose area is on still works.
    expect((await ask("tax-estimate")).status).toBe("missing");
  });

  it("refuses a body with figures in it or an unknown question with 400", async () => {
    for (const body of [{ questionId: "pay-explained", takeHome: 1 }, { questionId: "nope" }, {}]) {
      const error = await caught(service().ask(USER, body, NOW), BadRequestException);
      expect(error.getResponse()).toMatchObject({ code: "validation_failed" });
    }
  });

  it("answers fallback error without a model client", async () => {
    const res = await service({ model: null }).ask(USER, { questionId: "pay-explained" }, NOW);
    expect(res).toEqual({ status: "fallback", questionId: "pay-explained", reason: "error" });
  });
});

describe("AskService consent and status", () => {
  it("turning answers off deletes every saved answer and reports opted out", async () => {
    await ask();
    expect(store.answers.size).toBe(1);
    const status = await service().setConsent(USER, { enabled: false }, NOW);
    expect(status).toEqual({
      enabled: true,
      optedIn: false,
      used: 1,
      limit: 3,
      resetsOn: "2027-01-01",
    });
    expect(store.answers.size).toBe(0);
  });

  it("turning answers on needs ask on; turning them off does not", async () => {
    store.optedIn.clear();
    off.add("ask");
    const error = await caught(
      service().setConsent(USER, { enabled: true }, NOW),
      NotFoundException,
    );
    expect(error.getResponse()).toMatchObject({ code: "feature_disabled" });
    expect(store.optedIn.has(USER)).toBe(false);
    store.optedIn.add(USER);
    const status = await service().setConsent(USER, { enabled: false }, NOW);
    expect(status).toMatchObject({ enabled: false, optedIn: false });
  });

  it("counts shown answers only in used", async () => {
    await ask();
    model.review.mockResolvedValue(haiku("veto", "advice"));
    store.answers.clear();
    await ask();
    expect(await service().status(USER, NOW)).toMatchObject({ used: 1, limit: 3 });
  });
});
