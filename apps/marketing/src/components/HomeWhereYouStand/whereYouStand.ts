import {
  buildFinancialPicture,
  DEFAULT_NET_WORTH_BASIS,
  monthsOfCoverFor,
} from "@flump/finance-engine";
import type { BudgetEntryItem, FinancialPictureInput, ProfileFacts } from "@flump/finance-engine";

/** The visitor's ballpark figures. `null` is an empty field: not set, never £0. */
export interface RoughTotals {
  /** Savings and investments: current, savings and investment accounts, what breathing room draws on. */
  cash: number | null;
  /** Everything else they own: a pension, a home. */
  otherAssets: number | null;
  /** What they owe: a mortgage, loans and cards. */
  owed: number | null;
  /** What comes in each month, after tax. */
  comesIn: number | null;
  /** What goes out each month. */
  goesOut: number | null;
}

/** Example figures the demo starts from, so the three results show before anything is typed. */
export const EXAMPLE_TOTALS: Readonly<RoughTotals> = Object.freeze({
  cash: 6000,
  otherAssets: 20_000,
  owed: 12_000,
  comesIn: 2400,
  goesOut: 1900,
});

export interface WhereYouStand {
  netWorth: number;
  /**
   * Comes in less goes out, a month, or null with nothing coming in, or with nothing going out
   * (the app's Home strip never shows income less nothing as left over: `firstCell`).
   */
  leftOver: number | null;
  /** What comes in, when nothing goes out yet: the strip then shows the income alone. */
  incomeOnly: number | null;
  /** Months the savings and investments would cover what goes out, or null with nothing going out. */
  breathingRoomMonths: number | null;
}

const amount = (value: number | null) => Math.max(0, value ?? 0);

/** No salary, region or pension: the demo works out no tax, so the profile is empty. */
const NO_PROFILE: ProfileFacts = {
  annualSalary: null,
  employmentType: null,
  taxRegion: null,
  studentLoanPlans: null,
  pensionPercent: null,
  isSalarySacrifice: null,
};

/** One monthly budget line, sole, as the app stores it. */
const budgetLine = (
  id: string,
  name: string,
  value: number,
  kind: "income" | "essential",
): BudgetEntryItem => ({
  id,
  category: kind === "income" ? "income" : "bills",
  name,
  amount: value,
  frequency: "monthly",
  isIncome: kind === "income",
  isEssential: kind === "essential",
});

/**
 * The visitor's totals as the app's own rows: one savings account, one other asset, one loan, and
 * a budget with one income line and one essential line. Every figure but breathing room is read
 * from the engine's financial picture, the same one the app's Home page uses.
 */
export function pictureInputFor(totals: RoughTotals): FinancialPictureInput {
  const budget: Array<BudgetEntryItem> = [];
  if (totals.comesIn !== null) {
    budget.push(budgetLine("demo-in", "Comes in", amount(totals.comesIn), "income"));
  }
  if (totals.goesOut !== null) {
    budget.push(budgetLine("demo-out", "Goes out", amount(totals.goesOut), "essential"));
  }
  return {
    netWorthBasis: DEFAULT_NET_WORTH_BASIS,
    profile: NO_PROFILE,
    accounts: [
      {
        id: "demo-cash",
        name: "Savings and investments",
        type: "Saving",
        balance: amount(totals.cash),
      },
      {
        id: "demo-other",
        name: "Everything else",
        type: "Investment",
        balance: amount(totals.otherAssets),
      },
      { id: "demo-owed", name: "What you owe", type: "Loan", balance: amount(totals.owed) },
    ],
    details: [],
    budget,
    taxRecords: [],
  };
}

/**
 * Net worth, left over each month and breathing room from the visitor's ballpark figures. Net worth
 * and left over come from `buildFinancialPicture`. Breathing room uses the engine's one ratio
 * (`monthsOfCoverFor`) over everything that goes out: the picture would add estimated minimum
 * payments on the loan on top, which the visitor's "goes out" already holds. No tax is worked out.
 */
export function whereYouStand(totals: RoughTotals): WhereYouStand {
  const picture = buildFinancialPicture(pictureInputFor(totals));
  const budget = picture.budget;
  const known = budget.status === "known" && budget.value.hasIncome ? budget.value : null;
  // The app's rule (home-strip `firstCell`): with income and no spending, show the income and no
  // left over, so a visitor who has not filled in "goes out" never reads their income as spare.
  const spends = (totals.goesOut ?? 0) > 0;
  const leftOver = known && spends ? known.surplus : null;
  const incomeOnly = known && !spends ? known.income : null;
  return {
    netWorth: picture.netWorth.netWorth,
    leftOver,
    incomeOnly,
    breathingRoomMonths:
      totals.goesOut === null
        ? null
        : monthsOfCoverFor(amount(totals.cash), amount(totals.goesOut)),
  };
}
