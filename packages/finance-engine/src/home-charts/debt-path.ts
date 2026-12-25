import { addBudgetMonths } from "../budget-dates.js";
import type { BudgetMonth } from "../budget-dates.js";
import { debtPageDebts } from "../debt-page.js";
import { ASSUMED_PROMO_REVERT_APR_PCT, calculateMinimumOnly } from "../debt-payoff.js";
import { PortfolioSnapshot } from "../portfolio.js";
import { emptyChart, roundPennies, sumOf } from "./types.js";
import type { HomeChartEmpty, HomeChartResult } from "./types.js";

export interface DebtPathFigures extends HomeChartResult<"debtPath"> {
  owed: number;
  /** What the saved payments come to each month. */
  monthly: number;
  /** A card or loan has no payment saved, so its smallest one is estimated. */
  paymentsEstimated: boolean;
  /** What is owed from this month to the month it reaches £0, at even steps. */
  points: Array<{ month: BudgetMonth; owed: number }>;
  endMonth: BudgetMonth;
  /** The rate used once a 0% deal ends, where one is assumed. */
  assumedRate: number | null;
  /** An overdrawn current account is owed too, and is not in this. */
  leavesOutOverdraft: boolean;
}

/** The most points drawn: more would not be told apart. */
const MOST_POINTS = 36;

type Rows = Parameters<typeof debtPageDebts>;

/**
 * What is owed on cards and loans until it is paid off, on the Debt page's own schedule. That page
 * gives no date while a rate is unknown, or when the payments never clear it, so this draws nothing.
 */
export function selectDebtPath(
  accounts: NonNullable<Rows[0]>,
  details: NonNullable<Rows[1]>,
  thisMonth: BudgetMonth,
): DebtPathFigures | HomeChartEmpty {
  const debts = debtPageDebts(accounts, details);
  const owed = sumOf(debts.map(({ balance }) => Math.abs(balance ?? 0)));
  if (owed <= 0) {
    return emptyChart("debts");
  }
  if (debts.some(({ aprKnown }) => aprKnown === false)) {
    return emptyChart("debtRates");
  }
  const { months, payoffAchievable, monthlySchedule, promoRevertAssumed } =
    calculateMinimumOnly(debts);
  if (payoffAchievable === false || months === 0) {
    return emptyChart("debtsNotCleared");
  }
  const step = Math.ceil(months / MOST_POINTS);
  const later = monthlySchedule
    .filter((_, i) => (i + 1) % step === 0 || i === monthlySchedule.length - 1)
    .map(({ month, totalBalance }) => ({
      month: addBudgetMonths(thisMonth, month),
      owed: roundPennies(totalBalance),
    }));
  return {
    kind: "debtPath",
    parts: [],
    owed,
    monthly: sumOf(debts.map(({ minimumPayment }) => minimumPayment ?? 0)),
    paymentsEstimated: debts.some((debt) => debt.minimumPaymentEstimated === true),
    points: [{ month: thisMonth, owed }, ...later],
    endMonth: addBudgetMonths(thisMonth, months),
    assumedRate: promoRevertAssumed?.length ? ASSUMED_PROMO_REVERT_APR_PCT : null,
    leavesOutOverdraft:
      new PortfolioSnapshot([...accounts], [...details]).getOverdrawnCurrentAccounts().length > 0,
  };
}
