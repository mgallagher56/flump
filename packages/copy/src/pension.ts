/**
 * The Pension page's words, read by web's Pension page (`PensionContainer`, `PensionSummary`,
 * `PensionAccountsList`, `PensionDetails`, `PensionContributionScenario` and
 * `PensionTakeHomeEffect`) and the phone's Pension screen, so one edit here changes both. Words
 * only one app shows say so on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * what-if shows what a change would do, never what to choose (advice policy R1 and R5). Every
 * figure and every sentence with a threshold in it ("£100,000", "8%", "3%") comes from the engine
 * (ruling 6); these functions only put the engine's figures into words.
 */
import { formatCurrency } from "@flump/format";

/** Whole pounds: "£58,000". */
export const pounds = (value: number) => formatCurrency(value);

/** "+£97" and "-£58": a change with its sign. */
const signedPounds = (value: number) => {
  const text = pounds(value);
  return text.startsWith("-") ? text : `+${text}`;
};

/** Shown wherever a pension answer has not been given (owner decision 3). Never 0 or 5%. */
export const NOT_SET = "Not set";

const PROFILE = "Profile";
const NO_SALARY_BEFORE = "Add your salary in";
const NO_SALARY_AFTER = "to see the effect of a change on your take-home pay and your pot.";
const MISSING_BEFORE = "Add your employment type, salary and pension details in";
const MISSING_AFTER = "to see the estimated effect on take-home pay and your pot.";

/** The page header and the empty state. */
export const PENSION = {
  title: "Your pension",
  description: "Your pots and what goes in each month.",
  addPot: "Add pension pot",
  emptyTitle: "No pension pots yet",
  emptyDescription: "Add a pension pot to see its value and what goes in each month.",
  /** Read out while the figures load. Phone. */
  loading: "Loading your pension",
  /** When the page's reads fail. Phone. */
  loadErrorHeading: "We could not show your pension",
} as const;

/** The summary: the hero and the one cell. */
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

/** The line under the strip; the link opens the Retirement plan page. */
export const RETIREMENT = {
  sentence: "Your retirement plan shows what your pots could give you each year.",
  link: "Open your retirement plan",
} as const;

/** "Your pots": the pots, then the salary and contributions. */
export const DETAILS = {
  title: "Your pots",
  description: "What is paid straight into each pot, then what goes in from your salary.",
  pots: "Your pots",
  pastPot: "Past pot with nothing going in",
  nothingBesidesSalary: "Nothing besides what goes in from your salary",
  noMonthlyPayment: "No monthly payment set",
  showAllPots: "Show all pots",
  /** Phone: the drawer's words while open, as the Debt list's. */
  hideRestPots: "Hide the rest",
  facts: "Salary and contributions",
  salary: "Salary",
  youPay: "You pay",
  employerPays: "Employer pays",
  method: "Method",
  ratesNotSetNote: "Add your rates from your payslip to see what goes in each month.",
  edit: "Edit",
  editFacts: "Edit salary and contributions",
  methodSacrificeNi: "Salary sacrifice with your employer's National Insurance added",
  methodSacrifice: "Salary sacrifice",
  methodNone: "No salary sacrifice",
} as const;

/** "Edit Workplace pension": the pot's edit control. */
export const editPot = (name: string) => `Edit ${name}`;

/**
 * What goes into one pot each month: "£250 a month". A current pot with no payment of its own says
 * whether salary contributions are saved; which pot those go into is not known, so none claims them.
 */
export const potMonthly = (
  pot: { isCurrent: boolean; monthlyContribution: number },
  paysFromSalary: boolean,
): string => {
  if (!pot.isCurrent) {
    return DETAILS.pastPot;
  }
  if (pot.monthlyContribution > 0) {
    return `${pounds(pot.monthlyContribution)} ${TAKE_HOME.perMonth}`;
  }
  return paysFromSalary ? DETAILS.nothingBesidesSalary : DETAILS.noMonthlyPayment;
};

/** "£58,000 a year". */
export const salaryYearly = (salary: number) => `${pounds(salary)} a year`;

/** The form that edits the salary and contributions. */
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

/** The quiet drawer of UK pension rules. */
export const RULES = {
  title: "UK pension rules",
  /** Phone: the drawer's words while open. */
  hide: "Hide UK pension rules",
} as const;

/** The what-if zone. */
export const ZONE = {
  title: "Estimate a change",
  /** The invitation under the heading, open or closed. */
  intro: "See how a different contribution would change your take-home pay and your pot.",
  show: "Show estimate: change your contribution",
  input: "Your contribution",
  noSalary: `${NO_SALARY_BEFORE} ${PROFILE} ${NO_SALARY_AFTER}`,
  /** Web, where "Profile" is a link inside the sentence. */
  noSalaryBefore: NO_SALARY_BEFORE,
  noSalaryLink: PROFILE,
  noSalaryAfter: NO_SALARY_AFTER,
  /** Phone: the typed input's prompt, in place of web's slider. */
  inputHint: "Type a percentage of your salary. A ballpark figure is fine.",
} as const;

/** Phone: a typed percentage the input cannot take, in half steps up to the ceiling. */
export const contributionInputError = (max: number) =>
  `Enter a percentage from 0 to ${max} in steps of 0.5.`;

/** The effect on take-home pay. Some words repeat the shared UI package's take-home panel. */
export const TAKE_HOME = {
  outcomeLabel: "Change in take-home pay",
  perMonth: "a month",
  reachesPension: "Extra into your pension",
  reliefLabel: "Covered by tax and National Insurance relief",
  tableTitle: "Where the change in take-home pay comes from",
  /** Web. */
  partColumn: "Part",
  changeColumn: "Change a year",
  noChangeValue: "No change",
  noChange: "Move your contribution to see the estimated effect on take-home pay and your pot.",
  missing: `${MISSING_BEFORE} ${PROFILE} ${MISSING_AFTER}`,
  /** Web, where "Profile" is a link inside the sentence. */
  missingBefore: MISSING_BEFORE,
  missingLink: PROFILE,
  missingAfter: MISSING_AFTER,
  /** Phone: opens Pay's Edit pay details sheet. */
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

/** Phone: the take-home parts a contribution can change. Web reads them from `DELTA_TABLE_ROWS`. */
export const CHANGE_ROWS = {
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  studentLoan: "Student loan",
  hicbc: "Child Benefit charge",
} as const;

/** "As at tax year 2026/27". Phone: web reads the shared UI package's own. */
export const asAtTaxYear = (year: string) => `As at tax year ${year}`;

/** "-£58 a month". */
export const signedMonthly = (value: number) => `${signedPounds(value)} ${TAKE_HOME.perMonth}`;

/** The ways a what-if's change is paid, as the engine names them. */
type ChangeMethod = "assumed" | "net-pay" | "relief-at-source" | "salary-sacrifice";

/** "Covered by tax and National Insurance relief: £39 a month." */
export const reliefSentence = (relief: number, method?: ChangeMethod) =>
  `${method === "relief-at-source" ? OWN_PENSION.reliefLabel : TAKE_HOME.reliefLabel}: ${pounds(relief)} ${TAKE_HOME.perMonth}.`;

/** How the change is paid, behind the "i". */
export const methodNote = (method: ChangeMethod): string => {
  switch (method) {
    case "assumed":
      return TAKE_HOME.methodAssumed;
    case "net-pay":
      return TAKE_HOME.methodNetPay;
    case "relief-at-source":
      return OWN_PENSION.method;
    case "salary-sacrifice":
      return TAKE_HOME.methodSalarySacrifice;
  }
};

/** Read out once the outcome changes: "Change in take-home pay, -£58 a month". Phone. */
export const takeHomeAnnouncement = (monthly: number) =>
  `${TAKE_HOME.outcomeLabel}, ${signedMonthly(monthly)}`;

/**
 * What a self-employed person's page says in place of the salary, rates and employer words: only
 * the payments on their pots go in, and the provider's top-up is the tax relief.
 */
export const OWN_PENSION = {
  caption: "Payments into your pots",
  paymentsPrompt: "Enter what goes into a pot each month to see it here",
  goToPots: "Go to your pots",
  description: "What is paid into each pot.",
  facts: "Your income",
  income: "Income before tax",
  editIncome: "Edit in Profile",
  /** Phone: opens Income's Edit pay details sheet. */
  editIncomePhone: "Edit your income",
  recordPayments:
    "On the Self Assessment page, record what you pay into your pension before the top-up. Your tax estimate then shows any extra tax relief.",
  openSelfAssessment: "Open Self Assessment",
  noIncomeBefore: "Add your income in",
  noIncome: `Add your income in ${PROFILE} ${NO_SALARY_AFTER}`,
  input: "You pay in each month",
  show: "Show estimate: change what you pay in",
  /** Phone: the typed input's prompt. */
  inputHint: "Type an amount in whole pounds. A ballpark figure is fine.",
  reliefLabel: "Covered by the provider's top-up and any extra tax relief",
  method:
    "Assumes you pay from your own bank account and the provider adds basic rate tax relief. Any relief above the basic rate comes through Self Assessment and is already in this estimate.",
} as const;

/** Said when the profile holds a rate the page does not use. */
export const ownPercentLeftOut = (percent: number) =>
  `The ${percent}% contribution in your profile is left out here. It still counts in your take-home pay estimate.`;

/** Phone: a typed amount the input cannot take. */
export const ownInputError = (max: number) =>
  `Enter an amount from ${pounds(0)} to ${pounds(max)}.`;

/** The £100,000 line; its sentences are the engine's. */
export const TRAP = {
  model: "Model this contribution",
  regionTerm: "Tax region",
  regionAssumption: "Uses England, Wales and Northern Ireland rates.",
  setRegion: "Set your region",
  /** Phone. */
  setRegionOnWebsite: "Set your region on the website",
} as const;
