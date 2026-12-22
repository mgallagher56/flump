/**
 * The words of "Parental leave pay" on Income, read by web (`ParentalLeavePlanner`) and the phone
 * (`ParentalLeavePlanner`), so one edit here changes both. UK only.
 *
 * Copy guide and advice policy: every sentence is the same for everyone, nothing says whether a
 * person qualifies, and nothing says what to do (R1, R2, R4). The figures come from the engine
 * (`selectParentalLeavePlan`); these functions only put them into words.
 */
import type {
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
  /** While closed. */
  summarySaved: "Starting from your saved salary and take-home pay above.",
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
  /** No weeks typed: the plan has nothing to show. */
  noWeeks: "Enter the weeks off to see an estimate.",
  shortfall: "Less than usual during leave",
  noShortfall: "The same as usual during leave",
  monthsHeading: "Month by month",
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
  "Leave starts on the first of the month and pay arrives at the end of it.",
  "Tax is worked out over the tax year so far, with a normal tax code. A lower month can bring some tax back.",
  "Your pension percentage stays the same and comes off what you are paid.",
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
    ? `Up to ${count(most, "week")}, all paid.`
    : `Up to ${most}. Up to ${paid} are paid.`;

const payName = (plan: ParentalLeavePlan) =>
  plan.basis === "take-home" ? "take-home pay" : "pay before tax";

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
    case "engine":
      return note.text;
  }
}

/** Said when a plan has to be shown before tax. */
export const BEFORE_TAX_NOTE = "Every month is shown before tax, usual pay included.";

/** The closed zone's line once something has changed, and the announcement. */
export const leaveSummary = (plan: ParentalLeavePlan) =>
  plan.totals.shortfall > 0
    ? `Your illustration: an estimated ${pounds(plan.totals.shortfall)} less than usual over ${count(plan.weeksOff, "week")} of leave.`
    : `Your illustration: the same as usual over ${count(plan.weeksOff, "week")} of leave.`;
export const leaveAnnouncement = (plan: ParentalLeavePlan | null) =>
  plan === null
    ? ""
    : `estimated ${pounds(Math.max(0, plan.totals.shortfall))} less than usual during leave`;
