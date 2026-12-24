import type { AiDataSet, AskSavedAnswer } from "@flump/api-contract";
import { figureKnown } from "@flump/finance-engine";
import type { AskPackSources, FigureWorking } from "@flump/finance-engine";
import { BadRequestException, ForbiddenException, Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../../testing/caught";
import type { AskModelCall } from "./ask-model.client";
import { ASK_IN_FLIGHT_WAIT_MS, AskService } from "./ask.service";
import type { AskReservation, AskStorage, StoredAnswer } from "./ask.store";

const PERSON = ["user", "ask", "rules"].join("_");
const NOW = new Date("2026-12-19T12:00:00.000Z");
const WORKING: FigureWorking = { kind: "formula", figureLabel: "", sentence: "" };
const SOURCES: AskPackSources = {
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
        surplus: WORKING,
        shortfall: WORKING,
        income: WORKING,
        goingOut: WORKING,
        saved: WORKING,
        outgoings: WORKING,
      },
    }),
    budgetRows: [],
    housingPayment: null,
  },
};

const written = (text: string): AskSavedAnswer => ({
  blocks: [{ kind: "paragraph", pieces: [{ text }, { slot: "left_over" }, { text: " is left." }] }],
});
const GOOD = written("After everything goes out, ");
const BROKEN: AskSavedAnswer = {
  blocks: [{ kind: "paragraph", pieces: [{ text: "You keep 2130 a month." }] }],
};
const SHOWN = [
  {
    kind: "paragraph",
    pieces: [
      { text: "After everything goes out, " },
      { slot: "left_over", kind: "money", value: 2134.56, sent: 2130 },
      { text: " is left." },
    ],
  },
];

const answerCall = (value: unknown = GOOD): AskModelCall => ({
  kind: "ok",
  model: "claude-sonnet-5-5",
  value,
  usage: { inputTokens: 3000, outputTokens: 500, cacheReadTokens: 70, cacheWriteTokens: 11 },
});
const reviewCall = (verdict: "pass" | "veto"): AskModelCall => ({
  kind: "ok",
  model: "claude-haiku-5-5",
  value: { verdict, reason: verdict === "veto" ? "advice" : "none" },
  usage: { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 9, cacheWriteTokens: 5 },
});

const fakes = () => ({
  store: {
    isOptedIn: vi.fn<AskStorage["isOptedIn"]>(async () => true),
    setOptedIn: vi.fn<AskStorage["setOptedIn"]>(async () => undefined),
    findAnswer: vi.fn<AskStorage["findAnswer"]>(async (): Promise<StoredAnswer> => null),
    deleteAnswer: vi.fn<AskStorage["deleteAnswer"]>(async () => undefined),
    monthUsed: vi.fn<AskStorage["monthUsed"]>(async () => 2),
    reserve: vi.fn<AskStorage["reserve"]>(async () => ({ kind: "reserved", id: "row", used: 2 })),
    inFlight: vi.fn<AskStorage["inFlight"]>(async () => false),
    finish: vi.fn<AskStorage["finish"]>(async () => undefined),
  },
  model: {
    answer: vi.fn(async () => answerCall()),
    review: vi.fn(async () => reviewCall("pass")),
  },
  allowance: vi.fn(async () => 7),
  shared: vi.fn(async (): Promise<Array<AiDataSet>> => ["budget"]),
});
const fallback = (reason: string) => ({
  status: "fallback",
  questionId: "budget-improve",
  reason,
});
const logged = () => {
  const log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  return () => log.mock.calls.map((call) => String(call[0]));
};

describe("AskService rules", () => {
  let f: ReturnType<typeof fakes>;
  let keyMissing: boolean;

  const service = () =>
    new AskService(
      f.store,
      { read: async () => SOURCES },
      { current: () => (keyMissing ? null : f.model) },
      { isEnabled: async () => true },
      { allowance: f.allowance },
      { enabledSets: f.shared },
    );
  const ask = () => service().ask(PERSON, { questionId: "budget-improve" }, NOW);
  beforeEach(() => {
    f = fakes();
    keyMissing = false;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ["2026-01-31T12:00:00.000Z", "2026-02-01"],
    ["2026-09-10T12:00:00.000Z", "2026-10-01"],
    ["2026-11-30T12:00:00.000Z", "2026-12-01"],
    ["2026-12-01T12:00:00.000Z", "2027-01-01"],
    // 23:30 UTC on 30 June is 00:30 on 1 July in London.
    ["2026-06-30T23:30:00.000Z", "2026-08-01"],
  ])("at %s the allowance resets on %s", async (now, resetsOn) => {
    expect(await service().status(PERSON, new Date(now))).toEqual({
      enabled: true,
      optedIn: true,
      used: 2,
      limit: 7,
      resetsOn,
    });
    expect(f.allowance.mock.calls).toEqual([[PERSON, "ai_questions_per_month", new Date(now)]]);
  });

  it("names the field and the reason when a request is refused", async () => {
    const bad = await caught(
      service().ask(PERSON, { questionId: "nope" }, NOW),
      BadRequestException,
    );
    expect(bad.getResponse()).toEqual({
      code: "validation_failed",
      message: "Request failed validation",
      issues: [
        { path: "body.questionId", code: "invalid_value", message: expect.stringMatching(/\w/) },
      ],
    });
    const consent = await caught(
      service().setConsent(PERSON, { enabled: "yes" }, NOW),
      BadRequestException,
    );
    expect(consent.getResponse()).toMatchObject({
      issues: [{ path: "body.enabled", code: "invalid_type" }],
    });
    expect(f.store.setOptedIn).not.toHaveBeenCalled();
  });

  it("tells a person with answers off how to go on", async () => {
    f.store.isOptedIn.mockResolvedValue(false);
    const error = await caught(ask(), ForbiddenException);
    expect(error.getResponse()).toEqual({
      code: "ask_consent_required",
      message: "Turn on AI answers to ask this question.",
    });
    expect(f.store.findAnswer).not.toHaveBeenCalled();
  });

  it("logs every kind of token both calls used, and saves the answer under its figures", async () => {
    expect(await ask()).toEqual({
      status: "answer",
      questionId: "budget-improve",
      blocks: SHOWN,
      saved: false,
      // 7 a month, 2 used before this one: 7 - 2 - 1.
      remaining: 4,
    });
    expect(f.allowance.mock.calls).toEqual([[PERSON, "ai_questions_per_month", NOW]]);
    const hash = f.store.findAnswer.mock.calls[0]?.[2];
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(f.store.finish.mock.calls).toEqual([
      [
        "row",
        {
          outcome: "shown",
          reason: null,
          // Read at full price or above: 3,000 + 11 and 1,000 + 5.
          inputTokens: 4016,
          // 500 + 100.
          outputTokens: 600,
          // 70 + 9.
          cacheReadTokens: 79,
          // 3,000 x 2 + 500 x 10 + 70 x 0.1 + 11 x 2.5 = 11,034.5, so 11,035; and
          // 1,000 x 0.1 + 100 x 0.5 + 9 x 0.01 + 5 x 0.125 = 150.715, so 151.
          costMicroUsd: 11_186,
        },
        { userId: PERSON, questionId: "budget-improve", hash, answer: GOOD },
      ],
    ]);
  });

  it("answers from a saved answer with no model key and no reservation", async () => {
    keyMissing = true;
    f.store.findAnswer.mockResolvedValue(GOOD);
    expect(await ask()).toEqual({
      status: "answer",
      questionId: "budget-improve",
      blocks: SHOWN,
      saved: true,
      // 7 - 2.
      remaining: 5,
    });
    expect(f.store.reserve).not.toHaveBeenCalled();
    expect(f.store.deleteAnswer).not.toHaveBeenCalled();
  });

  it("holds no place in the allowance when there is no model key", async () => {
    keyMissing = true;
    expect(await ask()).toEqual(fallback("error"));
    expect(f.store.reserve).not.toHaveBeenCalled();
    expect(f.store.finish).not.toHaveBeenCalled();
  });

  it.each<[string, StoredAnswer]>([
    ["cannot be read", "unreadable"],
    ["no longer passes the checks", BROKEN],
  ])("deletes a saved answer that %s and asks again", async (_, found) => {
    f.store.findAnswer.mockResolvedValue(found);
    expect(await ask()).toMatchObject({ status: "answer", saved: false, blocks: SHOWN });
    const hash = f.store.findAnswer.mock.calls[0]?.[2];
    expect(f.store.deleteAnswer.mock.calls).toEqual([[PERSON, "budget-improve", hash]]);
    expect(f.model.answer).toHaveBeenCalledTimes(1);
  });

  it.each<[AskReservation["kind"], object]>([
    [
      "monthly_limit",
      { status: "limit_reached", questionId: "budget-improve", resetsOn: "2027-01-01" },
    ],
    ["daily_cap", fallback("limit")],
    ["spend_cap", fallback("busy")],
  ])("answers a refused reservation (%s) without the model", async (kind, response) => {
    f.store.reserve.mockResolvedValue(
      kind === "reserved" ? { kind, id: "row", used: 0 } : { kind },
    );
    expect(await ask()).toEqual(response);
    expect(f.store.reserve).toHaveBeenCalledTimes(1);
    expect(f.model.answer).not.toHaveBeenCalled();
    expect(f.store.finish).not.toHaveBeenCalled();
  });

  it("gives up as busy after three reservations find an answer it cannot read back", async () => {
    for (let i = 0; i < 3; i += 1) {
      f.store.reserve.mockResolvedValueOnce({ kind: "answered" });
    }
    expect(await ask()).toEqual(fallback("busy"));
    expect(f.store.reserve).toHaveBeenCalledTimes(3);
    // An answer already saved is read at once, with nothing to wait for.
    expect(f.store.inFlight).not.toHaveBeenCalled();
    expect(f.model.answer).not.toHaveBeenCalled();
  });

  it("looks four times a second for a click in flight, up to the wait limit, three times", async () => {
    vi.useFakeTimers({ now: NOW });
    for (let i = 0; i < 3; i += 1) {
      f.store.reserve.mockResolvedValueOnce({ kind: "in_flight" });
    }
    f.store.inFlight.mockResolvedValue(true);
    const asked = ask();
    await vi.advanceTimersByTimeAsync(249);
    expect(f.store.inFlight).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(f.store.inFlight.mock.calls).toEqual([[PERSON, "budget-improve"]]);
    await vi.advanceTimersByTimeAsync(ASK_IN_FLIGHT_WAIT_MS - 250);
    expect(f.store.inFlight).toHaveBeenCalledTimes(ASK_IN_FLIGHT_WAIT_MS / 250);
    expect(f.store.reserve).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2 * ASK_IN_FLIGHT_WAIT_MS);
    expect(await asked).toEqual(fallback("busy"));
    expect(f.store.reserve).toHaveBeenCalledTimes(3);
    expect(f.store.inFlight).toHaveBeenCalledTimes((3 * ASK_IN_FLIGHT_WAIT_MS) / 250);
    expect(f.model.answer).not.toHaveBeenCalled();
  });

  it("logs codes for a repaired answer", async () => {
    const lines = logged();
    f.model.review.mockResolvedValueOnce(reviewCall("veto"));
    expect(await ask()).toMatchObject({ status: "answer", blocks: SHOWN });
    expect(lines()).toEqual(["ask budget-improve repair tried veto_advice shown"]);
  });

  it("logs codes when there was no time to repair, and the answer is not shown", async () => {
    vi.useFakeTimers({ now: NOW });
    const lines = logged();
    f.model.review.mockImplementation(async () => {
      vi.setSystemTime(NOW.getTime() + ASK_IN_FLIGHT_WAIT_MS);
      return reviewCall("veto");
    });
    expect(await ask()).toEqual(fallback("check_failed"));
    expect(f.model.answer).toHaveBeenCalledTimes(1);
    expect(lines()).toEqual([
      "ask budget-improve repair skipped no time check_failed",
      "ask budget-improve check_failed veto_advice",
    ]);
  });
});
