/**
 * The Take-home pay page on its own (`@flump/finance-engine/pay`), for the mobile app's Pay tab
 * (E12 S13). Metro does not drop unused exports, so importing the package root bundles all of it,
 * including the tax vector catalogue. This entry reaches the take-home core but not the vector
 * sign-off (`tax-year-verification.ts`), the what-if explorer (`uk-what-if.ts`) or the debt payoff
 * schedule; `pay-entry.test.ts` keeps them out. `selectPayPage` takes the saved profile and salary
 * and does every sum.
 */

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
export {
  type ChildBenefitCharge,
  type ChildBenefitEstimate,
  type ChildBenefitRules,
  childBenefitRules,
  childBenefitIncomeLeavesOutPension,
  childBenefitStartingIncome,
  MAX_CHILD_BENEFIT_CHILDREN,
  savedChildBenefitChildren,
  selectChildBenefit,
} from "./child-benefit.js";
export {
  defaultParentalLeaveChoices,
  type EmployerLeavePay,
  employerPayToFinish,
  leaveStartMonths,
  leaveTypesFor,
  type ParentalLeaveChoices,
  type ParentalLeaveInput,
  keptLeaveChoices,
  parentalLeaveInputFrom,
  type ParentalLeaveMonth,
  type ParentalLeaveNote,
  type ParentalLeavePlan,
  selectParentalLeavePlan,
  withLeaveType,
} from "./parental-leave-plan.js";
export {
  DEFAULT_PAY_CHANGE,
  listWords,
  MISSING_LABELS,
  PAY_CHANGE_MAX,
  PAY_CHANGE_STEP,
  type PayChange,
  payChangeMin,
  type PayPage,
  type PayPageInput,
  type PayPageState,
  type PayStrip,
  type PayThirdCard,
  selectPayPage,
  selectPayChange,
} from "./pay-page.js";
export { contributionMonthlyHint, contributionPercentHint } from "./contribution-phrases.js";
export {
  contributionMonthlyFromPercent,
  contributionPercentFromMonthly,
} from "./workplace-pension.js";
export {
  type EarlierPayStep,
  heldPay,
  type PayAnswers,
  type PayHistoryLine,
  type PayHistoryPage,
  type PayHistoryRow,
  type PayKind,
  type PayLineStep,
  type PayMonthProblem,
  payMonthProblem,
  pastMonthYears,
  pickPastMonth,
  type SavedPay,
  type SavedPayChange,
  samePay,
  selectPayHistory,
  withMonthGiven,
} from "./pay-history.js";
export { type PayShare, selectPayShares } from "./pay-shares.js";
export { type Figure, isFigureKnown } from "./picture/figure.js";
export type { MissingKey, ProfileFacts, StoredProfile } from "./picture/input.js";
export type { MonthlyPayParts, PayPartKey, TakeHome } from "./picture/selectors/take-home.js";
export {
  getUkCalendarDate,
  getUkTaxYearContext,
  type UkTaxYearContext,
} from "./uk-tax-year-calendar.js";
export {
  amountPerPayDay,
  annualFromPayDay,
  annualPayFromHourlyRate,
  averageLoggedHoursAWeek,
  daysInPeriod,
  formatHoursStretch,
  formatMonthStart,
  type HoursStretch,
  hoursStretch,
  type HoursStretchKind,
  HOURS_LOG_WINDOW_DAYS,
  type LoggedHours,
  MAX_HOURLY_RATE,
  MAX_HOURS_A_WEEK,
  MAX_PAY_DAY_AMOUNT,
  PAY_DAYS_A_YEAR,
  PAY_FREQUENCIES,
  type PayBasis,
  type PayDayFigures,
  type PayFrequency,
  apiPayFrequency,
  payFrequencyFromApi,
  payFrequencyOrMonthly,
  finishedMonthStarts,
  latestWeekStart,
  stretchHasEnded,
  salaryFromHourlyAnswers,
  selectPayDayFigures,
} from "./pay-frequency.js";
export type { UkTaxYear } from "./types.js";
export { formatTaxYearLabel } from "./uk-tax-year.js";
export {
  UK_LEAVE_TYPE_IDS,
  UK_LEAVE_TYPES,
  type UkLeaveType,
  type UkLeaveTypeId,
} from "./uk-parental-leave-rules.js";
