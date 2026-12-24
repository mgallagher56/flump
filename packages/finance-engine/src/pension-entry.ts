/**
 * The Pension page on its own (`@flump/finance-engine/pension`), for the mobile app (E12 S12).
 * Metro does not drop unused exports, so importing the package root bundles all of it, including
 * the tax vector catalogue. This entry reaches the take-home what-if (`uk-what-if.ts`) and the UK
 * tax rules, whose sign-off label comes from the generated sign-off table, but no vector catalogue
 * (ruling 1). `pension-entry.test.ts` keeps the catalogue out. The pot list, the saved
 * contribution facts, `selectContributionChange` and the phrases are separate functions, so the
 * Retirement screen (S21) can use them too.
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
  AUTO_ENROLMENT_EMPLOYER_MINIMUM_PERCENT,
  AUTO_ENROLMENT_MINIMUM_PERCENT,
  type ContributionChange,
  type ContributionChangeFigures,
  type ContributionChangeMethod,
  type ContributionChangeRowKey,
  contributionChangeYearly,
  contributionPotChange,
  contributionInputMax,
  contributionMonthlyHint,
  contributionPercentHint,
  contributionRateText,
  contributionSliderHelper,
  MAX_CONTRIBUTION_PERCENT,
  type OwnContribution,
  ownContributionHelper,
  ownMonthlyPaymentFor,
  ownPensionZoneSummary,
  ownTaxTrapContributionSentence,
  type PensionDetailsSaveBody,
  type PensionDetailsSaveValues,
  type PensionPage,
  type PensionPageFigures,
  type PensionPageInput,
  type PensionPagePot,
  type PensionPageRows,
  type PensionProfile,
  type PensionTaxTrap,
  POT_EFFECT_GROWTH_PERCENT,
  POT_EFFECT_INFLATION_PERCENT,
  POT_EFFECT_YEARS,
  pensionDetailsSaveBody,
  pensionPagePots,
  pensionProfileFacts,
  pensionRulesLines,
  pensionZoneSummary,
  potPaymentsMonthly,
  type SavedContributionFacts,
  savedContributionFacts,
  savedPensionRate,
  selectContributionChange,
  selectOwnContributionChange,
  selectPensionPage,
  selectPensionPageFromRows,
  selectPensionTaxTrap,
  taxTrapContributionSentence,
  trapContributionPercent,
} from "./pension-page.js";
export { getUkTaxYearContext, type UkTaxYearContext } from "./uk-tax-year-calendar.js";
export type { UkComponentDeltas, UkWhatIfResult } from "./uk-what-if.js";
export { contributionMonthlyFromPercent, workplacePensionMonthly } from "./workplace-pension.js";
