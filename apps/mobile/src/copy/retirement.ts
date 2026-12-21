import {
  PLAN_TO_AGE_LABEL,
  retirementWholePounds,
  UNTIL_AGE_PREFIX,
  untilAgeText,
} from "@flump/finance-engine/retirement";
import { currencyWords, formatCurrency } from "@flump/format";

/**
 * The Retirement screen's words (E12 S21, plan 9.10f), copied from web's Retirement plan page so
 * both apps say the same: `RetirementPlanner`, `RetirementPotChart`, `UnusedPensionSavings`,
 * `SelfEmployedPensions`, `WorkplaceSalaryNotSet` and the shared `MoneyHelperGuidance`. Web's
 * `retirementCopyParity.test.tsx` pins each one to web's own. Where a web link opens a page the app
 * does not have, the words say "on the website" after web's own.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * what-if shows what a change would do, never what to choose (advice policy R1 and R5). Typed inputs
 * are "ballpark figures"; what Flump works out is an "estimate". Every figure and every sentence
 * with a figure or a rule in it comes from the engine (`@flump/finance-engine/retirement`); these
 * words only name what the engine works out.
 */

/** Web's page header and hero words that the engine does not build. */
export const RETIREMENT_PAGE = {
  /** Kept while web's `retirementCopyParity` test pins it; mobile's page heading is `heading`. */
  title: "Retirement plan",
  heading: "Your retirement",
  estimateLabel: "Unverified estimate",
  addBirthYear: "Add your year of birth",
  addBirthYearOnWebsite: "Add your year of birth on the website",
  addPlanDetails: "Add your plan details",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your retirement plan",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show your retirement plan",
} as const;

/** Web's what-if zone. */
export const ZONE = {
  /** Web's `ScenarioZone` default title, which the Retirement plan page keeps. */
  title: "Estimate a change",
  show: "Show estimate: change your plan",
  /**
   * Web's zone since the collapsible sections spec (choice E, 9 Dec 2026): "Estimate a change", below
   * the plan details, with a link up to them. The app moves to these with its screen change.
   */
  tryTitle: "Estimate a change",
  /** Web's zone `intro`: the invitation under the heading, open or closed. */
  intro: "See how a different retirement age or contribution would change your plan.",
  tryShow: "Show estimate: change your plan",
  updateDetails: "Update your details",
  noticeLead: "Unverified estimate.",
  retirementAge: "Retirement age",
  planToAge: PLAN_TO_AGE_LABEL,
  planToAgePrefix: UNTIL_AGE_PREFIX,
  contribution: "Your contribution",
  qualifyingEarnings: "Base contributions on pay that counts for your pension",
  qualifyingEarningsTerm: "Pay that counts",
  extraMonthly: "Extra monthly contribution",
  extraMonthlyHelper: "The amount going into the pension each month, including any tax relief.",
  growthCase: "Growth case",
  taxFreeCash: "Tax-free cash",
  ufpls: "25% of each withdrawal",
  lumpSum: "Lump sum at retirement",
  resultEmpty: "The estimate cannot be worked out for these figures.",
} as const;

/** Mobile only: a typed age the what-if cannot take. */
export const ageInputError = (min: number, max: number) => `Enter an age from ${min} to ${max}.`;

/** Mobile only: a typed monthly amount the what-if cannot take, in whole pounds. */
export const extraMonthlyInputError = (max: string) =>
  `Enter a whole number of ${currencyWords()} from ${formatCurrency(0)} to ${max}.`;

/** Web's "Counted towards retirement" section. */
export const COUNTED = {
  title: "Counted towards retirement",
  info: "The accounts that count towards retirement, from your monthly check-ins.",
} as const;

/** Web's drawer "Assumptions, pots and year by year". */
export const ASSUMPTIONS = {
  title: "Assumptions, pots and year by year",
  contributionBasis:
    "Monthly pension contributions are counted as the full amount going into the pension, including tax relief the provider adds.",
  caseColumn: "Case",
  potsColumn: "Pots at retirement",
  ageColumn: "Age",
  beforeTax: "Before tax",
  incomeTax: "Income tax",
  afterTax: "After tax",
  housing: "Housing",
  afterHousing: "After housing",
  addSalary: "Add your salary on the Pension page",
} as const;

/** Web's two rule drawers. */
export const RULES = {
  unusedTitle: "What happens to unused pension savings",
  inheritanceTax: "Inheritance tax",
  thresholds: "Thresholds",
  incomeTaxInherits: "Income tax for the person who inherits",
  inheritanceTaxLink: "Inheritance tax on GOV.UK",
  inheritedPensionLink: "Tax on a pension you inherit on GOV.UK",
  selfEmployedTitle: "Pensions when you are self-employed",
  taxReliefLink: "Tax relief on pension contributions on GOV.UK",
} as const;

/** The shared `MoneyHelperGuidance` (owner decision RD11): the same line for everyone. */
export const MONEYHELPER = {
  sentence: "MoneyHelper offers free, impartial guidance on pensions, backed by the government.",
  link: "Pension guidance from MoneyHelper",
  url: "https://www.moneyhelper.org.uk/en/pensions-and-retirement",
} as const;

/** Web's "Your plan details" form (and the read-only list shown offline). */
export const PLAN_DETAILS = {
  title: "Your plan details",
  description: "These saved details make the estimate. Nothing changes until you select Save plan.",
  /** Mobile only: web's description without its "Save plan" sentence, shown offline. */
  readOnlyDescription: "These saved details make the estimate.",
  retirementAge: "Retirement age",
  planToAge: PLAN_TO_AGE_LABEL,
  planToAgePrefix: UNTIL_AGE_PREFIX,
  target: "Your yearly target: spending after tax (today's prices)",
  typedTarget: "Typed figure",
  get typedTargetAriaLabel() {
    return `Yearly target, spending after tax, in ${currencyWords()}`;
  },
  budgetTarget: "From budget lines",
  noBudgetLines: "No spending lines other than housing saved yet.",
  continues: "Continues",
  stops: "Stops",
  targetNote:
    "Your target is compared with your estimated income after income tax. If you typed it as a figure before tax, you can change it here.",
  statePensionAge: "State Pension age",
  statePensionAgeLink: "Check your State Pension age on GOV.UK",
  statePensionAgeUrl: "https://www.gov.uk/state-pension-age",
  forecast: "State Pension forecast (pounds a year)",
  qualifyingYears: "Or National Insurance qualifying years",
  growth: "Growth band and inflation (a reference, not a prediction)",
  lower: "Lower case growth (% a year)",
  middle: "Middle case growth (% a year)",
  higher: "Higher case growth (% a year)",
  inflation: "Inflation (% a year)",
  accounts: "Accounts that count towards retirement",
  noAccounts: "No pensions, investments or savings saved yet.",
  save: "Save plan",
  saving: "Saving...",
  /** Web's `CONFLICT_MESSAGE`: refused with 412, the saved plan read again. */
  conflict:
    "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
  /** Mobile only: when saving fails (or the strict contract refuses a body, ruling 7). */
  saveFailed: "We could not save your retirement plan. Nothing has changed. Try again.",
  /** Mobile only: web's ticked box, in words, shown offline. */
  counted: "Counted",
  /** Mobile only: web's unticked box, in words, shown offline. */
  leftOut: "Left out",
  /** Web's closed summary when the saved plan has none of its three facts. */
  summaryEmpty: "Add your retirement age and target to see an estimate.",
  summaryBudgetTarget: "Target from your budget lines.",
} as const;

/** The saved plan's facts the closed summary reads (web's `RetirementSavedPlanInput`). */
interface PlanSummaryFacts {
  retirementAge?: number | null;
  planToAge?: number | null;
  target?: { kind: "typed"; yearlyAmount: number } | { kind: "budget" } | null;
}

/**
 * Web's `planDetailsSummary`: the closed plan details' one line, from the SAVED plan only.
 * "Retirement age 62. Until age 90. Target £24,000 a year."
 */
export function planDetailsSummary(plan: PlanSummaryFacts | null | undefined): string {
  const parts: Array<string> = [];
  if (plan?.retirementAge) {
    parts.push(`${PLAN_DETAILS.retirementAge} ${plan.retirementAge}.`);
  }
  if (plan?.planToAge) {
    parts.push(`${untilAgeText(plan.planToAge)}.`);
  }
  if (plan?.target?.kind === "typed") {
    parts.push(`Target ${retirementWholePounds(plan.target.yearlyAmount)} a year.`);
  } else if (plan?.target?.kind === "budget") {
    parts.push(PLAN_DETAILS.summaryBudgetTarget);
  }
  return parts.length > 0 ? parts.join(" ") : PLAN_DETAILS.summaryEmpty;
}
