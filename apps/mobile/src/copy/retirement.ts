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
  title: "Retirement plan",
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
  title: "Model a change",
  show: "Show what-if: change your plan",
  noticeLead: "Unverified estimate.",
  retirementAge: "Retirement age",
  planToAge: "Plan to age",
  planToAgeHelper: "The age you want your retirement money to last until.",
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
  `Enter a whole number of pounds from £0 to ${max}.`;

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

/** Web's "Your plan details", read only on the phone until the form comes (PR C). */
export const PLAN_DETAILS = {
  title: "Your plan details",
  /** Mobile only: web's description without its "Save plan" sentence, while there is no form. */
  readOnlyDescription: "These saved details make the estimate.",
  retirementAge: "Retirement age",
  planToAge: "Plan to age",
  planToAgeHelper: "The age you want your retirement money to last until.",
  target: "Your yearly target: spending after tax (today's prices)",
  typedTarget: "Typed figure",
  budgetTarget: "From budget lines",
  noBudgetLines: "No spending lines other than housing saved yet.",
  continues: "Continues",
  stops: "Stops",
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
  /** Mobile only: web's ticked box, in words, while the list is read only. */
  counted: "Counted",
  /** Mobile only: web's unticked box, in words, while the list is read only. */
  leftOut: "Left out",
} as const;
