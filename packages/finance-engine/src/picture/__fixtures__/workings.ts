import type { FigureWorking } from "../../figure-working.js";
import type { BudgetWorkings } from "../selectors/budget-totals.js";
import type { MonthsOfCoverWorkings } from "../selectors/months-of-cover.js";
import type { MonthlyPayParts, TakeHomeWorkings } from "../selectors/take-home.js";

/**
 * Stand-in fields for hand-built figures in tests that never read them. No selector reads the
 * workings or monthly parts of a take-home it is given, or a months-of-cover working. The Home
 * strip reads the budget's `surplus` and `income` workings, so those stay null, as a hand-built
 * figure without workings gave.
 */
const UNREAD_WORKING: FigureWorking = {
  kind: "formula",
  figureLabel: "unread",
  sentence: "Not read by this test.",
};

export const UNREAD_TAKE_HOME_WORKINGS: TakeHomeWorkings = {
  takeHome: UNREAD_WORKING,
  payBeforeTax: UNREAD_WORKING,
  secondCard: UNREAD_WORKING,
  thirdCard: UNREAD_WORKING,
};

export const UNREAD_BUDGET_WORKINGS: BudgetWorkings = {
  surplus: null,
  shortfall: null,
  income: null,
  goingOut: UNREAD_WORKING,
  saved: null,
  outgoings: UNREAD_WORKING,
};

export const UNREAD_MONTHS_OF_COVER_WORKINGS: MonthsOfCoverWorkings = {
  months: UNREAD_WORKING,
  liquidCash: UNREAD_WORKING,
  monthlyEssentials: UNREAD_WORKING,
};

export const UNREAD_MONTHLY_PAY_PARTS: MonthlyPayParts = {
  incomeTax: 0,
  nationalInsurance: 0,
  pension: 0,
  studentLoan: 0,
  takeHome: 0,
};
