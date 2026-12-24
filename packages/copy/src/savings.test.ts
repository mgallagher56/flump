import { describe, expect, it } from "vite-plus/test";
import {
  acrossAccounts,
  assumedReturnLine,
  assumesPaidIn,
  breathingRoomLine,
  depositOutcomeText,
  depositRateNote,
  editAccount,
  estimatedBalanceIn,
  forecastChartSummary,
  forecastOutcomeText,
  formatEstimate,
  formatReturn,
  goalSentence,
  inYears,
  overallLabel,
  reachedByLabel,
  RETURNS,
  savingsTypeLabel,
  stillToSave,
  unreliableSentence,
  yearLabel,
  zoneBasis,
} from "./savings.js";

describe("the Savings page's words", () => {
  it("counts the accounts, one and several", () => {
    expect(acrossAccounts(1)).toBe("Across 1 savings or investment account");
    expect(acrossAccounts(3)).toBe("Across 3 savings and investment accounts");
  });

  it("says breathing room as Budget words it", () => {
    expect(breathingRoomLine("about 1 year")).toBe("Breathing room: about 1 year.");
  });

  it("says which rate the time to a target counts, or that it counts none", () => {
    expect(depositRateNote(4.1)).toBe("Includes interest at 4.1% a year.");
    expect(depositRateNote(0)).toBe("No interest is included, as no account has a rate.");
    expect(depositRateNote(null)).toBe("No interest is included, as no account has a rate.");
  });

  it("names an account's kind and edit control", () => {
    expect(savingsTypeLabel({ type: "Investment" })).toBe("Investment");
    expect(savingsTypeLabel({ type: "Saving" })).toBe("Savings");
    expect(savingsTypeLabel({ type: "Saving", accountSubtype: "cash_isa" })).toBe("Cash ISA");
    expect(editAccount("Cash ISA")).toBe("Edit Cash ISA");
  });

  it("formats returns and their labels", () => {
    expect(formatReturn(0.0412)).toBe("4.1%");
    expect(formatReturn(-0.05)).toBe("-5.0%");
    expect(formatReturn(-0.0004)).toBe("0.0%");
    expect(yearLabel(2025, 12)).toBe("2025");
    expect(yearLabel(2024, 1)).toBe("2024 (1 month)");
    expect(yearLabel(2024, 5)).toBe("2024 (5 months)");
    expect(overallLabel(14, true)).toBe("Overall, a year on average");
    expect(overallLabel(7, false)).toBe("Overall, over 7 months");
    expect(RETURNS.notEnough).toBe(
      "Not enough history yet: this needs at least 3 months of balances in a row.",
    );
  });

  it("says why recorded balances give no figure", () => {
    expect(
      unreliableSentence({
        status: "unreliable",
        reason: "contribution-not-reflected",
        monthlyContribution: 500,
      }),
    ).toBe(
      "Not enough reliable history. The balances recorded do not show the £500 paid in each month. Check the monthly contribution on this account.",
    );
    expect(
      unreliableSentence({
        status: "unreliable",
        reason: "implausible-month",
        monthlyContribution: 0,
        month: { from: { year: 2026, month: 2 }, to: { year: 2026, month: 3 } },
      }),
    ).toBe(
      "Not enough reliable history. The balance changes by more than 25% in one month between February 2026 and March 2026. Check the balances recorded for those months.",
    );
    expect(
      unreliableSentence({
        status: "unreliable",
        reason: "implausible-month",
        monthlyContribution: 0,
      }),
    ).toBe(
      "Not enough reliable history. The balance changes by more than 25% in one month. Check the balances recorded for those months.",
    );
  });

  it("states what is assumed", () => {
    expect(assumesPaidIn(200)).toBe("Assumes £200 paid in each month, your monthly contribution.");
    expect(assumesPaidIn(0)).toBe("Assumes nothing paid in, as no monthly contribution is set.");
    expect(assumedReturnLine(5)).toBe(
      "The estimated annual return you set for this account is 5%.",
    );
    expect(assumedReturnLine(4.125)).toBe(
      "The estimated annual return you set for this account is 4.13%.",
    );
  });

  it("says what the estimate starts from", () => {
    expect(zoneBasis(17_600, 300)).toBe(
      "Starting from your savings of £17,600 and £300 a month going in.",
    );
    expect(zoneBasis(3200, null)).toBe("Starting from your savings of £3,200.");
  });

  it("puts the forecast into words", () => {
    expect(formatEstimate(35_600)).toBe("~£35,600");
    expect(formatEstimate(206_349)).toBe("~£206,000");
    expect(formatEstimate(-2310)).toBe("−~£2,310");
    expect(estimatedBalanceIn(5)).toBe("Estimated balance in 5 years");
    expect(inYears(1)).toBe("In 1 year");
    expect(forecastChartSummary(true)).toBe(
      "Estimated balance each year in today's money, with interest added monthly.",
    );
    expect(forecastChartSummary(false)).toBe(
      "Estimated balance each year, with interest added monthly.",
    );
    const points = { points: [], paidIn: 0, interest: 0, effectiveRate: 0 };
    expect(forecastOutcomeText({ ...points, final: 25_400, flat: false }, 5)).toBe(
      "~£25,400 in 5 years",
    );
    expect(forecastOutcomeText({ ...points, final: 25_400, flat: true }, 5)).toBe(
      "Add a monthly amount or an interest rate to see how your savings could grow.",
    );
  });

  it("says each goal result", () => {
    expect(goalSentence(null, 50)).toBeNull();
    expect(goalSentence({ status: "reached" }, 50)).toBe(
      "Your starting amount is already above your goal.",
    );
    expect(goalSentence({ status: "months", months: 42 }, 50)).toBe(
      "Estimated time to reach your goal: 3 years 6 months",
    );
    expect(goalSentence({ status: "not-reached" }, 50)).toBe(
      "This estimate does not reach your goal within 50 years.",
    );
  });

  it("says each time-to-target result", () => {
    expect(depositOutcomeText({ kind: "empty" })).toBe("Enter a target amount to see an estimate.");
    expect(depositOutcomeText({ kind: "reached" })).toBe(
      "Your starting amount already meets this target.",
    );
    expect(depositOutcomeText({ kind: "not-reachable" })).toBe(
      "With no monthly saving, this target is not reached in this estimate.",
    );
    expect(depositOutcomeText({ kind: "not-within", years: 50 })).toBe(
      "This estimate does not reach your target within 50 years.",
    );
    expect(
      depositOutcomeText({ kind: "months", months: 8, target: 20_000, stillToSave: 2400 }),
    ).toBe("Estimated time to reach target: 8 months");
    expect(stillToSave(2400)).toBe("Still to save: £2,400.");
    expect(reachedByLabel({ year: 2027, month: 7 })).toBe("Jul 2027");
  });
});
