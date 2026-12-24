/**
 * The Debt page on its own (`@flump/finance-engine/debt`), for the mobile app (E12 S11). Metro
 * does not drop unused exports, so importing the package root bundles all of it, including the
 * tax vector catalogue. This entry reaches the payoff schedule (`debt-payoff.ts`, its student
 * loan estimates included) and the budget's left over, but not the vector catalogue or its
 * sign-off (`tax-year-verification.ts`); `debt-entry.test.ts` keeps them out.
 * `selectDebtPageFromRows` takes the API rows and does every sum.
 */

export {
  type DebtPage,
  type DebtPageDebt,
  type DebtPageFigures,
  type DebtPageInput,
  type DebtPageRows,
  debtLeftOver,
  debtPageDebts,
  debtPageOverdrawnAccounts,
  debtScenarioOutcome,
  debtTypeToAccountType,
  formatPayoffDuration,
  interestInFirstYear,
  type PayExtra,
  type PayExtraOutcome,
  type PayExtraRow,
  type PayoffOrder,
  payExtraLeftOver,
  selectDebtPage,
  selectDebtPageFromRows,
  selectPayExtra,
} from "./debt-page.js";
export type { OverdrawnCurrentAccount } from "./portfolio.js";
export {
  ASSUMED_PROMO_REVERT_APR_PCT,
  calculateDebtSchedule,
  compareAvalancheAndSnowball,
} from "./debt-payoff.js";
export {
  FIGURE_WORKING_TITLE,
  type FigureWorking,
  type FigureWorkingPart,
  type FigureWorkingSign,
  type FigureWorkingToken,
  type FormattedFigureWorking,
  figureWorkingButtonLabel,
  formatFigureWorking,
  formatWorkingPounds,
  sumWorkingParts,
} from "./figure-working.js";
export type {
  AvalancheVsSnowballComparison,
  DebtItem,
  DebtType,
  PayoffResult,
  PromoRevertAssumption,
} from "./types.js";
export {
  canAccountTakePayoffGoal,
  formatPayoffGoalMonth,
  isPayoffGoal,
  PAYOFF_GOAL_MAX_MONTHS,
  PAYOFF_GOAL_MORTGAGE_NOTE,
  type PayoffGoalDebt,
  type PayoffGoalMonth,
  type PayoffGoalOutcome,
  type PayoffGoalPounds,
  type PayoffGoalRecord,
  payoffGoalDebtFromAccount,
  payoffGoalLines,
  payoffGoalMonthOf,
  payoffGoalMonthLabel,
  payoffGoalTitle,
  payoffMonthsByAccount,
  selectPayoffGoal,
} from "./debt-payoff-goal.js";
