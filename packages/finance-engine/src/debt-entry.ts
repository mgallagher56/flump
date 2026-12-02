/**
 * The Debt page on its own (`@flump/finance-engine/debt`), for the mobile app (E12 S11). Metro
 * does not drop unused exports, so importing the package root bundles all of it, including the
 * tax vector catalogue. This entry reaches the payoff schedule (`debt-payoff.ts`) and the
 * budget's left over, but not the student loan estimates in `debt-payoff-student-loan.ts` or the vector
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
  debtScenarioOutcome,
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
export {
  ASSUMED_PROMO_REVERT_APR_PCT,
  calculateDebtSchedule,
  compareAvalancheAndSnowball,
} from "./debt-payoff.js";
export type {
  AvalancheVsSnowballComparison,
  DebtItem,
  DebtType,
  PayoffResult,
  PromoRevertAssumption,
} from "./types.js";
