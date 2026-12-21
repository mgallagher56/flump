/**
 * The Pay tab's words (E12 S13, plan 9.10d), copied from web's Take-home pay page so both apps say
 * the same: `TakeHomeContainer`, `TakeHomeCalculator`, `TakeHomeBreakdown`, `PayChangeTool`,
 * `TaxEstimateNote`, `DELTA_PANEL_COPY` and, for the pay details sheet, the fields of web's
 * `AgeAndPaySection`, `ProfileTab` and `PensionDetails`. Web's `payCopyParity.test.tsx` pins each
 * one to web's own. Where a web link opens a page the app does not have, the words say "on the
 * website" after web's own.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. "Estimate" for
 * what Flump works out; facts only, with no advice about pay or pensions (advice policy R1). The
 * figures come from the engine (`selectPayPage`, `selectPayChange`); these functions only put them
 * into words.
 */
import type { PayDayFigures, PayFrequency, PayThirdCard } from "@flump/finance-engine/pay";
import { formatCurrency, formatPercent } from "@flump/format";

/** Whole pounds, as web's `formatCurrency`: "£2,107". */
const pounds = (value: number) => formatCurrency(value);

/** Web's `PageHeader` on the Income page (owner, 20 December 2026: was Take-home pay). */
export const PAY = {
  title: "Income",
  description: "What you take home each month, and what a change in pay would do to it.",
  /** Opens the pay details sheet. Mobile only: web edits these on Profile and Pension. */
  editDetails: "Edit pay details",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your take-home pay",
  /** When the page's read fails. Mobile only. */
  loadErrorHeading: "We could not show your take-home pay",
} as const;

/** Web's hero, its prompts and the strip (`TakeHomeCalculator`). */
export const HERO = {
  label: "Monthly take-home pay",
  /** Web's `DELTA_PANEL_COPY.unverifiedBadge`, inside the hero. */
  estimateLabel: "Unverified estimate",
  workedOut: "After tax and deductions",
  typed: "The take-home pay you entered",
  noSalary: "Add your salary before tax to see an estimate of your take-home pay.",
  addSalary: "Add salary",
  addDetails: "Add your details",
  /** Web's line when the engine gives none for a refused year. */
  refusedFallback: "Take-home pay cannot be worked out for this tax year yet.",
} as const;

/** Web's prompt when a salary is saved but other facts are missing. */
export const missingFactsPrompt = (missingWords: string) =>
  `Add your ${missingWords} to see an estimate of your take-home pay.`;

export const STRIP = {
  salary: "Salary before tax",
  salaryCaption: "A year",
  payBeforeTax: "Monthly pay before tax",
  payBeforeTaxCaption: "Your saved salary, a month",
  taxAndNi: "Tax and National Insurance",
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  /** Web's `notSetLabel` on a part that is nothing: never £0. */
  none: "None",
  /** The typed take-home's one prompt in place of the parts. */
  typedPromptTitle: "Add your salary before tax to see what comes off your pay",
  typedPromptDescription: "Income Tax, National Insurance and pension are worked out from it.",
} as const;

/** Web's `THIRD_CARD_LABELS`: the strip's third card, by the deductions it holds. */
export const THIRD_CARD_LABELS: Record<PayThirdCard, string> = {
  pensionAndStudentLoan: "Pension and student loan",
  pension: "Pension",
  studentLoan: "Student loan",
};

/** Web's `TakeHomeBreakdown` and the details under its table. */
export const DETAILS = {
  show: "Show details",
  tableCaption: "Where your pay goes each month",
  shareNotTakenHome: "Share of pay not taken home",
  shareNotTakenHomeHint:
    "Tax, National Insurance, pension and student loan as a share of pay before tax",
  payAfterPension: "Pay after pension, before tax",
  payAfterPensionHint: "Your salary before tax, less your pension contribution",
} as const;

/** Web's `PAY_PART_LABELS`: each pay part, named once on the page, in the table. */
export const PAY_PART_LABELS = {
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  studentLoan: "Student loan",
  takeHome: "Take-home pay",
} as const;

/** Web's share of pay not taken home: a whole percentage, en-GB ("21%"). */
export const sharePercent = (share: number) => formatPercent(share, { fraction: true });

/** Web's `TaxEstimateNote` under the details. */
export const taxEstimateNote = (taxYear: string) =>
  `Estimate for ${taxYear}, based on the figures you entered`;

/** Web's what-if zone around "Change your pay". */
export const ZONE = {
  title: "Estimate a change",
  /** Web's zone `intro`: the invitation under the heading, open or closed. */
  intro: "See how your take-home pay would change.",
  show: "Show estimate: change your pay",
  /** Web's `DELTA_PANEL_COPY.unverifiedBanner`, first in the zone's notice. */
  unverifiedBanner:
    "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
  /** Web's link to the pay rise calculator, which holds every other option (the app's tool). */
  calculator: "Try other salaries, bonuses and pensions in the pay rise calculator",
} as const;

/** Web's summary while the zone is closed and nothing has changed. */
export const zoneSummarySaved = (salary: number) =>
  `Starting from your saved salary of ${pounds(salary)} a year and your take-home pay above.`;

/**
 * Web's summary once a change in pay is tried that changes the take-home pay. A rise and a fall
 * each have their own words, so no figure needs a sign.
 */
export const zoneSummaryModified = (change: number, monthly: number) =>
  change > 0
    ? `Your illustration: a ${pounds(change)} pay rise adds an estimated ${pounds(monthly)} a month to your take-home pay.`
    : `Your illustration: ${pounds(-change)} less pay a year takes an estimated ${pounds(-monthly)} a month off your take-home pay.`;

/** Web's announcement once the change in pay changes. */
export const zoneAnnouncement = (monthly: number) =>
  monthly < 0
    ? `estimated change in take-home pay: ${pounds(-monthly)} a month less`
    : monthly > 0
      ? `estimated change in take-home pay: ${pounds(monthly)} a month more`
      : `estimated change in take-home pay: ${pounds(0)} a month`;

/** Web's `PayChangeTool`, with a typed amount in place of the slider. */
export const PAY_CHANGE = {
  label: "Change in pay a year, before tax",
  get hint() {
    return `For less pay, use a minus, such as ${pounds(-5000)}.`;
  },
  result: "Change in take-home pay",
  /** After the signed figure: "+£283 a month". */
  unit: "a month",
  /** The list of what changes, from the engine's `selectPayChange` parts. */
  partsHeading: "What changes each month",
  payBeforeTax: "Pay before tax",
} as const;

/** The pay details sheet: web's field labels and options, where web edits each. */
export const PAY_DETAILS = {
  /** The sheet's heading. Mobile only. */
  title: "Pay details",
  /** Web's `AgeAndPaySection`. */
  salary: "Yearly salary before tax",
  /** Web's `AgeAndPaySection`: how often pay arrives and how it is set. */
  payFrequency: "How often you are paid",
  payBasis: "Your pay is set by",
  hourlyRate: "Hourly rate before tax",
  usualHours: "Usual hours a week",
  hourlyPrompt: "Enter your rate and usual hours to work out your pay.",
  /** Mobile only: Save with hourly pay half filled in. */
  hourlyProblem: "Enter your hourly rate and your usual hours a week.",
  hoursProblem: "Enter usual hours a week between 0 and 168.",
  employmentType: "Employment type",
  /** Web's `ProfileTab` "How we work out your tax". */
  taxRegion: "Where do you pay tax?",
  studentLoan: "Student loan plan",
  /** Web's `AgeAndPaySection` in "% of salary". */
  pension: "Your pension contribution (% of salary)",
  /** Web's `PensionDetails` "Method", with its words for each answer. */
  method: "Method",
  methodSacrifice: "Salary sacrifice",
  methodNoSacrifice: "No salary sacrifice",
  /**
   * Web's salary sacrifice checkbox hint, naming salary sacrifice. Mobile only: here it sits under
   * the "Method" group, above every answer, so it says which one it is true of.
   */
  methodHint: "Salary sacrifice is taken from your pay before Income Tax and National Insurance.",
  notSet: "Not set",
  save: "Save details",
  cancel: "Cancel",
  /** Web's percentage check (the account forms' rate). */
  pensionProblem: "Enter a percentage from 0 to 100.",
  /** The rest of the profile, split between Your pension and the website (S12). Mobile only. */
  elsewhere:
    "Your employer's pension contribution is on Your pension. Your year of birth is on the Flump website for now.",
  ageAndPayOnWebsite: "Your age and pay on the website",
  openPension: "Open Your pension",
} as const;

/** Web's `PAY_FREQUENCY_OPTIONS`. */
export const PAY_FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Every month" },
  { value: "four-weekly", label: "Every 4 weeks" },
  { value: "fortnightly", label: "Every 2 weeks" },
  { value: "weekly", label: "Every week" },
] as const;

/** Web's `PAY_BASIS_ITEMS`. */
export const PAY_BASIS_OPTIONS = [
  { value: "salary", label: "Yearly salary" },
  { value: "hourly", label: "Hourly rate" },
] as const;

/** Web's `PER_PAY_DAY`: one pay day's figure, after the amount. */
const PER_PAY_DAY: Record<PayFrequency, string> = {
  monthly: "a month",
  "four-weekly": "every 4 weeks",
  fortnightly: "every 2 weeks",
  weekly: "a week",
};

/** Web's salary hint for pay that is not monthly: "£1,000 a week before tax". */
export const salaryPerPayDay = (amount: number, frequency: PayFrequency) =>
  `${pounds(amount)} ${PER_PAY_DAY[frequency]} before tax`;

/** Web's hint under the usual hours, one figure a sentence, from the engine's figures. */
/** Which hours the yearly hint counts: the usual hours, or the hours log average. */
const HOURS_WORDS = { usual: "these hours", logged: "the average hours you logged" } as const;

export const hourlyPayHint = (
  year: number,
  perPayDay: number,
  frequency: PayFrequency,
  fromLog = false,
) =>
  `${pounds(year)} a year before tax, with ${fromLog ? HOURS_WORDS.logged : HOURS_WORDS.usual} every week of the year, paid holiday included.${
    frequency === "monthly" ? "" : ` That is ${pounds(perPayDay)} ${PER_PAY_DAY[frequency]}.`
  }`;

/** Web's `PayDayFigures` line in the take-home details, for pay every week, 2 weeks or 4 weeks. */
export const payDayLine = (figures: PayDayFigures) =>
  `Each pay day: about ${pounds(figures.takeHome)} take-home ${PER_PAY_DAY[figures.frequency]}.`;

/** Web's `PAY_DAY_AVERAGE_NOTE`. */
export const PAY_DAY_AVERAGE_NOTE =
  "Some months have an extra pay day, so the monthly figures are for an average month.";

/** Web's `EMPLOYMENT_TYPE_OPTIONS`. */
export const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
  { value: "other", label: "Other" },
] as const;

/** Web's `TAX_REGION_OPTIONS`. */
export const TAX_REGION_OPTIONS = [
  { value: "", label: "Not set (England, Wales and Northern Ireland rates assumed)" },
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const;

/** Web's "not set" student loan option, then `STUDENT_LOAN_OPTIONS`. */
export const STUDENT_LOAN_NOT_SET = "Not set (no loan assumed)";
export const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
] as const;

/** Web's `formatPlan`, for several saved plans shown as one option ("Plan 1 and Plan 2"). */
export const formatPlans = (plans: ReadonlyArray<string>) =>
  plans
    .map((plan) => (plan === "POSTGRAD" ? "Postgraduate loan" : plan.replace("PLAN_", "Plan ")))
    .join(" and ");

const hoursText = (hours: number) =>
  `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(hours)} ${hours === 1 ? "hour" : "hours"}`;

/** Web's `HoursLog` on the Pay page: the hours log for people paid by the hour. */
export const HOURS_LOG = {
  title: "Hours you worked",
  description:
    "Log the hours you work each week or month. Your pay uses the average of the last 13 weeks you logged.",
  kindLabel: "Log hours for",
  firstDay: "First day",
  month: "Month",
  hoursWorked: "Hours worked",
  add: "Log hours",
  show: "Show logged hours",
  remove: "Remove",
  dayProblem: "Enter the first day of the week.",
  weekNotEnded: "Pick a week that has ended. Log hours once the week is over.",
  hoursProblem: "Enter hours worked.",
  loadFailed: "Your logged hours did not load. Try again later.",
  overlap: "These dates overlap hours you already logged.",
  saveFailed: "Your hours were not saved. Try again.",
  removeFailed: "Those hours were not removed. Try again.",
  /** Said once a save or a remove went through, as the paid-off-by month's "Month saved.". */
  logged: "Hours logged.",
  removed: "Hours removed.",
  removeMessage: "Your pay will be worked out again from the hours left in your log.",
  removeConfirm: "Remove hours",
  needsConnection: "Logging hours needs a connection.",
} as const;

export const HOURS_KIND_OPTIONS = [
  { value: "week", label: "A week" },
  { value: "month", label: "A month" },
] as const;

/** Web's `hoursLogSummaryText`: what the pay figures read, one figure in one sentence. */
export const hoursLogSummary = (loggedHoursAWeek: number | null, usualHoursAWeek: number | null) =>
  loggedHoursAWeek !== null
    ? `Your pay is worked out from ${hoursText(loggedHoursAWeek)} a week, the average of the hours you logged.`
    : usualHoursAWeek !== null
      ? `Your pay is worked out from your usual ${hoursText(usualHoursAWeek)} a week until you log some hours.`
      : "Log your hours to see your pay.";

/** Web's over-the-limit hours error: a stretch holds at most 24 hours for each of its days. */
export const hoursOverProblem = (max: number) => `Enter hours worked between 0 and ${max}.`;

/** A logged stretch's hours, as web's list shows them. */
export const loggedHours = (hours: number) => hoursText(hours);

/** The remove button's name, as web's ("Remove hours for 7 Dec to 13 Dec 2026"). */
export const removeHoursLabel = (name: string) => `Remove hours for ${name}`;

/** The remove confirmation's title, as web's. */
export const removeHoursTitle = (name: string) => `Remove hours for ${name}?`;
