/**
 * The Pension screen's words (E12 S12, plan 9.10e), copied from web's Pension page so both apps say
 * the same: `PensionContainer`, `PensionSummary`, `PensionAccountsList`, `PensionDetails`,
 * `PensionRules`, `PensionContributionScenario` and `PensionTakeHomeEffect`. Web's
 * `pensionCopyParity.test.tsx` pins each one to web's own. Where a web link opens a page the app
 * does not have, the words say "on the website" after web's own.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * what-if shows what a change would do, never what to choose (advice policy R1 and R5). Every
 * figure and every sentence with a threshold in it ("£100,000", "8%", "3%") comes from the engine
 * (ruling 6); these functions only put the engine's figures into words.
 */
import { formatCurrency } from "@flump/format";

/** Whole pounds, as web's `formatCurrency`: "£58,000". */
export const pounds = (value: number) => formatCurrency(value);

/** "+£97" and "-£58": a change with its sign, as web's `signDisplay: "always"`. */
const signedPounds = (value: number) => {
  const text = pounds(value);
  return text.startsWith("-") ? text : `+${text}`;
};

/** Shown wherever a pension answer has not been given (owner decision 3). Never 0 or 5%. */
export const NOT_SET = "Not set";

/** Web's `PageHeader` and empty state on the Pension page. */
export const PENSION = {
  title: "Your pension",
  description: "Your pots and what goes in each month.",
  addPot: "Add pension pot",
  emptyTitle: "No pension pots yet",
  emptyDescription: "Add a pension pot to see its value and what goes in each month.",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your pension",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show your pension",
} as const;

/** Web's `PensionSummary`: the hero and the one cell. */
export const SUMMARY = {
  total: "Total in your pots",
  heroEmptyPrompt: "Add a pension pot to see its value.",
  goingIn: "Going in each month",
  captionWithPots: "You, your employer and payments into your pots",
  caption: "You and your employer",
  ratesPrompt: "Add your contribution rates to see what goes in each month",
  salaryPrompt: "Add your salary to see what goes in each month",
  addRates: "Add your rates",
  updateDetails: "Update your details",
} as const;

/** "In 1 pension pot", "In 2 pension pots". */
export const inPots = (count: number) =>
  `In ${count} ${count === 1 ? "pension pot" : "pension pots"}`;

/** Web's line under the strip; the link opens the app's Retirement plan page (S21). */
export const RETIREMENT = {
  sentence: "Your retirement plan shows what your pots could give you each year.",
  link: "Open your retirement plan",
} as const;

/** Web's `PensionDetails` and `PensionAccountsList`. */
export const DETAILS = {
  title: "Your details",
  description: "Your pots and the salary and contributions you saved.",
  pots: "Your pots",
  currentPot: "Current pot",
  pastPot: "Past pot",
  showAllPots: "Show all pots",
  /** Mobile only: the drawer's words while open, as the Debt list's. */
  hideRestPots: "Hide the rest",
  facts: "Salary and contributions",
  salary: "Salary",
  youPay: "You pay",
  employerPays: "Employer pays",
  method: "Method",
  ratesNotSetNote: "Add your rates from your payslip to see what goes in each month.",
  edit: "Edit",
  editFacts: "Edit salary and contributions",
  methodSacrificeNi: "Salary sacrifice, employer adds its National Insurance",
  methodSacrifice: "Salary sacrifice",
  methodNone: "No salary sacrifice",
} as const;

/** Web's "Edit Workplace pension": the pot's edit control. */
export const editPot = (name: string) => `Edit ${name}`;

/** "£58,000 a year". */
export const salaryYearly = (salary: number) => `${pounds(salary)} a year`;

/** Web's `DetailsForm`. */
export const DETAILS_FORM = {
  title: "Edit your pension details",
  salary: "Yearly salary before tax",
  employee: "Your contribution (% of salary)",
  employer: "Employer contribution (% of salary)",
  sacrifice: "Paid by salary sacrifice",
  sacrificeHint: "Taken from your pay before Income Tax and National Insurance.",
  employerNi: "Employer adds its National Insurance",
  employerNiHint: "Your employer adds the National Insurance it no longer pays to your pension.",
  employerNiOff: "Only with salary sacrifice",
  cancel: "Cancel",
  save: "Save details",
} as const;

/** Web's `PensionRules`. */
export const RULES = {
  title: "UK pension rules",
  /** Mobile only: the drawer's words while open. */
  hide: "Hide UK pension rules",
} as const;

/** Web's `PensionContributionScenario`. */
export const ZONE = {
  title: "Estimate a change",
  /** Web's zone `intro`: the invitation under the heading, open or closed. */
  intro:
    "Thinking about paying more or less into your pension? See how a different contribution would change your take-home pay.",
  show: "Show estimate: change your contribution",
  input: "Your contribution",
  noSalary: "Add your salary in Profile to see the effect of a change on your take-home pay.",
  /** Mobile only: the typed input's prompt, in place of web's slider. */
  inputHint: "Type a percentage of your salary. A ballpark figure is fine.",
} as const;

/** Mobile only: a typed percentage the input cannot take, in half steps up to the ceiling. */
export const contributionInputError = (max: number) =>
  `Enter a percentage from 0 to ${max}, in steps of 0.5.`;

/** Web's `PENSION_TAKE_HOME_COPY`, and the shared take-home words it reads from the shared UI package. */
export const TAKE_HOME = {
  outcomeLabel: "Change in take-home pay",
  perMonth: "a month",
  reachesPension: "Extra into your pension",
  reliefLabel: "Covered by tax and National Insurance relief",
  tableTitle: "Where the change in take-home pay comes from",
  changeColumn: "Change a year",
  noChangeValue: "No change",
  noChange: "Move your contribution to see the estimated effect on take-home pay.",
  missing:
    "Add your employment type, salary and pension details in Profile to see the estimated effect on take-home pay.",
  /** Opens Pay's Edit pay details sheet in the app. */
  editPayDetails: "Edit pay details",
  methodTerm: "How the change is paid",
  methodSalarySacrifice: "Assumes the change is paid by salary sacrifice, like your contribution.",
  methodNetPay:
    "Assumes the change is taken from your pay before Income Tax, like your contribution.",
  methodAssumed: "Assumes the change is paid by salary sacrifice.",
  showDetails: "Show details",
  hideDetails: "Hide details",
  /** `DELTA_PANEL_COPY.unverifiedBanner`: the notice's lead whenever a tax figure is shown. */
  unverifiedLead:
    "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
} as const;

/** `DELTA_TABLE_ROWS`: the take-home parts a contribution can change, as web names them. */
export const CHANGE_ROWS = {
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  studentLoan: "Student loan",
  hicbc: "Child Benefit charge",
} as const;

/** `asAtTaxYear`: "As at tax year 2026/27". */
export const asAtTaxYear = (year: string) => `As at tax year ${year}`;

/** "-£58 a month". */
export const signedMonthly = (value: number) => `${signedPounds(value)} ${TAKE_HOME.perMonth}`;

/** "Covered by tax and National Insurance relief: £39 a month." */
export const reliefSentence = (relief: number) =>
  `${TAKE_HOME.reliefLabel}: ${pounds(relief)} ${TAKE_HOME.perMonth}.`;

/** Read out once the outcome changes: "Change in take-home pay, -£58 a month". Mobile only. */
export const takeHomeAnnouncement = (monthly: number) =>
  `${TAKE_HOME.outcomeLabel}, ${signedMonthly(monthly)}`;

/** Web's `PensionContainer` £100,000 line; its sentences are the engine's. */
export const TRAP = {
  model: "Model this contribution",
  regionTerm: "Tax region",
  regionAssumption: "Uses England, Wales and Northern Ireland rates.",
  setRegion: "Set your region",
  setRegionOnWebsite: "Set your region on the website",
} as const;
