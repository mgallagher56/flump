/**
 * The words of "Parental leave pay" on Income, read by web (`ParentalLeavePlanner`) and the phone
 * (`ParentalLeavePlanner`), so one edit here changes both. UK only.
 *
 * Copy guide and advice policy: every sentence is the same for everyone, nothing says whether a
 * person qualifies, and nothing says what to do (R1, R2, R4). The figures come from the engine
 * (`selectParentalLeavePlan`); these functions only put them into words.
 */
import type {
  ParentalLeaveChoices,
  ParentalLeaveMonth,
  ParentalLeaveNote,
  ParentalLeavePlan,
  UkLeaveTypeId,
} from "@flump/finance-engine/pay";
import { formatCurrency, formatMonthYear } from "@flump/format";

/** Whole pounds: "£2,107". */
const pounds = (value: number) => formatCurrency(value);
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Each kind of leave, as the form names it. A new kind in the engine's rules needs a line here. */
export const LEAVE_TYPE_NAME: Readonly<Record<UkLeaveTypeId, string>> = {
  maternity: "Maternity leave",
  adoption: "Adoption leave",
  sharedParental: "Shared parental leave",
  paternity: "Paternity leave",
  maternityAllowance: "Maternity Allowance",
};

export const PARENTAL_LEAVE = {
  title: "Parental leave pay",
  intro: "See your estimated take-home pay each month while you are on leave.",
  show: "Show estimate: parental leave pay",
  hide: "Hide estimate: parental leave pay",
  /** Screen reader names for the two halves of the open section. */
  inputs: "Parental leave details",
  result: "Parental leave estimate",
  type: "Type of leave",
  startMonth: "Month leave starts",
  startHint: "Counted from the first of the month.",
  weeksOff: "Weeks off",
  allowance: "Maternity Allowance a week",
  allowanceHint: "The weekly amount you expect or have been told.",
  employerPaysMore: "My employer pays more than the statutory amount",
  /** One of the employer's two runs of weeks. */
  runWeeks: (run: number) => (run === 1 ? "First weeks at a higher rate" : "Weeks after that"),
  runPercent: (run: number) =>
    run === 1 ? "Share of usual pay for those weeks" : "Share of usual pay after that",
  onTop: "Statutory pay is added on top",
  onTopHint: "Up to your usual pay. Your employer's policy says which applies.",
  /** The employer's pay is left out until a run has both its weeks and its share. */
  employerPayToFinish:
    "Your employer's extra pay is not all counted yet. Enter both the weeks and the share of usual pay.",
  /** No weeks typed: the plan has nothing to show. */
  noWeeks: "Enter the weeks off to see an estimate.",
  /** An allowance with no amount typed: blank is never £0. */
  noAllowance: "Enter the weekly allowance to see an estimate.",
  percentError: "Enter a percentage from 0 to 100.",
  noPayLabel: "Months with no pay",
  showAllMonths: "Show the later months",
  hideLaterMonths: "Hide the later months",
  assumptions: "What this estimate assumes",
  qualify: "Flump does not check whether you qualify.",
  goals: "Go to Savings goals",
} as const;

/** What the figures rest on: the same list for everyone, in the drawer. */
export const LEAVE_ASSUMPTIONS: ReadonlyArray<string> = [
  "Your average weekly earnings are your saved salary divided by 52. Employers use about 8 weeks of actual pay before a set date.",
  "With salary sacrifice, average earnings are counted after it, and none is taken from statutory pay.",
  "A Maternity Allowance amount stays as you type it for every paid week, even when rates change in April.",
  "Leave starts on the first of the month and pay arrives at the end of it.",
  "Tax is worked out over the tax year so far, with a normal tax code. A lower month can bring some tax back.",
  "Any other pension contribution stays at the same percentage and comes off what you are paid.",
  "Shared parental leave and pay are shared between both parents. Maternity or adoption pay already taken comes off the total.",
  "If you are self-employed, days off take away that share of your usual take-home pay. Your tax bill is not worked out again.",
  "Bonuses, pay rises, other income and employer pension contributions are left out.",
];

/** The GOV.UK link for the chosen kind of leave. */
export const leaveGuideLabel = (type: UkLeaveTypeId) =>
  `${LEAVE_TYPE_NAME[type]} on GOV.UK: who can get it`;

/** "March 2027", from the engine's "2027-03". */
export const leaveMonthName = (month: string) => formatMonthYear(`${month}-01`, { month: "long" });

export const weeksHint = (paid: number, most: number) =>
  paid === most
    ? `Up to ${count(most, "week")}. All are paid.`
    : `Up to ${most}. Up to ${paid} are paid.`;

/** What the weeks field says when it cannot use what was typed. */
export const weeksError = (most: number) => `Enter a whole number up to ${most}.`;

/** What to fill in before there is an estimate. */
export const leavePrompt = (choices: Pick<ParentalLeaveChoices, "weeksOff">) =>
  choices.weeksOff ? PARENTAL_LEAVE.noAllowance : PARENTAL_LEAVE.noWeeks;

const payName = (plan: ParentalLeavePlan) =>
  plan.basis === "take-home" ? "take-home pay" : "pay before tax";

/** Over the months: what each amount in the list is. */
export const leaveMonthsHeading = (plan: ParentalLeavePlan) =>
  `Estimated ${payName(plan)} by month`;

/** How the whole of the leave compares with usual pay: its label, and the figure with no sign. */
export function leaveHeadline(plan: ParentalLeavePlan): { label: string; amount: number } {
  const { shortfall } = plan.totals;
  const label =
    shortfall > 0 ? "Less than usual" : shortfall < 0 ? "More than usual" : "The same as usual";
  return { label: `${label} during leave`, amount: Math.abs(shortfall) };
}

/** "an estimated £2,630 less than usual", or "the same as usual". */
function comparedWithUsual(plan: ParentalLeavePlan): string {
  const { shortfall } = plan.totals;
  const words =
    shortfall === 0
      ? "the same as usual"
      : `an estimated ${pounds(Math.abs(shortfall))} ${shortfall > 0 ? "less" : "more"} than usual`;
  return plan.basis === "before-tax" ? `${words} before tax` : words;
}

/** Under the headline figure. */
export const leaveTotals = (plan: ParentalLeavePlan) =>
  `Estimated ${payName(plan)} is ${pounds(plan.totals.pay)} over ${count(plan.months.length, "month")}. Usually it is ${pounds(plan.totals.usualPay)}.`;

/** The row that shares the shortfall over the months left, and its figure. */
export const beforeLeaveLabel = (months: number) =>
  months === 1 ? "In the 1 month before leave" : `Spread over the ${months} months before leave`;
export const beforeLeaveFigure = (monthly: number) => `${pounds(monthly)} a month`;

/** The line under a month's name: how it compares, any tax back, and unpaid days. */
export function leaveMonthDetail(month: ParentalLeaveMonth): string {
  const parts = [
    month.shortfall > 0
      ? `${pounds(month.shortfall)} less than usual`
      : month.shortfall < 0
        ? `${pounds(-month.shortfall)} more than usual`
        : "Same as usual",
  ];
  if (month.taxBack > 0) {
    parts.push(`includes ${pounds(month.taxBack)} of tax paid back`);
  }
  if (month.unpaidDays === month.daysInMonth) {
    parts.push("no pay this month");
  } else if (month.unpaidDays > 0) {
    parts.push(`${count(month.unpaidDays, "day")} with no pay`);
  }
  return parts.join(", ");
}

/** What is particular to this plan's dates or person, in words. */
export function leaveNote(note: ParentalLeaveNote): string {
  switch (note.code) {
    case "proposedRate":
      return `From April ${note.taxYear.slice(0, 4)} this uses the proposed rate of ${formatCurrency(note.weekly, undefined, { fractionDigits: 2 })} a week, which is not yet law.`;
    case "latestLeaveRateUsed":
      return `Later statutory rates are not published yet, so the ${note.taxYear} rate is used.`;
    case "latestTaxRatesUsed":
      return `Later tax rates are not published yet, so the ${note.taxYear} rates are used.`;
    case "beforeTax":
      return `Scottish Income Tax rates for ${note.taxYear} are not published yet, so every month is shown before tax, usual pay included.`;
    case "engine":
      return note.text;
  }
}

/** The closed zone's line once something has changed, and the announcement. */
export const leaveSummary = (plan: ParentalLeavePlan) =>
  `Your illustration: ${comparedWithUsual(plan)} over ${count(plan.weeksOff, "week")} of leave.`;
/** What is read out: the comparison, then anything still to fill in. */
export function leaveAnnouncement(
  plan: ParentalLeavePlan | null,
  choices: Pick<ParentalLeaveChoices, "weeksOff">,
  employerPayUnfinished: boolean,
): string {
  if (!plan) {
    return leavePrompt(choices);
  }
  const compared = `${comparedWithUsual(plan)} during leave`;
  return employerPayUnfinished ? `${compared}. ${PARENTAL_LEAVE.employerPayToFinish}` : compared;
}
