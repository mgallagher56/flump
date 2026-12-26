/**
 * The Budget page on its own (`@flump/finance-engine/budget`), for the mobile app (E12 S10).
 * Metro does not drop unused exports, so importing the package root bundles all of it, including
 * the tax vector catalogue. This entry reaches the take-home core but not the vector sign-off
 * (`tax-year-verification.ts`) or the debt payoff schedule; `budget-entry.test.ts` keeps them
 * out. `selectBudgetPageFromRows` takes the API rows and does every sum.
 */

export {
  type BreathingRoomWording,
  breathingRoomPhrase,
  breathingRoomShownMonths,
  breathingRoomValue,
  describeBreathingRoom,
  formatBreathingRoomFigure,
} from "./breathing-room-wording.js";
export {
  type BreathingRoomChoices,
  breathingRoomChoicesFromProfile,
} from "./breathing-room-choices.js";
export {
  type BreathingRoomTarget,
  type BreathingRoomTargetBasis,
  breathingRoomTargetLabel,
  isBreathingRoomTarget,
  MAX_BREATHING_ROOM_TARGET_MONTHS,
  savedBreathingRoomTarget,
  selectBreathingRoomTarget,
} from "./breathing-room-target.js";
export {
  budgetFrequencyChoice,
  type BudgetFrequencyChoice,
  type OneOffDraft,
  type OneOffDraftProblem,
  oneOffDraftFor,
  oneOffDraftProblems,
  oneOffFromDraft,
  type OneOffValues,
  repeatingLineUpdate,
  toggleDueMonth,
} from "./budget-bills-form.js";
export { type BudgetBill, type BudgetBills, selectBudgetBills } from "./budget-bills.js";
export { type BudgetPayments, selectBudgetPayments } from "./budget-payments.js";
export {
  type BudgetLineChange,
  type BudgetMonthChange,
  selectBudgetChangesAhead,
} from "./budget-changes.js";
export {
  addBudgetMonths,
  budgetAmountInMonth,
  type BudgetAmountChange,
  budgetAmountUpdate,
  type BudgetBillFields,
  type BudgetBillProblem,
  budgetBillProblem,
  type BudgetDatesProblem,
  budgetDatesProblem,
  type BudgetLineDates,
  budgetLinesInMonth,
  type BudgetLineTiming,
  budgetLineTiming,
  type BudgetMonth,
  budgetOneOffMonths,
  isBudgetMonth,
  MAX_BUDGET_AMOUNT_CHANGES,
  sortedAmountChanges,
  takesBudgetPaymentDay,
} from "./budget-dates.js";
export {
  type BudgetChangeDraft,
  budgetDatesDraftProblems,
  type BudgetDatesValues,
  budgetYearChoices,
  firstBudgetDatesProblem,
  NO_BUDGET_DATES,
  pickBudgetMonth,
} from "./budget-dates-form.js";
export { applyBudgetEntryShare } from "./budget-entry-share.js";
export { linkedBudgetEntry, lineNowRepeating, linkedLineToKeep } from "./budget-kept-line.js";
export { DEFAULT_JOINT_SHARE_PERCENT } from "./joint-share.js";
export {
  type BreathingRoomBasisFacts,
  type BreathingRoomFixedReason,
  type BudgetCategoryEntryFigure,
  type BudgetCategoryRank,
  type BudgetLinkableAccount,
  type BudgetOverviewFacts,
  type BudgetOverviewPrompt,
  type BudgetPage,
  type BudgetPageAccount,
  type BudgetPageEntry,
  type BudgetPageFigures,
  type BudgetPageRows,
  type BudgetPageSavedRow,
  breathingRoomFixedReason,
  budgetCategoryEntries,
  budgetEntryShownMonthly,
  budgetGoingOutTotal,
  budgetLinesOutsideMonth,
  budgetPageCategories,
  clampRunwayCut,
  clampRunwayLump,
  goingOutShare,
  INCOME_CATEGORY,
  isBudgetEmpty,
  isIncomeCategory,
  isIncomeEntry,
  type LinkedBudgetPageRow,
  type LinkedBudgetSource,
  linkedAccountFor,
  linkedBudgetSource,
  listedEntryDates,
  pageBudgetRows,
  RUNWAY_LUMP_MAX,
  type RunwayIllustration,
  type RunwayScenarioInputs,
  type RunwaySetup,
  rankBudgetCategories,
  runwayIllustration,
  runwaySetup,
  STANDARD_BUDGET_CATEGORIES,
  selectBreathingRoomBasis,
  selectBudgetOverview,
  selectBudgetPage,
  selectBudgetPageFromRows,
  selectRunwayIllustration,
} from "./budget-page.js";
export {
  type BudgetCategoryGroup,
  type BudgetGroupKey,
  type BudgetRingSlice,
  budgetGroupKey,
  budgetRingSlices,
  groupBudgetCategories,
} from "./budget-ring.js";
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
  type MoneyInOut,
  type MoneyInOutBar,
  type MoneyInOutGroup,
  selectMoneyInOut,
} from "./money-in-out.js";
export { type BudgetRowLike, budgetEntryFromRow } from "./picture/budget-rows.js";
export { type Figure, isFigureKnown } from "./picture/figure.js";
export { type BudgetAccountLinkOffer } from "./picture/selectors/account-link-offers.js";
export {
  budgetRowLanding,
  budgetRowMonthly,
  type BudgetTotals,
} from "./picture/selectors/budget-totals.js";
export {
  type MonthsOfCover,
  monthsOfCoverFor,
  selectMonthsOfCover,
} from "./picture/selectors/months-of-cover.js";
export { type SafeToSpend, selectSafeToSpend } from "./picture/selectors/safe-to-spend.js";
export { selectTakeHome, type TakeHome } from "./picture/selectors/take-home.js";
export { PortfolioSnapshot, type RawAccount, type RawAccountDetail } from "./portfolio.js";
export { getUkMonth, getUkTaxYearContext, type UkTaxYearContext } from "./uk-tax-year-calendar.js";
export { defaultIsEssential } from "./budget-entry-names.js";
export { type HousingPayment } from "./picture/selectors/housing-cost.js";
export {
  BUDGET_ACCOUNT_LINK_CATEGORY,
  type BudgetAccountLink,
  type BudgetLinkOffer,
  HOUSING_ROW_NAME,
  isBudgetAccountLink,
  withLinkedBudgetRows,
} from "./picture/selectors/linked-budget-rows.js";
export {
  buildWizardCommonEntryPayload,
  CHILD_COST_ITEMS,
  type ChildcareBudgetPlan,
  childcareBudgetPlan,
  type CommonEntryKey,
  hasCommonEntry,
  isSameCommonEntry,
  missingChildCostItems,
  selectBudgetWizardTotals,
  selectWizardAccountChoices,
  type WizardAccountChoice,
  type WizardCommonEntryTemplate,
  type WizardTotals,
} from "./budget-wizard.js";
export {
  type BudgetPickGroup,
  type BudgetPickGroupKey,
  budgetPickGroups,
  budgetPickGroupTicks,
  budgetPickNames,
  type BudgetPicks,
  NO_BUDGET_PICKS,
  pickedBudgetItems,
  withBudgetPickGroup,
  withBudgetPicks,
  withOwnBudgetPick,
  budgetPicksToAdd,
} from "./budget-pick-list.js";
export {
  selectYearPlan,
  type YearPlan,
  type YearPlanBills,
  type YearPlanEnding,
  type YearPlanFigures,
  yearPlanFromMonth,
  type YearPlanFacts,
  type YearPlanInput,
  type YearPlanLine,
  type YearPlanLineKind,
  type YearPlanMonth,
  type YearPlanShortMonth,
} from "./year-plan.js";
export { yearPlanFactsFromRows } from "./year-plan-facts.js";
