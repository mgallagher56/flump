import {
  selectHeadlineFigures,
  DEFAULT_NET_WORTH_BASIS,
  monthsOfCoverFor,
} from "@flump/finance-engine";
import type { BudgetEntryItem, FinancialPictureInput, ProfileFacts } from "@flump/finance-engine";

/**
 * The visitor's ballpark figures (owner feedback, 20 Dec 2026: a yearly salary rather than monthly
 * take-home, no pension, the home as its equity, and what is owed as loans and cards). `null` is an
 * empty field: not set, never £0.
 */
export interface RoughTotals {
  /** Yearly salary before tax, paid through PAYE. Take-home pay is worked out from it. */
  salary: number | null;
  /** What goes out each month. */
  goesOut: number | null;
  /** Savings and investments: current, savings and investment accounts, what breathing room draws on. */
  cash: number | null;
  /** The home's equity: what it is worth less the mortgage, if they own one. */
  home: number | null;
  /** Loans and credit cards. Not the mortgage, which the home's equity already takes off. */
  owed: number | null;
}

/** Example figures the demo starts from, so the three results show before anything is typed. */
export const EXAMPLE_TOTALS: Readonly<RoughTotals> = Object.freeze({
  salary: 35_000,
  goesOut: 1900,
  cash: 6000,
  home: 20_000,
  owed: 4000,
});

export interface WhereYouStand {
  netWorth: number;
  /** Take-home pay a month, worked out from the salary, or null with no salary. */
  takeHome: number | null;
  /** The tax year take-home pay is worked out for ("2026/27"), or null with no salary. */
  taxYear: string | null;
  /**
   * Take-home less goes out, a month, or null with no salary, or with nothing going out (the
   * app's Home strip never shows income less nothing as left over: `firstCell`).
   */
  leftOver: number | null;
  /** Take-home pay, when nothing goes out yet: the strip then shows the income alone. */
  incomeOnly: number | null;
  /** Months the savings and investments would cover what goes out, or null with nothing going out. */
  breathingRoomMonths: number | null;
}

const amount = (value: number | null) => Math.max(0, value ?? 0);

/**
 * The profile for the salary: employed, outside Scotland, no pension and no student loan, so the
 * engine works out take-home pay as the app does from a saved salary. No salary, no profile.
 */
const profileFor = (salary: number | null): ProfileFacts => ({
  annualSalary: salary !== null && salary > 0 ? salary : null,
  employmentType: salary !== null && salary > 0 ? "employed" : null,
  taxRegion: salary !== null && salary > 0 ? "ENGLAND" : null,
  studentLoanPlans: salary !== null && salary > 0 ? [] : null,
  pensionPercent: salary !== null && salary > 0 ? 0 : null,
  isSalarySacrifice: salary !== null && salary > 0 ? false : null,
});

/**
 * The visitor's totals as the app's own rows: a saved salary, one savings account, the home, one
 * loan, and a budget with one essential line. The engine adds the take-home pay line to a started
 * budget, as in the app. Every figure but breathing room is read from the engine's financial
 * picture, the same one the app's Home page uses.
 */
export function pictureInputFor(totals: RoughTotals): FinancialPictureInput {
  const budget: Array<BudgetEntryItem> = [];
  if (totals.goesOut !== null) {
    budget.push({
      id: "demo-out",
      category: "bills",
      name: "Goes out",
      amount: amount(totals.goesOut),
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
    });
  }
  return {
    netWorthBasis: DEFAULT_NET_WORTH_BASIS,
    profile: profileFor(totals.salary),
    accounts: [
      {
        id: "demo-cash",
        name: "Savings and investments",
        type: "Saving",
        balance: amount(totals.cash),
      },
      { id: "demo-home", name: "Your home", type: "Property", balance: amount(totals.home) },
      { id: "demo-owed", name: "Loans and cards", type: "Loan", balance: amount(totals.owed) },
    ],
    details: [],
    budget,
    taxRecords: [],
  };
}

/**
 * Net worth, left over each month and breathing room from the visitor's ballpark figures. Net worth,
 * take-home pay and left over come from `selectHeadlineFigures`. Breathing room uses the engine's
 * one ratio (`monthsOfCoverFor`) over everything that goes out: the picture would add estimated
 * minimum payments on the loan on top, which the visitor's "goes out" already holds.
 */
export function whereYouStand(totals: RoughTotals): WhereYouStand {
  const headline = selectHeadlineFigures(pictureInputFor(totals));
  const pay = headline.takeHome.status === "known" ? headline.takeHome.value : null;
  const takeHome = pay ? pay.monthly : null;
  const budget = headline.budget;
  const known = budget.status === "known" && budget.value.hasIncome ? budget.value : null;
  // The app's rule (home-strip `firstCell`): with income and no spending, show the income and no
  // left over, so a visitor who has not filled in "goes out" never reads their income as spare.
  const spends = (totals.goesOut ?? 0) > 0;
  return {
    netWorth: headline.netWorth.netWorth,
    takeHome,
    taxYear: pay?.taxYear ?? null,
    leftOver: known && spends ? known.surplus : null,
    incomeOnly: takeHome !== null && !spends ? takeHome : null,
    breathingRoomMonths:
      totals.goesOut === null
        ? null
        : monthsOfCoverFor(amount(totals.cash), amount(totals.goesOut)),
  };
}
