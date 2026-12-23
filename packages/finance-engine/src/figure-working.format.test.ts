// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  FigureWorkingMismatchError,
  figureWorkingGapSize,
  figureWorkingMismatch,
  formatFigureWorking,
  spokenWorkingText,
  tokenizeWorkingText,
  withPenceRounding,
  workingLineLabel,
} from "./figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";

const part = (amount: number, label?: string, sign: "+" | "-" = "+"): FigureWorkingPart => ({
  labelKey: label ?? "part",
  label,
  sign,
  amount,
});
const sumOf = (
  parts: Array<FigureWorkingPart>,
  total: number,
  extra: Partial<Extract<FigureWorking, { kind: "sum" }>> = {},
): FigureWorking => ({ kind: "sum", figureLabel: "your total", parts, total, ...extra });

describe("a working's signs, read aloud", () => {
  it.each([
    ["\u2212£80", "minus £80"],
    ["5\u00d73", "5 times 3"],
    ["£5 \u2212 £3 = £2", "£5 minus £3 equals £2"],
    ["£5 + £3", "£5 plus £3"],
    // Two signs side by side still get a space between their words.
    ["=\u22125", "equals minus 5"],
    ["£5 =", "£5 equals"],
    ["", ""],
  ])("says %s as %s", (text, spoken) => {
    expect(spokenWorkingText(text)).toBe(spoken);
  });

  it("splits text at each sign, with no empty pieces at either end", () => {
    expect(tokenizeWorkingText("=£5\u2212")).toEqual([
      { kind: "operator", visual: "=", spoken: "equals" },
      { kind: "text", value: "£5" },
      { kind: "operator", visual: "\u2212", spoken: "minus" },
    ]);
  });
});

describe("whether a sum adds up", () => {
  it("allows a sub-penny miss when any one amount has a part of a penny", () => {
    // 33.335 + 10 = 43.335, half a penny under the total.
    expect(figureWorkingMismatch(sumOf([part(33.335), part(10)], 43.34))).toBeNull();
    // Every amount in whole pence: a penny out is a miss.
    expect(figureWorkingMismatch(sumOf([part(33.33), part(10)], 43.34))).not.toBeNull();
    // Past a penny and a half, a part of a penny is no excuse.
    expect(figureWorkingMismatch(sumOf([part(33.335), part(10)], 43.36))).not.toBeNull();
  });

  it("has nothing to check in a sum with no parts or in a sentence", () => {
    const formula: FigureWorking = {
      kind: "formula",
      figureLabel: "your total",
      sentence: "£50.",
      total: 50,
    };
    for (const working of [sumOf([], 50), formula]) {
      expect(figureWorkingMismatch(working)).toBeNull();
      expect(figureWorkingGapSize(working)).toBeNull();
    }
  });

  it("throws an error reports can tell apart by name", () => {
    let thrown: unknown;
    try {
      formatFigureWorking(sumOf([part(1)], 5));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(FigureWorkingMismatchError);
    expect(thrown).toHaveProperty("name", "FigureWorkingMismatchError");
  });

  it("adds no rounding part to a sum with no parts", () => {
    expect(withPenceRounding([], 0.01, 5)).toEqual({ parts: [], note: null });
  });
});

describe("a sum written out", () => {
  it("trims its notes and drops blank ones", () => {
    const shown = formatFigureWorking(
      sumOf([part(100, "pay")], 100, { notes: ["  Before tax. ", "", "   "] }),
    );
    expect(shown.notes).toEqual(["Before tax."]);
    expect(shown.text).toBe("£100 pay = £100. Before tax.");
    expect(shown.sentence).toBe("£100 pay = £100.");
  });

  it("writes a sum with no parts as its total", () => {
    expect(formatFigureWorking(sumOf([], 0, { resultLabel: "a month" })).sentence).toBe(
      "£0 a month.",
    );
    expect(formatFigureWorking(sumOf([], 0)).sentence).toBe("£0.");
  });

  it("leaves a part with no label without one", () => {
    const shown = formatFigureWorking(sumOf([part(60), part(40)], 100));
    expect(shown.sentence).toBe("£60 + £40 = £100.");
    expect(shown.rows?.map((row) => row.label)).toEqual(["", ""]);
  });

  it.each([
    // Three of 10.004 show as £10.00 each, and their 30.012 as £30.01: a penny short.
    [10.004, 30.012, "+", "plus", "£10.00 + £10.00 + £10.00 + £0.01 rounding = £30.01."],
    // Three of 10.006 show as £10.01 each, and their 30.018 as £30.02: a penny over.
    [10.006, 30.018, "\u2212", "minus", "£10.01 + £10.01 + £10.01 \u2212 £0.01 rounding = £30.02."],
  ])("states the rounding when three of %s make %s", (each, total, visual, spoken, sentence) => {
    const shown = formatFigureWorking(
      sumOf([part(each), part(each), part(each)], total, { showPence: true }),
    );
    expect(shown.sentence).toBe(sentence);
    expect(shown.rows).toHaveLength(4);
    expect(shown.rows?.[3]).toEqual({
      op: { visual, spoken },
      label: "Rounding",
      amount: "£0.01",
    });
  });
});

const formula = (extra: Partial<Extract<FigureWorking, { kind: "formula" }>>): FigureWorking => ({
  kind: "formula",
  figureLabel: "your total",
  sentence: "It is £10.",
  total: 10,
  ...extra,
});

describe("a formula laid out", () => {
  it("gives each line its sign and the word for it, and the first line none", () => {
    const shown = formatFigureWorking(
      formula({
        lines: [
          { op: "+", label: "start", amount: "£1" },
          { op: "+", label: "more", amount: "£2" },
          { op: "-", label: "less", amount: "£3" },
          { op: "\u00d7", label: "months", amount: "4" },
          { op: "\u00f7", label: "people", amount: "5" },
          { label: "a fact", amount: "6" },
        ],
        result: { label: "in total", amount: "£10" },
      }),
    );
    expect(shown.rows?.map((row) => row.op)).toEqual([
      null,
      { visual: "+", spoken: "plus" },
      { visual: "\u2212", spoken: "minus" },
      { visual: "\u00d7", spoken: "times" },
      { visual: "\u00f7", spoken: "divided by" },
      null,
    ]);
    expect(shown.result).toEqual({
      op: { visual: "=", spoken: "equals" },
      label: "In total",
      amount: "£10",
    });
  });

  it.each([
    ["lines but no result", { lines: [{ label: "start", amount: "£1" }] }],
    ["a result but no lines", { result: { label: "in total", amount: "£10" } }],
    ["neither", {}],
  ])("shows the sentence when it has %s", (_name, extra) => {
    expect(formatFigureWorking(formula(extra))).toMatchObject({
      rows: null,
      result: null,
      sentence: "It is £10.",
    });
  });
});

describe("a line's label", () => {
  it.each([
    ["  your savings ", "Your savings"],
    ["eToro account", "eToro account"],
    ["my eToro account", "My eToro account"],
    ["   ", ""],
  ])("writes %j as %j", (label, shown) => {
    expect(workingLineLabel(label)).toBe(shown);
  });
});
