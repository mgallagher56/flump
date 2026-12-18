import { describe, expect, it } from "vite-plus/test";
import {
  canAccountTakePayoffGoal,
  isPayoffGoal,
  payoffGoalDebtFromAccount,
  payoffGoalLines,
  payoffGoalTitle,
  selectPayoffGoal,
} from "./debt-payoff-goal.js";
import type { PayoffGoalDebt } from "./debt-payoff-goal.js";

// Midday on 15 December 2026, UK time: this month is December 2026.
const NOW = new Date("2026-12-15T12:00:00Z");
const pounds = (value: number): string => `£${value.toLocaleString("en-GB")}`;

const debt = (over: Partial<PayoffGoalDebt> = {}): PayoffGoalDebt => ({
  id: "d1",
  name: "Card",
  balance: 1200,
  apr: 0,
  monthlyPayment: null,
  ...over,
});

describe("canAccountTakePayoffGoal", () => {
  it("takes cards, loans and mortgages, and no other type", () => {
    expect(canAccountTakePayoffGoal("Credit Card")).toBe(true);
    expect(canAccountTakePayoffGoal("Loan")).toBe(true);
    expect(canAccountTakePayoffGoal("Mortgage")).toBe(true);
    expect(canAccountTakePayoffGoal("Student Loan")).toBe(false);
    expect(canAccountTakePayoffGoal("Saving")).toBe(false);
    expect(canAccountTakePayoffGoal("Current")).toBe(false);
    expect(canAccountTakePayoffGoal(undefined)).toBe(false);
  });
});

describe("isPayoffGoal", () => {
  it("is a date with no amount on a debt", () => {
    expect(isPayoffGoal({ targetAmount: null, targetDate: "2027-06-01" }, "Loan")).toBe(true);
    expect(isPayoffGoal({ targetDate: "2027-06-01" }, "Mortgage")).toBe(true);
  });

  it("is not an older goal with an amount, a goal without a date, or a savings goal", () => {
    expect(isPayoffGoal({ targetAmount: 500, targetDate: "2027-06-01" }, "Loan")).toBe(false);
    expect(isPayoffGoal({ targetAmount: null, targetDate: null }, "Loan")).toBe(false);
    expect(isPayoffGoal({ targetAmount: null, targetDate: "" }, "Loan")).toBe(false);
    expect(isPayoffGoal({ targetAmount: null, targetDate: "2027-06-01" }, "Saving")).toBe(false);
  });
});

describe("payoffGoalDebtFromAccount", () => {
  it("reads the whole stored debt: minus the amount owed becomes positive", () => {
    expect(
      payoffGoalDebtFromAccount({
        id: "a",
        name: "Loan",
        balance: "-2500.50",
        interestRate: "6.9",
        monthlyContribution: 120,
        promoZeroPercentUntil: null,
      }),
    ).toEqual({
      id: "a",
      name: "Loan",
      balance: 2500.5,
      apr: 6.9,
      monthlyPayment: 120,
      promoZeroPercentUntil: null,
    });
  });

  it("leaves an unset rate unknown and a £0 payment unsaved", () => {
    const read = payoffGoalDebtFromAccount({
      balance: -100,
      interestRate: null,
      monthlyContribution: 0,
    });
    expect(read.apr).toBeNull();
    expect(read.monthlyPayment).toBeNull();
    // 0% is a saved rate, not an unknown one.
    expect(payoffGoalDebtFromAccount({ balance: -100, interestRate: 0 }).apr).toBe(0);
  });
});

describe("selectPayoffGoal", () => {
  it("at 0% splits the balance over the months left", () => {
    // December 2026 to December 2027: 12 payments. £1,200 / 12 = £100, no interest.
    expect(selectPayoffGoal({ debt: debt(), targetDate: "2027-12-01", now: NOW })).toEqual({
      status: "plan",
      months: 12,
      monthlyNeeded: 100,
      interest: 0,
      monthlyNow: null,
      extraNeeded: null,
      nowClearsBy: null,
      revertAssumed: false,
    });
  });

  it("rounds up to the pound so the payment clears it", () => {
    // £1,000 over 3 months at 0% is £333.33 a month: £333 leaves £1 owing, so £334.
    const outcome = selectPayoffGoal({
      debt: debt({ balance: 1000 }),
      targetDate: "2027-03-31",
      now: NOW,
    });
    expect(outcome).toMatchObject({ status: "plan", months: 3, monthlyNeeded: 334 });
  });

  it("charges the month's interest: one month at 12% APR", () => {
    // 1% a month: £1,000 grows to £1,010, all paid in January.
    const outcome = selectPayoffGoal({
      debt: debt({ balance: 1000, apr: 12 }),
      targetDate: "2027-01-01",
      now: NOW,
    });
    expect(outcome).toMatchObject({ months: 1, monthlyNeeded: 1010, interest: 10 });
  });

  it("finds the least whole-pound payment over two months at 12% APR", () => {
    // Month 1: 1,000 + 10 interest - P. Month 2: (1,010 - P) x 1.01 <= P, so
    // P >= 1,020.10 / 2.01 = 507.51, which is £508. Check £508: month 2 owes 502 + 5.02 = 507.02,
    // cleared. £507: 503 + 5.03 = 508.03, not cleared. Interest 10 + 5.02 = 15.02.
    const outcome = selectPayoffGoal({
      debt: debt({ balance: 1000, apr: 12 }),
      targetDate: "2027-02-01",
      now: NOW,
    });
    expect(outcome).toMatchObject({ months: 2, monthlyNeeded: 508, interest: 15.02 });
  });

  it("compares with the saved payment when it falls short", () => {
    // £1,200 at 0% by December 2027 takes £100; £50 saved is £50 short and clears it in
    // 24 months, December 2028.
    expect(
      selectPayoffGoal({ debt: debt({ monthlyPayment: 50 }), targetDate: "2027-12-01", now: NOW }),
    ).toMatchObject({
      monthlyNeeded: 100,
      monthlyNow: 50,
      extraNeeded: 50,
      nowClearsBy: { month: 12, year: 2028 },
    });
  });

  it("says when the saved payment already covers it", () => {
    // £150 a month clears £1,200 in 8 months: August 2027. Nothing extra.
    expect(
      selectPayoffGoal({ debt: debt({ monthlyPayment: 150 }), targetDate: "2027-12-01", now: NOW }),
    ).toMatchObject({ extraNeeded: 0, nowClearsBy: { month: 8, year: 2027 } });
  });

  it("says the payment at the edge needs nothing extra", () => {
    // Exactly £100 saved, £100 needed.
    expect(
      selectPayoffGoal({ debt: debt({ monthlyPayment: 100 }), targetDate: "2027-12-01", now: NOW }),
    ).toMatchObject({ extraNeeded: 0, nowClearsBy: { month: 12, year: 2027 } });
  });

  it("charges the assumed rate once a 0% deal ends and says so", () => {
    // 0% until 1 February 2027, then the assumed 24.9% with no saved rate after it.
    // Month 1 (January) is free; month 2 (February) is charged, so the payment is above
    // £1,200 / 2 = £600.
    const outcome = selectPayoffGoal({
      debt: debt({ promoZeroPercentUntil: "2027-02-01" }),
      targetDate: "2027-02-01",
      now: NOW,
    });
    expect(outcome).toMatchObject({ months: 2, revertAssumed: true });
    expect(outcome.status === "plan" && outcome.monthlyNeeded).toBeGreaterThan(600);
  });

  it("this month or an earlier one has passed", () => {
    expect(selectPayoffGoal({ debt: debt(), targetDate: "2026-12-31", now: NOW })).toEqual({
      status: "date-passed",
    });
    expect(selectPayoffGoal({ debt: debt(), targetDate: "2025-01-01", now: NOW }).status).toBe(
      "date-passed",
    );
  });

  it("needs a rate, a balance and a date", () => {
    expect(
      selectPayoffGoal({ debt: debt({ apr: null }), targetDate: "2027-12-01", now: NOW }).status,
    ).toBe("no-apr");
    expect(
      selectPayoffGoal({ debt: debt({ balance: 0 }), targetDate: "2027-12-01", now: NOW }).status,
    ).toBe("paid-off");
    expect(selectPayoffGoal({ debt: debt(), targetDate: null, now: NOW }).status).toBe("no-date");
    expect(selectPayoffGoal({ debt: debt(), targetDate: "June", now: NOW }).status).toBe("no-date");
  });
});

describe("payoffGoalLines", () => {
  it("says the payment and the shortfall against the saved payment", () => {
    const outcome = selectPayoffGoal({
      debt: debt({ monthlyPayment: 50 }),
      targetDate: "2027-12-01",
      now: NOW,
    });
    expect(payoffGoalLines(outcome, "2027-12-01", pounds)).toEqual([
      "To clear it by December 2027: about £100 a month for 12 months, with about £0 in interest.",
      "That is £50 a month more than the £50 saved as your payment.",
    ]);
  });

  it("says when the saved payment clears it, and when it never does", () => {
    const covered = selectPayoffGoal({
      debt: debt({ monthlyPayment: 150 }),
      targetDate: "2027-12-01",
      now: NOW,
    });
    expect(payoffGoalLines(covered, "2027-12-01", pounds)[1]).toBe(
      "Your saved payment of £150 clears it around August 2027.",
    );
    // £10 a month on £1,200 at 12% never covers the £12 of interest.
    const never = selectPayoffGoal({
      debt: debt({ apr: 12, monthlyPayment: 10 }),
      targetDate: "2027-12-01",
      now: NOW,
    });
    expect(payoffGoalLines(never, "2027-12-01", pounds).at(-1)).toBe(
      "At your saved payment it is not cleared within 50 years.",
    );
  });

  it("says one month in the singular", () => {
    const outcome = selectPayoffGoal({ debt: debt(), targetDate: "2027-01-01", now: NOW });
    expect(payoffGoalLines(outcome, "2027-01-01", pounds)[0]).toBe(
      "To clear it by January 2027: about £1,200 a month for 1 month, with about £0 in interest.",
    );
  });

  it("says what is missing without a figure", () => {
    expect(payoffGoalLines({ status: "no-apr" }, "2027-01-01", pounds)).toEqual([
      "Add the interest rate to see the monthly payment it takes.",
    ]);
    expect(payoffGoalLines({ status: "date-passed" }, "2026-11-01", pounds)).toEqual([
      "November 2026 has passed. Pick a later month to see what it takes.",
    ]);
  });

  it("titles the goal by its month", () => {
    expect(payoffGoalTitle("2027-06-30")).toBe("Paid off by June 2027");
    expect(payoffGoalTitle(null)).toBe("Paid off by");
  });
});
