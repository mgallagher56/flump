import {
  PLAN_TO_AGE_LABEL,
  retirementWholePounds,
  UNTIL_AGE_PREFIX,
  untilAgeText,
} from "@flump/finance-engine/retirement";
import { currencyWords, formatCurrency } from "@flump/format";

/**
 * The Retirement plan page's words, read by web's page (`RetirementPlanner`,
 * `UnusedPensionSavings`, `SelfEmployedPensions` and `WorkplaceSalaryNotSet`) and the phone's
 * Retirement screen, so one edit here changes both. Words only one app shows say so on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * what-if shows what a change would do, never what to choose (advice policy R1 and R5). Typed inputs
 * are "ballpark figures"; what Flump works out is an "estimate". Every figure and every sentence
 * with a figure or a rule in it comes from the engine (`@flump/finance-engine/retirement`); these
 * words only name what the engine works out.
 */

const DETAILS_MAKE_ESTIMATE = "These saved details make the estimate.";

/** The page header and hero words that the engine does not build. */
export const RETIREMENT_PAGE = {
  /** Phone: the hero's label. The page heading is `heading`. */
  title: "Retirement plan",
  heading: "Your retirement",
  estimateLabel: "Unverified estimate",
  addBirthYear: "Add your year of birth",
  addPlanDetails: "Add your plan details",
  /** Read out while the figures load. Phone. */
  loading: "Loading your retirement plan",
  /** When the page's reads fail. Phone. */
  loadErrorHeading: "We could not show your retirement plan",
} as const;

/** The what-if zone, below the plan details, with a link up to them. */
export const ZONE = {
  tryTitle: "Estimate a change",
  /** The invitation under the heading, open or closed. */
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
  lowerPay: "Lower pay before retirement",
  lowerPayFromAge: "Lower pay from age",
  lowerPayYearly: "Yearly pay before tax from then",
  lowerPayNotOffered:
    "This needs a workplace pension with a salary and contribution rates saved in your pension details.",
  growthCase: "If investments grow",
  taxFreeCash: "Tax-free cash",
  ufpls: "25% of each withdrawal",
  lumpSum: "One lump sum",
  resultEmpty: "The estimate cannot be worked out for these figures.",
} as const;

/** Phone: a typed age the what-if cannot take. */
export const ageInputError = (min: number, max: number) => `Enter an age from ${min} to ${max}.`;

/** Phone: a typed monthly amount the what-if cannot take, in whole pounds. */
export const extraMonthlyInputError = (max: string) =>
  `Enter a whole number of ${currencyWords()} from ${formatCurrency(0)} to ${max}.`;

/** The choice between figures for a year and for a month. */
export const PERIOD = {
  label: "Show figures",
  options: [
    { value: "year", label: "A year" },
    { value: "month", label: "A month" },
  ],
} as const;

/** The "Counted towards retirement" section. */
export const COUNTED = {
  title: "Counted towards retirement",
  info: "The total of the accounts that count towards retirement at each monthly check-in.",
} as const;

/** The drawer "Assumptions, pots and year by year". */
export const ASSUMPTIONS = {
  title: "Assumptions, pots and year by year",
  contributionBasis:
    "Monthly pension contributions are counted as the full amount going into the pension, including tax relief the provider adds.",
  caseColumn: "If investments grow",
  potsColumn: "Pots at retirement",
  ageColumn: "Age",
  beforeTax: "Before tax",
  incomeTax: "Income tax",
  afterTax: "After tax",
  housing: "Housing",
  afterHousing: "After housing",
  /** The year by year list's rest: "Show all 33 years", then "Show fewer years". */
  showAllYears: (count: number) => `Show all ${count} years`,
  showFewerYears: "Show fewer years",
  addSalary: "Add your salary on the Pension page",
} as const;

/** The two rule drawers. */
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

/**
 * Phone: the MoneyHelper line (owner decision RD11), the same for everyone. Web shows the same words
 * from the shared UI package's `MoneyHelperGuidance`.
 */
export const MONEYHELPER = {
  sentence: "MoneyHelper offers free guidance on pensions, backed by the government.",
  link: "Pension guidance from MoneyHelper",
  url: "https://www.moneyhelper.org.uk/en/pensions-and-retirement",
} as const;

/** The "Your plan details" form (and the phone's read-only list shown offline). */
export const PLAN_DETAILS = {
  title: "Your plan details",
  description: `${DETAILS_MAKE_ESTIMATE} Nothing changes until you select Save plan.`,
  /** Phone: the description without its "Save plan" sentence, shown offline. */
  readOnlyDescription: DETAILS_MAKE_ESTIMATE,
  retirementAge: "Retirement age",
  planToAge: PLAN_TO_AGE_LABEL,
  planToAgePrefix: UNTIL_AGE_PREFIX,
  target: "Your yearly target: spending after tax (today's prices)",
  typedTarget: "Typed figure",
  get typedTargetAriaLabel() {
    return `Yearly spending target after tax in ${currencyWords()}`;
  },
  budgetTarget: "From budget lines",
  noBudgetLines: "No spending lines other than housing saved yet.",
  continues: "Continues",
  stops: "Stops",
  /** A line whose last month is in the year retirement starts or earlier always stops. */
  endsByRetirement: "Stops: it ends by the year you retire",
  targetNote:
    "Your target is compared with your estimated income after income tax and before housing costs, so count in any rent or mortgage payments you will still have. If you typed it as a figure before tax or without them, you can change it here.",
  /** The same note while the target comes from Budget lines, where the engine adds housing. */
  budgetTargetNote:
    "Your target is compared with your estimated income after income tax and before housing costs. Any rent or mortgage payments you will still have are added to these lines, averaged over your retirement.",
  spendingSteps: "Spending that changes with age",
  spendingStepsHelper: "In today's money. Each figure replaces your target from that age.",
  /** Beside the helper when the target is built from budget lines, which count housing apart. */
  spendingStepsHousing: "Include housing costs in each figure.",
  spendingFromAge: "From age",
  spendingYearly: "Yearly spending after tax",
  addSpendingStep: "Add a change",
  removeSpendingStep: "Remove",
  finalSalary: "Final salary or career average pensions",
  finalSalaryHelper:
    "Pensions that pay a set amount each year under the scheme's rules. They are also called defined benefit pensions. A pension account with a balance is not one of these.",
  finalSalaryAmount: "Yearly amount before tax",
  finalSalaryAmountHelper:
    "Use the yearly pension on your latest statement. Enter it in today's money. If you are still building it up, statements often give one amount for leaving now and one for staying to the scheme's pension age. This estimate uses the amount you type and adds nothing for the years between.",
  finalSalaryFromAge: "Paid from age",
  finalSalaryFromAgeHelper:
    "The age the scheme pays that amount from. If it is already being paid, type your age now, or 75 if you are older. The scheme sets the amount for any other age. Flump does not work it out.",
  finalSalaryOncePaid: "Once it is paid",
  finalSalaryRises: "It goes up with prices each year",
  finalSalaryLevel: "It stays the same amount each year",
  finalSalaryOncePaidHelper: "If only part of it goes up, it can be added as two pensions.",
  /** Phone, when two saved versions differ: what sets one pension apart from another. */
  finalSalaryShown: {
    rises: "goes up with prices",
    level: "stays the same",
    fromPay: "paid into from salary",
  },
  finalSalaryFromPay: "Pension payments from my salary go into this one",
  addFinalSalary: "Add a pension",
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
  /** Phone: refused with 412, the saved plan read again. Web shows its `CONFLICT_MESSAGE`. */
  conflict:
    "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
  /** Phone: when saving fails (or the strict contract refuses a body, ruling 7). */
  saveFailed: "We could not save your retirement plan. Nothing has changed. Try again.",
  /** Phone: Save plan pressed with nothing typed while nothing can be sent. */
  nothingToSave: "Nothing has changed, so there is nothing to save.",
  /** Phone: a ticked box, in words, shown offline. */
  counted: "Counted",
  /** Phone: an unticked box, in words, shown offline. */
  leftOut: "Left out",
  /** The closed summary when the saved plan has none of its three facts. */
  summaryEmpty: "Add your retirement age and target to see an estimate.",
  summaryBudgetTarget: "Target from your budget lines.",
} as const;

/** The saved plan's facts the closed summary reads. */
interface PlanSummaryFacts {
  retirementAge?: number | null;
  planToAge?: number | null;
  target?: { kind: "typed"; yearlyAmount: number } | { kind: "budget" } | null;
}

/**
 * The closed plan details' one line, from the SAVED plan only.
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
