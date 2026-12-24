import { selectSavingsForecast, TODAYS_MONEY_INFLATION } from "@flump/finance-engine/savings";
import { describe, expect, it } from "vite-plus/test";
import {
  acrossAccounts,
  assumedReturnLine,
  assumesPaidIn,
  atRate,
  breathingRoomLine,
  depositOutcomeText,
  depositRateNote,
  editAccount,
  estimatedBalanceIn,
  forecastAssumption,
  forecastChartSummary,
  forecastFigure,
  forecastOutcomeText,
  formatEstimate,
  formatReturn,
  goalSentence,
  interestAt,
  inYears,
  overallLabel,
  rateRange,
  reachedByLabel,
  RETURNS,
  savingsTypeLabel,
  stillToSave,
  unreliableSentence,
  yearLabel,
} from "./savings.js";

const typed = { monthly: 0, rate: 5, years: 1, todaysMoney: false, goal: null };

/** What the estimate assumes at this rate, £250 a month going in, in today's money. */
const inTodaysMoney = (rate: number | null) => {
  const values = { ...typed, monthly: 250, rate, todaysMoney: true };
  return forecastAssumption(selectSavingsForecast(values, 10_000), values, null);
};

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

  it("puts the forecast into words", () => {
    expect(formatEstimate(35_600)).toBe("~£35,600");
    expect(formatEstimate(206_349)).toBe("~£206,000");
    expect(formatEstimate(-2310)).toBe("−~£2,310");
    expect(estimatedBalanceIn(5)).toBe("Estimated balance in 5 years");
    expect(inYears(1)).toBe("In 1 year");
  });

  // £10,000 for a year: £10,400 at 4%, £10,500 at 5% and £10,600 at 6%.
  const ranged = selectSavingsForecast(typed, 10_000);
  const noRate = { ...typed, monthly: 250, rate: null };
  // 10,000 + 12 × 250 = £13,000.
  const single = selectSavingsForecast(noRate, 10_000);

  it("gives the result as a range, or one estimate without a rate", () => {
    expect(forecastFigure(ranged)).toBe("£10,400 to £10,600");
    expect(forecastFigure(single)).toBe("~£13,000");
    expect(forecastOutcomeText(ranged, 1)).toBe("£10,400 to £10,600 in 1 year");
    expect(forecastOutcomeText(single, 1)).toBe("~£13,000 in 1 year");
    expect(forecastOutcomeText(selectSavingsForecast({ ...typed, rate: 0 }, 10_000), 1)).toBe(
      "Add a monthly amount or an interest rate to see how your savings could grow.",
    );
  });

  it("puts the line and the band in the chart's text alternative", () => {
    expect(forecastChartSummary(true, false)).toBe(
      "Estimated balance each year, with interest added monthly, as a dotted line with its range shaded.",
    );
    expect(forecastChartSummary(false, true)).toBe(
      "Estimated balance each year in today's money, with interest added monthly.",
    );
  });

  const NOT_BEST_OR_WORST =
    "The range comes from those two rates. It is not a best or worst case, and investments can fall in value.";

  it("says what the estimate assumes", () => {
    expect(forecastAssumption(ranged, typed, 5)).toBe(
      `Assumes nothing paid in and a rate between 4% and 6%. The dotted line uses the average of the rates you saved, 5%. ${NOT_BEST_OR_WORST}`,
    );
    expect(forecastAssumption(ranged, { ...typed, monthly: 250 }, 4.1)).toBe(
      `Assumes the monthly amount set here and a rate between 4% and 6%. The dotted line uses the rate you set, 5%. ${NOT_BEST_OR_WORST}`,
    );
    expect(forecastAssumption(single, noRate, null)).toBe(
      "Assumes the monthly amount set here and no interest. Add a rate to see a range.",
    );
    expect(forecastAssumption(selectSavingsForecast(typed, 5), typed, null)).toBe(
      "Assumes nothing paid in and a rate of 5%.",
    );
  });

  it("adds what today's money allows for, and where growth only matches inflation", () => {
    const allows = `Shown in today's money, allowing for ${TODAYS_MONEY_INFLATION}% a year inflation.`;
    expect(
      inTodaysMoney(TODAYS_MONEY_INFLATION + 3).endsWith(`${NOT_BEST_OR_WORST} ${allows}`),
    ).toBe(true);
    expect(
      inTodaysMoney(TODAYS_MONEY_INFLATION + 0.5).endsWith(
        `${allows} The low end assumes growth only matches inflation.`,
      ),
    ).toBe(true);
    // At inflation itself the line has no real growth either.
    expect(
      inTodaysMoney(TODAYS_MONEY_INFLATION).endsWith(
        `${allows} The low end and the dotted line assume growth only matches inflation.`,
      ),
    ).toBe(true);
    // With no rate the balance is only what goes in, so it keeps its worth.
    expect(inTodaysMoney(null)).toBe(
      `Assumes the monthly amount set here and growth that only matches inflation. ${allows}`,
    );
    // A point under inflation, both ends are held at no real growth, so there is no range.
    expect(inTodaysMoney(TODAYS_MONEY_INFLATION - 1)).toBe(
      `Assumes the monthly amount set here and a rate of ${TODAYS_MONEY_INFLATION - 1}%. ${allows} It assumes growth only matches inflation.`,
    );
  });

  it("names the rates of the yearly figures", () => {
    expect(atRate(4.1)).toBe("At 4.1%");
    expect(ranged.range ? rateRange(ranged.range) : null).toBe("At 4% to 6%");
    expect(interestAt(4.1)).toBe("Interest at 4.1%");
    expect(interestAt(null)).toBe("Interest");
  });

  it("says each goal result, at the line's rate", () => {
    expect(goalSentence(null, 50, 4)).toBeNull();
    expect(goalSentence({ status: "reached" }, 50, 4)).toBe(
      "Your starting amount is already above your goal.",
    );
    expect(goalSentence({ status: "months", months: 42 }, 50, 4.1)).toBe(
      "Estimated time to reach your goal at 4.1%: 3 years 6 months",
    );
    expect(goalSentence({ status: "months", months: 42 }, 50, null)).toBe(
      "Estimated time to reach your goal: 3 years 6 months",
    );
    expect(goalSentence({ status: "not-reached" }, 50, 4.1)).toBe(
      "At 4.1%, this estimate does not reach your goal within 50 years.",
    );
    expect(goalSentence({ status: "not-reached" }, 50, null)).toBe(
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
