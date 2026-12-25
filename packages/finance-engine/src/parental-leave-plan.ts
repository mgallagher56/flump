/**
 * The parental leave pay plan: take-home pay month by month during leave, beside usual pay. UK only.
 * The kinds of leave and the rates are data in `uk-parental-leave-rules.ts`; Income Tax, National
 * Insurance and student loan come from `calculateUkTax`, so there is no tax arithmetic here.
 *
 * How it works, day by day:
 * - Leave starts on the first of the chosen month and each week is seven days from there.
 * - A day not on leave pays the monthly salary shared over that month's days.
 * - Average weekly earnings are the yearly salary / 52, not rounded (SMP Regulations 1986
 *   reg 21(5)), less any salary sacrifice, since they count only pay liable to National Insurance
 *   (GOV.UK, "Salary sacrifice for employers"). A week's statutory pay is rounded up to a penny
 *   (reg 28) and part weeks are paid in sevenths (GOV.UK, "Manually calculate SMP").
 * - An employer's own scheme is a run of weeks at a share of usual pay. It counts statutory pay
 *   towards that share, or adds statutory pay on top up to usual pay.
 * - Pension contributions are the saved percentage of what is paid. Salary sacrifice cannot come
 *   out of statutory pay, so it stops at the pay above it
 *   (https://www.gov.uk/guidance/statutory-maternity-pay-employee-circumstances-that-affect-payment).
 * - Income Tax is cumulative, as a payslip is: the tax due on the tax year's pay so far, less what
 *   was taken before. So lower pay can bring some tax back. National Insurance and student loan
 *   look at each month alone. Usual pay is taken for the months of the tax year before leave.
 * - Pay arrives at the end of the month, so April belongs to the new tax year.
 *
 * Left out: bonuses, other income, Child Benefit and any pay rise. Nothing here is saved.
 */

import type { PayPage } from "./pay-page.js";
import { takeHomeTaxInputs } from "./picture/selectors/take-home.js";
import type { TakeHomeTaxInputs } from "./picture/selectors/take-home.js";
import {
  STATUTORY_LEAVE_EARNINGS_SHARE,
  STATUTORY_LEAVE_WEEKLY_RATES,
  UK_LEAVE_TYPE_IDS,
  UK_LEAVE_TYPES,
} from "./uk-parental-leave-rules.js";
import type {
  StatutoryLeaveWeeklyRate,
  UkLeaveType,
  UkLeaveTypeId,
} from "./uk-parental-leave-rules.js";
import {
  getLatestSupportedUkTaxYear,
  getUkTaxYearForDate,
  isSupportedUkTaxYear,
} from "./uk-tax-year-calendar.js";
import { calculateUkTax, ukPensionMethodOf } from "./uk-tax.js";

/** One run of weeks an employer pays above the statutory amount. */
export interface EmployerLeavePay {
  weeks: number;
  /** Per cent of usual pay, 0 to 100. */
  percent: number;
}

export interface ParentalLeaveInput {
  type: UkLeaveTypeId;
  /** The month leave starts, "YYYY-MM". */
  startMonth: string;
  weeksOff: number;
  /** Runs of employer pay, in order from the first day off. Ignored for an allowance. */
  employerPay?: ReadonlyArray<EmployerLeavePay>;
  /** True when statutory pay is added on top of `employerPay`, up to usual pay. */
  statutoryOnTop?: boolean;
  /** The weekly Maternity Allowance typed, for an allowance type. No plan while it is blank. */
  allowanceWeekly?: number | null;
  /** The most weeks paid, when another parent has taken some of them. */
  paidWeeks?: number | undefined;
}

export interface ParentalLeaveMonth {
  /** "YYYY-MM". */
  month: string;
  daysInMonth: number;
  daysOnLeave: number;
  /** Days on leave with no pay of any kind. */
  unpaidDays: number;
  /** Pay before tax and any allowance, in whole pounds. */
  payBeforeTax: number;
  /** What the month brings in, in whole pounds, on the plan's `basis`. */
  pay: number;
  /** The same month at usual pay, on the same basis. */
  usualPay: number;
  /** usualPay less pay: above £0 when the month brings in less than usual. */
  shortfall: number;
  /** Income Tax paid back in the month, in whole pounds (0 when none is). */
  taxBack: number;
}

export type ParentalLeaveNote =
  /** A flat rate used here is published but not yet law. */
  | { code: "proposedRate"; taxYear: string; weekly: number }
  /** Leave runs past the last published flat rate, which is used for the later weeks. */
  | { code: "latestLeaveRateUsed"; taxYear: string }
  /** Leave runs past the last tax year Flump has rates for, whose rates are used. */
  | { code: "latestTaxRatesUsed"; taxYear: string }
  /** A year's rates for this person are not published, so every figure is before tax. */
  | { code: "beforeTax"; taxYear: string }
  /** The engine's own words: what the take-home figures leave out (a student loan). */
  | { code: "engine"; text: string };

export interface ParentalLeavePlan {
  /**
   * "before-tax" when a tax year in the plan has no published rates for this person (Scotland
   * before its rates are set): every figure is then pay before tax, never a mix of the two.
   */
  basis: "take-home" | "before-tax";
  weeksOff: number;
  months: Array<ParentalLeaveMonth>;
  totals: { pay: number; usualPay: number; shortfall: number };
  /** Months of the plan with nothing paid for any day. */
  monthsWithNoPay: number;
  /** Whole months between this one and the month leave starts. */
  monthsBefore: number;
  /**
   * The total shortfall shared over `monthsBefore`, rounded up to a pound; null when there is no
   * month left before leave or no shortfall.
   */
  shortfallPerMonthBefore: number | null;
  notes: Array<ParentalLeaveNote>;
}

const DAYS_IN_WEEK = 7;
const WEEKS_IN_YEAR = 52;
const MONTHS_IN_YEAR = 12;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** A month as a count of months, so months can be stepped and compared. */
function monthIndex(month: string): number | null {
  const m = MONTH.exec(month);
  return m ? Number(m[1]) * MONTHS_IN_YEAR + Number(m[2]) - 1 : null;
}

function monthName(index: number): string {
  const year = Math.floor(index / MONTHS_IN_YEAR);
  return `${year}-${String((index % MONTHS_IN_YEAR) + 1).padStart(2, "0")}`;
}

const daysIn = (index: number): number =>
  new Date(
    Date.UTC(Math.floor(index / MONTHS_IN_YEAR), (index % MONTHS_IN_YEAR) + 1, 0),
  ).getUTCDate();

/** Months a plan may start in: 11 back, for leave already under way, to 12 ahead. */
export const LEAVE_START_MONTHS_BACK = 11;
export const LEAVE_START_MONTHS_AHEAD = 12;

/** The months leave may start in, earliest first, from today's UK date (ISO). */
export function leaveStartMonths(today: string): Array<string> {
  const now = monthIndex(today.slice(0, 7));
  if (now === null) {
    return [];
  }
  return Array.from({ length: LEAVE_START_MONTHS_BACK + LEAVE_START_MONTHS_AHEAD + 1 }, (_, i) =>
    monthName(now - LEAVE_START_MONTHS_BACK + i),
  );
}

/** The month a new plan starts at: next month. */
export function defaultLeaveStartMonth(today: string): string {
  return monthName((monthIndex(today.slice(0, 7)) ?? 0) + 1);
}

/** The kinds of leave to offer: statutory pay comes from an employer, so not when self-employed. */
export function leaveTypesFor(employmentType: string | null | undefined): Array<UkLeaveTypeId> {
  return employmentType === "self-employed"
    ? UK_LEAVE_TYPE_IDS.filter((id) => UK_LEAVE_TYPES[id].pay.kind === "allowance")
    : [...UK_LEAVE_TYPE_IDS];
}

/** What the person has chosen and typed, as the form holds it: null is a blank field. */
export interface ParentalLeaveChoices {
  type: UkLeaveTypeId;
  startMonth: string;
  weeksOff: number | null;
  /** The employer pays more than the statutory amount: only then do the two runs count. */
  employerPaysMore: boolean;
  employerPay: ReadonlyArray<{ weeks: number | null; percent: number | null }>;
  statutoryOnTop: boolean;
  allowanceWeekly: number | null;
}

/** Where the form starts, and what "Reset" returns to: the paid weeks, from next month. */
export function defaultParentalLeaveChoices(
  employmentType: string | null | undefined,
  today: string,
): ParentalLeaveChoices {
  const type = leaveTypesFor(employmentType)[0] ?? "maternity";
  return {
    type,
    startMonth: defaultLeaveStartMonth(today),
    weeksOff: UK_LEAVE_TYPES[type].maxWeeksPaid,
    employerPaysMore: false,
    employerPay: [
      { weeks: null, percent: null },
      { weeks: null, percent: null },
    ],
    statutoryOnTop: false,
    allowanceWeekly: null,
  };
}

/**
 * What the person changed, while it still fits them: null once their saved employment type no
 * longer has that kind of leave (they became self-employed), so the form starts again.
 */
export const keptLeaveChoices = (
  changed: ParentalLeaveChoices | null,
  employmentType: string | null | undefined,
): ParentalLeaveChoices | null =>
  changed && leaveTypesFor(employmentType).includes(changed.type) ? changed : null;

/** The choices with another kind of leave, at that kind's paid weeks; everything else stays. */
export const withLeaveType = (
  choices: ParentalLeaveChoices,
  type: UkLeaveTypeId,
): ParentalLeaveChoices => ({ ...choices, type, weeksOff: UK_LEAVE_TYPES[type].maxWeeksPaid });

/**
 * Whether the employer is said to pay more but the form cannot count all of it yet: a run has its
 * weeks or its share but not both, or no run is filled in. The plan leaves that pay out, so the
 * screen has to say so.
 */
export function employerPayToFinish(choices: ParentalLeaveChoices): boolean {
  if (!choices.employerPaysMore || UK_LEAVE_TYPES[choices.type].pay.kind !== "statutory") {
    return false;
  }
  const half = choices.employerPay.some((run) => (run.weeks === null) !== (run.percent === null));
  return half || choices.employerPay.every((run) => run.weeks === null);
}

/** The choices as the plan takes them. A run with a blank weeks field lasts no time. */
export const parentalLeaveInputFrom = (choices: ParentalLeaveChoices): ParentalLeaveInput => ({
  type: choices.type,
  startMonth: choices.startMonth,
  weeksOff: choices.weeksOff ?? 0,
  employerPay: choices.employerPaysMore
    ? choices.employerPay.map((run) => ({ weeks: run.weeks ?? 0, percent: run.percent ?? 0 }))
    : [],
  statutoryOnTop: choices.statutoryOnTop,
  allowanceWeekly: choices.allowanceWeekly,
});

const held = (value: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;

/** Up to the next penny, ignoring the last digits a decimal cannot hold (90% of 200 is 180). */
const roundUpPence = (x: number): number => Math.ceil(Number((x * 100).toFixed(6))) / 100;

/** The flat rate on a day, and whether it is a later year's stand-in. */
function flatRateOn(day: string): { rate: StatutoryLeaveWeeklyRate; latestUsed: boolean } | null {
  const rate = STATUTORY_LEAVE_WEEKLY_RATES.filter((r) => r.from <= day).at(-1);
  return rate ? { rate, latestUsed: getUkTaxYearForDate(day) !== rate.taxYear } : null;
}

/** The tax year whose rates a month's pay is taxed at. Pay arrives on the month's last day. */
function taxYearOfMonth(index: number) {
  const label = getUkTaxYearForDate(`${monthName(index)}-${daysIn(index)}`);
  return isSupportedUkTaxYear(label)
    ? { label, ratesYear: label, latestUsed: false }
    : { label, ratesYear: getLatestSupportedUkTaxYear(), latestUsed: true };
}

/** Which month of the tax year a month's pay day is in: April 1 to March 12. */
const monthOfTaxYear = (index: number): number =>
  (((index % MONTHS_IN_YEAR) + 9) % MONTHS_IN_YEAR) + 1;

type Refused = Extract<TakeHomeTaxInputs, { refusal: object }>;
type Ready = Exclude<TakeHomeTaxInputs, Refused>;

/** One month's pay through payroll: what is paid, and the pension taken from it. */
interface PayrollMonth {
  pay: number;
  pension: number;
}

/** A tax year's running totals, as payroll keeps them. */
interface YearSoFar extends PayrollMonth {
  incomeTax: number;
}

const nothingYet = (): YearSoFar => ({ pay: 0, pension: 0, incomeTax: 0 });

/** The year's tax calculation on a period's pay as if the whole year were paid like it. */
function taxedLike(inputs: Ready, period: PayrollMonth, months: number) {
  const grossSalary = (period.pay * MONTHS_IN_YEAR) / months;
  const pensionContributionPct = period.pay > 0 ? (period.pension / period.pay) * 100 : 0;
  const year = calculateUkTax({ ...inputs.input, grossSalary, pensionContributionPct });
  const share = months / MONTHS_IN_YEAR;
  return {
    incomeTax: year.incomeTaxGbp * share,
    nationalInsurance: year.nationalInsuranceGbp * share,
    studentLoan: year.studentLoanDeductionGbp * share,
    // What leaves pay: for relief at source this is less than the percentage.
    pension: year.employeePensionDeductionGbp * share,
  };
}

/** Pays one month after `before`, and gives the take-home, the tax and the new running totals. */
function payMonth(inputs: Ready, before: YearSoFar, month: PayrollMonth, monthNumber: number) {
  const pay = before.pay + month.pay;
  const pension = before.pension + month.pension;
  const alone = taxedLike(inputs, month, 1);
  const { incomeTax } = taxedLike(inputs, { pay, pension }, monthNumber);
  const tax = incomeTax - before.incomeTax;
  return {
    takeHome: month.pay - alone.pension - alone.nationalInsurance - alone.studentLoan - tax,
    tax,
    after: { pay, pension, incomeTax },
  };
}

interface DayPay {
  /** Paid through payroll, statutory part included. */
  payroll: number;
  /** The statutory part, which salary sacrifice cannot touch. */
  statutory: number;
  /** Maternity Allowance: not taxed. */
  allowance: number;
}

const NO_PAY: DayPay = { payroll: 0, statutory: 0, allowance: 0 };

/** The employer's share of usual pay in a week of leave (0 counted from), nothing after the last run. */
function employerPercentIn(week: number, runs: ReadonlyArray<EmployerLeavePay>): number {
  let end = 0;
  for (const run of runs) {
    end += held(Math.floor(run.weeks), WEEKS_IN_YEAR);
    if (week < end) {
      return held(run.percent, 100);
    }
  }
  return 0;
}

/**
 * The plan for a person whose take-home pay Flump can work out, from the Income page's own saved
 * figures (`selectPayPage`). `today` is the UK calendar date (ISO). Null when there is no
 * worked-out pay to start from, the leave asked for has no days or is not one this person is offered,
 * or an allowance has no amount yet.
 */
export function selectParentalLeavePlan(
  page: PayPage,
  input: ParentalLeaveInput,
  today: string,
): ParentalLeavePlan | null {
  const start = monthIndex(input.startMonth);
  const type: UkLeaveType = UK_LEAVE_TYPES[input.type];
  const weeksOff = held(Math.floor(input.weeksOff), type.maxWeeksOff);
  const { pensionPercent, employmentType } = page.facts;
  const allowanceWeekly = held(input.allowanceWeekly ?? 0, Number.MAX_SAFE_INTEGER);
  if (
    page.state.kind !== "workedOut" ||
    pensionPercent === null ||
    start === null ||
    weeksOff === 0 ||
    !leaveTypesFor(employmentType).includes(input.type) ||
    (type.pay.kind === "allowance" && (input.allowanceWeekly ?? null) === null)
  ) {
    return null;
  }

  const maxWeeksPaid = Math.min(type.maxWeeksPaid, input.paidWeeks ?? type.maxWeeksPaid);
  const selfEmployed = employmentType === "self-employed";
  const monthlySalary = page.savedSalary / MONTHS_IN_YEAR;
  const pensionShare = held(pensionPercent, 100) / 100;
  const notes: Array<ParentalLeaveNote> = [];
  const note = (n: ParentalLeaveNote) => {
    if (!notes.some((have) => JSON.stringify(have) === JSON.stringify(n))) {
      notes.push(n);
    }
  };

  // Which months the leave covers, and each one's tax inputs.
  const daysOff = weeksOff * DAYS_IN_WEEK;
  const spans: Array<{ index: number; firstDay: number; daysOnLeave: number }> = [];
  for (let index = start, firstDay = 0; firstDay < daysOff; index += 1) {
    const daysOnLeave = Math.min(daysIn(index), daysOff - firstDay);
    spans.push({ index, firstDay, daysOnLeave });
    firstDay += daysOnLeave;
  }
  const inputsFor = new Map<string, TakeHomeTaxInputs>();
  for (const { index } of spans) {
    const { label, ratesYear, latestUsed } = taxYearOfMonth(index);
    if (!inputsFor.has(label)) {
      const inputs = takeHomeTaxInputs(page.facts, pensionPercent, ratesYear);
      inputsFor.set(label, inputs);
      if (inputs.refusal) {
        note({ code: "beforeTax", taxYear: ratesYear });
      } else {
        if (latestUsed) {
          note({ code: "latestTaxRatesUsed", taxYear: ratesYear });
        }
        // The page says today's assumptions already; only what changes in a later year is added.
        const known = page.takeHome.status === "known" ? (page.takeHome.assumptions ?? []) : [];
        for (const text of inputs.assumptions.filter((a) => !known.includes(a))) {
          note({ code: "engine", text });
        }
      }
    }
  }
  const takeHomeBasis = [...inputsFor.values()].every((i) => i.refusal === null);

  // From the saved answers, not a year's tax inputs: it holds in a year with no published rates too.
  const { pensionMethod, isSalarySacrifice } = page.facts;
  const sacrifices =
    ukPensionMethodOf({
      pensionMethod: pensionMethod ?? undefined,
      isSalarySacrifice: isSalarySacrifice === true,
    }) === "salary-sacrifice";
  const weeklyEarnings = (page.savedSalary * (sacrifices ? 1 - pensionShare : 1)) / WEEKS_IN_YEAR;
  const earningsRelated = roundUpPence(weeklyEarnings * STATUTORY_LEAVE_EARNINGS_SHARE);

  const statutoryWeekly = (week: number, day: string): number => {
    if (type.pay.kind !== "statutory" || week >= maxWeeksPaid) {
      return 0;
    }
    if (week < type.pay.earningsRelatedWeeks) {
      return earningsRelated;
    }
    const flat = flatRateOn(day);
    // Before the first rate held: no start month offered reaches it.
    if (!flat || earningsRelated <= flat.rate.weekly) {
      return earningsRelated;
    }
    if (flat.latestUsed) {
      note({ code: "latestLeaveRateUsed", taxYear: flat.rate.taxYear });
    }
    if (flat.rate.status === "proposed") {
      note({ code: "proposedRate", taxYear: flat.rate.taxYear, weekly: flat.rate.weekly });
    }
    return flat.rate.weekly;
  };

  const payOnDay = (leaveDay: number, day: string, usualDay: number): DayPay => {
    const week = Math.floor(leaveDay / DAYS_IN_WEEK);
    if (type.pay.kind === "allowance") {
      return week < maxWeeksPaid
        ? { ...NO_PAY, allowance: allowanceWeekly / DAYS_IN_WEEK }
        : NO_PAY;
    }
    const statutory = statutoryWeekly(week, day) / DAYS_IN_WEEK;
    const percent = employerPercentIn(week, input.employerPay ?? []);
    const scheme = (usualDay * percent) / 100;
    const payroll = input.statutoryOnTop
      ? Math.max(statutory, Math.min(usualDay, scheme + statutory))
      : Math.max(statutory, scheme);
    return { payroll, statutory, allowance: 0 };
  };

  const usualMonth: PayrollMonth = { pay: monthlySalary, pension: monthlySalary * pensionShare };
  let year = "";
  let soFar = nothingYet();
  let usualSoFar = nothingYet();

  const months = spans.map(({ index, firstDay, daysOnLeave }): ParentalLeaveMonth => {
    const daysInMonth = daysIn(index);
    const usualDay = monthlySalary / daysInMonth;
    const worked = usualDay * (daysInMonth - daysOnLeave);
    let payroll = worked;
    let statutory = 0;
    let allowance = 0;
    let unpaidDays = 0;
    for (let d = 0; d < daysOnLeave; d += 1) {
      const date = `${monthName(index)}-${String(d + 1).padStart(2, "0")}`;
      const paid = payOnDay(firstDay + d, date, usualDay);
      payroll += paid.payroll;
      statutory += paid.statutory;
      allowance += paid.allowance;
      unpaidDays += paid.payroll + paid.allowance > 0 ? 0 : 1;
    }
    const asked = payroll * pensionShare;
    const month: PayrollMonth = {
      pay: payroll,
      pension: sacrifices ? Math.min(asked, payroll - statutory) : asked,
    };

    const { label } = taxYearOfMonth(index);
    const inputs = inputsFor.get(label);
    let pay = payroll + allowance;
    let usualPay = monthlySalary;
    let taxBack = 0;
    if (takeHomeBasis && inputs?.refusal === null) {
      const monthNumber = monthOfTaxYear(index);
      if (label !== year) {
        // A new tax year in the plan: usual pay for its months before leave (none after the first).
        year = label;
        const paidBefore: PayrollMonth = {
          pay: usualMonth.pay * (monthNumber - 1),
          pension: usualMonth.pension * (monthNumber - 1),
        };
        soFar = {
          ...paidBefore,
          incomeTax: monthNumber > 1 ? taxedLike(inputs, paidBefore, monthNumber - 1).incomeTax : 0,
        };
        usualSoFar = soFar;
      }
      const usual = payMonth(inputs, usualSoFar, usualMonth, monthNumber);
      usualSoFar = usual.after;
      usualPay = usual.takeHome;
      if (selfEmployed) {
        // No payroll: profit is taxed once a year, so a month off loses its share of take-home.
        pay = (usualPay * (daysInMonth - daysOnLeave)) / daysInMonth + allowance;
      } else {
        const paid = payMonth(inputs, soFar, month, monthNumber);
        soFar = paid.after;
        pay = paid.takeHome + allowance;
        taxBack = Math.max(0, -paid.tax);
      }
    }
    // Whole pounds, so the rows add up to the totals as shown.
    const shownPay = Math.round(pay);
    const shownUsual = Math.round(usualPay);
    return {
      month: monthName(index),
      daysInMonth,
      daysOnLeave,
      unpaidDays,
      payBeforeTax: Math.round(payroll + allowance),
      pay: shownPay,
      usualPay: shownUsual,
      shortfall: shownUsual - shownPay,
      taxBack: Math.round(taxBack),
    };
  });

  const sum = (key: "pay" | "usualPay" | "shortfall") =>
    months.reduce((total, m) => total + m[key], 0);
  const totals = { pay: sum("pay"), usualPay: sum("usualPay"), shortfall: sum("shortfall") };
  const now = monthIndex(today.slice(0, 7)) ?? start;
  const monthsBefore = Math.max(0, start - now - 1);
  return {
    basis: takeHomeBasis ? "take-home" : "before-tax",
    weeksOff,
    months,
    totals,
    monthsWithNoPay: months.filter((m) => m.unpaidDays === m.daysInMonth).length,
    monthsBefore,
    shortfallPerMonthBefore:
      monthsBefore > 0 && totals.shortfall > 0 ? Math.ceil(totals.shortfall / monthsBefore) : null,
    notes,
  };
}
