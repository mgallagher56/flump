import type { ProfileFacts } from "./picture/input.js";
import { savedAdjustedNetIncome } from "./saved-adjusted-net-income.js";
import type { UkTaxYear } from "./types.js";
import {
  calculateChildBenefitAnnual,
  calculateHicbc,
  childBenefitWeeksInTaxYear,
} from "./uk-hicbc.js";
import { roundPence, getUkTaxYearRules } from "./uk-tax-year.js";

/**
 * Child Benefit for the Income page's section and the public calculator, on web and the phone: what
 * it pays for a number of children in a tax year, and the High Income Child Benefit Charge on the
 * higher income of the household. The sums are `uk-hicbc.ts`'s, the ones the pay rise calculator uses, so the
 * two agree for the same income and children (`child-benefit.test.ts` checks it).
 *
 * One income goes in, the higher one, because the charge falls on whoever has it, whoever claims
 * (ITEPA 2003 s.681B). It works out an amount only: never whether Child Benefit can be claimed.
 */

/**
 * The most children the section offers and the profile saves: a limit on the list, not a rule of
 * Child Benefit. The database check and the API contract hold the same number.
 */
export const MAX_CHILD_BENEFIT_CHILDREN = 12;

/** The rules behind the figures, in pounds, for the explanation. */
export interface ChildBenefitRules {
  eldestWeekly: number;
  otherWeekly: number;
  /** No charge at or below this income. */
  chargeStartsAbove: number;
  /** Each full step of income above that adds 1% of Child Benefit to the charge. */
  chargeStep: number;
  /** From this income the charge is all of the Child Benefit. */
  fullChargeFrom: number;
}

export interface ChildBenefitCharge {
  /** Whole per cent of Child Benefit charged, 0 to 100. */
  percent: number;
  /** The charge for the tax year, in whole pounds. */
  amount: number;
  /** The charge spread over 12 months, to the penny. */
  monthly: number;
  /** Child Benefit less the charge, to the penny. */
  left: number;
}

export interface ChildBenefitEstimate {
  taxYear: UkTaxYear;
  children: number;
  weekly: number;
  /** The weeks counted in the tax year: 52 or 53. */
  weeks: number;
  /** Child Benefit for the tax year before any charge, to the penny. */
  annual: number;
  /** Null while no income is given: the charge is then not known, and is never shown as £0. */
  charge: ChildBenefitCharge | null;
}

export function childBenefitRules(taxYear: UkTaxYear): ChildBenefitRules {
  const { hicbc } = getUkTaxYearRules(taxYear);
  return {
    eldestWeekly: hicbc.eldestWeekly,
    otherWeekly: hicbc.otherWeekly,
    chargeStartsAbove: hicbc.hicbcThresholdStart,
    chargeStep: hicbc.hicbcStepWidth,
    fullChargeFrom: hicbc.hicbcThresholdStart + 100 * hicbc.hicbcStepWidth,
  };
}

/** The saved number of children as the page uses it: a whole number from 1, or 0 for none. */
export function savedChildBenefitChildren(value: number | null | undefined): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? Math.min(value, MAX_CHILD_BENEFIT_CHILDREN)
    : 0;
}

/**
 * Child Benefit for a tax year and the charge on `higherIncome`, the adjusted net income of
 * whichever partner has more. Null with no children.
 */
export function selectChildBenefit(input: {
  children: number;
  higherIncome: number | null;
  taxYear: UkTaxYear;
}): ChildBenefitEstimate | null {
  const children = savedChildBenefitChildren(input.children);
  return children === 0 ? null : estimateChildBenefit({ ...input, children });
}

/** The same sum for a number of children already known to be from 1 to the most offered. */
export function estimateChildBenefit(input: {
  children: number;
  higherIncome: number | null;
  taxYear: UkTaxYear;
}): ChildBenefitEstimate {
  const { children } = input;
  const rules = getUkTaxYearRules(input.taxYear);
  const { eldestWeekly, otherWeekly } = rules.hicbc;
  const annual = calculateChildBenefitAnnual(children, rules);
  const { higherIncome } = input;
  let charge: ChildBenefitCharge | null = null;
  if (higherIncome !== null && Number.isFinite(higherIncome) && higherIncome >= 0) {
    const worked = calculateHicbc(higherIncome, annual, rules);
    charge = {
      percent: worked.chargePercent,
      amount: worked.charge,
      monthly: roundPence(worked.charge / 12),
      left: worked.netChildBenefit,
    };
  }
  return {
    taxYear: input.taxYear,
    children,
    weekly: roundPence(eldestWeekly + (children - 1) * otherWeekly),
    weeks: childBenefitWeeksInTaxYear(input.taxYear),
    annual,
    charge,
  };
}

/**
 * The income the section starts from: the person's adjusted net income from their saved pay, down
 * to whole pounds, or null when the saved facts cannot give one (no salary, a missing pension
 * answer). Dropping the pence never changes the charge: it moves only at whole pounds. A
 * self-employed person's saved facts hold no pension payments (those are on their pots), so theirs
 * is the saved income as it stands and the page says so (`childBenefitIncomeLeavesOutPension`).
 */
export function childBenefitStartingIncome(facts: ProfileFacts, taxYear: UkTaxYear): number | null {
  const income = childBenefitIncomeLeavesOutPension(facts)
    ? facts.annualSalary
    : savedAdjustedNetIncome(facts, taxYear);
  return income === null ? null : Math.floor(income);
}

/** True when the starting income has no pension payments taken off, so the page must say it. */
export function childBenefitIncomeLeavesOutPension(facts: ProfileFacts): boolean {
  return (
    facts.employmentType === "self-employed" &&
    facts.annualSalary !== null &&
    facts.annualSalary > 0
  );
}
