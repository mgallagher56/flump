import { AI_DATA_SETS, AskResponse } from "@flump/api-contract";
import type { AiDataSet, AskQuestionId, AskSavedAnswer } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { figureKnown, figureUnknown } from "@flump/finance-engine";
import type {
  AskModelPack,
  AskPackSources,
  AskPicture,
  FigureWorking,
} from "@flump/finance-engine";
import type { BudgetTotals } from "@flump/finance-engine/budget";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Logger } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../../testing/caught";
import { AskModelBusyError } from "./ask-model.client";
import type { AskAnswerOptions, AskModelCall, AskModelClient } from "./ask-model.client";
import { ASK_PROMPT_VERSION } from "./ask-prompts";
import { ASK_ANSWER_WRITER, ASK_DAILY_CAP, askFiguresHash, AskService } from "./ask.service";
import type {
  AskLimits,
  AskReservation,
  AskSave,
  AskStorage,
  AskUsageResult,
  AskWindow,
} from "./ask.store";

// made-up test user id
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
const USER = "user_ask";
// 2026-12-19 12:00 in London (GMT): month 2026-12, day began 2026-12-19T00:00Z.
const NOW = new Date("2026-12-19T12:00:00.000Z");

/**
 * A budget of 2,534.46 coming in, 399.90 going out (all Essential) and nothing saved, so
 * 2,534.46 - 399.90 = 2,134.56 is left over. Only the fields the budget pack reads are set.
 */
const NO_WORKING: FigureWorking = { kind: "formula", figureLabel: "", sentence: "" };

function budgetTotals(surplus: number): BudgetTotals {
  return {
    income: 2534.46,
    essentials: 399.9,
    savings: 0,
    discretionary: 0,
    outgoings: 399.9,
    surplus,
    debtPayments: 0,
    hasIncome: true,
    hasEssentials: true,
    workings: {
      surplus: NO_WORKING,
      shortfall: NO_WORKING,
      income: NO_WORKING,
      goingOut: NO_WORKING,
      saved: NO_WORKING,
      outgoings: NO_WORKING,
    },
  };
}

const PICTURE: AskPicture = {
  budget: figureKnown(budgetTotals(2134.56)),
  budgetRows: [],
  housingPayment: null,
};

const SOURCES: AskPackSources = { picture: PICTURE };

/** A budget line reading a saved fact from another data set. */
const linkedLine = (linked: "housing" | "savings" | "debt") => ({
  id: `linked:${linked}`,
  category: "bills",
  name: "Linked line",
  amount: 312.4,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  linked,
});

const GOOD: AskSavedAnswer = {
  blocks: [
    {
      kind: "paragraph",
      pieces: [
        { text: "After everything goes out, " },
        { slot: "left_over" },
        { text: " is left." },
      ],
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
    questionId: AskQuestionId;
    month: string;
    day: Date;
    hold: number;
    /** A pending row past the stale window: no longer counted (the Postgres store's clock). */
    stale: boolean;
    result: AskUsageResult | null;
  }> = [];
  /** Spend by everyone else today. */
  otherSpend = 0;
  /** How many of the next `finish` calls throw, as a database error would. */
  failFinishes = 0;
  /** The limits each reservation was checked against. */
  limits: Array<AskLimits> = [];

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
  private fresh(r: FakeStore["rows"][number]) {
    return r.result === null && !r.stale;
  }
  private counted(userId: string, month: string) {
    return this.rows.filter(
      (r) =>
        r.userId === userId &&
        r.month === month &&
        (this.fresh(r) || r.result?.outcome === "shown"),
    ).length;
  }
  async monthUsed(userId: string, window: AskWindow) {
    return this.counted(userId, window.monthKey);
  }
  async inFlight(userId: string, questionId: AskQuestionId) {
    return this.rows.some(
      (r) => r.userId === userId && r.questionId === questionId && this.fresh(r),
    );
  }
  async reserve(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    window: AskWindow,
    limits: AskLimits,
  ): Promise<AskReservation> {
    this.limits.push(limits);
    if (this.answers.has(this.key(userId, questionId, hash))) {
      return { kind: "answered" };
    }
    if (await this.inFlight(userId, questionId)) {
      return { kind: "in_flight" };
    }
    const used = this.counted(userId, window.monthKey);
    if (used >= limits.monthly) {
      return { kind: "monthly_limit" };
    }
    const today = this.rows.filter((r) => r.userId === userId && r.day >= window.dayStart);
    if (today.length >= limits.daily) {
      return { kind: "daily_cap" };
    }
    // A finished row at its cost, a pending one (stale or not) at its hold.
    const spend =
      this.otherSpend + this.rows.reduce((n, r) => n + (r.result?.costMicroUsd ?? r.hold), 0);
    if (spend + limits.holdMicroUsd > limits.spendMicroUsd) {
      return { kind: "spend_cap" };
    }
    const id = `row-${this.rows.length + 1}`;
    this.rows.push({
      id,
      userId,
      questionId,
      month: window.monthKey,
      day: NOW,
      hold: limits.holdMicroUsd,
      stale: false,
      result: null,
    });
    return { kind: "reserved", id, used };
  }
  async finish(id: string, result: AskUsageResult, save: AskSave | null) {
    if (this.failFinishes > 0) {
      this.failFinishes -= 1;
      throw new Error("connection terminated");
    }
    if (save && this.optedIn.has(save.userId)) {
      this.answers.set(this.key(save.userId, save.questionId, save.hash), save.answer);
      for (const k of this.answers.keys()) {
        if (
          k.startsWith(`${save.userId}|${save.questionId}|`) &&
          k !== this.key(save.userId, save.questionId, save.hash)
        ) {
          this.answers.delete(k);
        }
      }
    }
    const row = this.rows.find((r) => r.id === id);
    if (row) {
      row.result = result;
    }
  }
}

/** A model answer that waits until `release` is called, to hold a question in flight. */
function heldAnswer(call: AskModelCall) {
  const held = { release: (): void => undefined };
  const answer = new Promise<AskModelCall>((resolve) => {
    held.release = () => resolve(call);
  });
  return { answer: () => answer, release: () => held.release() };
}

let store: FakeStore;
/** A fake model that writes GOOD and passes it, each call recorded. */
function fakeModel() {
  return {
    answer: vi.fn(async (_pack: AskModelPack, _options?: AskAnswerOptions) => sonnet(GOOD)),
    review: vi.fn(async (_pack: AskModelPack, _answer: AskSavedAnswer) => haiku("pass")),
  } satisfies AskModelClient;
}

let model: ReturnType<typeof fakeModel>;
let off: Set<FeatureKey>;
let allowance: number;
/** The AI data sets the person shares (AI data access); every one unless a test says otherwise. */
let shared: Array<AiDataSet>;

function service(overrides: { model?: AskModelClient | null; sources?: AskPackSources } = {}) {
  return new AskService(
    store,
    { read: async () => overrides.sources ?? SOURCES },
    { current: () => (overrides.model === undefined ? model : overrides.model) },
    { isEnabled: async (key: FeatureKey) => !off.has(key) },
    { allowance: async () => allowance },
    { enabledSets: async () => [...shared] },
  );
}

const ask = (questionId: AskQuestionId = "budget-improve") =>
  service().ask(USER, { questionId }, NOW);

beforeEach(() => {
  store = new FakeStore();
  store.optedIn.add(USER);
  model = fakeModel();
  off = new Set();
  allowance = 3;
  shared = [...AI_DATA_SETS];
  vi.stubEnv("ASK_DAILY_SPEND_CAP_USD", "5");
});

describe("AskService.ask", () => {
  it("shows a checked, reviewed answer with Flump's exact figure, and logs it with its cost", async () => {
    const res = await ask();
    expect(res).toEqual({
      status: "answer",
      questionId: "budget-improve",
      blocks: [
        {
          kind: "paragraph",
          pieces: [
            { text: "After everything goes out, " },
            // The exact figure to show, and the 2,130 the model was sent, for "What was sent".
            { slot: "left_over", kind: "money", value: 2134.56, sent: 2130 },
            { text: " is left." },
          ],
        },
      ],
      saved: false,
      // 3 a month, this one used: 2 left.
      remaining: 2,
    });
    // The model saw rounded figures only: left over to the nearest 10 (2,134.56 to 2,130) and
    // income 2,534.46 to 2,530.
    const sent = model.answer.mock.calls[0]?.[0];
    expect(sent?.slots.left_over).toEqual({ kind: "money", value: 2130 });
    expect(sent?.slots.income).toEqual({ kind: "money", value: 2530 });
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

  it("sends each slot's sent value with the answer, fresh or saved, as the contract reads it", async () => {
    for (const res of [await ask(), await ask()]) {
      const parsed = AskResponse.parse(res);
      if (parsed.status !== "answer") {
        throw new Error("expected an answer");
      }
      const slots = parsed.blocks.flatMap((b) => (b.kind === "list" ? b.items.flat() : b.pieces));
      expect(slots.filter((p) => "slot" in p)).toEqual([
        { slot: "left_over", kind: "money", value: 2134.56, sent: 2130 },
      ]);
    }
  });

  it("asks again when the rounded figures change", async () => {
    await ask();
    const changed: AskPackSources = {
      ...SOURCES,
      // 2,234.56 sends as 2,230, not 2,130: a different pack.
      picture: { ...PICTURE, budget: figureKnown(budgetTotals(2234.56)) },
    };
    const res = await service({ sources: changed }).ask(
      USER,
      { questionId: "budget-improve" },
      NOW,
    );
    expect(res).toMatchObject({ status: "answer", saved: false, remaining: 1 });
    expect(model.answer).toHaveBeenCalledTimes(2);
  });

  it("stops at missing figures without calling the model or counting", async () => {
    const none: AskPackSources = {
      picture: { budget: figureUnknown(["budget"]), budgetRows: [], housingPayment: null },
    };
    const res = await service({ sources: none }).ask(USER, { questionId: "budget-keep-to" }, NOW);
    expect(res).toEqual({
      status: "missing",
      questionId: "budget-keep-to",
      missing: ["budget"],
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
      questionId: "budget-improve",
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
      questionId: "budget-improve",
      reason: "limit",
    });
    // Ten questions, each vetoed, written again once and vetoed again: 20 answer calls.
    expect(model.answer).toHaveBeenCalledTimes(20);
    expect(store.rows).toHaveLength(10);
  });

  it("answers fallback busy when today's spend and the question's hold would pass the cap", async () => {
    // The cap is $5 = 5,000,000 millionths; a question is held at its worst with a repair try,
    // 2 x (60,960 + 2,012) = 125,944, while it is answered.
    // 4,874,056 + 125,944 = 5,000,000: at the cap, not past it, so it is asked.
    store.otherSpend = 5_000_000 - 125_944;
    expect((await ask()).status).toBe("answer");
    expect(store.limits[0]).toMatchObject({ spendMicroUsd: 5_000_000, holdMicroUsd: 125_944 });
    store.answers.clear();
    // One millionth more: 4,874,057 + its own 11,150 already spent counts too, so take that off.
    store.otherSpend = 5_000_000 - 125_944 - BOTH_COST + 1;
    expect(await ask()).toEqual({
      status: "fallback",
      questionId: "budget-improve",
      reason: "busy",
    });
    expect(model.answer).toHaveBeenCalledTimes(1);
  });

  it("counts a question still being answered at its hold, so a second person waits for it", async () => {
    // The first question is held at 125,944 until it finishes; with 5,000,000 - 2 x 125,944 + 1
    // spent, the first fits and the second, seeing its hold, does not.
    store.otherSpend = 5_000_000 - 2 * 125_944 + 1;
    const held = heldAnswer(sonnet(GOOD));
    model.answer.mockImplementationOnce(held.answer);
    const first = ask();
    await vi.waitFor(() => expect(model.answer).toHaveBeenCalledTimes(1));
    store.optedIn.add("user_other");
    const second = await service().ask("user_other", { questionId: "budget-improve" }, NOW);
    expect(second).toMatchObject({ status: "fallback", reason: "busy" });
    held.release();
    expect((await first).status).toBe("answer");
  });

  it("answers fallback refused when the model refuses, and logs the refusal", async () => {
    model.answer.mockResolvedValue({
      kind: "refused",
      model: "claude-sonnet-5-5",
      usage: usage(3000, 10),
    });
    expect(await ask()).toEqual({
      status: "fallback",
      questionId: "budget-improve",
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

  it("answers check_failed when the model writes a number itself twice, without the review", async () => {
    model.answer.mockResolvedValue(
      sonnet({
        blocks: [{ kind: "paragraph", pieces: [{ text: "You take home 2130 a month." }] }],
      }),
    );
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    // The first answer and its repair, each 11,000: 22,000.
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "check_failed",
      reason: "repair:number-in-text",
      costMicroUsd: 22_000,
    });
    expect(model.review).not.toHaveBeenCalled();
    expect(store.answers.size).toBe(0);
  });

  it("answers check_failed for an answer of the wrong shape twice", async () => {
    model.answer.mockResolvedValue(sonnet({ text: "hello" }));
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "check_failed",
      reason: "repair:shape",
    });
  });

  it("answers check_failed when the review vetoes twice, and saves nothing", async () => {
    model.review.mockResolvedValue(haiku("veto", "judgement"));
    expect(await ask()).toMatchObject({ status: "fallback", reason: "check_failed" });
    // Both tries, each answer and review: 2 x 11,150 = 22,300.
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "check_failed",
      reason: "repair:veto_judgement",
      costMicroUsd: 2 * BOTH_COST,
    });
    expect(store.answers.size).toBe(0);
  });

  it("shows a repaired answer as one question, logging both tries' cost and the broken rule", async () => {
    model.review.mockResolvedValueOnce(haiku("veto", "advice"));
    expect(await ask()).toMatchObject({ status: "answer", saved: false, remaining: 2 });
    expect(model.answer.mock.calls.map((c) => c[1]?.repair)).toEqual([null, "veto_advice"]);
    // One row, two answers and two reviews: 2 x 11,150 = 22,300; 2 x (3,000 + 1,000) in and
    // 2 x (500 + 100) out.
    expect(store.rows.map((r) => r.result)).toEqual([
      {
        outcome: "shown",
        reason: "repaired:veto_advice",
        inputTokens: 8000,
        outputTokens: 1200,
        cacheReadTokens: 0,
        costMicroUsd: 2 * BOTH_COST,
      },
    ]);
    // The allowance counts the question once: 3 a month, 1 used.
    expect((await service().status(USER, NOW)).used).toBe(1);
    expect(store.answers.size).toBe(1);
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
    // Overloaded or rate limited is refused before the model runs: not billed.
    expect(store.rows[0]?.result).toMatchObject({ reason: "busy", costMicroUsd: 0 });
    model.answer.mockRejectedValueOnce(new TypeError("socket said: secret words"));
    expect(await ask()).toMatchObject({ status: "fallback", reason: "error" });
    // The error's name only, never its message. A call that failed without usage may still have
    // been billed: logged at the answer's worst, 8,000 x 2.5 + 4,096 x 10 = 60,960, no tokens.
    expect(store.rows[1]?.result).toEqual({
      outcome: "fallback",
      reason: "TypeError",
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      costMicroUsd: 60_960,
    });
  });

  it("logs a review that timed out after a good answer at the answer's cost and the review's worst", async () => {
    const timeout = new Error("timed out");
    timeout.name = "APIConnectionTimeoutError";
    model.review.mockRejectedValueOnce(timeout);
    expect(await ask()).toMatchObject({ status: "fallback", reason: "error" });
    // Sonnet 11,000 as billed (3,000 x 2 + 500 x 10), Haiku at its worst
    // 12,000 x 0.125 + 1,024 x 0.5 = 2,012: 13,012. Nothing saved.
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "fallback",
      reason: "APIConnectionTimeoutError",
      inputTokens: 3000,
      outputTokens: 500,
      costMicroUsd: 13_012,
    });
    expect(store.answers.size).toBe(0);
  });

  it("answers error for output that is not JSON, logging what the call was billed", async () => {
    model.answer.mockResolvedValueOnce({
      kind: "unparsable",
      model: "claude-sonnet-5-5",
      usage: usage(3000, 500),
    });
    expect(await ask()).toMatchObject({ status: "fallback", reason: "error" });
    // 3,000 x 2 + 500 x 10 = 11,000; the review never ran.
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "fallback",
      reason: "unparsable",
      costMicroUsd: 11_000,
    });
    expect(model.review).not.toHaveBeenCalled();
  });

  it("answers error, never a 500, when saving the answer fails, and still settles the row", async () => {
    store.failFinishes = 1;
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    try {
      expect(await ask()).toEqual({
        status: "fallback",
        questionId: "budget-improve",
        reason: "error",
      });
      // Logged by the error's name only.
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        "ask budget-improve not settled Error",
      ]);
    } finally {
      warn.mockRestore();
    }
    // The second try, without the answer, settled it at what both calls cost.
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "fallback",
      reason: "unsettled",
      costMicroUsd: BOTH_COST,
    });
    expect(store.answers.size).toBe(0);
    // It no longer counts: the full allowance of 3 is left.
    expect(await service().status(USER, NOW)).toMatchObject({ used: 0 });
  });

  it("answers error when settling fails twice, leaving the row to go stale", async () => {
    store.failFinishes = 2;
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    try {
      expect(await ask()).toMatchObject({ status: "fallback", reason: "error" });
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        "ask budget-improve not settled Error",
        "ask budget-improve left pending Error",
      ]);
    } finally {
      warn.mockRestore();
    }
    expect(store.rows[0]?.result).toBeNull();
    // Pending holds the place until it goes stale (the store's clock), then it does not.
    expect(await service().status(USER, NOW)).toMatchObject({ used: 1 });
    const row = store.rows[0];
    if (row) {
      row.stale = true;
    }
    expect(await service().status(USER, NOW)).toMatchObject({ used: 0 });
    // And the person can ask again: the stale row is not in flight.
    expect((await ask()).status).toBe("answer");
  });

  it("charges a double click once: the second waits for the first and gets its answer free", async () => {
    const held = heldAnswer(sonnet(GOOD));
    model.answer.mockImplementationOnce(held.answer);
    const first = ask();
    await vi.waitFor(() => expect(model.answer).toHaveBeenCalledTimes(1));
    const second = ask();
    // The second finds the first in flight and waits.
    await vi.waitFor(() => expect(store.limits).toHaveLength(2));
    held.release();
    const [a, b] = await Promise.all([first, second]);
    expect(a).toMatchObject({ status: "answer", saved: false, remaining: 2 });
    expect(b).toMatchObject({ status: "answer", saved: true, remaining: 2 });
    expect(model.answer).toHaveBeenCalledTimes(1);
    expect(store.rows).toHaveLength(1);
  });

  it("reserves again after waiting when the first click saved no answer", async () => {
    const held = heldAnswer(sonnet({ blocks: "nope" }));
    model.answer
      .mockImplementationOnce(held.answer)
      .mockResolvedValueOnce(sonnet({ blocks: "nope" }));
    const first = ask();
    await vi.waitFor(() => expect(model.answer).toHaveBeenCalledTimes(1));
    const second = ask();
    await vi.waitFor(() => expect(store.limits).toHaveLength(2));
    held.release();
    expect(await first).toMatchObject({ status: "fallback", reason: "check_failed" });
    expect(await second).toMatchObject({ status: "answer", saved: false });
    // The first click's answer and its repair, then the second click's.
    expect(model.answer).toHaveBeenCalledTimes(3);
  });

  it("takes an answer saved while it read the figures instead of reserving", async () => {
    await ask();
    // A second ask whose first look misses (the answer was saved just after it), but the
    // reservation finds the saved answer.
    vi.spyOn(store, "findAnswer").mockResolvedValueOnce(null);
    expect(await ask()).toMatchObject({ status: "answer", saved: true });
    expect(model.answer).toHaveBeenCalledTimes(1);
    expect(store.rows).toHaveLength(1);
  });

  it("keeps one saved answer per question: a new one replaces the one for old figures", async () => {
    await ask();
    const changed: AskPackSources = {
      ...SOURCES,
      picture: { ...PICTURE, budget: figureKnown(budgetTotals(2234.56)) },
    };
    await service({ sources: changed }).ask(USER, { questionId: "budget-improve" }, NOW);
    expect(store.answers.size).toBe(1);
  });

  it("asks again when the prompts or models change, though the figures did not", async () => {
    await ask();
    // The same answer saved under another writer's hash (an older prompt version) is not used.
    const [key, answer] = [...store.answers.entries()][0] ?? [];
    if (!key || !answer) {
      throw new Error("expected a saved answer");
    }
    store.answers.clear();
    const forModel = model.answer.mock.calls[0]?.[0];
    if (!forModel) {
      throw new Error("expected a pack");
    }
    expect(key).toBe(`${USER}|budget-improve|${askFiguresHash(forModel)}`);
    store.answers.set(
      `${USER}|budget-improve|${askFiguresHash(forModel, "an older writer")}`,
      answer,
    );
    expect(await ask()).toMatchObject({ status: "answer", saved: false });
    expect(model.answer).toHaveBeenCalledTimes(2);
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
    // Both questions need the budget area on.
    off.add("budget");
    expect((await caught(ask(), NotFoundException)).getStatus()).toBe(404);
    expect((await caught(ask("budget-keep-to"), NotFoundException)).getStatus()).toBe(404);
    off.clear();
    expect((await ask("budget-keep-to")).status).toBe("answer");
  });

  it("refuses a body with figures in it or an unknown question with 400", async () => {
    for (const body of [
      { questionId: "budget-improve", leftOver: 1 },
      { questionId: "nope" },
      {},
    ]) {
      const error = await caught(service().ask(USER, body, NOW), BadRequestException);
      expect(error.getResponse()).toMatchObject({ code: "validation_failed" });
    }
  });

  it("answers fallback error without a model client", async () => {
    const res = await service({ model: null }).ask(USER, { questionId: "budget-improve" }, NOW);
    expect(res).toEqual({ status: "fallback", questionId: "budget-improve", reason: "error" });
  });
});

describe("askFiguresHash", () => {
  const pack: AskModelPack = {
    question: "budget-improve",
    slots: { left_over: { kind: "money", value: 2130 } },
    flags: {},
  };

  it("covers the prompt version and both models as well as the figures", () => {
    const writer: unknown = JSON.parse(ASK_ANSWER_WRITER);
    expect(Array.isArray(writer) && writer.slice(0, 3)).toEqual([
      ASK_PROMPT_VERSION,
      "claude-sonnet-5-5",
      "claude-haiku-5-5",
    ]);
    expect(askFiguresHash(pack)).toBe(askFiguresHash(pack, ASK_ANSWER_WRITER));
    expect(askFiguresHash(pack, "version 2")).not.toBe(askFiguresHash(pack, "version 1"));
    expect(
      askFiguresHash({ ...pack, slots: { left_over: { kind: "money", value: 2140 } } }),
    ).not.toBe(askFiguresHash(pack));
    expect(askFiguresHash(pack)).toMatch(/^[0-9a-f]{64}$/);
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

  it("turning answers on needs a data set shared with AI: 409 ai_data_access_required", async () => {
    store.optedIn.clear();
    shared = [];
    const error = await caught(
      service().setConsent(USER, { enabled: true }, NOW),
      ConflictException,
    );
    expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(store.optedIn.has(USER)).toBe(false);
    // One set is enough to turn answers on; turning them off never needs one.
    shared = ["budget"];
    expect(await service().setConsent(USER, { enabled: true }, NOW)).toMatchObject({
      optedIn: true,
    });
    shared = [];
    expect(await service().setConsent(USER, { enabled: false }, NOW)).toMatchObject({
      optedIn: false,
    });
  });

  it("each question needs its own data set: both ideas questions read the budget set", async () => {
    shared = AI_DATA_SETS.filter((set) => set !== "budget");
    for (const questionId of ["budget-improve", "budget-keep-to"] as const) {
      const error = await caught(ask(questionId), ConflictException);
      expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    }
    expect(model.answer).not.toHaveBeenCalled();
    shared = ["budget"];
    expect((await ask("budget-improve")).status).toBe("answer");
  });

  it("a budget ideas question needs the profile only when the budget has a take-home pay line", async () => {
    const takeHomeLine = {
      id: "linked:take-home",
      category: "income",
      name: "Take-home pay",
      amount: 2134.56,
      frequency: "monthly",
      isIncome: true,
      isEssential: true,
      linked: "take_home" as const,
    };
    const withTakeHome: AskPackSources = {
      ...SOURCES,
      picture: { ...PICTURE, budgetRows: [takeHomeLine] },
    };
    shared = ["budget"];
    for (const questionId of ["budget-improve", "budget-keep-to"] as const) {
      const error = await caught(
        service({ sources: withTakeHome }).ask(USER, { questionId }, NOW),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    }
    expect(model.answer).not.toHaveBeenCalled();
    // With the profile shared too, the same budget goes ahead.
    shared = ["budget", "profile"];
    expect(
      (await service({ sources: withTakeHome }).ask(USER, { questionId: "budget-improve" }, NOW))
        .status,
    ).toBe("answer");
    // A budget with no take-home line needs the budget set alone.
    shared = ["budget"];
    expect((await ask("budget-keep-to")).status).toBe("answer");
  });

  it("refuses a question while a set one of the budget's linked lines reads is off, and sends nothing", async () => {
    const rent = { kind: "rent", monthly: 312.4, paymentEstimated: false } as const;
    const cases = [
      { rows: [linkedLine("savings")], housingPayment: null, set: "accounts" },
      { rows: [linkedLine("debt")], housingPayment: null, set: "debt" },
      {
        rows: [linkedLine("housing")],
        housingPayment: { ...rent, source: "profile" },
        set: "profile",
      },
      {
        rows: [linkedLine("housing")],
        housingPayment: { ...rent, source: "accounts" },
        set: "accounts",
      },
    ] as const;
    for (const { rows, housingPayment, set } of cases) {
      const sources: AskPackSources = {
        picture: { ...PICTURE, budgetRows: [...rows], housingPayment },
      };
      model.answer.mockClear();
      // An answer saved while the set was on is not shown once it is off either.
      shared = ["budget", set];
      const on = await service({ sources }).ask(USER, { questionId: "budget-improve" }, NOW);
      expect(on.status, set).toBe("answer");
      model.answer.mockClear();
      shared = AI_DATA_SETS.filter((s) => s !== set);
      const error = await caught(
        service({ sources }).ask(USER, { questionId: "budget-improve" }, NOW),
        ConflictException,
      );
      expect(error.getResponse(), set).toMatchObject({ code: "ai_data_access_required" });
      expect(model.answer, set).not.toHaveBeenCalled();
      store.answers.clear();
      store.rows = [];
    }
  });

  it("reads no figures at all while the question's own set is off", async () => {
    const read = vi.fn(async () => SOURCES);
    const closed = new AskService(
      store,
      { read },
      { current: () => model },
      { isEnabled: async () => true },
      { allowance: async () => allowance },
      { enabledSets: async () => ["accounts"] },
    );
    await caught(closed.ask(USER, { questionId: "budget-improve" }, NOW), ConflictException);
    expect(read).not.toHaveBeenCalled();
  });

  it("stops before the review when the set is switched off while the answer is written", async () => {
    model.answer.mockImplementation(async () => {
      shared = [];
      return sonnet(GOOD);
    });
    const error = await caught(ask(), ConflictException);
    expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(model.review).not.toHaveBeenCalled();
    expect(store.answers.size).toBe(0);
    // Settled once at the answer's own cost: 3,000 x 2 + 500 x 10 = 11,000. It does not count.
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]?.result).toMatchObject({
      outcome: "fallback",
      reason: "access_closed",
      costMicroUsd: 11_000,
    });
    expect((await service().status(USER, NOW)).used).toBe(0);
  });

  it("neither saves nor shows an answer whose set is switched off during the review", async () => {
    model.review.mockImplementation(async () => {
      shared = [];
      return haiku("pass");
    });
    const error = await caught(ask(), ConflictException);
    expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(store.answers.size).toBe(0);
    expect(store.rows.map((r) => r.result)).toMatchObject([
      { outcome: "fallback", reason: "access_closed", costMicroUsd: BOTH_COST },
    ]);
  });

  it("sends nothing and bills nothing when the choice cannot be read before a call", async () => {
    let reads = 0;
    const failing = new AskService(
      store,
      { read: async () => SOURCES },
      { current: () => model },
      { isEnabled: async () => true },
      { allowance: async () => allowance },
      {
        enabledSets: async () => {
          reads += 1;
          // The question's two checks pass; the one before the first model call fails.
          if (reads > 2) {
            throw new Error("database down");
          }
          return ["budget"];
        },
      },
    );
    expect(await failing.ask(USER, { questionId: "budget-improve" }, NOW)).toEqual({
      status: "fallback",
      questionId: "budget-improve",
      reason: "error",
    });
    expect(model.answer).not.toHaveBeenCalled();
    expect(store.rows.map((r) => r.result)).toMatchObject([
      { outcome: "fallback", reason: "access_unread", costMicroUsd: 0 },
    ]);
  });

  it("shows and saves nothing when the choice cannot be read after the review", async () => {
    let reviewed = false;
    model.review.mockImplementation(async () => {
      reviewed = true;
      return haiku("pass");
    });
    const failing = new AskService(
      store,
      { read: async () => SOURCES },
      { current: () => model },
      { isEnabled: async () => true },
      { allowance: async () => allowance },
      {
        enabledSets: async () => {
          if (reviewed) {
            throw new Error("database down");
          }
          return ["budget"];
        },
      },
    );
    expect(await failing.ask(USER, { questionId: "budget-improve" }, NOW)).toEqual({
      status: "fallback",
      questionId: "budget-improve",
      reason: "error",
    });
    expect(store.answers.size).toBe(0);
    expect(store.rows.map((r) => r.result)).toMatchObject([
      { outcome: "fallback", reason: "unsettled", costMicroUsd: BOTH_COST },
    ]);
  });

  it("does not write the answer a second time once the set is switched off", async () => {
    model.review.mockImplementation(async () => {
      shared = [];
      return haiku("veto", "advice");
    });
    await caught(ask(), ConflictException);
    expect(model.answer).toHaveBeenCalledTimes(1);
    expect(store.answers.size).toBe(0);
  });

  it("does not hand over a waited-for answer once the set is switched off", async () => {
    const held = heldAnswer(sonnet(GOOD));
    model.answer.mockImplementationOnce(held.answer);
    // The second click's own service: its choice closes while it waits for the first.
    let mine: Array<AiDataSet> = ["budget"];
    const second = new AskService(
      store,
      { read: async () => SOURCES },
      { current: () => model },
      { isEnabled: async () => true },
      { allowance: async () => allowance },
      { enabledSets: async () => mine },
    );
    const first = ask();
    await vi.waitFor(() => expect(model.answer).toHaveBeenCalledTimes(1));
    const refused = caught(
      second.ask(USER, { questionId: "budget-improve" }, NOW),
      ConflictException,
    );
    await vi.waitFor(() => expect(store.limits).toHaveLength(2));
    mine = [];
    held.release();
    expect((await first).status).toBe("answer");
    expect((await refused).getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(model.answer).toHaveBeenCalledTimes(1);
  });

  it("counts shown answers only in used", async () => {
    await ask();
    model.review.mockResolvedValue(haiku("veto", "advice"));
    store.answers.clear();
    await ask();
    expect(await service().status(USER, NOW)).toMatchObject({ used: 1, limit: 3 });
  });
});
