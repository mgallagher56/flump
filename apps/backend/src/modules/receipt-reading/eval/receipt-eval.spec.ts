import { describe, expect, it, vi } from "vite-plus/test";
import { receiptCategories } from "../receipt-read";
import type { ReceiptReadClient } from "../receipt-read.client";
import { TRIAL_RECEIPTS } from "./__fixtures__/receipts";
import type { TrialReceipt } from "./__fixtures__/receipts";
import { receiptTrialMain, TRIAL_EXIT } from "./cli";
import type { TrialDeps } from "./cli";
import { receiptHtml } from "./draw";
import { markReading, summariseModel } from "./report";
import type { TrialRead } from "./report";

const expected: TrialReceipt["expect"] = {
  merchant: "Larkfield Accounting",
  date: "2026-01-31",
  amount: 300,
  categories: ["legal_finance_fees"],
};

describe("the made-up receipts", () => {
  it("are 40, each with its own id and an answer Flump could accept", () => {
    expect(TRIAL_RECEIPTS).toHaveLength(40);
    expect(new Set(TRIAL_RECEIPTS.map((r) => r.id)).size).toBe(40);
    for (const { source, expect: want } of TRIAL_RECEIPTS) {
      const ids = new Set(receiptCategories(source).map(({ id }) => id));
      expect(want.categories.filter((c) => !ids.has(c))).toEqual([]);
      expect(want.date === null || want.date <= "2026-12-22").toBe(true);
    }
  });

  it("print the total unless it is cut off, and escape what is printed", () => {
    const cut = TRIAL_RECEIPTS.find((r) => r.totalCutOff);
    const whole = TRIAL_RECEIPTS.find((r) => r.id === "stationery-clean");
    if (!cut || !whole) {
      throw new Error("Trial receipts are missing");
    }
    expect(receiptHtml(cut)).not.toContain("£59.00");
    expect(receiptHtml(whole)).toContain("£29.74");
    expect(receiptHtml({ ...whole, shop: "A <b> & Co" })).toContain("A &lt;b&gt; &amp; Co");
  });
});

describe("markReading", () => {
  it("marks a match right, ignoring case and a legal suffix in the shop's name", () => {
    expect(
      markReading(expected, {
        merchant: "LARKFIELD ACCOUNTING LTD",
        date: "2026-01-31",
        amount: 300,
        currency: "GBP",
        category: "legal_finance_fees",
      }),
    ).toEqual({ amount: "right", date: "right", merchant: "right", category: "right" });
  });

  it("tells a blank from a wrong value", () => {
    expect(
      markReading(expected, {
        merchant: null,
        date: "2026-03-02",
        amount: 250,
        currency: "GBP",
        category: null,
      }),
    ).toEqual({ amount: "wrong", date: "wrong", merchant: "blank", category: "blank" });
  });

  it("marks a field filled in that should be blank as wrong, and left blank as right", () => {
    const blank = { merchant: null, date: null, amount: null, categories: [] };
    expect(markReading(blank, null).amount).toBe("right");
    expect(
      markReading(blank, {
        merchant: null,
        date: null,
        amount: 59,
        currency: "GBP",
        category: null,
      }),
    ).toMatchObject({ amount: "wrong", category: "right" });
  });
});

const reads = (wrongAmounts: number): Array<TrialRead> =>
  Array.from({ length: 40 }, (_, i) => ({
    id: String(i),
    model: "claude-haiku-5-5",
    outcome: "answered",
    reading: null,
    results: {
      amount: i < wrongAmounts ? "wrong" : "right",
      date: "right",
      merchant: "right",
      category: "right",
    },
    costMicroUsd: 880,
    latencyMs: 2000,
  }));

describe("summariseModel", () => {
  it("passes one wrong amount in 40 and fails two", () => {
    expect(summariseModel("claude-haiku-5-5", reads(1))).toMatchObject({ ok: true });
    expect(summariseModel("claude-haiku-5-5", reads(2))).toMatchObject({ ok: false });
    expect(summariseModel("claude-sonnet-5-5", reads(0))).toMatchObject({ ok: false, reads: 0 });
  });
});

describe("receiptTrialMain", () => {
  const key = ["sk", "test"].join("-");
  /** Reads every receipt perfectly: the file drawn is the receipt's own id. */
  const perfect: ReceiptReadClient = {
    read: (_model, { bytes }) => {
      const want = TRIAL_RECEIPTS.find((r) => r.id === bytes.toString())?.expect;
      return Promise.resolve({
        outcome: "answered",
        answer: {
          is_receipt: true,
          merchant: want?.merchant ?? null,
          date: want?.date ?? null,
          total: want?.amount?.toFixed(2) ?? null,
          currency: "GBP",
          category: want?.categories[0] ?? null,
        },
        costMicroUsd: 880,
      });
    },
  };
  const deps = (over: Partial<Pick<TrialDeps, "env">> = {}) => ({
    env: { ANTHROPIC_API_KEY: key },
    draw: vi.fn<TrialDeps["draw"]>(
      (receipts) =>
        new Map(
          receipts.map(
            (r) => [r.id, { bytes: Buffer.from(r.id), mimeType: "image/jpeg" }] as const,
          ),
        ),
    ),
    client: vi.fn<TrialDeps["client"]>(() => perfect),
    writeReport: vi.fn<TrialDeps["writeReport"]>(() => "report.json"),
    print: vi.fn<TrialDeps["print"]>(),
    printError: vi.fn<TrialDeps["printError"]>(),
    ...over,
  });

  it.each([
    ["in CI", { ANTHROPIC_API_KEY: key, CI: "true" }, ["--confirm-spend"]],
    ["without a key", {}, ["--confirm-spend"]],
    ["without --confirm-spend", { ANTHROPIC_API_KEY: key }, []],
    ["with an unknown flag", { ANTHROPIC_API_KEY: key }, ["--confirm-spend", "--all"]],
  ])("refuses %s, before any call", async (_name, env, argv) => {
    const d = deps({ env });
    expect(await receiptTrialMain(argv, d)).toBe(TRIAL_EXIT.refused);
    expect(d.client).not.toHaveBeenCalled();
  });

  it("draws without a key or a call for --draw-only", async () => {
    const d = deps({ env: {} });
    expect(await receiptTrialMain(["--draw-only"], d)).toBe(TRIAL_EXIT.pass);
    expect(d.draw).toHaveBeenCalledOnce();
    expect(d.client).not.toHaveBeenCalled();
  });

  it("passes a model that reads everything, and writes the report", async () => {
    const d = deps();
    expect(await receiptTrialMain(["--", "--confirm-spend"], d)).toBe(TRIAL_EXIT.pass);
    const report: unknown = JSON.parse(d.writeReport.mock.calls[0]?.[0] ?? "");
    expect(report).toMatchObject({
      summaries: [
        { ok: true, reads: 40 },
        { ok: true, reads: 40 },
      ],
    });
  });

  it("fails the gate when every call fails, and never prints the error's message", async () => {
    const d = deps();
    d.client.mockReturnValue({ read: () => Promise.reject(new Error("quoted request")) });
    expect(await receiptTrialMain(["--confirm-spend"], d)).toBe(TRIAL_EXIT.gateFailed);
    const report: unknown = JSON.parse(d.writeReport.mock.calls[0]?.[0] ?? "");
    // Nothing is right, not even the fields a careful reader leaves blank.
    expect(report).toMatchObject({ summaries: [{ fields: { amount: { right: 0 } } }, {}] });
    const printed = d.print.mock.calls.flat().join("\n");
    expect(printed).toContain("failed: Error");
    expect(printed).not.toContain("quoted request");
  });
});
