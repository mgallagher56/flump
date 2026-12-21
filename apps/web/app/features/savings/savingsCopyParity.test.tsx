// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { depositOutcome, selectSavingsForecast } from "@flump/finance-engine";
import type {
  DepositOutcome,
  DepositTimelineValues,
  GoalResult,
  RecordedReturnResult,
  SavingsForecastValues,
  SavingsProjection,
} from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  formatReturn,
  overallLabel,
  RECORDED_RETURN_HEADING,
  yearLabel,
} from "~/components/accounts/RecordedReturn/RecordedReturn";
import {
  DEPOSIT_EMPTY_TEXT,
  depositRateNote,
  DEPOSIT_OUTCOME_LABEL,
  depositOutcomeText,
} from "./components/DepositTimeline/DepositTimeline";
import { FORECAST_PROMPT, forecastOutcomeText } from "./components/SavingsForecast/SavingsForecast";
import {
  INTEREST_LABEL,
  ISA_NONE,
  KPI_PROMPT_TITLE,
} from "./components/SavingsSummaryCards/SavingsSummaryCards";

/**
 * The mobile Savings screen says what web's Savings page says (E12 S12, plan 9.10e). The app keeps
 * its words in `apps/mobile/src/copy/savings.ts`; this test, run by web's suite so a web-only change
 * fails at once, pins them to web's own constants, functions and inline words. The mobile file sits
 * outside this project, so it is loaded by path (as `budgetCopyParity.test.tsx`). Where a web link
 * opens a page the app does not have, the app's words are web's with "on the website". The
 * mobile-only words are the list's sentence (the row is the edit control, as the Debt list's) and
 * the typed amount's "ballpark figure" hint, since the app has typed amounts in place of sliders.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobileSavings {
  SAVINGS: Words;
  SAVINGS_EMPTY: Words;
  SUMMARY: Words;
  LIST: Words;
  RETURNS: Words;
  ZONE: Words;
  FORECAST: Words;
  DEPOSIT: Words;
  formatEstimate(value: number): string;
  acrossAccounts(count: number): string;
  monthlyCaption(count: number): string;
  editAccount(name: string): string;
  savingsTypeLabel(account: { type?: string; accountSubtype?: string | null }): string;
  formatReturn(fraction: number): string;
  investmentReturnsSummary(count: number): string;
  yearLabel(year: number, months: number): string;
  overallLabel(months: number, annualised: boolean): string;
  unreliableSentence(result: Extract<RecordedReturnResult, { status: "unreliable" }>): string;
  assumesPaidIn(monthly: number): string;
  assumedReturnLine(percent: number): string;
  zoneSummary(announcement: string, total: number, monthly: number | null): string;
  estimatedBalanceIn(years: number): string;
  inYears(years: number): string;
  forecastChartSummary(todaysMoney: boolean): string;
  forecastOutcomeText(projection: SavingsProjection, years: number): string;
  goalSentence(goal: GoalResult | null, searchYears: number): string | null;
  depositOutcomeText(outcome: DepositOutcome): string;
  stillToSave(amount: number): string;
  reachedByLabel(month: { year: number; month: number }): string;
}

const load = async (): Promise<MobileSavings> => {
  const words: MobileSavings = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/savings.ts", MOBILE_SRC))
  );
  return words;
};

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const container = source("../../containers/savings/SavingsContainer.tsx");
const summary = source("./components/SavingsSummaryCards/SavingsSummaryCards.tsx");
const list = source("./components/SavingsAccountsList/SavingsAccountsList.tsx");
const returns = source("../../components/accounts/RecordedReturn/RecordedReturn.tsx");
const forecast = source("./components/SavingsForecast/SavingsForecast.tsx");
const deposit = source("./components/DepositTimeline/DepositTimeline.tsx");

describe("the mobile Savings screen says what web's Savings page says", () => {
  it("the page header, the add buttons and the empty state", async () => {
    const { SAVINGS, SAVINGS_EMPTY } = await load();
    expect(container).toContain(`title="${SAVINGS.title}"`);
    // The page's main action is a PageAction, labelled once for the section and header spots.
    expect(container).toContain(`label: "${SAVINGS.addAccount}"`);
    expect(container).toContain(`title="${SAVINGS_EMPTY.title}"`);
    expect(container).toContain(`description="${SAVINGS_EMPTY.description}"`);
    expect(container).toContain(`${SAVINGS_EMPTY.addAccount}\n`);
  });

  it("the hero, the strip and its one prompt", async () => {
    const m = await load();
    const s = m.SUMMARY;
    expect(summary).toContain(`label="${s.total}"`);
    expect(summary).toContain(
      'subline={`Across ${accountCount === 1 ? "1 savings or investment account" : `${accountCount} savings and investment accounts`}`}',
    );
    expect(m.acrossAccounts(1)).toBe("Across 1 savings or investment account");
    expect(m.acrossAccounts(3)).toBe("Across 3 savings and investment accounts");
    expect(summary).toContain(`label="${s.monthly}"`);
    expect(summary).toContain(`label="${s.isa}"`);
    expect(s.isaNone).toBe(ISA_NONE);
    expect(s.promptTitle).toBe(KPI_PROMPT_TITLE);
    expect(summary).toContain(`description: "${s.promptDescription}"`);
  });

  it("Your accounts: the heading, the kinds, the drawer and the edit name", async () => {
    const m = await load();
    expect(list).toContain(`title="${m.LIST.title}"`);
    expect(list).toContain(
      `(acc.type === "Investment" ? "${m.LIST.investment}" : "${m.LIST.savings}")`,
    );
    expect(m.savingsTypeLabel({ type: "Investment" })).toBe("Investment");
    expect(m.savingsTypeLabel({ type: "Saving" })).toBe("Savings");
    expect(m.savingsTypeLabel({ type: "Saving", accountSubtype: "cash_isa" })).toBe("Cash ISA");
    expect(list).toContain(`closedLabel="${m.LIST.showAll}"`);
    expect(list).toContain(`openLabel="${m.LIST.showFewer}"`);
    expect(list).toContain("aria-label={`Edit ${acc.name}`}");
    expect(m.editAccount("Cash ISA")).toBe("Edit Cash ISA");
  });

  // Web shows these on an investment account's own page (AccountDetails); the Savings page's
  // section left on 20 December 2026 (owner, S6).
  it("the recorded returns: heading, figures and every note", async () => {
    const m = await load();
    expect(m.RETURNS.heading).toBe(RECORDED_RETURN_HEADING);
    for (const fraction of [0.0412, -0.05, -0.0004, 0.12345]) {
      expect(m.formatReturn(fraction)).toBe(formatReturn(fraction));
    }
    expect(m.yearLabel(2025, 12)).toBe(yearLabel(2025, 12));
    expect(m.yearLabel(2024, 5)).toBe(yearLabel(2024, 5));
    expect(m.yearLabel(2024, 1)).toBe(yearLabel(2024, 1));
    expect(m.overallLabel(14, true)).toBe(overallLabel(14, true));
    expect(m.overallLabel(7, false)).toBe(overallLabel(7, false));
    expect(returns).toContain(
      "`Not enough history yet: this needs at least ${MIN_RECORDED_RETURN_MONTHS} months of balances in a row.`",
    );
    expect(m.RETURNS.notEnough).toBe(
      "Not enough history yet: this needs at least 3 months of balances in a row.",
    );
    expect(returns).toContain(`const UNRELIABLE_LEAD = "${m.RETURNS.unreliableLead}";`);
    expect(returns).toContain(
      "`The balances recorded do not show the ${formatMoney(result.monthlyContribution)} paid in each month. Check the monthly contribution on this account.`",
    );
    expect(
      m.unreliableSentence({
        status: "unreliable",
        reason: "contribution-not-reflected",
        monthlyContribution: 500,
      }),
    ).toBe(
      "Not enough reliable history. The balances recorded do not show the £500 paid in each month. Check the monthly contribution on this account.",
    );
    expect(returns).toContain(
      "`The balance changes by more than ${bound}% in one month${span}. Check the balances recorded for those months.`",
    );
    expect(returns).toContain(
      "` between ${monthYearLabel(result.month.from)} and ${monthYearLabel(result.month.to)}`",
    );
    expect(
      m.unreliableSentence({
        status: "unreliable",
        reason: "implausible-month",
        monthlyContribution: 0,
        month: { from: { year: 2026, month: 2 }, to: { year: 2026, month: 3 } },
      }),
    ).toBe(
      "Not enough reliable history. The balance changes by more than 25% in one month between February 2026 and March 2026. Check the balances recorded for those months.",
    );
    expect(returns).toContain(
      "`Assumes ${formatMoney(result.monthlyContribution)} paid in each month, your monthly contribution.`",
    );
    expect(m.assumesPaidIn(200)).toBe(
      "Assumes £200 paid in each month, your monthly contribution.",
    );
    expect(returns).toContain(`: "${m.RETURNS.assumesNothing}"`);
    expect(m.assumesPaidIn(0)).toBe(m.RETURNS.assumesNothing);
    expect(returns).toContain(
      "`The estimated annual return you set for this account is ${formatTypedRate(assumedAnnualReturn)}.`",
    );
    expect(m.assumedReturnLine(5)).toBe(
      "The estimated annual return you set for this account is 5%.",
    );
    expect(m.assumedReturnLine(4.125)).toBe(
      "The estimated annual return you set for this account is 4.13%.",
    );
  });

  it("the what-if zone: title, basis, show label, tools, summary and the website link", async () => {
    const m = await load();
    const z = m.ZONE;
    expect(container).toContain(`const SCENARIO_TITLE = "${z.title}";`);
    expect(container).not.toContain("basis=");
    expect(container).toContain(`showLabel="${z.show}"`);
    expect(container).toContain(`intro="${z.intro}"`);
    expect(container).toContain(`aria-label="${z.tools}"`);
    expect(container).toContain(`{ value: "forecast", label: "${z.forecast}" }`);
    expect(container).toContain(`{ value: "deposit", label: "${z.deposit}" }`);
    expect(container).toContain(`>${z.estimates}</Link>`);
    expect(container).toContain(
      "savingsZoneSummary(announcement, saved.total, saved.monthly, formatCurrency)",
    );
    expect(m.zoneSummary("", 17_600, 300)).toBe(
      "Starting from your savings of £17,600 and £300 a month going in.",
    );
    expect(m.zoneSummary("", 3200, null)).toBe("Starting from your savings of £3,200.");
    expect(m.zoneSummary("~£35,600 in 5 years", 17_600, 300)).toBe(
      "Your illustration: ~£35,600 in 5 years.",
    );
  });

  it("How it could grow: labels, options, result and outcome sentences", async () => {
    const m = await load();
    const f = m.FORECAST;
    expect(f.prompt).toBe(FORECAST_PROMPT);
    expect(forecast).toContain(`label="${f.monthly}"`);
    expect(forecast).toContain(`label="${f.rate}"`);
    expect(forecast).toContain(`label="${f.years}"`);
    expect(forecast).toContain(`unitSuffix=" ${f.yearsSuffix}"`);
    expect(forecast).toContain(`title="${f.options}"`);
    expect(forecast).toContain(`label="${f.todaysMoney}"`);
    expect(forecast).toContain(`term="${f.todaysMoneyTerm}"`);
    expect(forecast).toContain(
      "{`Allows for ${TODAYS_MONEY_INFLATION}% a year inflation, as the retirement plan does.`}",
    );
    expect(f.todaysMoneyInfo).toBe("Allows for 2% a year inflation, as the retirement plan does.");
    expect(forecast).toContain(`label="${f.goal}"`);
    expect(forecast).toContain(`${f.goalInfo}\n`);
    expect(forecast).toContain(`? "${f.goalReached}"`);
    expect(forecast).toContain(`<dt>${f.paidIn}</dt>`);
    expect(forecast).toContain(`<dt>${f.interest}</dt>`);
    expect(forecast).toContain(`caption="${f.tableCaption}"`);
    expect(forecast).toContain(`title="${f.chartTitle}"`);
    expect(forecast).toContain(`? "${f.flatSummary}"`);
    expect(forecast).toContain("label={`Estimated balance in ${formatYears(values.years)}`}");
    expect(m.estimatedBalanceIn(5)).toBe("Estimated balance in 5 years");
    expect(forecast).toContain("const endLabel = `In ${formatYears(values.years)}`;");
    expect(m.inYears(1)).toBe("In 1 year");
    expect(forecast).toContain(
      ': `Estimated balance each year${values.todaysMoney ? " in today\'s money" : ""}, with interest added monthly.`',
    );
    expect(m.forecastChartSummary(true)).toBe(
      "Estimated balance each year in today's money, with interest added monthly.",
    );
    // Mobile only: a typed amount in place of the slider, so the field says a guess will do.
    expect(f.monthlyHint).toBe("A ballpark figure is fine.");
    // The outcome sentence, through each app's path, for growing, flat and pay-rise-free values.
    const cases: Array<SavingsForecastValues> = [
      { monthly: 300, rate: 4.1, years: 5, todaysMoney: false, goal: null },
      { monthly: 300, rate: null, years: 1, todaysMoney: true, goal: 30_000 },
      { monthly: null, rate: null, years: 5, todaysMoney: false, goal: null },
    ];
    for (const values of cases) {
      const projection = selectSavingsForecast(values, 17_600).projection;
      expect(m.forecastOutcomeText(projection, values.years)).toBe(
        forecastOutcomeText(values, 17_600),
      );
    }
    expect(forecast).toContain(
      "`Estimated time to reach your goal: ${formatDuration(goalResult.months)}`",
    );
    expect(m.goalSentence({ status: "months", months: 42 }, 50)).toBe(
      "Estimated time to reach your goal: 3 years 6 months",
    );
    expect(forecast).toContain(
      "`This estimate does not reach your goal within ${formatYears(forecast.goalSearchYears)}.`",
    );
    expect(m.goalSentence({ status: "not-reached" }, 50)).toBe(
      "This estimate does not reach your goal within 50 years.",
    );
    expect(m.goalSentence({ status: "reached" }, 50)).toBe(f.goalReached);
    expect(m.goalSentence(null, 50)).toBeNull();
  });

  it("Time to a target: labels, result and every outcome sentence", async () => {
    const m = await load();
    const d = m.DEPOSIT;
    expect(d.empty).toBe(DEPOSIT_EMPTY_TEXT);
    expect(deposit).toContain(`label="${d.target}"`);
    expect(deposit).toContain(`label="${d.monthly}"`);
    expect(deposit).toContain(`{ label: "${d.reachedBy}", value:`);
    expect(deposit).toContain(
      "`Still to save: ${money(outcome.stillToSave)}. ${depositRateNote(annualRate)}`",
    );
    expect(m.stillToSave(2400)).toBe("Still to save: £2,400.");
    expect(m.reachedByLabel({ year: 2027, month: 7 })).toBe("Jul 2027");
    const cases: Array<DepositTimelineValues> = [
      { targetDeposit: null, monthlySaving: 300, startingAmount: 17_600 },
      { targetDeposit: 10_000, monthlySaving: 300, startingAmount: 17_600 },
      { targetDeposit: 20_000, monthlySaving: null, startingAmount: 17_600 },
      { targetDeposit: 20_000, monthlySaving: 300, startingAmount: 17_600 },
      // Past the 50-year search: 500,000 / 25 = 20,000 months.
      { targetDeposit: 500_000, monthlySaving: 25, startingAmount: 0 },
    ];
    // No rate: the phone counts no interest yet, so both apps agree on these.
    for (const values of cases) {
      expect(m.depositOutcomeText(depositOutcome(values))).toBe(depositOutcomeText(values));
    }
  });

  /**
   * The owner's 20 December 2026 Savings feedback (S2 to S7) changed web only; the phone's
   * Savings screen is a separate change. Each line pins what the phone still says and that web
   * no longer says it, so the gap is listed here and closes the moment either side moves.
   */
  it("web changes the phone has not had yet", async () => {
    const m = await load();
    // S2: the subtitle.
    expect(container).toContain(
      'description="Your balances, history, what you save each month and how it could grow."',
    );
    expect(container).not.toContain(`description="${m.SAVINGS.description}"`);
    // S3: the interest label.
    expect(INTEREST_LABEL).toBe("Interest earned over the next year");
    expect(m.SUMMARY.interest).toBe("Interest over the next 12 months");
    // S4: the strip's captions (the phone keeps them; web shows none).
    expect(summary).not.toContain("subtext=");
    expect(m.monthlyCaption(2)).toBe(m.SUMMARY.monthlyMany);
    expect(m.SUMMARY.isaCaption).toBe("From what you save each month, since 6 April");
    // S5: Your accounts has no description on web.
    expect(list).not.toContain("Select edit on an account");
    expect(m.LIST.description).toBe("Select an account to see or change its details.");
    // S6: the recorded returns section left web's Savings page; the phone still shows it.
    expect(container).not.toContain("InvestmentReturns");
    expect(m.investmentReturnsSummary(1)).toBe("1 investment account");
    // S7: Time to a target counts interest at the accounts' rate on web only.
    expect(DEPOSIT_OUTCOME_LABEL).toBe("Time to your target");
    expect(m.DEPOSIT.outcomeLabel).toBe("Time to your target, not counting interest");
    expect(container).toContain("annualRate={saved.seedRate}");
    expect(depositRateNote(4.1)).toBe("Includes interest at 4.1% a year.");
    expect(depositRateNote(null)).toBe("No interest is included, as no account has a rate.");
  });

  it("long-range estimates read as web's: three significant figures with a tilde", async () => {
    const m = await load();
    expect(m.formatEstimate(35_600)).toBe("~£35,600");
    expect(m.formatEstimate(206_349)).toBe("~£206,000");
  });
});
