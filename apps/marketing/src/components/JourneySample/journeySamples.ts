import {
  selectHeadlineFigures,
  calculateDebtSchedule,
  calculateWorkplacePensionContributions,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  PortfolioSnapshot,
  projectRealPotBalance,
  SAMPLE_AS_OF,
  SAMPLE_HOUSEHOLDS,
  sampleSelfEmployedFigures,
  workplacePensionFromProfile,
} from "@flump/finance-engine";
import type { DebtItem, SampleHousehold } from "@flump/finance-engine";
import { formatGbp, formatGbpHundreds } from "../CountUpFigure/figureFormats";

/*
 * Every figure the journey's samples show, from one sample household: the engine's "homeowner",
 * the sample household the marketing site uses throughout. Pure data (no React), so the server render and
 * the browser agree to the penny. Ported from prototype 11 (`shared/sampleData.ts` and
 * `p8/sceneData.ts`). Every figure is labelled "Example" where it is shown, in neutral ink: no
 * status colours, nothing celebrated, debt never red or rose (MK6).
 */

type Fixture = SampleHousehold["fixture"];

/** An account's balance as a number (fixture balances may be typed loosely). */
const balanceOf = (a?: { balance?: unknown }) => Number(a?.balance ?? 0);
const num = (value: unknown) => Number(value ?? 0);

const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const longMonthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export { formatGbp, formatGbpHundreds };

const monthDate = (year: number, monthIndex: number) => new Date(Date.UTC(year, monthIndex, 15));
/** The month the sample's figures are "now" (`SAMPLE_AS_OF`, November 2026), fixed. */
const NOW = { year: SAMPLE_AS_OF.getUTCFullYear(), month: SAMPLE_AS_OF.getUTCMonth() };

const sum = (entries: ReadonlyArray<{ amount: number }>) =>
  entries.reduce((total, entry) => total + entry.amount, 0);

/** A point on a sample chart: its value and the words a reader gets for it. */
export interface ChartPoint {
  readonly value: number;
  readonly label: string;
  /** The short tick under the chart. */
  readonly tick: string;
  /** When, as the marker's readout names it ("Nov", "March 2029"). */
  readonly when: string;
}

const month = (annual: number | null | undefined) => (annual ?? 0) / 12;

/** The example extra a month the debt sample compares against the minimum payments. */
const EXTRA_MONTHLY = 50;

/** The example number of years the pension sample looks ahead, as the example extra above. */
const RETIREMENT_YEARS = 30;

/**
 * Every figure the journey's samples show for one sample household. A missing account reads as
 * £0, and a figure the engine does not know is null.
 */
export function sampleFiguresFor(
  fixture: Fixture,
  pensionEmployerPercent: number | null = null,
  {
    extraMonthly = EXTRA_MONTHLY,
    retirementYears = RETIREMENT_YEARS,
  }: { extraMonthly?: number; retirementYears?: number } = {},
) {
  const snapshot = new PortfolioSnapshot(fixture.accounts, fixture.details);
  const headline = selectHeadlineFigures(fixture, { snapshot });
  const account = (type: string) => fixture.accounts.find((a) => a.type === type);
  const accounts = {
    savings: account("Saving"),
    pension: account("Pension"),
    home: account("Property"),
    mortgage: account("Mortgage"),
    creditCard: account("Credit Card"),
    loan: account("Loan"),
  } as const;
  const income = fixture.budget.filter((entry) => entry.isIncome);
  const outgoings = fixture.budget.filter((entry) => !entry.isIncome);

  /** The Home page's three figures, from the engine (null when the engine does not know one). */
  const home = {
    netWorth: headline.netWorth.netWorth,
    leftOverMonthly: headline.budget.status === "known" ? headline.budget.value.surplus : null,
    monthsOfCover:
      headline.monthsOfCover.status === "known" ? headline.monthsOfCover.value.months : null,
  } as const;

  /**
   * What you owe, as the app's Home strip shows it: the engine's consumer debt total (cards, loans
   * and overdrafts, the mortgage apart; null when there is none). Read from the engine, never summed
   * here.
   */
  const homeSummary = {
    owed: headline.consumerDebtTotal,
  } as const;

  /** The six account cards, what you have first, then what you owe. */
  const accountCards = [
    { id: "cash", name: "Cash and savings", amount: balanceOf(accounts.savings), owed: false },
    { id: "pension", name: "Pension", amount: balanceOf(accounts.pension), owed: false },
    { id: "home", name: "Home (your estimate)", amount: balanceOf(accounts.home), owed: false },
    { id: "mortgage", name: "Mortgage", amount: balanceOf(accounts.mortgage), owed: true },
    { id: "card", name: "Credit card", amount: balanceOf(accounts.creditCard), owed: true },
    { id: "loan", name: "Personal loan", amount: balanceOf(accounts.loan), owed: true },
  ] as const;

  /** Budget: each outgoing as a share of what comes in, laid end to end along one bar. */
  const budget = (() => {
    const comesIn = sum(income);
    let start = 0;
    const segments = outgoings.map((entry) => {
      const share = comesIn > 0 ? entry.amount / comesIn : 0;
      const segment = {
        id: entry.id,
        category: entry.category,
        label: entry.name,
        amount: entry.amount,
        start,
        share,
      };
      start += share;
      return segment;
    });
    return { comesIn, leftOver: comesIn - sum(outgoings), segments, leftOverStart: start };
  })();

  /** The payslip: the engine's take-home breakdown for the sample salary, one month of it. */
  const payslip = (() => {
    const salary = fixture.profile.annualSalary ?? 0;
    const takeHome = headline.takeHome.status === "known" ? headline.takeHome.value : null;
    const gross = salary / 12;
    const rows = [
      { id: "tax", label: "Income Tax", amount: month(takeHome?.incomeTax) },
      { id: "ni", label: "National Insurance", amount: month(takeHome?.nationalInsurance) },
      {
        id: "pension",
        label: `Pension (${fixture.profile.pensionPercent}%)`,
        amount: month(takeHome?.pension),
      },
    ];
    const net = gross - rows.reduce((total, row) => total + row.amount, 0);
    // A net-pay pension: it comes off the pay Income Tax is on (the profile is not salary sacrifice).
    const netPayPension = fixture.profile.isSalarySacrifice ? 0 : (takeHome?.pension ?? 0);
    return { salary, gross, rows, net, netPayPension };
  })();

  /**
   * Example cash savings for the 12 months to now, ending at the fixture's savings balance. Worked
   * back from today: each month adds the budget's cash saving and a month of interest at the
   * account's AER, and in August £1,200 was taken out. Illustrative history, not a forecast.
   */
  const savings = (() => {
    const end = balanceOf(accounts.savings);
    const rate = num(accounts.savings?.interestRate) / 100 / 12;
    const saving = outgoings.find((o) => o.name === "Cash saving")?.amount ?? 0;
    const withdrawal = 1200;
    const withdrawalMonth = 7; // August
    const values: Array<number> = [end];
    for (let i = 1; i < 12; i++) {
      const thisMonth = (NOW.month - (i - 1) + 12) % 12;
      const later = values[0] ?? end;
      const out = thisMonth === withdrawalMonth ? withdrawal : 0;
      values.unshift((later - saving + out) / (1 + rate));
    }
    const points = values.map((value, i) => {
      const date = monthDate(NOW.year, NOW.month + i - 11);
      return {
        value: Math.round(value),
        label: `${longMonthYear.format(date)}: ${formatGbp(value)}`,
        tick: shortMonth.format(date),
        when: shortMonth.format(date),
      };
    });
    return { points, end, saving, withdrawal };
  })();

  /**
   * The card and the loan at their minimum payments, through the engine's own payoff schedule
   * (highest rate first; when one clears, its payment moves to the other), and the same debts with
   * an example £50 a month more. The mortgage is not in the payoff set, as in the app.
   */
  const debt = (() => {
    const debts: Array<DebtItem> = [accounts.creditCard, accounts.loan].flatMap((a) =>
      a === undefined
        ? []
        : [
            {
              id: a.id ?? "debt",
              name: a.name ?? "Debt",
              balanceGbp: balanceOf(a),
              interestRateApr: num(a.interestRate),
              minimumPaymentGbp: num(a.monthlyContribution),
              debtType: a.type === "Loan" ? "loan_personal" : "credit_card",
            },
          ],
    );
    const start = debts.reduce((total, d) => total + (d.balanceGbp ?? 0), 0);
    const monthly = debts.reduce((total, d) => total + (d.minimumPaymentGbp ?? 0), 0);
    const result = calculateDebtSchedule(debts, 0, "AVALANCHE", {
      referenceDate: monthDate(NOW.year, NOW.month),
    });
    const ym = (s: string) => {
      const [y = NOW.year, m = 1] = s.split("-").map(Number);
      return monthDate(y, m - 1);
    };
    const points = [
      { value: start, date: monthDate(NOW.year, NOW.month) },
      ...result.schedule.map((row) => ({
        value: row.remainingDebtGbp,
        date: ym(row.calendarDate),
      })),
    ].map((p) => ({
      value: p.value,
      label: `${longMonthYear.format(p.date)}: ${formatGbp(p.value)}`,
      tick: String(p.date.getUTCFullYear()),
      when: longMonthYear.format(p.date),
    }));
    const startLabel = longMonthYear.format(monthDate(NOW.year, NOW.month));
    const endOf = (schedule: typeof result.schedule) => {
      const last = schedule.at(-1);
      return last ? longMonthYear.format(ym(last.calendarDate)) : startLabel;
    };
    const endLabel = endOf(result.schedule);
    /*
     * The same debts with an example extra each month, through the same schedule, as a fact
     * beside the plan: when they would be paid off and the estimated interest it takes off.
     * Highest rate first and smallest balance first give the same schedule here (the card is
     * both the smaller balance and the higher rate), so no order is compared.
     */
    const withExtra = calculateDebtSchedule(debts, extraMonthly, "AVALANCHE", {
      referenceDate: monthDate(NOW.year, NOW.month),
    });
    const extra = {
      monthly: extraMonthly,
      // What is still owed at each of the plan's months, nothing once it is paid off.
      values: points.map((_, index) =>
        index === 0 ? start : (withExtra.schedule[index - 1]?.remainingDebtGbp ?? 0),
      ),
      endLabel: endOf(withExtra.schedule),
      interestLess: Math.round(result.totalInterestPaidGbp - withExtra.totalInterestPaidGbp),
    };
    return { start, monthly, points, startLabel, endLabel, extra };
  })();

  /**
   * The pension beside the savings: the pot today, what is paid in each month (the engine's
   * workplace contributions from the salary and both rates) and the engine's estimate of the pot
   * after an example 30 years at the middle growth case, in today's money (null when the monthly
   * figure is not known). Rounded to the nearest £1,000, as a long estimate is (copy guide 4.4).
   */
  const pension = (() => {
    const pot = balanceOf(accounts.pension);
    const workplace = workplacePensionFromProfile({
      annualSalary: fixture.profile.annualSalary,
      employmentType: fixture.profile.employmentType,
      pensionPercent: fixture.profile.pensionPercent,
      isSalarySacrifice: fixture.profile.isSalarySacrifice,
      pensionEmployerPercent,
    });
    const known = workplace !== null && (workplace.notSet ?? []).length === 0;
    const monthly = known ? calculateWorkplacePensionContributions(workplace).monthlyTotal : null;
    const projection =
      monthly === null
        ? null
        : projectRealPotBalance({
            initialBalance: pot,
            monthlyContribution: monthly,
            nominalRate: DEFAULT_RETIREMENT_GROWTH_CASES.middle,
            years: retirementYears,
          });
    const estimate = projection ? Math.round(projection.endBalance / 1000) * 1000 : null;
    // The estimate's assumptions, stated beside it (copy guide 4.4 rule 4).
    const growthPercent = Math.round(DEFAULT_RETIREMENT_GROWTH_CASES.middle * 100);
    const inflationPercent = Math.round(DEFAULT_RETIREMENT_INFLATION_RATE * 100);
    return { pot, monthly, years: retirementYears, estimate, growthPercent, inflationPercent };
  })();

  return { home, homeSummary, accountCards, budget, payslip, savings, debt, pension };
}

/** Every figure the samples show for one household. */
export type SampleFigures = ReturnType<typeof sampleFiguresFor>;

const { fixture: HOMEOWNER, pensionEmployerPercent: EMPLOYER_PERCENT } =
  SAMPLE_HOUSEHOLDS.homeowner;
const FIGURES = sampleFiguresFor(HOMEOWNER, EMPLOYER_PERCENT);

/**
 * The one example figure a visitor can change on each area page's set piece: where it starts, how
 * far it goes, and the same household worked out again by the engine with it changed. Every other
 * figure of the household stays as it was.
 */
const groceries = HOMEOWNER.budget.find((entry) => entry.name === "Groceries");
export const TRY_GROCERIES = {
  start: num(groceries?.amount),
  figures: (amount: number) =>
    sampleFiguresFor(
      {
        ...HOMEOWNER,
        budget: HOMEOWNER.budget.map((entry) =>
          entry === groceries ? { ...entry, amount } : entry,
        ),
      },
      EMPLOYER_PERCENT,
    ),
} as const;
export const TRY_HOME_ESTIMATE = {
  start: balanceOf(HOMEOWNER.accounts.find((a) => a.type === "Property")),
  figures: (balance: number) =>
    sampleFiguresFor(
      {
        ...HOMEOWNER,
        accounts: HOMEOWNER.accounts.map((a) => (a.type === "Property" ? { ...a, balance } : a)),
      },
      EMPLOYER_PERCENT,
    ),
} as const;
export const TRY_EXTRA = {
  start: EXTRA_MONTHLY,
  figures: (extraMonthly: number) =>
    sampleFiguresFor(HOMEOWNER, EMPLOYER_PERCENT, { extraMonthly }),
} as const;
export const TRY_YEARS = {
  start: RETIREMENT_YEARS,
  figures: (retirementYears: number) =>
    sampleFiguresFor(HOMEOWNER, EMPLOYER_PERCENT, { retirementYears }),
} as const;

/** The Home page's three figures, from the engine (null when the engine does not know one). */
export const SAMPLE_HOME = FIGURES.home;
/** The rest of the Home summary: what you owe, from the engine. */
export const SAMPLE_HOME_SUMMARY = FIGURES.homeSummary;
/** The six account cards, what you have first, then what you owe. */
export const SAMPLE_ACCOUNT_CARDS = FIGURES.accountCards;
/** Budget: each outgoing as a share of what comes in, laid end to end along one bar. */
export const SAMPLE_BUDGET = FIGURES.budget;
/** The payslip: the engine's take-home breakdown for the sample salary, one month of it. */
export const SAMPLE_PAYSLIP = FIGURES.payslip;
/** Example cash savings for the 12 months to now, ending at the fixture's savings balance. */
export const SAMPLE_SAVINGS = FIGURES.savings;
/**
 * The card and the loan at their minimum payments, through the engine's payoff schedule, and with
 * an example £50 a month more.
 */
export const SAMPLE_DEBT = FIGURES.debt;
/** The pension pot, what is paid in each month and an example estimate of the pot in 30 years. */
export const SAMPLE_PENSION = FIGURES.pension;
/**
 * The small self-employed example the Pay set piece shows instead of the payslip: the engine's own
 * Self Assessment estimate over its sample records (income 30,000, costs 4,000), with no salary.
 */
export const SAMPLE_SELF_EMPLOYED = sampleSelfEmployedFigures();
/**
 * The same records for one person who also has the payslip (the "Both" view): the engine counts
 * the salary first, less the payslip's net-pay pension, so the profit is taxed on top of it.
 */
export const SAMPLE_SELF_EMPLOYED_WITH_SALARY = sampleSelfEmployedFigures(
  SAMPLE_PAYSLIP.salary,
  SAMPLE_PAYSLIP.netPayPension,
);
