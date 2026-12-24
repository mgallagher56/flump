// @vitest-environment node
import {
  estimateChildBenefit,
  getUkTaxYearRules,
  SAMPLE_HOUSEHOLDS,
  selectPayoffGoal,
} from "@flump/finance-engine";
import { addBudgetMonths, budgetLinesInMonth } from "@flump/finance-engine/budget-dates";
import { describe, expect, it } from "vite-plus/test";
import { SAMPLE_DEBT, SAMPLE_PAYSLIP } from "../components/JourneySample/journeySamples";
import {
  EXAMPLE_ALLOWANCES,
  EXAMPLE_CHILD_BENEFIT,
  EXAMPLE_COUNTED,
  EXAMPLE_FINISH_BY,
  EXAMPLE_GOING_OUT,
  EXAMPLE_MONTHS_AHEAD,
  EXAMPLE_PAY,
  EXAMPLE_PAYOFF,
  EXAMPLE_YEAR,
} from "./areaChartsExample";
import { formatGbp } from "./pounds";

const { accounts, budget } = SAMPLE_HOUSEHOLDS.homeowner.fixture;
const balance = (type: string) =>
  Math.abs(Number(accounts.find((account) => account.type === type)?.balance ?? 0));
const amountOf = (rows: ReadonlyArray<{ name: string; amount: number }>, name: string) =>
  rows.find((row) => row.name === name)?.amount;

const paid = (name: string) => budget.find((entry) => entry.name === name)?.amount;

describe("Accounts", () => {
  it("ends the year on what the counted parts come to, less the card and the loan", () => {
    const { points, change } = EXAMPLE_YEAR;
    expect(points).toHaveLength(12);
    expect(points[11]?.y).toBe(40_000);
    expect((points[11]?.y ?? 0) - (points[0]?.y ?? 0)).toBe(change);
    const counted = EXAMPLE_COUNTED.filter(({ counts }) => counts !== false);
    const total = counted.reduce((sum, { amount }) => sum + amount, 0);
    expect(total - balance("Credit Card") - balance("Loan")).toBe(40_000);
  });

  it("counts the household's own balances", () => {
    expect(amountOf(EXAMPLE_COUNTED, "Home minus its mortgage")).toBe(
      balance("Property") - balance("Mortgage"),
    );
    expect(amountOf(EXAMPLE_COUNTED, "Pension")).toBe(balance("Pension"));
    expect(amountOf(EXAMPLE_COUNTED, "Cash and savings")).toBe(balance("Saving"));
  });
});

describe("Budget", () => {
  it("splits the household's costs, with savings apart", () => {
    expect(EXAMPLE_GOING_OUT.map(({ amount }) => amount)).toEqual([
      paid("Mortgage payment"),
      paid("Card and loan payments"),
      paid("Council tax and energy"),
      paid("Groceries"),
      paid("Going out"),
    ]);
  });

  it("works each month out from the costs that count in it", () => {
    const { from, months, now, starts, ends, points } = EXAMPLE_MONTHS_AHEAD;
    const lines = [
      { amount: starts.amount, startMonth: starts.month },
      { amount: ends.amount, endMonth: ends.month },
    ];
    const cost = (month: string) =>
      budgetLinesInMonth(lines, month).reduce((sum, line) => sum + line.amount, 0);
    const leftOver = Array.from(
      { length: months },
      (_, index) => now + cost(from) - cost(addBudgetMonths(from, index)),
    );
    expect(leftOver).toEqual([307, 307, 272, 272, 272, 300, 300, 300, 300, 300, 300, 300]);
    const drawn = leftOver.map((_, x) => points.filter((point) => point.x <= x).at(-1)?.y);
    expect(drawn).toEqual(leftOver);
  });
});

describe("Income", () => {
  it("is the example payslip, to the pound", () => {
    expect(EXAMPLE_PAY.reduce((sum, { amount }) => sum + amount, 0)).toBe(
      Math.round(SAMPLE_PAYSLIP.gross),
    );
    const worked = [SAMPLE_PAYSLIP.net, ...SAMPLE_PAYSLIP.rows.map((row) => row.amount)];
    for (const [index, { amount }] of EXAMPLE_PAY.entries()) {
      expect(Math.abs(amount - (worked[index] ?? 0))).toBeLessThan(1);
    }
  });

  it("draws the Child Benefit kept at each income", () => {
    const { children, taxYear, points } = EXAMPLE_CHILD_BENEFIT;
    for (const { x, y } of points) {
      const kept = estimateChildBenefit({ children, higherIncome: x, taxYear }).charge?.left;
      expect(Math.floor(kept ?? -1), formatGbp(x)).toBe(y);
    }
  });
});

describe("Savings and retirement", () => {
  it("measures against the tax year's own allowances", () => {
    expect(amountOf(EXAMPLE_ALLOWANCES, "ISA allowance")).toBe(4200);
    expect(EXAMPLE_ALLOWANCES[0]?.of).toBe(getUkTaxYearRules("2026/27").isaAllowance);
    // GOV.UK, 2026/27: £1,000 for a basic rate taxpayer, and £500 of dividends.
    expect(EXAMPLE_ALLOWANCES.map((row) => row.of)).toEqual([20_000, 1000, 500]);
  });
});

describe("Debt and borrowing", () => {
  it("draws the engine's balances for both payments, and the months they end", () => {
    const { owed, now, more, extra } = EXAMPLE_PAYOFF;
    expect([now.points[0]?.y, more.points[0]?.y]).toEqual([owed, owed]);
    for (const { x, y } of now.points) {
      expect(Math.round(SAMPLE_DEBT.points[x]?.value ?? -1)).toBe(y);
    }
    for (const { x, y } of more.points) {
      expect(Math.round(SAMPLE_DEBT.extra.values[x] ?? -1)).toBe(y);
    }
    expect([now.monthly, more.monthly]).toEqual([SAMPLE_DEBT.monthly, SAMPLE_DEBT.monthly + extra]);
    expect([now.ends, more.ends]).toEqual([SAMPLE_DEBT.endLabel, SAMPLE_DEBT.extra.endLabel]);
  });

  it("works out each payment as the app's paid-off-by month does", () => {
    const { bars, balance: owed, rate } = EXAMPLE_FINISH_BY;
    const needed = ["2027-12-01", "2028-12-01", "2029-12-01"].map((targetDate) => {
      const goal = selectPayoffGoal({
        debt: {
          id: "card",
          name: "Credit card",
          balance: owed,
          apr: rate,
          monthlyPayment: 40,
          promoZeroPercentUntil: null,
        },
        targetDate,
        now: new Date("2026-12-15T12:00:00Z"),
      });
      return goal.status === "plan" ? goal.monthlyNeeded : null;
    });
    expect(needed).toEqual(bars.map(({ value }) => value));
  });
});
