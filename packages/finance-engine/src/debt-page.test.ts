// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  debtLeftOver,
  debtPageDebts,
  debtPageOverdrawnAccounts,
  debtScenarioOutcome,
  debtTypeToAccountType,
  formatPayoffDuration,
  interestInFirstYear,
  selectDebtPage,
  selectDebtPageFromRows,
  selectPayExtra,
} from "./debt-page.js";
import { UNREAD_BUDGET_WORKINGS } from "./picture/__fixtures__/workings.js";
import type { BudgetTotals } from "./picture/selectors/budget-totals.js";
import type { AvalancheVsSnowballComparison, DebtItem, PayoffResult } from "./types.js";

/**
 * The Debt page's sums and rules (E12 S11). Every expected value is worked out by hand beside it.
 * The payoff schedule itself is `debt-payoff.ts`'s and has its own tests; here the cases that
 * need its months use round figures (0% debts) so the months are plain division.
 */

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Schedules count months from 2 December 2026.
  vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("debtPageDebts", () => {
  it("a joint card: the row at the user's share, the edit form's whole figures beside it", () => {
    // 1,000 owed jointly at 50%: the row holds 500 and a 20 minimum (40 x 50%).
    const [card] = debtPageDebts(
      [
        {
          id: "j",
          name: "Joint card",
          type: "Credit Card",
          balance: -1000,
          interestRate: 20,
          monthlyContribution: 40,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
      [],
    );
    expect(card).toMatchObject({
      id: "j",
      balance: 500,
      minimumPayment: 20,
      wholeBalance: 1000,
      wholeMinimumPayment: 40,
      ownership: "joint",
      sharePercent: 50,
    });
  });

  it("no payment saved, or 0, or unreadable: no whole payment; ownership read as null", () => {
    const debts = debtPageDebts(
      [
        { id: "a", name: "A", type: "Loan", balance: -3000, interestRate: 5 },
        { id: "b", name: "B", type: "Loan", balance: -2000, monthlyContribution: 0 },
        { id: "c", name: "C", type: "Loan", balance: -1000, monthlyContribution: null },
        { id: "d", name: "D", type: "Loan", balance: -900, monthlyContribution: "lots" },
        { id: "cur", name: "Current", type: "Current", balance: 400 },
      ],
      null,
    );
    expect(debts.map((d) => d.id)).toEqual(["a", "b", "c", "d"]);
    for (const d of debts) {
      expect("wholeMinimumPayment" in d).toBe(false);
    }
    expect(debts.map((d) => [d.wholeBalance, d.ownership, d.sharePercent])).toEqual([
      [3000, null, null],
      [2000, null, null],
      [1000, null, null],
      [900, null, null],
    ]);
  });

  it("a payment saved as text still counts when it reads as a number above 0", () => {
    const [d] = debtPageDebts(
      [{ id: "a", name: "A", type: "Loan", balance: -3000, monthlyContribution: "75" }],
      [],
    );
    expect(d?.wholeMinimumPayment).toBe(75);
  });

  it("an unreadable balance: no whole balance", () => {
    const [d] = debtPageDebts([{ id: "a", name: "A", type: "Loan", balance: "owed" }], []);
    expect("wholeBalance" in (d as object)).toBe(false);
    expect(d?.balance).toBe(0);
  });

  it("a row with no id is listed as the payoff item alone, with nothing added", () => {
    const [d] = debtPageDebts(
      [{ name: "No id", type: "Loan", balance: -500, monthlyContribution: 30 }],
      [],
    );
    expect(d?.id).toBe("acc_0");
    expect("wholeBalance" in (d as object)).toBe(false);
    expect("ownership" in (d as object)).toBe(false);
  });

  it("a payment of Infinity is not a saved payment", () => {
    const [d] = debtPageDebts(
      [{ id: "a", name: "A", type: "Loan", balance: -3000, monthlyContribution: "Infinity" }],
      [],
    );
    expect("wholeMinimumPayment" in (d as object)).toBe(false);
  });

  it("no rows: no debts", () => {
    expect(debtPageDebts(undefined, undefined)).toEqual([]);
  });
});

const debt = (over: Partial<DebtItem>): DebtItem => ({
  id: "d",
  name: "Debt",
  balance: 1000,
  apr: 0,
  aprKnown: true,
  minimumPayment: 100,
  type: "credit_card",
  ...over,
});

/** The debt-free date working for a page with one debt. */
const dateWorking = (over: Partial<DebtItem>) => {
  const { debtFreeDate } = selectDebtPage({ debts: [debt(over)], accounts: [] }).workings;
  if (debtFreeDate.kind !== "formula") {
    throw new Error("expected a formula working");
  }
  return debtFreeDate;
};

describe("selectDebtPage", () => {
  it("sums, counts and flags, and the picture's total wins when given", () => {
    // Balances 1,200 + 300 (stored negative, read as owed) = 1,500. Minimums 100 + 0 (unset) = 100.
    // One of the two has no APR; the other's minimum is an estimate.
    const page = selectDebtPage({
      debts: [
        debt({ id: "a", balance: 1200, minimumPayment: 100, minimumPaymentEstimated: true }),
        debt({ id: "b", balance: -300, minimumPayment: undefined, aprKnown: false }),
      ],
      accounts: [
        { type: "Current", balance: -100 },
        { type: "Current", balance: "-0.01" },
        { type: "Current", balance: 0 },
        { type: "Current", balance: 50 },
        { type: "Saving", balance: -20 },
      ],
      totalDebt: 1777,
    });
    expect(page).toMatchObject({
      hasDebts: true,
      debtCount: 2,
      payoffBalance: 1500,
      totalDebt: 1777,
      monthlyMinimumTotal: 100,
      missingAprIds: ["b"],
      aprUnknown: true,
      minimumEstimated: true,
      // -100 and -0.01 are below zero; 0 and 50 are not; a saving account is not current.
      overdrawnCurrentCount: 2,
    });
  });

  it("with no picture total, the payoff balance is the total; a negative total reads as owed", () => {
    const debts = [debt({ balance: 700 })];
    expect(selectDebtPage({ debts, accounts: [], totalDebt: null }).totalDebt).toBe(700);
    expect(selectDebtPage({ debts, accounts: [] }).totalDebt).toBe(700);
    expect(selectDebtPage({ debts, accounts: [], totalDebt: -250 }).totalDebt).toBe(250);
  });

  it("no minimum estimated: false; an empty row in the accounts is skipped", () => {
    const page = selectDebtPage({
      debts: [debt({ minimumPaymentEstimated: false }), debt({ id: "b" })],
      accounts: [null as never, { type: "Current", balance: -1 }],
    });
    expect(page.minimumEstimated).toBe(false);
    expect(page.overdrawnCurrentCount).toBe(1);
  });

  it("a balance not given counts as 0", () => {
    expect(
      selectDebtPage({ debts: [debt({ balance: undefined }), debt({ id: "b" })], accounts: [] })
        .payoffBalance,
    ).toBe(1000);
  });

  it("no debts: nothing owed, no flags, nothing overdrawn without account rows", () => {
    expect(selectDebtPage({ debts: [], accounts: null })).toEqual({
      hasDebts: false,
      debtCount: 0,
      payoffBalance: 0,
      totalDebt: 0,
      monthlyMinimumTotal: 0,
      missingAprIds: [],
      aprUnknown: false,
      minimumEstimated: false,
      overdrawnCurrentCount: 0,
      // The schedule of nothing ends today.
      debtFreeDate: "December 2026",
      payoffAchievable: true,
      promoRevertAssumed: [],
      workings: expect.objectContaining({
        // No working passed from the picture: none is built here.
        totalDebt: null,
        debtFreeDate: expect.objectContaining({ figureLabel: "debt-free date" }),
        monthlyMinimumTotal: expect.objectContaining({
          figureLabel: "paying each month",
          total: 0,
        }),
      }),
    });
  });

  it("the debt-free date at minimum payments: 1,200 at 0% paying 100 takes 12 months", () => {
    const page = selectDebtPage({ debts: [debt({ balance: 1200 })], accounts: [] });
    expect(page.debtFreeDate).toBe("December 2027");
    expect(page.payoffAchievable).toBe(true);
    expect(page.promoRevertAssumed).toEqual([]);
  });

  it("a 0% deal ending with no rate after it: the assumed 24.9% is recorded", () => {
    const page = selectDebtPage({
      debts: [
        debt({ id: "p", balance: 2400, minimumPayment: 50, promoAprExpiryDate: "2027-06-30" }),
      ],
      accounts: [],
    });
    expect(page.promoRevertAssumed).toEqual([{ debtId: "p", aprPct: 24.9 }]);
  });

  it("a debt the minimum never clears: not achievable", () => {
    // 10,000 at 30% is 250 a month interest; 100 a month never clears it.
    const page = selectDebtPage({
      debts: [debt({ balance: 10_000, apr: 30, minimumPayment: 100 })],
      accounts: [],
    });
    expect(page.payoffAchievable).toBe(false);
  });

  describe("the debt-free date working says why there is no date", () => {
    it("a balance that comes down but outlasts 30 years", () => {
      // 100,000 at 5%: the first month adds 416.67, so 480 brings it down by 63.33. After 360
      // months: 100,000 g - 480 (g - 1) / i with i = 0.05 / 12 and g = (1 + i)^360 = 4.46774,
      // about 47,290 still owed.
      const w = dateWorking({ balance: 100_000, apr: 5, minimumPayment: 480 });
      expect(w.result?.amount).toBe("Not within 30 years");
      expect(w.sentence).toBe(
        "At minimum payments of £480 a month, the debt is not paid off within 30 years, which is as far as this estimate goes. By then, the total owed is coming down, but it is not all paid off.",
      );
      expect(w.layoutNotes).toEqual([
        "After 30 years, the total owed is coming down, but it is not all paid off. This estimate stops there.",
      ]);
    });

    it.each([
      // 30% of 10,000 is 250 a month.
      ["a balance that grows", { balance: 10_000, apr: 30, minimumPayment: 100 }, "£100"],
      // 12% of 10,000 is exactly 100 a month: the balance stays where it is.
      [
        "payments that only match the interest",
        { balance: 10_000, apr: 12, minimumPayment: 100 },
        "£100",
      ],
    ])("%s", (_name, over, pounds) => {
      const w = dateWorking(over);
      expect(w.result?.amount).toBe("Not within 30 years");
      expect(w.sentence).toBe(
        `At minimum payments of ${pounds} a month, the debt is not paid off within 30 years, which is as far as this estimate goes. By then, the interest added each month is at least as much as the payments.`,
      );
      expect(w.layoutNotes).toEqual([
        "After 30 years, the interest added each month is at least as much as these payments.",
      ]);
    });

    it("a saved minimum under £5 is the payment the estimate runs on", () => {
      // 3% of 1,700 is 4.25 a month: more than the 2 paid, though less than 5.
      const w = dateWorking({ balance: 1700, apr: 3, minimumPayment: 2 });
      expect(w.sentence).toContain("At minimum payments of £2 a month");
      expect(w.sentence).toContain("the interest added each month is at least as much");
    });

    it("an APR that is not saved: no date, and no assumed rate", () => {
      const w = dateWorking({
        balance: 2400,
        minimumPayment: 50,
        apr: 0,
        aprKnown: false,
        promoAprExpiryDate: "2027-06-30",
      });
      expect(w.sentence).toBe(
        "There is no estimated date, because at least one debt has no APR saved.",
      );
      expect(w.layoutNotes).toEqual(["At least one debt has no APR saved."]);
      expect(w.notes).toBeUndefined();
      expect(w.result?.amount).toBe("No estimate");
    });
  });
});

const totals = (over: Partial<BudgetTotals>): BudgetTotals => ({
  income: 2000,
  essentials: 1500,
  savings: 0,
  discretionary: 0,
  outgoings: 1500,
  surplus: 500,
  debtPayments: 0,
  hasIncome: true,
  hasEssentials: true,
  workings: UNREAD_BUDGET_WORKINGS,
  ...over,
});

describe("debtLeftOver", () => {
  it("the surplus, and what it leaves out joined into one line", () => {
    expect(
      debtLeftOver({
        status: "known",
        value: totals({}),
        provenance: "derived",
        assumptions: ["Leaves out A.", "Leaves out B."],
      }),
    ).toEqual({ monthlySurplus: 500, monthlySurplusLeavesOut: "Leaves out A. Leaves out B." });
  });

  it("nothing left out: null beside the figure", () => {
    expect(
      debtLeftOver({ status: "known", value: totals({ surplus: -40 }), provenance: "derived" }),
    ).toEqual({ monthlySurplus: -40, monthlySurplusLeavesOut: null });
  });

  it("no income row: no left over figure, nothing said", () => {
    expect(
      debtLeftOver({
        status: "known",
        value: totals({ hasIncome: false }),
        provenance: "derived",
        assumptions: ["Leaves out A."],
      }),
    ).toEqual({ monthlySurplus: null, monthlySurplusLeavesOut: null });
  });

  it("no budget: no left over figure", () => {
    expect(debtLeftOver({ status: "unknown", missing: [] })).toEqual({
      monthlySurplus: null,
      monthlySurplusLeavesOut: null,
    });
  });
});

const result = (over: Partial<PayoffResult>): PayoffResult => ({
  months: 12,
  debtFreeDate: "December 2027",
  payoffAchievable: true,
  totalInterest: 100,
  totalPaid: 1100,
  monthlySchedule: [],
  ...over,
});

describe("debtScenarioOutcome", () => {
  const base = {
    hasDebts: true,
    isModified: true,
    extraPayment: 10,
    aprUnknown: false,
    minimumEstimated: false,
    active: result({ debtFreeDate: "May 2028", totalInterest: 321.5 }),
  };

  it("announces the date and total interest when every condition holds", () => {
    expect(debtScenarioOutcome(base)).toEqual({ debtFreeDate: "May 2028", totalInterest: 321.5 });
    // An older result with no achievability field still counts as achievable.
    expect(
      debtScenarioOutcome({ ...base, active: result({ payoffAchievable: undefined }) }),
    ).toEqual({ debtFreeDate: "December 2027", totalInterest: 100 });
  });

  it.each([
    ["no debts", { hasDebts: false }],
    ["not modified", { isModified: false }],
    ["£0 extra", { extraPayment: 0 }],
    ["an APR unknown", { aprUnknown: true }],
    ["a minimum estimated", { minimumEstimated: true }],
    ["never cleared", { active: result({ payoffAchievable: false }) }],
  ])("nothing announced with %s", (_name, over) => {
    expect(debtScenarioOutcome({ ...base, ...over })).toBeNull();
  });
});

describe("formatPayoffDuration", () => {
  it.each([
    [0, "0 months"],
    [1, "1 month"],
    [13, "13 months"],
    [23, "23 months"],
    [23.5, "2 years"],
    [24, "2 years"],
    [25, "2 years 1 month"],
    [26, "2 years 2 months"],
    [36, "3 years"],
    [37, "3 years 1 month"],
    [-1, "0 months"],
    [Number.NaN, "0 months"],
    [Number.NEGATIVE_INFINITY, "0 months"],
  ])("%s months reads %s", (months, words) => {
    expect(formatPayoffDuration(months)).toBe(words);
  });
});

describe("interestInFirstYear", () => {
  it("adds months 1 to 12 only", () => {
    // Month 0 and 13 are outside; 1 + 12 are on the edges: 3 + 4 = 7.
    expect(
      interestInFirstYear([
        { month: 0, totalInterestPaidThisMonth: 50 },
        { month: 1, totalInterestPaidThisMonth: 3 },
        { month: 12, totalInterestPaidThisMonth: 4 },
        { month: 13, totalInterestPaidThisMonth: 90 },
      ]),
    ).toBe(7);
  });
});

/** A schedule row: the debt left after `month`, and that month's interest. */
const row = (month: number, totalBalance: number, interest = 0) => ({
  month,
  totalBalance,
  totalInterestPaidThisMonth: interest,
  debtBalances: {},
  cumulativeInterest: 0,
  paymentsMade: {},
});

const comparison = (
  avalanche: PayoffResult,
  snowball: PayoffResult,
  minimumOnly: PayoffResult,
): AvalancheVsSnowballComparison => ({
  avalanche,
  snowball,
  minimumOnly,
  interestSavedAvalancheVsMin: 0,
  monthsShavedAvalancheVsMin: 0,
  interestSavedAvalancheVsSnowball: 0,
  snowballFirstWinDescription: "",
});

describe("selectPayExtra", () => {
  // Minimum only: 6 months, 90 interest. Avalanche: 3 months, 40.4. Snowball: 4 months, 45.
  const minimumOnly = result({
    months: 6,
    totalInterest: 90,
    monthlySchedule: [
      row(1, 500.4, 10.2),
      row(2, 400, 10.2),
      row(3, 300, 10),
      row(4, 200, 10),
      row(5, 100, 10),
      row(6, -5, 10),
    ],
  });
  const avalanche = result({
    months: 3,
    totalInterest: 40.4,
    monthlySchedule: [row(1, 350, 20.4), row(2, 150.6, 15), row(3, 0, 5)],
  });
  const snowball = result({
    months: 4,
    totalInterest: 45,
    monthlySchedule: [row(1, 400, 20), row(2, 250, 15), row(3, 100, 6), row(4, 0, 4)],
  });
  const both = comparison(avalanche, snowball, minimumOnly);

  it("highest rate first, £100 extra: 3 months sooner, 49.60 less interest, the rows", () => {
    const pay = selectPayExtra({
      comparison: both,
      strategy: "avalanche",
      extraPayment: 100,
      startBalance: 600.6,
    });
    expect(pay.active).toBe(avalanche);
    expect(pay.baseline).toBe(minimumOnly);
    expect(pay.paidOff).toBe(true);
    expect(pay.sameResult).toBe(false);
    // 6 - 3 = 3 months sooner. 90 - 40.4 = 49.6 less interest.
    expect(pay.monthsSooner).toBe(3);
    expect(pay.interestLess).toBeCloseTo(49.6, 10);
    expect(pay.showBaseline).toBe(true);
    expect(pay.outcome).toEqual({ kind: "sooner", months: 3 });
    // Interest in the first year: minimum 10.2 + 10.2 + 10 x 4 = 60.4 -> 60; avalanche
    // 20.4 + 15 + 5 = 40.4 -> 40.
    expect(pay.interestYearMinimum).toBe(60);
    expect(pay.interestYearScenario).toBe(40);
    // Month 0 is the start (600.6 -> 601). The chart runs to the longer schedule, 6 months; the
    // avalanche line is 0 after it clears, the minimum line never below 0.
    expect(pay.rows).toEqual([
      { month: 0, scenario: 601, minimum: 601 },
      { month: 1, scenario: 350, minimum: 500 },
      { month: 2, scenario: 151, minimum: 400 },
      { month: 3, scenario: 0, minimum: 300 },
      { month: 4, scenario: 0, minimum: 200 },
      { month: 5, scenario: 0, minimum: 100 },
      { month: 6, scenario: 0, minimum: 0 },
    ]);
    // Every 12 months and the last: month 0 and month 6.
    expect(pay.yearRows.map((r) => r.month)).toEqual([0, 6]);
  });

  it("smallest balance first reads the snowball run: 2 months sooner", () => {
    const pay = selectPayExtra({
      comparison: both,
      strategy: "snowball",
      extraPayment: 100,
      startBalance: 600,
    });
    expect(pay.active).toBe(snowball);
    expect(pay.monthsSooner).toBe(2);
    // 90 - 45 = 45.
    expect(pay.interestLess).toBe(45);
    expect(pay.interestYearScenario).toBe(45);
  });

  it("at £0 extra the chart runs only as long as the chosen order", () => {
    const pay = selectPayExtra({
      comparison: both,
      strategy: "avalanche",
      extraPayment: 0,
      startBalance: -10,
    });
    expect(pay.showBaseline).toBe(false);
    // A negative start reads 0; three months of the avalanche run.
    expect(pay.rows.map((r) => [r.month, r.scenario])).toEqual([
      [0, 0],
      [1, 350],
      [2, 151],
      [3, 0],
    ]);
  });

  it("orders with the same interest but different months are not the same", () => {
    const longer = comparison(avalanche, result({ ...avalanche, months: 4 }), minimumOnly);
    expect(
      selectPayExtra({
        comparison: longer,
        strategy: "avalanche",
        extraPayment: 1,
        startBalance: 0,
      }).sameResult,
    ).toBe(false);
  });

  it("the minimum line past its last row: 0 once it has cleared, nothing while it never does", () => {
    // The minimum run clears in month 3 but has rows for months 1 and 2 only; the chosen order
    // never clears and runs 5 months. Month 3 is not after month 3, so it has no point; months 4
    // and 5 are after it, so 0.
    const never = result({
      months: 5,
      payoffAchievable: false,
      monthlySchedule: [row(1, 90), row(2, 80), row(3, 70), row(4, 60), row(5, 50)],
    });
    const clears = result({ months: 3, monthlySchedule: [row(1, 60), row(2, 30)] });
    expect(
      selectPayExtra({
        comparison: comparison(never, never, clears),
        strategy: "avalanche",
        extraPayment: 10,
        startBalance: 100,
      }).rows.map((r) => r.minimum),
    ).toEqual([100, 60, 30, null, 0, 0]);
    // The same minimum run that never clears: no point after its rows.
    const stuck = result({ ...clears, payoffAchievable: false });
    expect(
      selectPayExtra({
        comparison: comparison(never, never, stuck),
        strategy: "avalanche",
        extraPayment: 10,
        startBalance: 100,
      }).rows.map((r) => r.minimum),
    ).toEqual([100, 60, 30, null, null, null]);
  });

  it("both orders the same: equal months, interest equal to the pound, both achievable", () => {
    // 40.4 and 39.6 both round to 40.
    const same = comparison(avalanche, result({ ...avalanche, totalInterest: 39.6 }), minimumOnly);
    expect(
      selectPayExtra({ comparison: same, strategy: "avalanche", extraPayment: 1, startBalance: 0 })
        .sameResult,
    ).toBe(true);
    // 41 against 40: not the same.
    const interestDiffers = comparison(
      avalanche,
      result({ ...avalanche, totalInterest: 40.6 }),
      minimumOnly,
    );
    expect(
      selectPayExtra({
        comparison: interestDiffers,
        strategy: "avalanche",
        extraPayment: 1,
        startBalance: 0,
      }).sameResult,
    ).toBe(false);
    // Same months and interest, one never clears: not the same.
    const reachDiffers = comparison(
      avalanche,
      result({ ...avalanche, payoffAchievable: false }),
      minimumOnly,
    );
    expect(
      selectPayExtra({
        comparison: reachDiffers,
        strategy: "avalanche",
        extraPayment: 1,
        startBalance: 0,
      }).sameResult,
    ).toBe(false);
  });

  it("no sooner and more interest: the same date, never a negative saving", () => {
    const slower = result({ months: 6, totalInterest: 95, monthlySchedule: [] });
    const pay = selectPayExtra({
      comparison: comparison(slower, slower, minimumOnly),
      strategy: "avalanche",
      extraPayment: 5,
      startBalance: 0,
    });
    expect(pay.monthsSooner).toBe(0);
    expect(pay.interestLess).toBe(0);
    expect(pay.outcome).toEqual({ kind: "same" });
    // Later than minimum only is still never negative.
    const later = result({ months: 8, totalInterest: 95, monthlySchedule: [] });
    expect(
      selectPayExtra({
        comparison: comparison(later, later, minimumOnly),
        strategy: "avalanche",
        extraPayment: 5,
        startBalance: 0,
      }).monthsSooner,
    ).toBe(0);
  });

  it("minimum payments never clear it, the extra does: paid off in the chosen order's months", () => {
    // The minimum run is cut at 4 months and never clears: past it the minimum line is null.
    const never = result({
      months: 360,
      payoffAchievable: false,
      totalInterest: 900,
      monthlySchedule: [row(1, 1010), row(2, 1020), row(3, 1030), row(4, 1040)],
    });
    const cleared = result({
      months: 5,
      totalInterest: 50,
      monthlySchedule: [row(1, 800), row(2, 600), row(3, 400), row(4, 200), row(5, 0)],
    });
    const pay = selectPayExtra({
      comparison: comparison(cleared, cleared, never),
      strategy: "avalanche",
      extraPayment: 300,
      startBalance: 1000,
    });
    expect(pay.monthsSooner).toBe(0);
    expect(pay.outcome).toEqual({ kind: "paid-off-in", months: 5 });
    expect(pay.rows.map((r) => r.minimum)).toEqual([1000, 1010, 1020, 1030, 1040, null]);
  });

  it("the chosen order never clears it either: not paid off; the chart stops at 360 months", () => {
    const long = Array.from({ length: 400 }, (_, i) => row(i + 1, 2000 + i));
    const never = result({ months: 400, payoffAchievable: false, monthlySchedule: long });
    const pay = selectPayExtra({
      comparison: comparison(never, never, never),
      strategy: "snowball",
      extraPayment: 10,
      startBalance: 2000,
    });
    expect(pay.paidOff).toBe(false);
    expect(pay.outcome).toEqual({ kind: "not-paid-off" });
    // Month 0 to month 360.
    expect(pay.rows).toHaveLength(361);
    expect(pay.rows.at(-1)).toEqual({ month: 360, scenario: 2359, minimum: 2359 });
    // 0, 12, 24 ... 360: 31 rows.
    expect(pay.yearRows).toHaveLength(31);
  });

  it("a chosen order that never clears and has no row for a month draws 0 there", () => {
    const gap = result({
      months: 2,
      payoffAchievable: false,
      monthlySchedule: [row(1, 900)],
    });
    const pay = selectPayExtra({
      comparison: comparison(gap, gap, minimumOnly),
      strategy: "avalanche",
      extraPayment: 10,
      startBalance: 1000,
    });
    // Its schedule has one row, so only the minimum run sets the length (6). Month 2 onwards has
    // no row and the run never clears: drawn as 0.
    expect(pay.rows.map((r) => r.scenario)).toEqual([1000, 900, 0, 0, 0, 0, 0]);
  });

  it("a year's rows: every 12th month and the last, which may be the same", () => {
    const year = Array.from({ length: 24 }, (_, i) => row(i + 1, 24 - (i + 1)));
    const two = result({ months: 24, monthlySchedule: year });
    const pay = selectPayExtra({
      comparison: comparison(two, two, two),
      strategy: "avalanche",
      extraPayment: 0,
      startBalance: 24,
    });
    expect(pay.yearRows.map((r) => r.month)).toEqual([0, 12, 24]);
  });
});

describe("selectDebtPageFromRows", () => {
  it("the mobile Debt screen's one call: debts, sums, left over and Home's owed figure", () => {
    // A 0% card of 1,200 paying 100 and a current account 200 below zero. Consumer debt is the
    // card plus the overdraft: 1,400. Budget: 2,000 in, 1,500 rent out: 500 left over.
    const page = selectDebtPageFromRows({
      profile: null,
      accounts: [
        { id: "cur", name: "Current", type: "Current", balance: -200 },
        {
          id: "card",
          name: "Card",
          type: "Credit Card",
          balance: -1200,
          interestRate: 0,
          monthlyContribution: 100,
        },
      ],
      details: [],
      budgetEntries: [
        { id: "in", category: "income", name: "Pay", amount: 2000, isIncome: true },
        { id: "rent", category: "housing", name: "Rent", amount: 1500, isEssential: true },
      ],
      today: new Date("2026-12-02T12:00:00Z"),
    });
    expect(page.debts.map((d) => d.id)).toEqual(["card"]);
    expect(page).toMatchObject({
      hasDebts: true,
      payoffBalance: 1200,
      totalDebt: 1400,
      monthlyMinimumTotal: 100,
      overdrawnCurrentCount: 1,
      debtFreeDate: "December 2027",
      monthlySurplus: 500,
      monthlySurplusLeavesOut: null,
      consumerDebtTotal: 1400,
    });
    // The overdrawn current account is listed read-only, not as a payoff debt: 200 below zero.
    // The list adds up to the hero: 1,200 (card) + 200 (overdrawn) = 1,400.
    expect(page.overdrawnAccounts).toEqual([
      { id: "cur", name: "Current", overdrawn: 200, limit: null },
    ]);
    const listed =
      page.debts.reduce((sum, d) => sum + (d.balance ?? 0), 0) +
      page.overdrawnAccounts.reduce((sum, a) => sum + a.overdrawn, 0);
    expect(listed).toBe(1400);
    expect(page.savedComparison.minimumOnly.months).toBe(12);
  });

  it("no rows at all: no debts, no left over, nothing owed", () => {
    const page = selectDebtPageFromRows({ today: new Date("2026-12-02T12:00:00Z") });
    expect(page).toMatchObject({
      debts: [],
      hasDebts: false,
      totalDebt: 0,
      monthlySurplus: null,
      consumerDebtTotal: null,
      overdrawnCurrentCount: 0,
      overdrawnAccounts: [],
    });
  });
});

describe("debtPageOverdrawnAccounts", () => {
  it("lists current accounts below zero with their limit, at the user's share", () => {
    // Sole, 120.50 below zero with a 500 limit: 120.50 overdrawn, limit 500.
    // Joint at 50%, 300 below zero with a 1,000 limit: 300 x 50% = 150 overdrawn; the limit is
    // the bank's, kept whole at 1,000.
    // In credit (+40) and exactly 0: not listed. A savings account is never listed. A card is a
    // payoff debt, not an overdrawn account.
    const rows = debtPageOverdrawnAccounts(
      [
        { id: "a", name: "Everyday", type: "Current", balance: -120.5, creditLimit: 500 },
        {
          id: "b",
          name: "Joint",
          type: "Current",
          balance: -300,
          creditLimit: 1000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "c", name: "Bills", type: "Current", balance: 40, creditLimit: 250 },
        { id: "d", name: "Zero", type: "Current", balance: 0 },
        { id: "e", name: "Pot", type: "Saving", balance: -10 },
        { id: "f", name: "Card", type: "Credit Card", balance: -900 },
      ],
      [],
    );
    expect(rows).toEqual([
      { id: "a", name: "Everyday", overdrawn: 120.5, limit: 500 },
      { id: "b", name: "Joint", overdrawn: 150, limit: 1000 },
    ]);
  });

  it("a limit of 0 or none is no limit", () => {
    const rows = debtPageOverdrawnAccounts(
      [
        { id: "a", name: "A", type: "Current", balance: -10, creditLimit: 0 },
        { id: "b", name: "B", type: "Current", balance: -20, creditLimit: null },
      ],
      [],
    );
    expect(rows.map((r) => r.limit)).toEqual([null, null]);
  });

  it("no rows lists nothing", () => {
    expect(debtPageOverdrawnAccounts(null, undefined)).toEqual([]);
  });
});

describe("debtTypeToAccountType", () => {
  it.each([
    ["credit_card", "Credit Card"],
    ["loan", "Loan"],
    ["car_finance", "Loan"],
    ["bnpl", "Loan"],
    [undefined, "Loan"],
  ] as const)("a %s debt is saved as a %s account", (type, account) => {
    expect(debtTypeToAccountType(type)).toBe(account);
  });
});
