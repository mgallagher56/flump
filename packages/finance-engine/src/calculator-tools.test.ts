import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  canAddDebt,
  canRemoveDebt,
  DEBT_METHODS_EXAMPLE_DEBTS,
  DEBT_METHODS_EXAMPLE_EXTRA,
  DEBT_METHODS_LIMITS,
  DEBT_METHODS_MAX_DEBTS,
  debtMethodCard,
  debtMethodsAnnouncement,
  debtMethodsDate,
  debtMethodsEngineDebts,
  debtMethodsPayoffDuration,
  debtMethodsTool,
  debtRowAmount,
  debtRowRate,
  floorAtZero,
  holdAtLimit,
  MORTGAGE_ISA_EXAMPLE,
  MORTGAGE_ISA_LIMITS,
  mortgageTermYears,
  mortgageVsIsaTool,
  newDebtRow,
  OVERDRAFT_EXAMPLE,
  OVERDRAFT_LIMITS,
  overdraftTool,
  ZERO_PERCENT_EXAMPLE,
  ZERO_PERCENT_LIMITS,
  zeroPercentMonths,
  zeroPercentTool,
} from "./calculator-tools.js";
import type { DebtMethodsRow } from "./calculator-tools.js";
import type { PayoffResult } from "./types.js";

/** A payoff result with only the fields the tool reads. */
const payoff = (months: number, debtFreeDate: string, achievable = true): PayoffResult => ({
  months,
  debtFreeDate,
  payoffAchievable: achievable,
  totalInterest: months * 10,
  totalPaid: 0,
  monthlySchedule: [],
});

describe("the shared clamps", () => {
  it("floors a typed amount at 0 and reads an empty field as 0", () => {
    expect(floorAtZero(null)).toBe(0);
    expect(floorAtZero(undefined)).toBe(0);
    expect(floorAtZero(-0.01)).toBe(0);
    expect(floorAtZero(0)).toBe(0);
    expect(floorAtZero(0.01)).toBe(0.01);
  });

  it("holds a value inside its limit, edges included", () => {
    const limit = { min: 1, max: 48, step: 1 };
    expect(holdAtLimit(0.99, limit)).toBe(1);
    expect(holdAtLimit(1, limit)).toBe(1);
    expect(holdAtLimit(48, limit)).toBe(48);
    expect(holdAtLimit(48.01, limit)).toBe(48);
    expect(holdAtLimit(20, limit)).toBe(20);
  });
});

describe("overdraftTool", () => {
  it("keeps web's limits and example", () => {
    expect(OVERDRAFT_LIMITS).toEqual({
      balance: { min: 0, max: 25_000, step: 50 },
      rate: { min: 0, max: 60, step: 0.1 },
    });
    expect(OVERDRAFT_EXAMPLE).toEqual({ balance: 1200, rate: 39.9 });
  });

  it("works out a year's interest and the month from the example", () => {
    // £1,200 at 39.9% = 1,200 x 0.399 = £478.80 a year; 478.80 / 12 = £39.90 a month.
    expect(overdraftTool({ balance: 1200, rate: 39.9 })).toEqual({
      inputs: { balance: 1200, rate: 39.9 },
      annualCost: 478.8,
      monthlyCost: 39.9,
    });
  });

  it("floors a negative or empty entry, so the cost is never below 0", () => {
    // A rate of -3% held at 0: £1,000 x 0 = £0. An empty balance is £0, so no cost.
    expect(overdraftTool({ balance: 1000, rate: -3 })).toMatchObject({
      inputs: { balance: 1000, rate: 0 },
      annualCost: 0,
      monthlyCost: 0,
    });
    expect(overdraftTool({ balance: null, rate: 39.9 })).toMatchObject({
      inputs: { balance: 0, rate: 39.9 },
      annualCost: 0,
    });
  });
});

describe("zeroPercentTool", () => {
  it("keeps web's limits and example", () => {
    expect(ZERO_PERCENT_LIMITS).toEqual({
      balance: { min: 0, max: 20_000, step: 50 },
      months: { min: 1, max: 48, step: 1 },
      rate: { min: 0, max: 60, step: 0.1 },
    });
    expect(ZERO_PERCENT_EXAMPLE).toEqual({ balance: 3600, months: 18, rate: 24.9 });
  });

  it.each([
    [null, 1],
    [0, 1],
    [Number.NaN, 1],
    [-3, 1],
    [1, 1],
    [2.4, 2],
    [2.5, 3],
    [48, 48],
    [48.6, 48],
    [99, 48],
  ])("holds %s months at %s", (typed, held) => {
    expect(zeroPercentMonths(typed)).toBe(held);
  });

  it("works out the example: the payment, what the minimum leaves and its interest", () => {
    // Payment: 3,600 / 18 = £200. Minimum: 2% of 3,600 = £72 (more than £25), so 18 x 72 =
    // 1,296 is paid and 3,600 - 1,296 = £2,304 is left. Interest: 2,304 x 0.249 = £573.70.
    const tool = zeroPercentTool({ balance: 3600, months: 18, rate: 24.9 });
    expect(tool.cliff.requiredMonthlyPayment).toBe(200);
    expect(tool.cliff.balanceRemainingIfMinimum).toBe(2304);
    expect(tool.cliff.penaltyInterestFirstYearIfUnpaid).toBe(573.7);
    expect(tool).toMatchObject({
      nothingOwed: false,
      minimumClears: false,
      leftCaption: "atMinimum",
      showInterest: true,
      announcement: { kind: "payment", monthlyPayment: 200 },
    });
  });

  it("hides the interest card when the minimum clears the balance exactly", () => {
    // Minimum: 2% of 1,200 is £24, so £25; 25 x 48 = 1,200 clears it, leaving exactly £0.
    expect(zeroPercentTool({ balance: 1200, months: 48, rate: 24.9 })).toMatchObject({
      minimumClears: true,
      leftCaption: "minimumClears",
      showInterest: false,
    });
    // One pound more: 1,201 - 1,200 = £1 is left, so the interest card stays (1 x 0.249 = £0.25).
    const over = zeroPercentTool({ balance: 1201, months: 48, rate: 24.9 });
    expect(over).toMatchObject({
      minimumClears: false,
      leftCaption: "atMinimum",
      showInterest: true,
    });
    expect(over.cliff.penaltyInterestFirstYearIfUnpaid).toBe(0.25);
  });

  it("says nothing is owed when the balance is 0 or below, and announces that", () => {
    const tool = zeroPercentTool({ balance: -10, months: 0, rate: -1 });
    expect(tool.inputs).toEqual({ balance: 0, months: 1, rate: 0 });
    expect(tool).toMatchObject({
      nothingOwed: true,
      minimumClears: true,
      leftCaption: "nothingOwed",
      showInterest: false,
      announcement: { kind: "nothingOwed" },
    });
  });
});

describe("mortgageVsIsaTool", () => {
  it("keeps web's limits and example", () => {
    expect(MORTGAGE_ISA_LIMITS).toEqual({
      balance: { min: 0, max: 1_000_000, step: 5000 },
      rate: { min: 0, max: 15, step: 0.05 },
      extra: { min: 0, max: 3000, step: 25 },
      isaGrowth: { min: 0, max: 15, step: 0.25 },
      termYears: { min: 1, max: 40, step: 1 },
    });
    expect(MORTGAGE_ISA_EXAMPLE).toEqual({
      balance: 240_000,
      rate: 4.5,
      extra: 350,
      isaGrowth: 7,
      termYears: 20,
    });
  });

  it.each([
    [null, 1],
    [0, 1],
    [0.4, 1],
    [1, 1],
    [19.5, 20],
    [40, 40],
    [40.4, 40],
    [55, 40],
  ])("holds %s years left at %s", (typed, held) => {
    expect(mortgageTermYears(typed)).toBe(held);
  });

  it("shows the size of the difference, never its sign", () => {
    // £100 at 12% (1% a month) over 12 months: the payment is 100 x 0.01 x 1.01^12 /
    // (1.01^12 - 1) = £8.884879, so 12 payments carry 106.6185 - 100 = £6.6185 of interest.
    // With £100 extra the first payment clears it, after £1.00 of interest: £5.6185 saved,
    // 11 months sooner. At 0% growth the ISA holds the £1,200 paid in, so ISA growth less
    // interest saved is 0 - 5.6185 = -£5.62, shown as £5.62.
    const tool = mortgageVsIsaTool({
      balance: 100,
      rate: 12,
      extra: 100,
      isaGrowth: 0,
      termYears: 1,
    });
    expect(tool.result.interestSaved).toBe(5.62);
    expect(tool.result.netWealthDelta).toBe(-5.62);
    expect(tool.difference).toBe(5.62);
    expect(tool.result.monthsShaved).toBe(11);
    expect(tool.showSooner).toBe(true);
    expect(tool.interestCaption).toBe("saved");
  });

  it("names the caption for no balance first, then no extra payment", () => {
    // No balance: nothing to save, whatever the extra; no extra: nothing paid early.
    expect(
      mortgageVsIsaTool({ balance: 0, rate: 4.5, extra: 0, isaGrowth: 7, termYears: 20 }),
    ).toMatchObject({ interestCaption: "noBalance", showSooner: false });
    // With no balance the overpaying loop stops at once, so all 240 months count as shaved; the
    // explainer still does not say sooner, as there is nothing to pay off.
    const noBalance = mortgageVsIsaTool({
      balance: 0,
      rate: 4.5,
      extra: 350,
      isaGrowth: 7,
      termYears: 20,
    });
    expect(noBalance.result.monthsShaved).toBe(240);
    expect(noBalance.showSooner).toBe(false);
    expect(
      mortgageVsIsaTool({ balance: 240_000, rate: 4.5, extra: -5, isaGrowth: 7, termYears: 20 }),
    ).toMatchObject({ inputs: { extra: 0 }, interestCaption: "noExtra", showSooner: false });
  });

  it("does not say sooner when no month is saved", () => {
    // At 0% over 1 year, £12,000 is £1,000 a month; £1 extra still takes the 12th month to clear
    // the last £11 (12 x 1,001 = 12,012 >= 12,000, 11 x 1,001 = 11,011 < 12,000): 0 months shaved.
    const tool = mortgageVsIsaTool({
      balance: 12_000,
      rate: 0,
      extra: 1,
      isaGrowth: 0,
      termYears: 1,
    });
    expect(tool.result.monthsShaved).toBe(0);
    expect(tool.showSooner).toBe(false);
  });
});

describe("debt methods: rows and limits", () => {
  it("keeps web's limits, examples and the six-debt cap", () => {
    expect(DEBT_METHODS_LIMITS.rate).toEqual({ min: 0, max: 100, step: 0.1 });
    expect(DEBT_METHODS_LIMITS.extra).toEqual({ min: 0, max: 1000, step: 10 });
    expect(DEBT_METHODS_LIMITS.balance.min).toBe(0);
    expect(DEBT_METHODS_LIMITS.minimum.min).toBe(0);
    expect(DEBT_METHODS_MAX_DEBTS).toBe(6);
    expect(DEBT_METHODS_EXAMPLE_EXTRA).toBe(75);
    expect(DEBT_METHODS_EXAMPLE_DEBTS).toEqual([
      {
        id: "d1",
        kind: "credit card",
        type: "credit_card",
        balance: 4500,
        apr: 24.9,
        minimum: 115,
      },
      { id: "d2", kind: "personal loan", type: "loan", balance: 1500, apr: 6.9, minimum: 60 },
    ]);
  });

  it("adds up to six debts and keeps at least one", () => {
    expect(canAddDebt(5)).toBe(true);
    expect(canAddDebt(6)).toBe(false);
    expect(canRemoveDebt(2)).toBe(true);
    expect(canRemoveDebt(1)).toBe(false);
    expect(newDebtRow("d7")).toEqual({
      id: "d7",
      type: "other",
      balance: null,
      apr: null,
      minimum: null,
    });
  });

  it("keeps an empty field empty and holds typed values in range", () => {
    expect(debtRowAmount(null)).toBeNull();
    expect(debtRowAmount(-5)).toBe(0);
    expect(debtRowAmount(7)).toBe(7);
    expect(debtRowRate(null)).toBeNull();
    expect(debtRowRate(-1)).toBe(0);
    expect(debtRowRate(24.9)).toBe(24.9);
    expect(debtRowRate(100)).toBe(100);
    expect(debtRowRate(120)).toBe(100);
  });

  it("hands the engine 0 for empty fields and caps the rate at 100%", () => {
    expect(
      debtMethodsEngineDebts([
        {
          id: "a",
          kind: "credit card",
          type: "credit_card",
          balance: -20,
          apr: 150,
          minimum: null,
        },
        { id: "b", type: "other", balance: null, apr: null, minimum: 30 },
      ]),
    ).toEqual([
      {
        id: "a",
        name: "credit card",
        balance: 0,
        apr: 100,
        minimumPayment: 0,
        type: "credit_card",
      },
      { id: "b", name: "debt 2", balance: 0, apr: 0, minimumPayment: 30, type: "other" },
    ]);
  });

  it.each([
    [0, "0 months"],
    [1, "1 month"],
    [2, "2 months"],
    [24, "24 months"],
    [25, "2 years 1 month"],
    [26, "2 years 2 months"],
    [36, "3 years"],
    [37, "3 years 1 month"],
    [48, "4 years"],
  ])("reads %s months as %s", (months, words) => {
    expect(debtMethodsPayoffDuration(months)).toBe(words);
  });
});

describe("debt methods: which date, card and announcement", () => {
  it("names the earlier method, or the same date", () => {
    expect(
      debtMethodsDate(
        { avalanche: payoff(10, "Oct 2027"), snowball: payoff(12, "Dec 2027") },
        false,
      ),
    ).toEqual({ kind: "avalancheSooner", date: "Oct 2027", otherDate: "Dec 2027" });
    expect(
      debtMethodsDate(
        { avalanche: payoff(13, "Jan 2028"), snowball: payoff(12, "Dec 2027") },
        false,
      ),
    ).toEqual({ kind: "snowballSooner", date: "Dec 2027", otherDate: "Jan 2028" });
    expect(
      debtMethodsDate({ avalanche: payoff(12, "A"), snowball: payoff(12, "B") }, false),
    ).toEqual({ kind: "same", date: "A" });
  });

  it("puts nothing owed before not paid off, and either method unpaid counts", () => {
    const unpaid = payoff(600, "never", false);
    expect(debtMethodsDate({ avalanche: unpaid, snowball: unpaid }, true)).toEqual({
      kind: "nothingOwed",
    });
    expect(debtMethodsDate({ avalanche: unpaid, snowball: payoff(1, "x") }, false)).toEqual({
      kind: "notPaidOff",
    });
    expect(debtMethodsDate({ avalanche: payoff(1, "x"), snowball: unpaid }, false)).toEqual({
      kind: "notPaidOff",
    });
    expect(debtMethodsAnnouncement({ avalanche: unpaid, snowball: unpaid }, true)).toBe(
      "nothingOwed",
    );
    expect(debtMethodsAnnouncement({ avalanche: unpaid, snowball: payoff(1, "x") })).toBe(
      "notPaidOff",
    );
    expect(debtMethodsAnnouncement({ avalanche: payoff(1, "x"), snowball: unpaid })).toBe(
      "notPaidOff",
    );
    expect(debtMethodsAnnouncement({ avalanche: payoff(1, "x"), snowball: payoff(2, "y") })).toBe(
      "both",
    );
  });

  it("shows each method's interest unless it is not paid off", () => {
    // payoff(n) carries n x 10 of interest.
    expect(debtMethodCard(payoff(3, "x"), false)).toEqual({ kind: "paidOff", totalInterest: 30 });
    expect(debtMethodCard(payoff(3, "x", false), false)).toEqual({ kind: "notPaidOff" });
    expect(debtMethodCard(payoff(0, "x", false), true)).toEqual({
      kind: "nothingOwed",
      totalInterest: 0,
    });
  });
});

describe("debtMethodsTool", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("pays off one 0% debt in the same month either way", () => {
    // £1,000 at 0% with a £90 minimum and £10 extra: £100 a month, so 10 months whichever order,
    // no interest. Ten months from December 2026 is October 2027.
    const tool = debtMethodsTool({
      debts: [{ id: "a", type: "loan", balance: 1000, apr: 0, minimum: 90 }],
      extraPayment: 10,
    });
    expect(tool.totalDebt).toBe(1000);
    expect(tool.comparison.avalanche.months).toBe(10);
    expect(tool.date).toEqual({ kind: "same", date: "October 2027" });
    expect(tool.avalanche).toEqual({ kind: "paidOff", totalInterest: 0 });
    expect(tool.snowball).toEqual({ kind: "paidOff", totalInterest: 0 });
    expect(tool).toMatchObject({
      bothPaidOff: true,
      nothingOwed: false,
      showDetails: true,
      announcement: "both",
    });
  });

  it("a debt row with nothing filled in changes nothing", () => {
    // £2,400 at 0% with a £100 minimum is 24 months. An empty row adds no payment: £5 more a month
    // would make it 23.
    const debts: Array<DebtMethodsRow> = [
      { id: "a", type: "loan", balance: 2400, apr: 0, minimum: 100 },
    ];
    const withEmpty = debtMethodsTool({ debts: [...debts, newDebtRow("b")], extraPayment: 0 });
    expect(withEmpty.comparison.avalanche.months).toBe(24);
    expect(withEmpty.date).toEqual(debtMethodsTool({ debts, extraPayment: 0 }).date);
  });

  it("says not paid off when interest outruns the payments", () => {
    // £1,000 at 24% is £20 of interest a month, more than the £10 minimum with no extra (a typed
    // -£20 extra is held at 0), so the balance grows and neither order pays it off.
    const tool = debtMethodsTool({
      debts: [{ id: "a", type: "credit_card", balance: 1000, apr: 24, minimum: 10 }],
      extraPayment: -20,
    });
    expect(tool.extraPayment).toBe(0);
    expect(tool).toMatchObject({
      bothPaidOff: false,
      date: { kind: "notPaidOff" },
      avalanche: { kind: "notPaidOff" },
      snowball: { kind: "notPaidOff" },
      showDetails: false,
      announcement: "notPaidOff",
    });
  });

  it("says nothing is owed when every balance is empty or below zero", () => {
    // Balances null and -50 both count as £0: £0 owed in all.
    const tool = debtMethodsTool({
      debts: [
        { id: "a", type: "other", balance: null, apr: 20, minimum: 25 },
        { id: "b", type: "other", balance: -50, apr: 10, minimum: 25 },
      ],
      extraPayment: 50,
    });
    expect(tool.totalDebt).toBe(0);
    expect(tool).toMatchObject({
      nothingOwed: true,
      date: { kind: "nothingOwed" },
      avalanche: { kind: "nothingOwed", totalInterest: 0 },
      showDetails: false,
      announcement: "nothingOwed",
    });
  });

  it("adds the typed balances, empty ones as £0", () => {
    // 4,500 + 0 (empty) + 0 (held at 0) = £4,500.
    const tool = debtMethodsTool({
      debts: [
        { id: "a", type: "credit_card", balance: 4500, apr: 24.9, minimum: 115 },
        { id: "b", type: "other", balance: null, apr: null, minimum: null },
        { id: "c", type: "other", balance: -20, apr: 5, minimum: 10 },
      ],
      extraPayment: 75,
    });
    expect(tool.totalDebt).toBe(4500);
    expect(tool.nothingOwed).toBe(false);
  });
});
