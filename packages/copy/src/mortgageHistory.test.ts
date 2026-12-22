import { selectMortgageHistory } from "@flump/finance-engine/mortgage";
import type { MortgageHistory, MortgageHistoryAccount } from "@flump/finance-engine/mortgage";
import { describe, expect, it } from "vite-plus/test";
import {
  crossoverSentence,
  differenceLabel,
  differenceText,
  equityLabel,
  hideLabel,
  historySince,
  missingScheduleSentence,
  savingsLabel,
  scheduleSentence,
  signedText,
} from "./mortgageHistory.js";

/** A repayment mortgage recorded in January and April 2026, beside a savings account. */
function history(over: MortgageHistoryAccount = {}): MortgageHistory {
  const made = selectMortgageHistory({
    accounts: [
      {
        id: "m1",
        type: "Mortgage",
        balance: -98_600,
        repaymentType: "repayment",
        interestRate: 6,
        monthlyContribution: 1000,
        ...over,
      },
      { id: "s1", type: "Savings", balance: 101_000 },
    ],
    details: [
      { accountId: "m1", year: 2026, month: 1, value: -100_000 },
      { accountId: "m1", year: 2026, month: 4, value: -98_600 },
      { accountId: "s1", year: 2026, month: 1, value: 50_000 },
      { accountId: "s1", year: 2026, month: 4, value: 101_000 },
    ],
    mortgageId: "m1",
    currentMonth: "2026-04",
  });
  if (!made) {
    throw new Error("The example needs two recorded months");
  }
  return made;
}

/** The example with its two savings months replaced, to reach each sentence. */
function reached(first: string | null, crossover: string | null): MortgageHistory {
  const base = history();
  const { savings } = base;
  const month = savings?.firstReached;
  if (!savings || !month) {
    throw new Error("The example's savings reach the balance");
  }
  return {
    ...base,
    savings: {
      ...savings,
      firstReached: first === null ? null : { ...month, month: first },
      crossover: crossover === null ? null : { ...month, month: crossover },
    },
  };
}

const pounds = (value: number) => `£${value}`;

describe("the Mortgage page's recorded balances words", () => {
  it("the start, the labels and the drawer's closing words", () => {
    expect(historySince("2026-01")).toBe("Recorded each month since January 2026.");
    expect(differenceLabel("2026-04")).toBe("Difference in April 2026");
    expect(equityLabel("2026-04")).toBe("Equity in April 2026");
    expect(savingsLabel("2026-04")).toBe("Savings in April 2026");
    expect(hideLabel("Show equity by month")).toBe("Hide equity by month");
  });

  it("the schedule sentence: repayment, interest-only and missing figures", () => {
    expect(scheduleSentence(history())).toBe(
      "The schedule starts from your balance recorded in January 2026 and uses today's saved interest rate and monthly payment for every month.",
    );
    expect(scheduleSentence(history({ repaymentType: "interest-only" }))).toBe(
      "Your mortgage is interest-only, so the schedule stays at the balance recorded in January 2026.",
    );
    expect(scheduleSentence(history({ interestRate: null }))).toBe(
      "There is no schedule to compare with, as your interest rate is not saved.",
    );
    expect(missingScheduleSentence(["rate", "payment"])).toBe(
      "There is no schedule to compare with, as your interest rate and monthly payment are not saved.",
    );
  });

  it("when savings first reached the balance", () => {
    expect(crossoverSentence(reached(null, null))).toBe(
      "Your savings were below your mortgage balance in every month shown.",
    );
    expect(crossoverSentence(reached("2026-02", "2026-02"))).toBe(
      "Your savings first reached your mortgage balance in February 2026.",
    );
    expect(crossoverSentence(reached("2026-02", null))).toBe(
      "Your savings first reached your mortgage balance in February 2026, a month where not every balance was recorded.",
    );
    expect(crossoverSentence(reached("2026-02", "2026-04"))).toBe(
      "Your savings first reached your mortgage balance in February 2026, a month where not every balance was recorded. With every balance recorded, they first reached it in April 2026.",
    );
    expect(crossoverSentence({ ...history(), savings: null })).toBeNull();
  });

  it("the difference and the signed figure", () => {
    expect(differenceText(108, pounds)).toBe("£108 above the schedule");
    expect(differenceText(-100, pounds)).toBe("£100 below the schedule");
    expect(differenceText(0, pounds)).toBe("The same as the schedule");
    expect(signedText(-100, pounds)).toBe("−£100");
    expect(signedText(108, pounds, true)).toBe("+£108");
    expect(signedText(108, pounds)).toBe("£108");
    expect(signedText(0, pounds, true)).toBe("£0");
  });
});
