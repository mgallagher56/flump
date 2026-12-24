import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "./figure-workings-switch.js";
import { salarySacrificeFromProfile } from "./picture/input.js";
import type { PortfolioSnapshot } from "./portfolio.js";
import type { UserProfileData } from "./profile.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";
import {
  calculatePensionQualifyingEarnings,
  resolveUkTaxYear,
  UK_PENSION_QUALIFYING_EARNINGS,
} from "./uk-tax-year.js";
import { calculateEmployerNISavings } from "./uk-tax.js";

/**
 * Workplace pension contributions taken from salary (E33, decision RD6). Moved here from the
 * Pension page's old forecaster so the Retirement plan, its scenario and the MCP tools share one
 * calculation.
 */

/** Auto-enrolment qualifying earnings band, a year (lower and upper limits). */
export const UK_QUALIFYING_EARNINGS_LOWER = UK_PENSION_QUALIFYING_EARNINGS.lower;
export const UK_QUALIFYING_EARNINGS_UPPER = UK_PENSION_QUALIFYING_EARNINGS.upper;

export interface WorkplacePensionInput {
  annualSalary: number;
  /** Your contribution as a percentage of pensionable pay (5 means 5%). */
  employeePercent: number;
  /** Your employer's contribution as a percentage of pensionable pay. */
  employerPercent: number;
  isSalarySacrifice?: boolean;
  /** Salary sacrifice only: the employer adds the National Insurance it saves. */
  passEmployerNi?: boolean;
  /** Count only pay inside the qualifying earnings band instead of the whole salary. */
  useQualifyingEarnings?: boolean;
  taxYear?: string;
  /**
   * The rates the person has not set (owner decision 3, slice 6). A rate that is not set counts
   * as no contribution in the calculation (it is left out, never a stand-in 5% or 3%), and a
   * screen names it as not set. Absent or empty when both are set.
   */
  notSet?: Array<WorkplacePensionRate>;
}

/** A workplace pension rate the person may not have set. */
export type WorkplacePensionRate = "pensionPercent" | "pensionEmployerPercent";

export interface WorkplacePensionContributions {
  pensionableSalary: number;
  monthlyEmployee: number;
  /** The employer's National Insurance saving passed on (salary sacrifice only). */
  monthlyEmployerNi: number;
  /** The employer's percentage plus any National Insurance passed on. */
  monthlyEmployer: number;
  monthlyTotal: number;
}

/** True when a stored rate is a number the person saved (a numeric string counts). */
const isSavedRate = (n: unknown): boolean =>
  n !== null && n !== undefined && n !== "" && Number.isFinite(Number(n)) && Number(n) >= 0;

const nonNegative = (n: unknown): number => {
  const value = Number(n);
  return Number.isFinite(value) && value > 0 ? value : 0;
};

export function calculateWorkplacePensionContributions(
  input: WorkplacePensionInput,
): WorkplacePensionContributions {
  const salary = nonNegative(input.annualSalary);
  const employeePercent = nonNegative(input.employeePercent);
  const employerPercent = nonNegative(input.employerPercent);

  const pensionableSalary = input.useQualifyingEarnings
    ? calculatePensionQualifyingEarnings(salary)
    : salary;

  const annualEmployee = pensionableSalary * (employeePercent / 100);
  const annualEmployerNi =
    input.isSalarySacrifice && input.passEmployerNi && annualEmployee > 0
      ? calculateEmployerNISavings(salary, annualEmployee, input.taxYear ?? resolveUkTaxYear())
      : 0;
  const monthlyEmployee = annualEmployee / 12;
  const monthlyEmployerNi = annualEmployerNi / 12;
  const monthlyEmployer = (pensionableSalary * (employerPercent / 100)) / 12 + monthlyEmployerNi;

  return {
    pensionableSalary,
    monthlyEmployee,
    monthlyEmployerNi,
    monthlyEmployer,
    monthlyTotal: monthlyEmployee + monthlyEmployer,
  };
}

/**
 * True when a positive workplace pension rate is saved but no salary is (and the employment type allows a
 * workplace scheme): the contribution in pounds cannot be worked out, so projections leave it out.
 * Pages and tools use this to say so, never a silent £0 contribution (system audit leftovers,
 * item 1: profiles whose old take-home salary was cleared land here).
 */
export function workplaceSalaryNotSet(
  profile: Partial<UserProfileData> | null | undefined,
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.employmentType === "self-employed" || profile.employmentType === "other") {
    return false;
  }
  if (nonNegative(profile.annualSalary) > 0) {
    return false;
  }
  // A saved 0% contributes nothing either way, so only a positive rate is left out.
  return nonNegative(profile.pensionPercent) > 0 || nonNegative(profile.pensionEmployerPercent) > 0;
}

/**
 * The saved workplace pension from a stored profile, or null when no salary is saved or the
 * saved employment type is self-employed or other (no workplace scheme). The rates are the stored
 * ones; a rate never saved is listed in `notSet` and counts as no contribution. A chosen 5% and
 * 3% is a choice like any other.
 */
export function workplacePensionFromProfile(
  profile: Partial<UserProfileData> | null | undefined,
): WorkplacePensionInput | null {
  const salary = nonNegative(profile?.annualSalary);
  if (salary <= 0) {
    return null;
  }
  if (profile?.employmentType === "self-employed" || profile?.employmentType === "other") {
    return null;
  }
  const isSalarySacrifice = salarySacrificeFromProfile(profile) === true;
  const notSet: Array<WorkplacePensionRate> = [];
  if (!isSavedRate(profile?.pensionPercent)) {
    notSet.push("pensionPercent");
  }
  if (!isSavedRate(profile?.pensionEmployerPercent)) {
    notSet.push("pensionEmployerPercent");
  }
  return {
    annualSalary: salary,
    employeePercent: nonNegative(profile?.pensionPercent),
    employerPercent: nonNegative(profile?.pensionEmployerPercent),
    isSalarySacrifice,
    passEmployerNi: isSalarySacrifice && profile?.isSalarySacrificeEmployerNi === true,
    ...(notSet.length > 0 ? { notSet } : {}),
  };
}

/** What a saved profile's workplace pension takes in each month, employer included. 0 without one. */
export function workplacePensionMonthly(
  profile: Partial<UserProfileData> | null | undefined,
  asOf: Date,
): number {
  const pension = workplacePensionFromProfile(profile);
  return pension
    ? calculateWorkplacePensionContributions({
        ...pension,
        taxYear: getUkTaxYearContext(asOf).ratesYear,
      }).monthlyTotal
    : 0;
}

/**
 * Converting a pension contribution between "% of salary" and "£ a month". One form is stored
 * (the profile stores percentages); the other is worked out here, never stored beside it.
 */
export interface ContributionBasis {
  /** The saved yearly salary before tax, or null when none is saved. */
  annualSalary: number | null | undefined;
  /**
   * Take the percentage of pay inside the qualifying earnings band instead of the whole salary.
   * Default false: the saved profile rates apply to the whole salary.
   */
  useQualifyingEarnings?: boolean;
}

/** The pay a percentage is taken from, or null when no salary is saved. */
const pensionablePay = ({ annualSalary, useQualifyingEarnings }: ContributionBasis) => {
  const salary = Number(annualSalary);
  if (annualSalary == null || !Number.isFinite(salary) || salary <= 0) {
    return null;
  }
  return useQualifyingEarnings ? calculatePensionQualifyingEarnings(salary) : salary;
};

/**
 * The pounds a month a percentage contribution comes to, or null when the salary is not known
 * (never 0 or an invented figure). Not rounded.
 */
export function contributionMonthlyFromPercent(
  percent: number | null | undefined,
  basis: ContributionBasis,
): number | null {
  const pay = pensionablePay(basis);
  const rate = Number(percent);
  if (pay === null || percent == null || !Number.isFinite(rate) || rate < 0) {
    return null;
  }
  return (pay * rate) / 100 / 12;
}

/**
 * The percentage of salary a monthly amount comes to, rounded to four decimal places (what the
 * profile stores, numeric(7,4)), or null when the salary is not known: a pounds amount with no
 * salary is never turned into a percentage. Four places keep pounds to the penny on the way back
 * for ordinary salaries; screens show the percentage to at most two places.
 */
export function contributionPercentFromMonthly(
  monthly: number | null | undefined,
  basis: ContributionBasis,
): number | null {
  const pay = pensionablePay(basis);
  const amount = Number(monthly);
  // Under the qualifying earnings band no pay counts, so no percentage can be worked out.
  if (pay === null || pay <= 0 || monthly == null || !Number.isFinite(amount) || amount < 0) {
    return null;
  }
  return Math.round(((amount * 12) / pay) * 100 * 10_000) / 10_000;
}

interface PensionPotsTotal {
  total: number;
  count: number;
  working: FigureWorking;
}

/** Pension pots total and its per-pot working from one snapshot read. */
export function selectPensionPotsTotal(
  snapshot: Pick<PortfolioSnapshot, "getAccountsByCategory" | "getTotalPensions">,
): PensionPotsTotal {
  const pots = snapshot.getAccountsByCategory("pensions");
  const total = snapshot.getTotalPensions();
  return {
    total,
    count: pots.length,
    working: FIGURE_WORKINGS_BUILT
      ? {
          kind: "sum",
          figureLabel: "total in your pots",
          parts: pots.map((p) => ({
            labelKey: p.id,
            label: p.name,
            sign: "+",
            amount: p.nominalBalance,
          })),
          total,
          resultLabel: "in pensions in total",
        }
      : OMITTED_FIGURE_WORKING,
  };
}

export interface PensionMonthlyGoingInInput {
  annualSalary: number | null;
  employeePercent: number | null;
  employerPercent: number | null;
  isSalarySacrifice?: boolean;
  passEmployerNi?: boolean;
  directMonthly?: number;
  taxYear?: string;
}

export interface PensionMonthlyGoingIn {
  monthlyEmployee: number;
  monthlyEmployer: number;
  monthlyEmployerNi: number;
  directMonthly: number;
  monthlyTotal: number | null;
  working: FigureWorking | null;
}

const roundPct = (value: number, dp: 1 | 2): number => {
  const factor = 10 ** dp;
  return Math.round(value * factor) / factor;
};

const formatRatePct = (value: number, dp: 1 | 2): string =>
  `${Number.isInteger(value) ? value : roundPct(value, dp)}%`;

const pctText = (value: number): string => formatRatePct(value, 1);

// A negative or unreadable rate is invalid data: refused like an unset rate, so no figure is
// made up from it (the old page showed -100 for -5% and 3%; a clamp would show 150).
const validRate = (rate: number | null): rate is number =>
  rate !== null && Number.isFinite(rate) && rate >= 0;

/** Total going into pensions each month (salary percentages + employer NI saving + direct pot payments) and its working. */
export function selectPensionMonthlyGoingIn(
  input: PensionMonthlyGoingInInput,
): PensionMonthlyGoingIn {
  const { annualSalary, employeePercent, employerPercent } = input;
  const hasSalary = annualSalary !== null && annualSalary > 0;
  const directMonthly = Math.max(0, Number(input.directMonthly) || 0);
  const ratesNotSet = !validRate(employeePercent) || !validRate(employerPercent);

  if (!hasSalary) {
    if (!(directMonthly > 0)) {
      return {
        monthlyEmployee: 0,
        monthlyEmployer: 0,
        monthlyEmployerNi: 0,
        directMonthly: 0,
        monthlyTotal: null,
        working: null,
      };
    }
    return {
      monthlyEmployee: 0,
      monthlyEmployer: 0,
      monthlyEmployerNi: 0,
      directMonthly,
      monthlyTotal: directMonthly,
      working: {
        kind: "sum",
        figureLabel: "going in each month",
        parts: [
          {
            labelKey: "direct",
            label: "direct pot payments",
            sign: "+",
            amount: directMonthly,
          },
        ],
        total: directMonthly,
        resultLabel: "going in each month",
      },
    };
  }

  if (ratesNotSet) {
    return {
      monthlyEmployee: 0,
      monthlyEmployer: 0,
      monthlyEmployerNi: 0,
      directMonthly,
      monthlyTotal: null,
      working: null,
    };
  }

  const workplace = calculateWorkplacePensionContributions({
    annualSalary,
    employeePercent,
    employerPercent,
    isSalarySacrifice: input.isSalarySacrifice,
    passEmployerNi: input.passEmployerNi,
    taxYear: input.taxYear,
  });
  const employerBase = workplace.monthlyEmployer - workplace.monthlyEmployerNi;
  const monthlyTotal = workplace.monthlyTotal + directMonthly;

  const parts: Array<FigureWorkingPart> = [];
  if (workplace.monthlyEmployee > 0) {
    parts.push({
      labelKey: "employee",
      label: `your ${pctText(employeePercent)} contribution`,
      sign: "+",
      amount: workplace.monthlyEmployee,
    });
  }
  if (employerBase > 0) {
    parts.push({
      labelKey: "employer",
      label: `employer ${pctText(employerPercent)} contribution`,
      sign: "+",
      amount: employerBase,
    });
  }
  if (workplace.monthlyEmployerNi > 0) {
    parts.push({
      labelKey: "employerNi",
      label: "employer National Insurance saving",
      sign: "+",
      amount: workplace.monthlyEmployerNi,
    });
  }
  if (directMonthly > 0) {
    parts.push({
      labelKey: "direct",
      label: "direct pot payments",
      sign: "+",
      amount: directMonthly,
    });
  }

  const notes: Array<string> = [];
  if (input.isSalarySacrifice) {
    notes.push("Using salary sacrifice on your saved salary.");
  }

  return {
    monthlyEmployee: workplace.monthlyEmployee,
    monthlyEmployer: workplace.monthlyEmployer,
    monthlyEmployerNi: workplace.monthlyEmployerNi,
    directMonthly,
    monthlyTotal,
    working: {
      kind: "sum",
      figureLabel: "going in each month",
      parts,
      total: monthlyTotal,
      resultLabel: "going in each month",
      notes: notes.length > 0 ? notes : undefined,
    },
  };
}

export interface PensionRateShare {
  employeePercent: number;
  employerPercent: number;
  total: number;
  working: FigureWorking;
}

/** Formula working for Home's pension card when the pot sits in the strip ("Paid in, as a share of pay"). */
export function buildPensionRateShareWorking(
  employeePercent: number,
  employerPercent: number,
): FigureWorking {
  const total = Math.round((employeePercent + employerPercent) * 100) / 100;
  const dp: 1 | 2 =
    Math.round((roundPct(employeePercent, 1) + roundPct(employerPercent, 1)) * 10) ===
      Math.round(roundPct(total, 1) * 10) &&
    roundPct(employeePercent, 1) === roundPct(employeePercent, 2) &&
    roundPct(employerPercent, 1) === roundPct(employerPercent, 2)
      ? 1
      : 2;
  const exact = formatRatePct(total, dp);
  const shown = pensionRateShareShown(total);
  return {
    kind: "formula",
    figureLabel: "paid in as a share of pay",
    sentence: `${formatRatePct(employeePercent, dp)} your contribution + ${formatRatePct(employerPercent, dp)} employer contribution = ${exact} of your pay${shown === exact ? "" : `, shown as ${shown}`}.`,
    lines: [
      { label: "Your contribution", amount: formatRatePct(employeePercent, dp) },
      { op: "+", label: "Employer contribution", amount: formatRatePct(employerPercent, dp) },
    ],
    result: { label: "Paid in as a share of pay", amount: exact },
    layoutNotes: shown === exact ? undefined : [`Shown as ${shown}.`],
    total,
  };
}

const oneDpPercent = /* @__PURE__ */ new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * The share of pay as the Home pension card shows it: whole when whole, otherwise one decimal
 * place, rounded half up as the card's `formatNumber` rounds ("8.9%" for 8.89).
 */
function pensionRateShareShown(total: number): string {
  if (Number.isInteger(total)) {
    return `${total}%`;
  }
  const rounded = Math.round(Math.abs(total) * 10) / 10;
  return `${total < 0 ? "-" : ""}${oneDpPercent.format(rounded)}%`;
}

/** Combined workplace pension contribution share of pay and its working, or null when either rate is unset. */
export function selectPensionRateShare(
  employeePercent: number | null | undefined,
  employerPercent: number | null | undefined,
): PensionRateShare | null {
  if (
    employeePercent === null ||
    employeePercent === undefined ||
    employerPercent === null ||
    employerPercent === undefined
  ) {
    return null;
  }
  const emp = Number(employeePercent);
  const er = Number(employerPercent);
  if (!Number.isFinite(emp) || !Number.isFinite(er)) {
    return null;
  }
  const total = Math.round((emp + er) * 100) / 100;
  return {
    employeePercent: emp,
    employerPercent: er,
    total,
    working: FIGURE_WORKINGS_BUILT ? buildPensionRateShareWorking(emp, er) : OMITTED_FIGURE_WORKING,
  };
}
