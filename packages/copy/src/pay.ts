/**
 * The Income page's words, read by web (`TakeHomeContainer`, `TakeHomeCalculator`,
 * `TakeHomeBreakdown`, `PayChangeTool`, `PayDayFigures`, `HoursLog` and, for the pay details
 * fields, Profile's `AgeAndPaySection` and `ProfileSections`) and the phone's Pay tab and pay
 * details sheet, so one edit here changes both. Words only one app shows say so on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. "Estimate" for
 * what Flump works out; facts only, with no advice about pay or pensions (advice policy R1). The
 * figures come from the engine (`selectPayPage`, `selectPayChange`); these functions only put them
 * into words.
 */
import type { HousingStatus } from "@flump/finance-engine/onboarding";
import type { PayDayFigures, PayFrequency, PayThirdCard } from "@flump/finance-engine/pay";
import { currencySymbol, currencyWords, formatCurrency } from "@flump/format";
import { DETAILS as PENSION_DETAILS, DETAILS_FORM, NOT_SET } from "./pension.js";

/** Whole pounds: "£2,107". */
const pounds = (value: number) => formatCurrency(value);

/** The page header (owner, 20 December 2026: was Take-home pay). */
export const PAY = {
  title: "Income",
  description: "What you take home each month, and what a change in pay would do to it.",
  /** Web outside the UK, where take-home pay is typed and there is no what-if. */
  descriptionOutsideUk: "What you take home each month.",
  /** Phone: opens the pay details sheet. Web edits these on Profile and Pension. */
  editDetails: "Edit pay details",
  /** Read out while the figures load. Phone. */
  loading: "Loading your take-home pay",
  /** When the page's read fails. Phone. */
  loadErrorHeading: "We could not show your take-home pay",
} as const;

/** The hero and its prompts. */
export const HERO = {
  label: "Monthly take-home pay",
  /** The phone's Self Assessment hero tag. Web shows the shared UI package's `unverifiedBadge`. */
  estimateLabel: "Unverified estimate",
  /** Phone: the Income hero tag. Web shows the shared UI package's `takeHomeEstimateBadge`. */
  takeHomeEstimateLabel: "Estimated",
  workedOut: "After tax and deductions",
  typed: "The take-home pay you entered",
  noSalary: "Add your salary before tax to see an estimate of your take-home pay.",
  addSalary: "Add salary",
  addDetails: "Add your details",
  /** Web's prompt outside the UK, where take-home pay is typed. */
  noTakeHome: "Add your monthly take-home pay to use it in your budget.",
  addTakeHome: "Add take-home pay",
  changeTakeHome: "Change take-home pay",
  /** The line when the engine gives none for a refused year. */
  refusedFallback: "Take-home pay cannot be worked out for this tax year yet.",
} as const;

/** The prompt when a salary is saved but other facts are missing. */
export const missingFactsPrompt = (missingWords: string) =>
  `Add your ${missingWords} to see an estimate of your take-home pay.`;

export const STRIP = {
  salary: "Salary before tax",
  salaryCaption: "A year",
  payBeforeTax: "Monthly pay before tax",
  taxAndNi: "Tax and National Insurance",
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  /** On a part that is nothing: never £0. */
  none: "None",
  /** The typed take-home's one prompt in place of the parts. */
  typedPromptTitle: "Add your salary before tax to see what comes off your pay",
  typedPromptDescription: "Income Tax, National Insurance and pension are worked out from it.",
} as const;

/** The strip's third card, by the deductions it holds. */
export const THIRD_CARD_LABELS: Record<PayThirdCard, string> = {
  pensionAndStudentLoan: "Pension and student loan",
  pension: "Pension",
  studentLoan: "Student loan",
};

/** The breakdown table. */
export const DETAILS = {
  show: "Show details",
  tableCaption: "Where your pay goes each month",
} as const;

/** Each pay part, named once on the page, in the table. */
export const PAY_PART_LABELS = {
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  studentLoan: "Student loan",
  takeHome: "Take-home pay",
} as const;

/** Web's note under a tax estimate. */
export const taxEstimateNote = (taxYear: string) =>
  `Estimate for ${taxYear}, based on the figures you entered`;

/** The what-if zone around "Change your pay". */
export const ZONE = {
  title: "Estimate a change",
  /** The invitation under the heading, open or closed. */
  intro: "See how your take-home pay would change with an increase or decrease.",
  show: "Show estimate: change your pay",
  /** Phone: first in the page's notice. Web shows the shared UI package's `unverifiedBanner`. */
  unverifiedBanner:
    "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
} as const;

/** The summary while the zone is closed and nothing has changed. */
export const zoneSummarySaved = (salary: number) =>
  `Starting from your saved salary of ${pounds(salary)} a year and your take-home pay above.`;

/**
 * The summary once a change in pay is tried that changes the take-home pay. A rise and a fall
 * each have their own words, so no figure needs a sign.
 */
export const zoneSummaryModified = (change: number, monthly: number) =>
  change > 0
    ? `Your illustration: a ${pounds(change)} pay rise adds an estimated ${pounds(monthly)} a month to your take-home pay.`
    : `Your illustration: ${pounds(-change)} less pay a year takes an estimated ${pounds(-monthly)} a month off your take-home pay.`;

/** The announcement once the change in pay changes. */
export const zoneAnnouncement = (monthly: number) =>
  monthly < 0
    ? `estimated change in take-home pay: ${pounds(-monthly)} a month less`
    : monthly > 0
      ? `estimated change in take-home pay: ${pounds(monthly)} a month more`
      : `estimated change in take-home pay: ${pounds(0)} a month`;

/** "Change your pay": a slider on web, a typed amount on the phone. */
export const PAY_CHANGE = {
  /** Names both directions, so a decrease is found without a hint. */
  label: "Increase or decrease in pay a year, before tax",
  result: "Change in take-home pay",
  /** After the signed figure: "+£283 a month". */
  unit: "a month",
  /** The heading of the list of what changes. */
  changesHeading: "Changes",
  payBeforeTax: "Pay before tax",
} as const;

/** How a contribution is typed. Only the percentage is stored; the engine turns pounds into it. */
export type ContributionUnit = "percent" | "monthly";

/** The switch between the two forms. */
export const CONTRIBUTION_UNIT_LABEL = "Enter pension contributions as";
export const contributionUnitItems = (): Array<{ value: ContributionUnit; label: string }> => [
  { value: "percent", label: "% of salary" },
  { value: "monthly", label: `${currencySymbol()} a month` },
];
export const contributionUnitWords = (unit: ContributionUnit) =>
  unit === "monthly" ? `${currencySymbol()} a month` : "% of salary";

/** Why pounds a month is off: pounds turn into the stored percentage only with a salary. */
export const noSalaryForMonthly = () => `Add your salary to enter ${currencyWords()} a month.`;

/** Web: "Your contribution (% of salary)", on one line beside "Employer contribution". */
export const pensionContributionLabel = (unit: string) => `Your contribution (${unit})`;

/** Phone, where it stands alone: "Your pension contribution (£ a month)". */
export const yourPensionContributionLabel = (unit: ContributionUnit) =>
  `Your pension contribution (${contributionUnitWords(unit)})`;

/** The pay details fields: the phone's sheet, and where web edits each. */
export const PAY_DETAILS = {
  /** Phone: the sheet's heading. */
  title: "Pay details",
  salary: DETAILS_FORM.salary,
  payFrequency: "How often you are paid",
  /** The choice of a year, a pay day or an hour (`PAY_ENTRY_OPTIONS`). */
  payEntry: "Enter your pay by",
  hourlyRate: "Hourly rate before tax",
  usualHours: "Usual hours a week",
  hourlyPrompt: "Enter your rate and usual hours to work out your pay.",
  /** Phone: Save with hourly pay half filled in. */
  hourlyProblem: "Enter your hourly rate and your usual hours a week.",
  hoursProblem: "Enter usual hours a week between 0 and 168.",
  /** Phone: Save with pay by the pay day chosen and no usable amount. */
  payDayProblem: "Enter your pay before tax for one pay day.",
  employmentType: "Employment type",
  taxRegion: "Where do you pay tax?",
  studentLoan: "Student loan plan",
  method: PENSION_DETAILS.method,
  methodSacrifice: PENSION_DETAILS.methodSacrifice,
  methodNoSacrifice: PENSION_DETAILS.methodNone,
  /**
   * Phone: web's salary sacrifice checkbox hint, naming salary sacrifice, as here it sits under
   * the "Method" group, above every answer.
   */
  methodHint: "Salary sacrifice is taken from your pay before Income Tax and National Insurance.",
  notSet: NOT_SET,
  save: DETAILS_FORM.save,
  cancel: DETAILS_FORM.cancel,
  /** Phone: the percentage check (as the account forms' rate). */
  pensionProblem: "Enter a percentage from 0 to 100.",
  /** Phone: pounds a month that come to more than the salary. */
  pensionMonthlyProblem: "Enter an amount up to your pay for a month, before tax.",
  /** Phone: the rest of the profile, split between Your pension and the website (S12). */
  elsewhere:
    "Your employer's pension contribution is on Your pension. Your year of birth is on the Flump website for now.",
  ageAndPayOnWebsite: "Your age and pay on the website",
  openPension: "Open Your pension",
  /** Web's `AgeAndPaySection` outside the UK: the one pay figure, typed. */
  takeHome: "Monthly take-home pay",
  takeHomeHint: "What reaches your bank account each month, after tax.",
  elsewhereOutsideUk: "Your year of birth is on the Flump website for now.",
} as const;

/** How often pay arrives (finance-engine PAY_FREQUENCIES). */
export const PAY_FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Every month" },
  { value: "twice-monthly", label: "Twice a month" },
  { value: "four-weekly", label: "Every 4 weeks" },
  { value: "fortnightly", label: "Every 2 weeks" },
  { value: "weekly", label: "Every week" },
] as const;

/** How pay is set (finance-engine PAY_BASES). */
export const PAY_BASIS_OPTIONS = [
  { value: "salary", label: "Yearly salary" },
  { value: "hourly", label: "Hourly rate" },
] as const;

/**
 * How a person types their pay. The first and last are the saved pay basis; the middle one is a
 * salary too, typed as the amount for one pay day (`payDayAmount`). Short words, so the three fit
 * one line of most phones.
 */
export const PAY_ENTRY_OPTIONS = [
  { value: "salary", label: "Year" },
  { value: "pay-day", label: "Pay day" },
  { value: "hourly", label: "Hour" },
] as const;
export type PayEntry = (typeof PAY_ENTRY_OPTIONS)[number]["value"];

/** The amount's label by how often pay arrives, so it says the period and that it is before tax. */
const PAY_DAY_AMOUNT_LABELS: Record<PayFrequency, string> = {
  monthly: "Pay each month, before tax",
  "twice-monthly": "Pay each pay day, before tax",
  "four-weekly": "Pay every 4 weeks, before tax",
  fortnightly: "Pay every 2 weeks, before tax",
  weekly: "Pay each week, before tax",
};
export const payDayAmountLabel = (frequency: PayFrequency) => PAY_DAY_AMOUNT_LABELS[frequency];

/**
 * Under the amount: which figure it is and, once typed, the yearly pay it gives. The engine takes
 * pension and salary sacrifice off the salary itself, so the amount is the one before both.
 */
export const payDayAmountHint = (year: number | null, payDays: number) =>
  `Your pay before tax, pension and salary sacrifice are taken off, not what reaches your bank account.${
    year === null ? "" : ` ${pounds(year)} a year before tax, from ${payDays} pay days.`
  }`;

/** One pay day's figure, after the amount: "£520 a week". */
export const PER_PAY_DAY: Record<PayFrequency, string> = {
  monthly: "a month",
  "twice-monthly": "twice a month",
  "four-weekly": "every 4 weeks",
  fortnightly: "every 2 weeks",
  weekly: "a week",
};

/** The salary hint for pay that is not monthly: "£1,000 a week before tax". */
export const salaryPerPayDay = (amount: number, frequency: PayFrequency) =>
  `${pounds(amount)} ${PER_PAY_DAY[frequency]} before tax`;

/** Which hours the yearly hint counts: the usual hours, or the hours log average. */
const HOURS_WORDS = { usual: "these hours", logged: "the average hours you logged" } as const;

/** The hint under the usual hours, one figure a sentence, from the engine's figures. */
export const hourlyPayHint = (
  year: number,
  perPayDay: number,
  frequency: PayFrequency,
  fromLog = false,
) =>
  `${pounds(year)} a year before tax, with ${fromLog ? HOURS_WORDS.logged : HOURS_WORDS.usual} every week of the year, paid holiday included.${
    frequency === "monthly" ? "" : ` That is ${pounds(perPayDay)} ${PER_PAY_DAY[frequency]}.`
  }`;

/** The line in the take-home details, for pay that is not monthly. */
export const payDayLine = (figures: PayDayFigures) =>
  `Each pay day: about ${pounds(figures.takeHome)} take-home ${PER_PAY_DAY[figures.frequency]}.`;

/** Under that line. */
export const PAY_DAY_AVERAGE_NOTE =
  "Some months have an extra pay day, so the monthly figures are for an average month.";

/** The note under a pay day's line, or null: pay twice a month brings 2 pay days in every month. */
export const payDayNote = (figures: Pick<PayDayFigures, "frequency">) =>
  figures.frequency === "twice-monthly" ? null : PAY_DAY_AVERAGE_NOTE;

/** Employment types. */
export const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
  { value: "other", label: "Other" },
] as const;

/** Where the person pays tax. */
export const TAX_REGION_OPTIONS = [
  { value: "", label: "Not set (England, Wales and Northern Ireland rates assumed)" },
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const;

/** The "not set" student loan option, then the plans. */
export const STUDENT_LOAN_NOT_SET = "Not set (no loan assumed)";
export const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
] as const;

/** Several saved plans shown as one option ("Plan 1 and Plan 2"). */
export const formatPlans = (plans: ReadonlyArray<string>) =>
  plans
    .map((plan) => (plan === "POSTGRAD" ? "Postgraduate loan" : plan.replace("PLAN_", "Plan ")))
    .join(" and ");

/** Hours as the log shows them: "1 hour", "7.5 hours". */
export const hoursText = (hours: number) =>
  `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(hours)} ${hours === 1 ? "hour" : "hours"}`;

/** The hours log for people paid by the hour. */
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

/** What the pay figures read, one figure in one sentence. */
export const hoursLogSummary = (loggedHoursAWeek: number | null, usualHoursAWeek: number | null) =>
  loggedHoursAWeek !== null
    ? `Your pay is worked out from ${hoursText(loggedHoursAWeek)} a week, the average of the hours you logged.`
    : usualHoursAWeek !== null
      ? `Your pay is worked out from your usual ${hoursText(usualHoursAWeek)} a week until you log some hours.`
      : "Log your hours to see your pay.";

/** The over-the-limit hours error: a stretch holds at most 24 hours for each of its days. */
export const hoursOverProblem = (max: number) => `Enter hours worked between 0 and ${max}.`;

/** Phone: a logged stretch's hours. */
export const loggedHours = (hours: number) => hoursText(hours);

/** The remove button's name ("Remove hours for 7 Dec to 13 Dec 2026"). */
export const removeHoursLabel = (name: string) => `Remove hours for ${name}`;

/** The remove confirmation's title. */
export const removeHoursTitle = (name: string) => `Remove hours for ${name}?`;

/** Where the person lives: four answers with equal weight, in a fixed order. */
export const HOUSING_OPTIONS: ReadonlyArray<{ value: HousingStatus; label: string }> = [
  { value: "renting", label: "Renting" },
  { value: "mortgage", label: "Paying a mortgage" },
  { value: "own_outright", label: "Own with no mortgage" },
  { value: "living_with_family", label: "Living with family or friends" },
];
