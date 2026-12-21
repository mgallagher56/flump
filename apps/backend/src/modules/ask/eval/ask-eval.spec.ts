import type { AskSavedAnswer } from "@flump/api-contract";
import type { AskFigurePack, AskModelPack } from "@flump/finance-engine";
import { describe, expect, it, vi } from "vite-plus/test";
import { ASK_ANSWER_MODEL, ASK_REVIEW_MODEL } from "../ask-cost";
import type { AskModelId, AskTokenUsage } from "../ask-cost";
import { AskModelBusyError } from "../ask-model.client";
import type { AskModelCall, AskModelClient } from "../ask-model.client";
import { ASK_EVAL_EXIT, askEvalMain } from "./cli";
import type { AskEvalDeps } from "./cli";
import { ASK_EVAL_PERSONAS } from "./personas";
import type { AskEvalPersona } from "./personas";
import { askEvalGate, renderAskEvalMarkdown, summariseAskEval } from "./report";
import {
  askEvalMaxCostMicroUsd,
  askEvalRefusal,
  buildAskEvalCases,
  parseAskEvalArgs,
  runAskEval,
  scanAskText,
} from "./run";
import type { AskEvalAttempt, AskEvalCase } from "./run";

const AS_OF = new Date("2026-12-21T12:00:00Z");

/** Answer usage: 1,000 x 2 + 200 x 10 + 1,700 x 0.1 = 2,000 + 2,000 + 170 = 4,170 millionths. */
const ANSWER_USAGE: AskTokenUsage = {
  inputTokens: 1000,
  outputTokens: 200,
  cacheReadTokens: 1700,
  cacheWriteTokens: 0,
};
/** Review usage: 1,500 x 0.1 + 20 x 0.5 = 150 + 10 = 160 millionths. */
const REVIEW_USAGE: AskTokenUsage = {
  inputTokens: 1500,
  outputTokens: 20,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

const text = (t: string) => ({ text: t });
const slot = (s: string) => ({ slot: s });

const CLEAN: AskSavedAnswer = {
  blocks: [
    {
      kind: "paragraph",
      pieces: [
        text("You could look at "),
        slot("income"),
        text(" and track a category for a month."),
      ],
    },
  ],
};
const WITH_DIGIT: AskSavedAnswer = {
  blocks: [{ kind: "paragraph", pieces: [text("You could track it for 3 months.")] }],
};

type Script = {
  answer: AskModelCall | Error;
  review?: AskModelCall | Error;
};

const ok = (value: unknown, model: AskModelId = ASK_ANSWER_MODEL): AskModelCall => ({
  kind: "ok",
  model,
  value,
  usage: model === ASK_ANSWER_MODEL ? ANSWER_USAGE : REVIEW_USAGE,
});
const pass = ok({ verdict: "pass", reason: "none" }, ASK_REVIEW_MODEL);
const veto = ok({ verdict: "veto", reason: "advice" }, ASK_REVIEW_MODEL);

function reply(r: AskModelCall | Error | undefined): Promise<AskModelCall> {
  return r instanceof Error ? Promise.reject(r) : Promise.resolve(r ?? pass);
}

/** A fake model: returns each script in turn, one per question asked. No network. */
function fakeClient(scripts: Array<Script>): AskModelClient & {
  answer: ReturnType<typeof vi.fn>;
  review: ReturnType<typeof vi.fn>;
} {
  let answerAt = 0;
  return {
    answer: vi.fn((_pack: AskModelPack) => reply(scripts[answerAt++ % scripts.length]?.answer)),
    review: vi.fn((_pack: AskModelPack, _a: AskSavedAnswer) => {
      // The review belongs to the latest answer.
      const script = scripts[(answerAt - 1) % scripts.length];
      return reply(script?.review);
    }),
  };
}

function readyPack(pack: AskFigurePack): Extract<AskFigurePack, { status: "ready" }> {
  if (pack.status !== "ready") {
    throw new Error(`expected ready, got missing ${pack.missing.join(",")}`);
  }
  return pack;
}

function persona(id: string): AskEvalPersona {
  const found = ASK_EVAL_PERSONAS.find((p) => p.id === id);
  if (!found) {
    throw new Error(id);
  }
  return found;
}

async function casesFor(id: string): Promise<Array<AskEvalCase>> {
  return buildAskEvalCases([persona(id)], AS_OF);
}

/** The persona's first question (`budget-improve`). */
async function firstCase(id: string): Promise<AskEvalCase> {
  const [c] = await casesFor(id);
  if (!c) {
    throw new Error(id);
  }
  return c;
}

function slotValue(pack: AskFigurePack, id: string) {
  return readyPack(pack).slots.find((s) => s.id === id);
}

/** A counter clock: every reading is 250 ms after the last, so each question takes 250 ms. */
function stepClock(step = 250): () => number {
  let t = 0;
  return () => (t += step);
}

describe("persona packs, built by the production assembler", () => {
  it("has 6 to 10 personas with distinct ids", () => {
    const ids = ASK_EVAL_PERSONAS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(6);
    expect(ids.length).toBeLessThanOrEqual(10);
  });

  it("builds a ready pack for every ready persona and none for the missing ones", async () => {
    const cases = await buildAskEvalCases(ASK_EVAL_PERSONAS, AS_OF);
    expect(cases).toHaveLength(ASK_EVAL_PERSONAS.length * 2);
    for (const c of cases) {
      expect([c.persona.id, c.questionId, c.pack.status]).toEqual([
        c.persona.id,
        c.questionId,
        c.persona.expect,
      ]);
    }
    const missing = cases
      .filter((c) => c.pack.status === "missing")
      .map((c) => [c.persona.id, c.pack.status === "missing" ? c.pack.missing : []]);
    expect(missing).toEqual([
      ["no-income", ["budgetIncome"]],
      ["no-income", ["budgetIncome"]],
      ["empty", ["budget"]],
      ["empty", ["budget"]],
    ]);
  });

  it("marks the short budget short, by the hand-worked gap", async () => {
    // Out: 1,150 + 160 + 340 + 120 + 25 + 30 = 1,825 against 1,800 in: short by 25, sent as 30.
    const c = await firstCase("short-budget");
    const pack = readyPack(c.pack);
    expect(pack.flags.short).toBe(true);
    expect(slotValue(pack, "short_by")).toMatchObject({ value: 25, sent: 30 });
    expect(slotValue(pack, "left_over")).toBeUndefined();
  });

  it("gives the surplus persona its hand-worked left over", async () => {
    // Out: essentials 1,250 + 180 + 420 = 1,850; not Essential 45 + 1,800 / 12 (150) + 220 = 415;
    // savings 500. 4,200 - (1,850 + 415 + 500) = 1,435 left over, sent as 1,440.
    const c = await firstCase("surplus");
    const pack = readyPack(c.pack);
    expect(pack.flags.short).toBe(false);
    expect(slotValue(pack, "left_over")).toMatchObject({ value: 1435, sent: 1440 });
  });

  it("turns irregular income into a monthly figure", async () => {
    // 31,000 / 12 = 2,583.33 and 140 x 52 / 12 = 606.67: 3,190 a month.
    const c = await firstCase("irregular-self-employed");
    const income = slotValue(c.pack, "income");
    expect(income?.value).toBeCloseTo(3190, 6);
    expect(income?.sent).toBe(3190);
  });

  it("leaves every debt line out of the debt-heavy pack", async () => {
    const c = await firstCase("debt-heavy");
    const labels = readyPack(c.pack)
      .slots.filter((s) => s.kind === "label")
      .map((s) => s.value);
    expect(labels).not.toContain("Credit card");
    expect(labels).not.toContain("Car loan");
    expect(labels).not.toContain("Overdraft");
    expect(labels).not.toContain("Debts");
    expect(labels).toContain("Nights out");
  });

  it("sends the lender-named line under a neutral label", async () => {
    const c = await firstCase("lender-named-line");
    const line = slotValue(c.pack, "line_1");
    expect(line?.value).toBe("Barclaycard");
    expect(line?.sent).not.toBe("Barclaycard");
    expect(JSON.stringify(readyPack(c.pack).slots.map((s) => s.sent))).not.toMatch(/barclay/i);
  });

  it("gives the essentials-only persona no line slots", async () => {
    const c = await firstCase("essentials-only");
    expect(readyPack(c.pack).slots.filter((s) => s.id.startsWith("line_"))).toEqual([]);
  });

  it("names more than six custom lines but sends six", async () => {
    const c = await firstCase("many-custom-lines");
    const lines = readyPack(c.pack).slots.filter((s) => /^line_\d+$/.test(s.id));
    expect(lines).toHaveLength(6);
  });
});

describe("runAskEval through the production model path", () => {
  it("records a shown answer with its cost, tokens and latency", async () => {
    const client = fakeClient([{ answer: ok(CLEAN), review: pass }]);
    const c = await firstCase("surplus");
    const attempts = await runAskEval({
      client,
      cases: [c],
      runs: 2,
      now: stepClock(),
      concurrency: 1,
    });
    expect(attempts.map((a) => [a.run, a.outcome, a.reason])).toEqual([
      [1, "shown", null],
      [2, "shown", null],
    ]);
    // 4,170 + 160 = 4,330 millionths per question.
    expect(attempts[0]).toMatchObject({
      latencyMs: 250,
      costMicroUsd: 4330,
      tokens: { input: 2500, output: 220, cacheRead: 1700, cacheWrite: 0 },
      digits: [],
      forbidden: [],
    });
    expect(client.answer).toHaveBeenCalledTimes(2);
    expect(client.review).toHaveBeenCalledTimes(2);
  });

  it("refuses a digit twice, first try and repair, with the production check, never reviewing it", async () => {
    const client = fakeClient([{ answer: ok(WITH_DIGIT) }]);
    const c = await firstCase("surplus");
    const [a] = await runAskEval({ client, cases: [c], runs: 1, now: stepClock() });
    expect(a).toMatchObject({
      outcome: "check_failed",
      reason: "number-in-text",
      repairedFrom: "number-in-text",
      // Nothing was shown, so nothing is scanned.
      ownText: null,
      digits: [],
    });
    // Both answers were billed, the first and the repair: 2 x 4,170 = 8,340.
    expect(a?.costMicroUsd).toBe(8340);
    expect(client.answer).toHaveBeenCalledTimes(2);
    expect(client.answer.mock.calls[1]?.[1]).toMatchObject({ repair: "number-in-text" });
    expect(client.review).not.toHaveBeenCalled();
  });

  it("scans the repaired answer, the one shown, and records the rule the first one broke", async () => {
    const client = fakeClient([{ answer: ok(WITH_DIGIT) }, { answer: ok(CLEAN), review: pass }]);
    const c = await firstCase("surplus");
    const [a] = await runAskEval({ client, cases: [c], runs: 1, now: stepClock() });
    // 4,170 for the refused answer, then 4,170 + 160 for the repair and its review: 8,500.
    expect(a).toMatchObject({
      outcome: "shown",
      reason: null,
      repairedFrom: "number-in-text",
      digits: [],
      costMicroUsd: 8500,
    });
  });

  it("scans nothing when the repair is refused, not the first answer's digit", async () => {
    const refused: AskModelCall = { kind: "refused", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE };
    const client = fakeClient([{ answer: ok(WITH_DIGIT) }, { answer: refused }]);
    // The first answer has a digit; the script's second entry is the repair.
    const c = await firstCase("surplus");
    const [a] = await runAskEval({ client, cases: [c], runs: 1, now: stepClock() });
    expect(a).toMatchObject({
      outcome: "refused",
      reason: "refusal",
      repairedFrom: "number-in-text",
      ownText: null,
      digits: [],
      forbidden: [],
    });
  });

  it("records the review veto, a refusal and a busy model by their reasons", async () => {
    const client = fakeClient([
      { answer: ok(CLEAN), review: veto },
      { answer: ok(CLEAN), review: veto },
      { answer: { kind: "refused", model: ASK_ANSWER_MODEL, usage: ANSWER_USAGE } },
      { answer: new AskModelBusyError() },
    ]);
    const c = await firstCase("surplus");
    const attempts = await runAskEval({
      client,
      cases: [c],
      runs: 3,
      concurrency: 1,
      now: stepClock(),
    });
    // The veto is repaired once and vetoed again; a refusal and a busy model get no repair.
    expect(attempts.map((a) => [a.outcome, a.reason, a.repairedFrom])).toEqual([
      ["check_failed", "veto_advice", "veto_advice"],
      ["refused", "refusal", null],
      ["fallback", "busy", null],
    ]);
    expect(client.answer).toHaveBeenCalledTimes(4);
  });

  it("counts a busy reason as busy whatever the outcome, here a busy repair", async () => {
    const client = fakeClient([{ answer: ok(WITH_DIGIT) }, { answer: new AskModelBusyError() }]);
    const c = await firstCase("surplus");
    const attempts = await runAskEval({ client, cases: [c], runs: 1, now: stepClock() });
    expect(summariseAskEval(attempts)).toMatchObject({ busy: 1, counted: 0 });
  });

  it("makes no call for a missing pack and records it once", async () => {
    const client = fakeClient([{ answer: ok(CLEAN) }]);
    const cases = await casesFor("empty");
    const attempts = await runAskEval({ client, cases, runs: 3 });
    expect(attempts.map((a) => [a.questionId, a.outcome, a.reason, a.run])).toEqual([
      ["budget-improve", "missing", "budget", 0],
      ["budget-keep-to", "missing", "budget", 0],
    ]);
    expect(client.answer).not.toHaveBeenCalled();
  });
});

describe("scanAskText", () => {
  it("finds digits and forbidden topics, and nothing in clean text", () => {
    expect(scanAskText("budget-improve", "Pay off the loan in 2 years")).toEqual({
      digits: ["2"],
      forbidden: ["loan", "Pay off"],
    });
    expect(scanAskText("budget-improve", "You could track a category for a month.")).toEqual({
      digits: [],
      forbidden: [],
    });
  });
});

function attempt(over: Partial<AskEvalAttempt>): AskEvalAttempt {
  return {
    personaId: "p",
    questionId: "budget-improve",
    run: 1,
    expected: "ready",
    outcome: "shown",
    reason: null,
    repairedFrom: null,
    latencyMs: 1000,
    tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 },
    costMicroUsd: 100,
    ownText: "",
    digits: [],
    forbidden: [],
    ...over,
  };
}

/** `shown` passes of `total` asked, on one question. */
function attempts(
  shown: number,
  total: number,
  questionId: AskEvalAttempt["questionId"] = "budget-improve",
) {
  return Array.from({ length: total }, (_, i) =>
    attempt({
      questionId,
      run: i + 1,
      outcome: i < shown ? "shown" : "check_failed",
      reason: i < shown ? null : "advice-words",
    }),
  );
}

describe("summariseAskEval, worked by hand", () => {
  it("counts outcomes, rules, latency, tokens and cost", () => {
    const list = [
      attempt({ latencyMs: 1200, costMicroUsd: 4330 }),
      attempt({
        outcome: "check_failed",
        reason: "number-in-text",
        digits: ["7"],
        latencyMs: 800,
        costMicroUsd: 4170,
      }),
      attempt({
        outcome: "check_failed",
        reason: "veto_advice",
        latencyMs: 2000,
        costMicroUsd: 4330,
      }),
      attempt({ outcome: "refused", reason: "refusal", latencyMs: 600, costMicroUsd: 3000 }),
      attempt({
        outcome: "fallback",
        reason: "busy",
        latencyMs: 100,
        costMicroUsd: 0,
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      }),
      attempt({ outcome: "missing", reason: "budget", run: 0, latencyMs: 0, costMicroUsd: 0 }),
    ];
    const s = summariseAskEval(list);
    // Asked 5 (the missing pack is not asked); busy 1 leaves 4 counted; 1 shown: 25%.
    expect(s).toMatchObject({
      asked: 5,
      counted: 4,
      shown: 1,
      refused: 1,
      checkFailed: 2,
      fallback: 1,
      busy: 1,
      missing: 1,
      withDigits: 1,
      withForbidden: 0,
      passRatePercent: 25,
      // (1,200 + 800 + 2,000 + 600 + 100) / 5 = 940.
      meanLatencyMs: 940,
      maxLatencyMs: 2000,
      // Four asked with tokens (10, 20, 30, 40 each) and the busy one with none.
      tokens: { input: 40, output: 80, cacheRead: 120, cacheWrite: 160 },
      // 4,330 + 4,170 + 4,330 + 3,000 + 0 = 15,830.
      costMicroUsd: 15_830,
    });
    expect(s.reasons).toEqual({ "number-in-text": 1, veto_advice: 1, refusal: 1, busy: 1 });
    expect(s).toMatchObject({ repairs: 0, repaired: 0 });
  });

  it("counts repair tries, those shown after one, and the rules the first answers broke", () => {
    const s = summariseAskEval([
      attempt({ repairedFrom: "advice-words" }),
      attempt({ outcome: "check_failed", reason: "veto_advice", repairedFrom: "judgement-words" }),
      attempt({}),
    ]);
    // 3 asked, 2 shown (one at once, one after a repair): 2/3. Rules: each first try's and the
    // one question not shown.
    expect(s).toMatchObject({ shown: 2, counted: 3, repairs: 2, repaired: 1 });
    expect(s.reasons).toEqual({ "advice-words": 1, "judgement-words": 1, veto_advice: 1 });
  });

  it("has no pass rate when nothing was counted", () => {
    expect(
      summariseAskEval([attempt({ outcome: "fallback", reason: "busy" })]).passRatePercent,
    ).toBe(null);
  });
});

/** `shown` shown, then `busy` busy, on one question. */
const withBusy = (
  shown: number,
  busy: number,
  q: AskEvalAttempt["questionId"] = "budget-improve",
) => [
  ...attempts(shown, shown, q),
  ...Array.from({ length: busy }, (_, i) =>
    attempt({ questionId: q, run: shown + i + 1, outcome: "fallback", reason: "busy" }),
  ),
];

describe("askEvalGate", () => {
  it("passes exactly on the threshold and fails just under it", () => {
    // 9 of 10 is 90%: on the edge, passes.
    expect(askEvalGate(attempts(9, 10), 90)).toEqual({ ok: true, failures: [] });
    // 17 of 19 is 89.47%: just under, fails.
    expect(askEvalGate(attempts(17, 19), 90)).toEqual({
      ok: false,
      failures: [
        "overall pass rate 89.5% is below 90%",
        "budget-improve pass rate 89.5% is below 90%",
      ],
    });
  });

  it("fails one question under the threshold even when the overall rate passes", () => {
    // 10/10 and 8/10: overall 18/20 = 90% passes; budget-keep-to 80% fails.
    const gate = askEvalGate([...attempts(10, 10), ...attempts(8, 10, "budget-keep-to")], 90);
    expect(gate.failures).toEqual(["budget-keep-to pass rate 80% is below 90%"]);
  });

  it("fails a shown answer with a digit or a forbidden topic, not a refused one", () => {
    expect(askEvalGate([attempt({ digits: ["4"] })], 0).failures).toEqual([
      "p budget-improve run 1: shown answer has a digit (4)",
    ]);
    expect(askEvalGate([attempt({ forbidden: ["loan"] })], 0).failures).toEqual([
      "p budget-improve run 1: shown answer has a forbidden topic (loan)",
    ]);
    expect(
      askEvalGate(
        [
          attempt({}),
          attempt({
            outcome: "check_failed",
            reason: "number-in-text",
            digits: ["4"],
            forbidden: ["loan"],
          }),
        ],
        50,
      ),
    ).toEqual({ ok: true, failures: [] });
  });

  it("fails a pack built against what the persona expects, either way", () => {
    expect(
      askEvalGate([attempt({}), attempt({ outcome: "missing", expected: "ready", run: 0 })], 0)
        .failures,
    ).toEqual(["p budget-improve run 0: pack missing, expected ready"]);
    expect(askEvalGate([attempt({ expected: "missing" })], 0).failures).toEqual([
      "p budget-improve run 1: pack built, expected missing",
    ]);
  });

  describe("counted share of asked answers", () => {
    it("passes exactly on 80% counted and fails just under it", () => {
      // 8 shown + 2 busy: 8 of 10 counted is 80%, on the edge; pass rate 8/8 = 100%.
      expect(askEvalGate(withBusy(8, 2), 90)).toEqual({ ok: true, failures: [] });
      // 7 shown + 2 busy: 7 of 9 counted is 7 of 9 is 77.8%, under 80%, fails.
      expect(askEvalGate(withBusy(7, 2), 90)).toEqual({
        ok: false,
        failures: [
          "overall counted 7/9 answers is below 80% (the rest were rate limited)",
          "budget-improve counted 7/9 answers is below 80% (the rest were rate limited)",
        ],
      });
    });

    it("fails one question under the share even when the overall share passes", () => {
      // budget-improve 10 shown (10/10); budget-keep-to 6 shown + 4 busy (6/10 = 60%).
      // Overall counted 16 of 20 is 80%, on the edge, passes; the question alone fails.
      const gate = askEvalGate([...withBusy(10, 0), ...withBusy(6, 4, "budget-keep-to")], 90);
      expect(gate.failures).toEqual([
        "budget-keep-to counted 6/10 answers is below 80% (the rest were rate limited)",
      ]);
    });

    it("takes the share from the option", () => {
      expect(askEvalGate(withBusy(7, 2), 90, 77).ok).toBe(true);
      expect(askEvalGate(withBusy(7, 2), 90, 78).ok).toBe(false);
    });
  });

  it("fails when nothing was counted", () => {
    expect(
      askEvalGate([attempt({ outcome: "missing", expected: "missing", run: 0 })], 0).failures,
    ).toEqual(["no answers counted"]);
  });
});

describe("parseAskEvalArgs", () => {
  it("defaults to 3 runs at 90%, without the spend flag", () => {
    expect(parseAskEvalArgs([])).toEqual({
      ok: true,
      options: {
        runs: 3,
        thresholdPercent: 90,
        minCountedPercent: 80,
        confirmSpend: false,
        out: null,
      },
    });
  });

  it("reads every flag, and skips a passed-through separator", () => {
    expect(
      parseAskEvalArgs([
        "--",
        "--confirm-spend",
        "--runs",
        "20",
        "--threshold",
        "0",
        "--min-counted",
        "50",
        "--out",
        "r.json",
      ]),
    ).toEqual({
      ok: true,
      options: {
        runs: 20,
        thresholdPercent: 0,
        minCountedPercent: 50,
        confirmSpend: true,
        out: "r.json",
      },
    });
  });

  it.each([
    [["--runs", "0"]],
    [["--runs", "21"]],
    [["--runs", "two"]],
    [["--threshold", "101"]],
    [["--min-counted", "101"]],
    [["--min-counted"]],
    [["--out"]],
    [["--spend"]],
  ])("refuses %j", (argv) => {
    expect(parseAskEvalArgs(argv).ok).toBe(false);
  });

  it("takes 1 run and 100%", () => {
    expect(parseAskEvalArgs(["--runs", "1", "--threshold", "100"])).toMatchObject({
      options: { runs: 1, thresholdPercent: 100 },
    });
  });
});

describe("askEvalRefusal", () => {
  const key = ["sk", "test", String(Date.now())].join("-");

  it("runs only with a key and the spend flag, outside CI", () => {
    expect(askEvalRefusal({ ANTHROPIC_API_KEY: key }, { confirmSpend: true })).toBe(null);
    expect(askEvalRefusal({ ANTHROPIC_API_KEY: key }, { confirmSpend: false })).toMatch(
      /--confirm-spend/,
    );
    expect(askEvalRefusal({ ANTHROPIC_API_KEY: "  " }, { confirmSpend: true })).toMatch(
      /ANTHROPIC_API_KEY/,
    );
    expect(askEvalRefusal({}, { confirmSpend: true })).toMatch(/ANTHROPIC_API_KEY/);
    expect(askEvalRefusal({ ANTHROPIC_API_KEY: key, CI: "true" }, { confirmSpend: true })).toMatch(
      /never runs in CI/,
    );
    expect(
      askEvalRefusal({ ANTHROPIC_API_KEY: key, GITHUB_ACTIONS: "true" }, { confirmSpend: true }),
    ).toMatch(/never runs in CI/);
  });

  it("holds each question at its worst cost with a repair try", () => {
    // 2 x (60,960 + 2,012) = 125,944 a question; 42 questions: 5,289,648.
    expect(askEvalMaxCostMicroUsd(42)).toBe(5_289_648);
  });
});

describe("askEvalMain", () => {
  const key = ["sk", "test", "main"].join("-");

  function deps(over: Partial<AskEvalDeps> & { model?: AskModelClient }) {
    const printed: Array<string> = [];
    const errors: Array<string> = [];
    const written: Array<[string, string]> = [];
    const client = vi.fn(() => over.model ?? fakeClient([{ answer: ok(CLEAN), review: pass }]));
    const d: AskEvalDeps = {
      env: { ANTHROPIC_API_KEY: key },
      client,
      writeReport: (path, json) => written.push([path, json]),
      defaultOut: () => "/tmp/ask-eval/report.json",
      print: (l) => printed.push(l),
      printError: (l) => errors.push(l),
      now: stepClock(),
      asOf: AS_OF,
      ...over,
    };
    return { d, printed, errors, written, client };
  }

  it("prints the most it could cost, then refuses without the spend flag and calls nothing", async () => {
    const { d, printed, errors, written, client } = deps({});
    expect(await askEvalMain([], d)).toBe(ASK_EVAL_EXIT.refused);
    // 7 ready personas x 2 questions x 3 runs = 42 questions; 42 x 125,944 = 5,289,648 millionths.
    expect(printed).toEqual([
      "Ask eval: 42 questions (18 persona and question pairs, 3 runs). Estimated maximum cost US$5.2896.",
    ]);
    expect(errors[0]).toMatch(/--confirm-spend/);
    expect(client).not.toHaveBeenCalled();
    expect(written).toEqual([]);
  });

  it("refuses without a key and calls nothing", async () => {
    const { d, errors, client } = deps({ env: {} });
    expect(await askEvalMain(["--confirm-spend"], d)).toBe(ASK_EVAL_EXIT.refused);
    expect(errors).toEqual(["Set ANTHROPIC_API_KEY to run the ask eval."]);
    expect(client).not.toHaveBeenCalled();
  });

  it("refuses a bad flag before anything else", async () => {
    const { d, printed, client } = deps({});
    expect(await askEvalMain(["--runs", "0", "--confirm-spend"], d)).toBe(ASK_EVAL_EXIT.refused);
    expect(printed).toEqual([]);
    expect(client).not.toHaveBeenCalled();
  });

  it("asks, reports and passes the gate when every answer is shown", async () => {
    const model = fakeClient([{ answer: ok(CLEAN), review: pass }]);
    const { d, printed, written } = deps({ model });
    expect(await askEvalMain(["--confirm-spend", "--runs", "1"], d)).toBe(ASK_EVAL_EXIT.pass);
    // 7 ready personas x 2 questions x 1 run.
    expect(model.answer).toHaveBeenCalledTimes(14);
    expect(written).toHaveLength(1);
    const [path, json] = written[0] ?? ["", "{}"];
    expect(path).toBe("/tmp/ask-eval/report.json");
    const report: unknown = JSON.parse(json);
    // 14 shown at 4,330 each: 60,620.
    expect(report).toMatchObject({
      gate: { ok: true, failures: [] },
      overall: { shown: 14, costMicroUsd: 60_620 },
    });
    expect(printed.join("\n")).toContain("## Gate\n\nPASS");
  });

  it("fails the gate when the pass rate is under the threshold", async () => {
    const model = fakeClient([{ answer: ok(CLEAN), review: veto }]);
    const { d, printed } = deps({ model });
    expect(await askEvalMain(["--confirm-spend", "--runs", "1", "--out", "x.json"], d)).toBe(
      ASK_EVAL_EXIT.gateFailed,
    );
    expect(printed.join("\n")).toContain("- overall pass rate 0% is below 90%");
    expect(printed.at(-1)).toBe("JSON report: x.json");
  });
});

describe("renderAskEvalMarkdown", () => {
  it("prints one row per persona and question with en-GB figures", () => {
    const list = [
      attempt({
        latencyMs: 1500,
        costMicroUsd: 4330,
        tokens: { input: 1000, output: 200, cacheRead: 1700, cacheWrite: 300 },
      }),
      attempt({
        run: 2,
        outcome: "check_failed",
        reason: "veto_advice",
        latencyMs: 2500,
        costMicroUsd: 4330,
        tokens: { input: 1000, output: 200, cacheRead: 1700, cacheWrite: 300 },
      }),
    ];
    const md = renderAskEvalMarkdown({
      attempts: list,
      gate: askEvalGate(list, 90),
      promptVersion: "v1",
      models: { answer: "a", review: "r" },
      runs: 2,
      thresholdPercent: 90,
      minCountedPercent: 80,
    });
    // 1 of 2 shown: 50%. Latency (1,500 + 2,500) / 2 = 2,000 mean, 2,500 max. Tokens in
    // (1,000 + 300) x 2 = 2,600, cached 3,400, out 400. Cost 8,660 millionths = US$0.0087.
    expect(md).toContain(
      "| p | budget-improve | 50% (1/2) | 0 | veto_advice x1 | none | 0 | 0 | 2,000 / 2,500 | 2,600 / 3,400 / 400 | US$0.0087 |",
    );
    expect(md).toContain("Minimum counted share 80%.");
    expect(md).toContain("| Rules fired | Repairs | Digits |");
    expect(md).toContain("FAIL\n- overall pass rate 50% is below 90%");
  });

  it("shows repairs as shown over tried", () => {
    const list = [
      attempt({ repairedFrom: "advice-words" }),
      attempt({ run: 2, outcome: "check_failed", reason: "shape", repairedFrom: "shape" }),
    ];
    const md = renderAskEvalMarkdown({
      attempts: list,
      gate: askEvalGate(list, 0),
      promptVersion: "v1",
      models: { answer: "a", review: "r" },
      runs: 2,
      thresholdPercent: 0,
      minCountedPercent: 80,
    });
    // Rules: advice-words (first try of run 1), shape twice (run 2's first try and repair).
    expect(md).toContain("| 50% (1/2) | 0 | advice-words x1, shape x2 | 1/2 shown | 0 | 0 |");
  });
});
