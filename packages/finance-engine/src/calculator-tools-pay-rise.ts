/**
 * The pay rise tool's rules (E12 S14): what the next £1,000 of pay leaves after Income Tax, NI,
 * student loan and the Child Benefit charge. The starting values, input limits, the student loan
 * plan list, the scenario built from the typed values, the Scottish refusal, the left-out loan
 * line, the chart's range and the pence rule for the deductions list. Also the values the tool
 * starts from when opened from Pay (`payRiseSavedValues`). The words stay with each app's copy.
 */

import type { ToolRatesBanner } from "./calculator-tools-tax.js";
import type { ToolLimit } from "./calculator-tools.js";
import type { UkTaxRegion, UkTaxYear } from "./types.js";
import { availableStudentLoanPlans } from "./uk-take-home-core.js";
import type { UkIncomeScenario } from "./uk-take-home-core.js";
import {
  getUkTaxYearContext,
  isSupportedUkTaxYear,
  ratesContextForYear,
} from "./uk-tax-year-calendar.js";
import {
  getUkTaxYearRules,
  scottishRatesRefusal,
  studentLoanThresholdNotPublishedNotice,
} from "./uk-tax-year.js";
import type { UkRefusal, UkStudentLoanPlanKey } from "./uk-tax-year.js";
import { toStudentLoanPlanKey } from "./uk-tax.js";
import { whatIfGrossChange, whatIfSacrificeChange } from "./uk-what-if.js";
import type { UkWhatIfResult } from "./uk-what-if.js";

export type PayRisePensionMethod = "none" | "salary-sacrifice" | "net-pay" | "relief-at-source";

/** Flat values, so the signed-in web page can hold them in its scenario state. */
export type PayRiseValues = {
  grossPay: number;
  bonus: number;
  region: UkTaxRegion;
  pensionMethod: PayRisePensionMethod;
  pensionAmount: number;
  /** Plan keys joined with "+" ("plan2+postgrad"); "" for none. */
  studentLoans: string;
  childBenefit: boolean;
  children: number;
  taxYear: string;
  extraPension: number;
};

export const PAY_RISE_LIMITS = {
  grossPay: { min: 0, max: 150_000, step: 500 },
  bonus: { min: 0, max: 50_000, step: 500 },
  pensionAmount: { min: 0, max: 40_000, step: 100 },
  children: { min: 1, max: 6, step: 1 },
  extraPension: { min: 0, max: 20_000, step: 100 },
} as const satisfies Record<string, ToolLimit>;

/** The rise the tool works out: the next £1,000 of pay. */
export const PAY_RISE_DELTA_GROSS = 1000;
/** The chart runs from £0 to this pay; above it your pay is off the chart. */
export const PAY_RISE_CURVE_MAX = 150_000;
/** The chart's step between points. */
export const PAY_RISE_CURVE_STEP = 250;
/** The extra pension the "Model a pension contribution" button starts at. */
export const PAY_RISE_EXTRA_PENSION_START = 1000;

/** Student loan plans in the order they are listed and joined. */
export const STUDENT_LOAN_PLAN_ORDER: ReadonlyArray<UkStudentLoanPlanKey> = [
  "plan1",
  "plan2",
  "plan4",
  "plan5",
  "postgrad",
];

/**
 * Example starting values. The tax year is worked out when this is called (not at module load),
 * so a server render and the browser agree on the day they render.
 */
export function payRiseExampleValues(now?: Date): PayRiseValues {
  return {
    grossPay: 39_000,
    bonus: 0,
    region: "ENGLAND_NI_WALES",
    pensionMethod: "none",
    pensionAmount: 0,
    studentLoans: "",
    childBenefit: false,
    children: 1,
    taxYear: getUkTaxYearContext(now).ratesYear,
    extraPension: 0,
  };
}

/** The plans in a "+" joined string, in plan order; anything else is dropped. */
export const parseStudentLoanPlans = (value: string): Array<UkStudentLoanPlanKey> => {
  const picked = new Set(value.split("+"));
  return STUDENT_LOAN_PLAN_ORDER.filter((k) => picked.has(k));
};

/** The plans joined with "+" in plan order. */
export const joinStudentLoanPlans = (plans: Iterable<string>): string => {
  const picked = new Set(plans);
  return STUDENT_LOAN_PLAN_ORDER.filter((k) => picked.has(k)).join("+");
};

/** The tax year worked out: a supported year as given, otherwise today's rates year. */
export const resolvePayRiseYear = (year: string): UkTaxYear =>
  isSupportedUkTaxYear(year) ? year : getUkTaxYearContext().ratesYear;

/**
 * The engine scenario for a set of values (extra pension excluded). Pay, bonus and pension below
 * 0 are held at 0; plans with no threshold for the year are left out; children are whole, at
 * least 1.
 */
export function payRiseScenario(v: PayRiseValues): UkIncomeScenario {
  const taxYear = resolvePayRiseYear(v.taxYear);
  const available = new Set(availableStudentLoanPlans(getUkTaxYearRules(taxYear)));
  const studentLoans = parseStudentLoanPlans(v.studentLoans).filter((k) => available.has(k));
  return {
    taxYear,
    region: v.region,
    salary: Math.max(0, v.grossPay),
    bonus: Math.max(0, v.bonus),
    ...(v.pensionMethod !== "none" && {
      pension: { method: v.pensionMethod, amount: Math.max(0, v.pensionAmount) },
    }),
    ...(studentLoans.length > 0 && { studentLoans }),
    ...(v.childBenefit && { childBenefit: { children: Math.max(1, Math.round(v.children)) } }),
  };
}

/**
 * The scenario the chart's curve is drawn from: pay and bonus at 0, since the curve's shape does
 * not depend on your own pay (so it is worked out again only when another input changes).
 */
export const payRiseCurveScenario = (
  values: PayRiseValues,
  workedRegion: UkTaxRegion,
): UkIncomeScenario =>
  payRiseScenario({ ...values, grossPay: 0, bonus: 0, region: workedRegion, extraPension: 0 });

/** The chart's thresholds that fall on it: from £0 to the chart's end. */
export const payRiseChartThresholds = <T extends { grossAt: number | null }>(
  thresholds: ReadonlyArray<T>,
): Array<T & { grossAt: number }> =>
  thresholds.filter(
    (t): t is T & { grossAt: number } =>
      t.grossAt !== null && t.grossAt >= 0 && t.grossAt <= PAY_RISE_CURVE_MAX,
  );

export interface PayRiseTool {
  year: UkTaxYear;
  banner: Omit<ToolRatesBanner, "show">;
  /** Scotland in a year with no Scottish rates: no estimate, the refusal's line instead. */
  refusal: UkRefusal | null;
  /** The region the figures are worked in: the other UK bands when Scotland is refused. */
  workedRegion: UkTaxRegion;
  scenario: UkIncomeScenario;
  /** The next £1,000. */
  delta: UkWhatIfResult;
  /** The extra pension what-if, when an extra pension above 0 is set. */
  pension: UkWhatIfResult | null;
  /** The plans with a published threshold for the year. */
  plansForYear: Array<UkStudentLoanPlanKey>;
  /** The line when a chosen plan has no threshold for the year and is left out. */
  loanLeftOut: string | null;
  yourGross: number;
  /** Your pay is on the chart (at or below its end). */
  inRange: boolean;
  /** The take-home figure shows pence only when it has some. */
  takeHomeDigits: 0 | 2;
  unverified: boolean;
}

export function payRiseTool(values: PayRiseValues, now?: Date): PayRiseTool {
  const context = getUkTaxYearContext(now);
  const year = resolvePayRiseYear(values.taxYear);
  const isFallback = context.isFallback && year === context.ratesYear;
  const kind = ratesContextForYear(year, context).kind;
  const rules = getUkTaxYearRules(year);
  const refusal = scottishRatesRefusal(rules, values.region);
  const workedRegion: UkTaxRegion = refusal ? "ENGLAND_NI_WALES" : values.region;
  const scenario = payRiseScenario({ ...values, region: workedRegion, extraPension: 0 });
  const delta = whatIfGrossChange(scenario, PAY_RISE_DELTA_GROSS);
  const pension =
    values.extraPension > 0 ? whatIfSacrificeChange(scenario, values.extraPension) : null;
  const plansForYear = availableStudentLoanPlans(rules);
  const loanLeftOut = parseStudentLoanPlans(values.studentLoans).some(
    (plan) => !plansForYear.includes(plan),
  )
    ? studentLoanThresholdNotPublishedNotice(year)
    : null;
  const yourGross = delta.before.grossPay;
  return {
    year,
    banner: {
      isFallback,
      kind,
      calendarYear: kind === "provisional" ? year : context.calendarYear,
    },
    refusal,
    workedRegion,
    scenario,
    delta,
    pension,
    plansForYear,
    loanLeftOut,
    yourGross,
    inRange: yourGross <= PAY_RISE_CURVE_MAX,
    takeHomeDigits: Number.isInteger(delta.deltaTakeHome) ? 0 : 2,
    unverified: delta.before.isUnverifiedEstimate || delta.after.isUnverifiedEstimate,
  };
}

// ---------------------------------------------------------------------------------------------
// The deductions list (TakeHomeDeltaPanel)

/** True when an amount has pence once rounded to the penny. */
export const hasPence = (n: number): boolean => Math.abs(Math.round(n * 100) % 100) > 0;

/** Whole pounds unless any of the figures has pence; then every figure shows pence. */
export const penceDigits = (figures: ReadonlyArray<number>): 0 | 2 =>
  figures.some(hasPence) ? 2 : 0;

/** The deductions listed: only those above zero, in the order given. */
export const deductionRowsShown = <K extends string, R extends { key: K }>(
  rows: ReadonlyArray<R>,
  components: Readonly<Record<K, number>>,
): Array<R> => rows.filter(({ key }) => components[key] > 0);

// ---------------------------------------------------------------------------------------------
// Opened from Pay

/** Saved details the tool starts from when opened from Pay. Read only: nothing writes back. */
export interface PayRiseSaved {
  /** Saved gross salary; 0 when none is saved (the tool then uses its £39,000 example). */
  salary: number;
  taxRegion?: string | null;
  studentLoanPlans?: ReadonlyArray<string> | null;
  /** Older single-plan profile field, used when `studentLoanPlans` is not answered. */
  studentLoanPlan?: string | null;
  isSalarySacrifice: boolean;
  /** Pension percent the page treats as saved. */
  pensionPercent: number;
  taxYear: string;
}

const savedPlanString = (saved: PayRiseSaved): string => {
  const raw = saved.studentLoanPlans ?? (saved.studentLoanPlan ? [saved.studentLoanPlan] : []);
  return joinStudentLoanPlans(
    raw.map((p) => toStudentLoanPlanKey(p)).filter((k): k is UkStudentLoanPlanKey => !!k),
  );
};

/**
 * The tool's values seeded from saved details. With no saved salary the example pay and no
 * pension stand; with one, the pension pounds are the saved percentage of it, rounded to the
 * pound, by salary sacrifice or net pay as saved.
 */
export function payRiseSavedValues(saved: PayRiseSaved, now?: Date): PayRiseValues {
  const example = payRiseExampleValues(now);
  const hasSalary = saved.salary > 0;
  return {
    ...example,
    grossPay: hasSalary ? saved.salary : example.grossPay,
    region: saved.taxRegion === "SCOTLAND" ? "SCOTLAND" : "ENGLAND_NI_WALES",
    studentLoans: savedPlanString(saved),
    pensionMethod: hasSalary ? (saved.isSalarySacrifice ? "salary-sacrifice" : "net-pay") : "none",
    pensionAmount: hasSalary ? Math.round((saved.salary * saved.pensionPercent) / 100) : 0,
    childBenefit: false,
    taxYear: saved.taxYear,
  };
}
