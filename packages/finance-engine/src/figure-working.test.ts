// @vitest-environment node

import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import {
  FIGURE_WORKING_TITLE,
  figureWorkingButtonLabel,
  figureWorkingGapSize,
  figureWorkingMismatch,
  formatFigureWorking,
  formatWorkingPounds,
  sumWorkingParts,
  withPenceRounding,
} from "./figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";

/** A sum of one £100 part, with the total given. */
const sum = (total: number): FigureWorking => ({
  kind: "sum",
  figureLabel: "x",
  parts: [{ labelKey: "a", sign: "+", amount: 100 }],
  total,
});

const part = (labelKey: string, amount: number): FigureWorkingPart => ({
  labelKey,
  label: labelKey,
  sign: "+",
  amount,
});

/** "£1,234.56" or "−£5" as a number. */
const parsePounds = (token: string): number => {
  const negative = token.startsWith("\u2212") || token.startsWith("-");
  const clean = token.replace(/^[+\u2212-]?£/, "").replaceAll(",", "");
  return (negative ? -1 : 1) * Number(clean);
};

describe("figureWorkingGapSize names how far a working misses, never by how much", () => {
  it("is null when the working adds up, and for a formula", () => {
    expect(figureWorkingGapSize(sum(100))).toBeNull();
    expect(figureWorkingGapSize({ kind: "formula", figureLabel: "x", sentence: "s" })).toBeNull();
  });

  it("is pence under £1, pounds under £100, and large from £100", () => {
    expect(figureWorkingGapSize(sum(100.03))).toBe("pence");
    expect(figureWorkingGapSize(sum(99.01))).toBe("pence");
    expect(figureWorkingGapSize(sum(101))).toBe("pounds");
    expect(figureWorkingGapSize(sum(50))).toBe("pounds");
    expect(figureWorkingGapSize(sum(199.99))).toBe("pounds");
    expect(figureWorkingGapSize(sum(200))).toBe("large");
    expect(figureWorkingGapSize(sum(-100))).toBe("large");
  });
});

describe("withPenceRounding caps the rounding part at what rounding can produce", () => {
  it("adds a rounding part at the cap: 3 parts and a total are 4 roundings, at most 2p", () => {
    // Each of 3 parts and the total is rounded to the penny once, each off by under half a penny,
    // so they can miss by at most 4 x 0.5p = 2p.
    const sum = withPenceRounding([part("a", 1), part("b", 1), part("c", 1)], 3.02);
    expect(sum.parts.at(-1)).toEqual({
      labelKey: "rounding",
      label: "rounding",
      sign: "+",
      amount: 0.02,
    });
    expect(sum.note).toBe(
      "Each amount is rounded to the penny, so £0.02 of rounding makes the parts add up.",
    );
  });

  it("adds no rounding part 1p over the cap, so the mismatch guard fires", () => {
    const sum = withPenceRounding([part("a", 1), part("b", 1), part("c", 1)], 3.03);
    expect(sum.parts.map((p) => p.labelKey)).toEqual(["a", "b", "c"]);
    expect(sum.note).toBeNull();
    const working: FigureWorking = {
      kind: "sum",
      figureLabel: "x",
      parts: sum.parts,
      total: 3.03,
    };
    expect(figureWorkingMismatch(working)).not.toBeNull();
  });

  it("takes a larger rounding count when a part is itself a sum of rounded amounts", () => {
    // Two parts, but one is three amounts each rounded on their own: 1 + 3 + 1 total = 5
    // roundings, at most 2.5p, so 2p whole.
    expect(withPenceRounding([part("a", 1), part("b", 1)], 2.02, 5).note).not.toBeNull();
    expect(withPenceRounding([part("a", 1), part("b", 1)], 2.02).note).toBeNull();
  });
});

describe("figure-working core model and sentence formatter", () => {
  it("exposes the standard title and accessible button label", () => {
    expect(FIGURE_WORKING_TITLE).toBe("How this is worked out");
    expect(figureWorkingButtonLabel("net worth")).toBe("How net worth is worked out");
    expect(figureWorkingButtonLabel("left over each month")).toBe(
      "How left over each month is worked out",
    );
  });

  it("formats the six approved prototype sum sentences", () => {
    // Net worth: 952,650 - 310,950 = 641,700
    const netWorth: FigureWorking = {
      kind: "sum",
      figureLabel: "net worth",
      parts: [
        { labelKey: "own", label: "what you own", sign: "+", amount: 952_650 },
        { labelKey: "owe", label: "what you owe", sign: "-", amount: 310_950 },
      ],
      total: 641_700,
      notes: ["Accounts you have chosen not to count, such as a student loan, are left out."],
    };
    const netWorthFmt = formatFigureWorking(netWorth);
    expect(netWorthFmt.title).toBe("How this is worked out");
    expect(netWorthFmt.buttonLabel).toBe("How net worth is worked out");
    expect(netWorthFmt.showPence).toBe(false);
    expect(netWorthFmt.text).toBe(
      "£952,650 what you own \u2212 £310,950 what you owe = £641,700. Accounts you have chosen not to count, such as a student loan, are left out.",
    );
    expect(netWorthFmt.spoken).toBe(
      "£952,650 what you own minus £310,950 what you owe equals £641,700. Accounts you have chosen not to count, such as a student loan, are left out.",
    );

    // Budget left over: 6,560 - 6,140 = 420
    const leftOver: FigureWorking = {
      kind: "sum",
      figureLabel: "left over each month",
      parts: [
        { labelKey: "moneyIn", label: "money in", sign: "+", amount: 6560 },
        { labelKey: "goingOut", label: "going out", sign: "-", amount: 6140 },
      ],
      total: 420,
      resultLabel: "left over each month",
      notes: [
        "Money in is your income after tax. Going out is the bills, spending and savings in your budget.",
      ],
    };
    expect(formatFigureWorking(leftOver).text).toBe(
      "£6,560 money in \u2212 £6,140 going out = £420 left over each month. Money in is your income after tax. Going out is the bills, spending and savings in your budget.",
    );

    // Take-home pay: 6,167 - 1,529 - 746 = 3,892
    const takeHome: FigureWorking = {
      kind: "sum",
      figureLabel: "take-home pay",
      parts: [
        { labelKey: "gross", label: "pay before tax", sign: "+", amount: 6167 },
        { labelKey: "taxAndNi", label: "tax and National Insurance", sign: "-", amount: 1529 },
        { labelKey: "pensionAndLoan", label: "pension and student loan", sign: "-", amount: 746 },
      ],
      total: 3892,
      resultLabel: "take-home pay a month",
    };
    expect(formatFigureWorking(takeHome).text).toBe(
      "£6,167 pay before tax \u2212 £1,529 tax and National Insurance \u2212 £746 pension and student loan = £3,892 take-home pay a month.",
    );

    // Total you owe: 2,650 + 14,300 = 16,950
    const owe: FigureWorking = {
      kind: "sum",
      figureLabel: "total you owe",
      parts: [
        { labelKey: "a", label: "Rewards credit card", sign: "+", amount: 2650 },
        { labelKey: "b", label: "Car finance", sign: "+", amount: 14_300 },
      ],
      total: 16_950,
      resultLabel: "you owe in total",
    };
    expect(formatFigureWorking(owe).text).toBe(
      "£2,650 Rewards credit card + £14,300 Car finance = £16,950 you owe in total.",
    );

    // Total savings: 12,400 + 20,000 + 86,500 + 31,200 = 150,100
    const savings: FigureWorking = {
      kind: "sum",
      figureLabel: "total savings",
      parts: [
        { labelKey: "a", label: "Easy access savings", sign: "+", amount: 12_400 },
        { labelKey: "b", label: "Cash ISA", sign: "+", amount: 20_000 },
        { labelKey: "c", label: "Stocks and shares ISA", sign: "+", amount: 86_500 },
        { labelKey: "d", label: "General investment account", sign: "+", amount: 31_200 },
      ],
      total: 150_100,
      resultLabel: "in savings in total",
    };
    expect(formatFigureWorking(savings).text).toBe(
      "£12,400 Easy access savings + £20,000 Cash ISA + £86,500 Stocks and shares ISA + £31,200 General investment account = £150,100 in savings in total.",
    );

    // Total in your pots: 241,000 + 58,700 = 299,700
    const pension: FigureWorking = {
      kind: "sum",
      figureLabel: "total in your pots",
      parts: [
        { labelKey: "a", label: "Workplace pension", sign: "+", amount: 241_000 },
        { labelKey: "b", label: "Personal pension", sign: "+", amount: 58_700 },
      ],
      total: 299_700,
      resultLabel: "in pensions in total",
    };
    expect(formatFigureWorking(pension).text).toBe(
      "£241,000 Workplace pension + £58,700 Personal pension = £299,700 in pensions in total.",
    );
  });

  it("shows pence when pound rounding would make parts miss the total", () => {
    // 100.40 + 100.40 = 200.80 -> rounded to whole pounds: 100 + 100 = 200 != 201
    const working: FigureWorking = {
      kind: "sum",
      figureLabel: "paying each month",
      parts: [
        { labelKey: "a", label: "Card A", sign: "+", amount: 100.4 },
        { labelKey: "b", label: "Card B", sign: "+", amount: 100.4 },
      ],
      total: 200.8,
      resultLabel: "a month",
    };
    const formatted = formatFigureWorking(working);
    expect(formatted.showPence).toBe(true);
    expect(formatted.text).toBe("£100.40 Card A + £100.40 Card B = £200.80 a month.");
  });

  it("uses real Unicode minus, never ASCII hyphen before pounds, and never double minus", () => {
    const working: FigureWorking = {
      kind: "sum",
      figureLabel: "net worth",
      parts: [
        { labelKey: "own", label: "what you own", sign: "+", amount: 5000 },
        { labelKey: "owe", label: "what you owe", sign: "-", amount: 12_500 },
      ],
      total: -7500,
    };
    const formatted = formatFigureWorking(working);
    expect(formatted.text).toBe("£5,000 what you own \u2212 £12,500 what you owe = \u2212£7,500.");
    expect(formatted.spoken).toBe(
      "£5,000 what you own minus £12,500 what you owe equals minus £7,500.",
    );
    expect(formatted.text).not.toContain("-£");
    expect(formatted.text).not.toContain("\u2014");
    expect(formatted.text).not.toContain("\u2013");

    // Negative first part and subtracting a negative second part:
    // -6000 - (-8000) = +2000
    const negativeParts: FigureWorking = {
      kind: "sum",
      figureLabel: "net worth change",
      parts: [
        { labelKey: "latest", label: "in Oct 2026", sign: "+", amount: -6000 },
        { labelKey: "prev", label: "in Sep 2026", sign: "-", amount: -8000 },
      ],
      total: 2000,
      signDisplay: "always",
    };
    const negFmt = formatFigureWorking(negativeParts);
    // Taking away a negative part is written as adding it, never "− −£8,000" (round 5).
    expect(negFmt.text).toBe("\u2212£6,000 in Oct 2026 + £8,000 in Sep 2026 = +£2,000.");
    expect(negFmt.spoken).toBe("minus £6,000 in Oct 2026 plus £8,000 in Sep 2026 equals +£2,000.");

    // Positive latest month less negative earlier month:
    // 1000 - (-500) = +1500
    const octNov: FigureWorking = {
      kind: "sum",
      figureLabel: "net worth change",
      parts: [
        { labelKey: "latest", label: "in November 2026", sign: "+", amount: 1000 },
        { labelKey: "prev", label: "in October 2026", sign: "-", amount: -500 },
      ],
      total: 1500,
      signDisplay: "always",
    };
    const octNovFmt = formatFigureWorking(octNov);
    expect(octNovFmt.text).toBe("£1,000 in November 2026 + £500 in October 2026 = +£1,500.");
    expect(octNovFmt.spoken).toBe(
      "£1,000 in November 2026 plus £500 in October 2026 equals +£1,500.",
    );
  });

  it("keeps the minus on a subtracted part of £0 (money in with nothing going out)", () => {
    const working: FigureWorking = {
      kind: "sum",
      figureLabel: "left over each month",
      parts: [
        { labelKey: "moneyIn", label: "money in", sign: "+", amount: 2350 },
        { labelKey: "goingOut", label: "going out", sign: "-", amount: 0 },
      ],
      total: 2350,
    };
    expect(formatFigureWorking(working).text).toBe("£2,350 money in \u2212 £0 going out = £2,350.");
  });

  it("uses a plural verb for the plural button labels and a singular one for other labels", () => {
    expect(figureWorkingButtonLabel("your savings")).toBe("How your savings are worked out");
    expect(figureWorkingButtonLabel("cards and loans")).toBe("How cards and loans are worked out");
    expect(figureWorkingButtonLabel("total savings")).toBe("How total savings is worked out");
  });

  it("throws when sum parts do not add up to the total", () => {
    expect(() =>
      formatFigureWorking({
        kind: "sum",
        figureLabel: "total you owe",
        parts: [
          { labelKey: "a", label: "Card", sign: "+", amount: 1000 },
          { labelKey: "b", label: "Current (overdrawn)", sign: "+", amount: 200 },
        ],
        total: 1000,
      }),
    ).toThrow(RangeError);

    expect(() =>
      formatFigureWorking({
        kind: "sum",
        figureLabel: "paying each month",
        parts: [{ labelKey: "a", label: "Card", sign: "+", amount: 30 }],
        total: 0,
      }),
    ).toThrow(RangeError);

    expect(() =>
      formatFigureWorking({
        kind: "sum",
        figureLabel: "paying each month",
        parts: [
          { labelKey: "a", label: "Card A", sign: "+", amount: 100.4 },
          { labelKey: "b", label: "Card B", sign: "+", amount: 100.4 },
        ],
        total: 200.81,
      }),
    ).toThrow(RangeError);
  });

  it("accounts for sub-penny rounding drift in pence mode so displayed parts always add up", () => {
    const subPenny = formatFigureWorking({
      kind: "sum",
      figureLabel: "going in each month",
      parts: [
        { labelKey: "emp", label: "your contribution", sign: "+", amount: 10.446 },
        { labelKey: "er", label: "employer contribution", sign: "+", amount: 10.446 },
      ],
      total: 20.892,
      resultLabel: "going in each month",
    });
    expect(subPenny.showPence).toBe(true);
    expect(subPenny.text).toBe(
      "£10.45 your contribution + £10.45 employer contribution \u2212 £0.01 rounding = £20.89 going in each month.",
    );
  });

  it("formats signed pounds cleanly including minus zero and always signDisplay", () => {
    expect(formatWorkingPounds(-0)).toBe("£0");
    expect(formatWorkingPounds(-0, { showPence: true })).toBe("£0.00");
    expect(formatWorkingPounds(-0.001, { showPence: true })).toBe("£0.00");
    expect(formatWorkingPounds(-1234)).toBe("\u2212£1,234");
    expect(formatWorkingPounds(1234, { signDisplay: "always" })).toBe("+£1,234");
    expect(formatWorkingPounds(-1234, { signDisplay: "always" })).toBe("\u2212£1,234");
    expect(formatWorkingPounds(0, { signDisplay: "always" })).toBe("£0");
    expect(formatWorkingPounds(12.3, { showPence: true })).toBe("£12.30");
  });

  it("writes a sum in pence when it asks to, even when whole pounds add up", () => {
    // 15,432 + 394 - 5,486 = 10,340 adds up in whole pounds, so pence only when asked.
    const parts: Array<FigureWorkingPart> = [
      { labelKey: "a", label: "tax", sign: "+", amount: 15_432 },
      { labelKey: "b", label: "Class 4", sign: "+", amount: 394 },
      { labelKey: "c", label: "PAYE", sign: "-", amount: 5486 },
    ];
    const base: FigureWorking = { kind: "sum", figureLabel: "x", parts, total: 10_340 };
    expect(formatFigureWorking(base).text).toBe(
      "£15,432 tax + £394 Class 4 − £5,486 PAYE = £10,340.",
    );
    const pence = formatFigureWorking({ ...base, showPence: true });
    expect(pence.showPence).toBe(true);
    expect(pence.text).toBe("£15,432.00 tax + £394.00 Class 4 − £5,486.00 PAYE = £10,340.00.");
  });

  it("tokenizes formula workings for accessible spoken operators", () => {
    const formula: FigureWorking = {
      kind: "formula",
      figureLabel: "paid into ISAs this tax year",
      sentence: "£500 a month × 8 months = £4,000 in this tax year (6 Apr to 5 Apr).",
      notes: ["Lump sums and transfers are not counted."],
    };
    const formatted = formatFigureWorking(formula);
    expect(formatted.showPence).toBe(false);
    expect(formatted.text).toBe(
      "£500 a month × 8 months = £4,000 in this tax year (6 Apr to 5 Apr). Lump sums and transfers are not counted.",
    );
    expect(formatted.spoken).toBe(
      "£500 a month times 8 months equals £4,000 in this tax year (6 Apr to 5 Apr). Lump sums and transfers are not counted.",
    );
    expect(formatted.tokens).toEqual([
      { kind: "text", value: "£500 a month " },
      { kind: "operator", visual: "×", spoken: "times" },
      { kind: "text", value: " 8 months " },
      { kind: "operator", visual: "=", spoken: "equals" },
      {
        kind: "text",
        value:
          " £4,000 in this tax year (6 Apr to 5 Apr). Lump sums and transfers are not counted.",
      },
    ]);
  });

  it("property: displayed terms in rendered sentence always sum to displayed total", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            labelKey: fc.constantFrom("a", "b", "c", "d"),
            sign: fc.constantFrom<"+" | "-">("+", "-"),
            pence: fc.integer({ min: -10_000_000, max: 10_000_000 }),
          }),
          { minLength: 1, maxLength: 8 },
        ),
        (rawParts) => {
          const parts: Array<FigureWorkingPart> = rawParts.map((p, idx) => ({
            labelKey: `${p.labelKey}${idx}`,
            label: `Part ${idx + 1}`,
            sign: p.sign,
            amount: p.pence / 100,
          }));
          const total = sumWorkingParts(parts);
          const working: FigureWorking = {
            kind: "sum",
            figureLabel: "test total",
            parts,
            total,
          };
          const formatted = formatFigureWorking(working);
          const eqIdx = formatted.text.indexOf(" = ");
          expect(eqIdx).toBeGreaterThan(0);
          const lhs = formatted.text.slice(0, eqIdx);
          const rhsMatch = /^([+\u2212]?£[\d,]+(?:\.\d{2})?)/.exec(formatted.text.slice(eqIdx + 3));
          expect(rhsMatch?.[1]).toBeDefined();
          const displayedTotal = parsePounds(rhsMatch?.[1] ?? "0");

          const firstMatch = /^([+\u2212]?£[\d,]+(?:\.\d{2})?)/.exec(lhs);
          expect(firstMatch?.[1]).toBeDefined();
          const displayedTerms: Array<number> = [parsePounds(firstMatch?.[1] ?? "0")];
          const rest = lhs.slice((firstMatch?.[0] ?? "").length);
          for (const m of rest.matchAll(/ ([+\u2212]) ([+\u2212]?£[\d,]+(?:\.\d{2})?)/g)) {
            const val = parsePounds(m[2] ?? "0");
            displayedTerms.push(m[1] === "\u2212" ? -val : val);
          }
          expect(displayedTerms).toHaveLength(parts.length);
          // Added in whole pence: in pounds, -0.20 + 0.12 + 0.08 is a hair under nothing, which
          // rounds to minus zero.
          const displayedPence = displayedTerms.reduce(
            (sum, term) => sum + Math.round(term * 100),
            0,
          );
          expect(displayedPence).toBe(Math.round(displayedTotal * 100));
          expect(formatted.text).not.toContain("\u2014");
          expect(formatted.text).not.toContain("\u2013");
          expect(formatted.text).not.toContain("!");
          expect(formatted.text).not.toContain("&");
        },
      ),
      {
        examples: [
          [
            [
              { labelKey: "a", sign: "+", pence: -20 },
              { labelKey: "a", sign: "-", pence: -12 },
              { labelKey: "a", sign: "-", pence: -8 },
            ],
          ],
        ],
      },
    );
  });
});
