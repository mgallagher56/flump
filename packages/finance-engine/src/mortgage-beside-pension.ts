/**
 * "Overpay beside a pension" on the Mortgage page (docs/audit/plans/E16-overpay-beside-pension-plan.md):
 * the same amount less take-home pay each month, put towards the mortgage or paid into a pension.
 * It gives each side's own figures and nothing that ranks them: no difference and no winner (advice
 * policy R1). Not for MCP, the AI context pack or AI questions (R7). Web and the phone both call it.
 */

import { compareOverpaidMortgage } from "./mortgage.js";
import type { MortgageType, OverpaySide } from "./mortgage.js";
import { pensionForTakeHome } from "./pension-for-take-home.js";
import {
  pensionPagePots,
  pensionProfileFacts,
  potPaymentsMonthly,
  savedContributionFacts,
} from "./pension-page.js";
import type { PensionProfile } from "./pension-page.js";
import { incomeScenarioFromFacts } from "./picture/selectors/income-scenario.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { DEFAULT_RETIREMENT_GROWTH_CASES } from "./retirement.js";
import { monthlyRateFromAer } from "./savings-interest.js";
import { UK_SELF_EMPLOYED_PENSION_RULES } from "./uk-pension-death-rules.js";
import { UK_SCHEDULED_RULES } from "./uk-scheduled-rules.js";
import { scenarioWithPublishedRates } from "./uk-take-home-core.js";
import type { UkIncomeScenario } from "./uk-take-home-core.js";
import { getUkCalendarDateNumbers } from "./uk-tax-year-calendar.js";
import {
  calculatePensionTaxFreePart,
  getUkTaxYearRules,
  incomeTaxRatesPct,
  reliefAtSourceGrossUp,
  resolveUkTaxYear,
} from "./uk-tax-year.js";
import { calculateWorkplacePensionContributions } from "./workplace-pension.js";

/**
 * `work`: more of the saved workplace contribution, by its saved method. `own`: a personal pension
 * whose provider adds basic rate relief.
 */
export type PensionPayIn = "work" | "own";

/** Up to this much a year, relief included, gets tax relief whatever someone earns. */
export const PENSION_RELIEF_MINIMUM_GBP = UK_SELF_EMPLOYED_PENSION_RULES.basicAmountGbp;
/** Salary sacrifice above this much a year is to stay liable to National Insurance from April 2029. */
export const SACRIFICE_LIMIT_GBP = UK_SCHEDULED_RULES["ni.salarySacrificePensionCap2029"].capGbp;
/** Where the inputs start: growth at the retirement plan's middle case. */
export const MORTGAGE_BESIDE_PENSION_START = {
  years: 10,
  growthPct: DEFAULT_RETIREMENT_GROWTH_CASES.middle * 100,
  withdrawalTaxPct: 20,
} as const;
/** The growth the range line under the pension's total uses, the retirement plan's outer cases. */
export const PENSION_GROWTH_RANGE_PCT = {
  lower: DEFAULT_RETIREMENT_GROWTH_CASES.lower * 100,
  higher: DEFAULT_RETIREMENT_GROWTH_CASES.higher * 100,
} as const;

/** The saved facts the pension side reads. */
export interface MortgageBesidePensionSaved {
  profile: PensionProfile | null | undefined;
  accounts: ReadonlyArray<RawAccount>;
  details: ReadonlyArray<RawAccountDetail>;
}

/** The ways to pay in that can be worked out. Work needs saved pay, contribution and method. */
export function pensionPayInChoices(
  profile: PensionProfile | null | undefined,
): ReadonlyArray<PensionPayIn> {
  return workScenario(profile).missing.length === 0 ? ["work", "own"] : ["own"];
}

function workScenario(profile: PensionProfile | null | undefined) {
  const saved = savedContributionFacts(profile);
  return incomeScenarioFromFacts(pensionProfileFacts(profile, null, saved).takeHomeFacts);
}

/**
 * The tax rates offered for taking the pension out: none, then this year's rates where the person
 * is taxed. A year with no Scottish rates offers the other UK rates.
 */
export function withdrawalTaxChoices(
  profile: PensionProfile | null | undefined,
  today: Date,
): ReadonlyArray<number> {
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, today));
  const { scenario } = workScenario(profile);
  return [0, ...incomeTaxRatesPct(rules, scenario.region === "SCOTLAND")];
}

export interface MortgageBesidePensionInput {
  loanAmount: number;
  annualRatePct: number;
  termYears: number;
  mortgageType: MortgageType;
  /** Less take-home pay each month, the same on both sides. */
  monthly: number;
  years: number;
  payIn: PensionPayIn;
  /** Pension growth a year after charges, a percentage. */
  growthPct: number;
  /** The Income Tax rate on the part that is not tax-free, a percentage. */
  withdrawalTaxPct: number;
  saved: MortgageBesidePensionSaved;
  today: Date;
}

/**
 * Why there are no figures, for either side:
 * - `mortgage-details`: no balance, rate or term. `amount`: nothing to compare yet.
 * - `cleared`: the first month's overpayment already clears the mortgage.
 * - `work-details`: asked for through work without the saved facts it needs.
 * - `pay-too-low`: the saved pay cannot cover the amount.
 * - `relief-limit`: more than gets tax relief on the saved pay.
 * - `annual-allowance`: above the standard annual allowance with what already goes in.
 * - `scottish-rates`: the year's Scottish rates are not published.
 */
export type MortgageBesidePensionGap =
  | "mortgage-details"
  | "amount"
  | "cleared"
  | "work-details"
  | "pay-too-low"
  | "relief-limit"
  | "annual-allowance"
  | "scottish-rates";

/** Whole pounds that add up: paidIn + relief + growth - tax = total. */
export interface PensionSide {
  paidIn: number;
  /** Income Tax, National Insurance and student loan not taken, or basic rate relief added. */
  relief: number;
  growth: number;
  /** Tax when it is all taken out. */
  tax: number;
  total: number;
  /** The total at the lower and higher growth cases. */
  range: { lower: number; higher: number };
  /** What reaches the pension each month, to the penny. */
  monthlyIn: number;
  /** The same from April 2029, when the National Insurance rule changes it; null when it does not. */
  monthlyInFromRule: number | null;
  /** What the year's published rates left out: a student loan plan with no threshold yet. */
  notes: ReadonlyArray<string>;
}

export type MortgageBesidePension =
  | { status: "unavailable"; gap: MortgageBesidePensionGap }
  | {
      status: "ready";
      months: number;
      /** The most years a control offers. The last may stop part-way, when the mortgage ends. */
      maxYears: number;
      /** The comparison stops short of the years asked for because the mortgage would end. */
      endsWithMortgage: boolean;
      overpay: OverpaySide;
      pension: PensionSide;
    };

/** A pot paid into at the end of each month. */
function potAfter(payments: ReadonlyArray<number>, growthPct: number): number {
  const monthly = monthlyRateFromAer(growthPct);
  return payments.reduce((pot, payment) => pot * (1 + monthly) + payment, 0);
}

const none = (gap: MortgageBesidePensionGap): MortgageBesidePension => ({
  status: "unavailable",
  gap,
});

/** Each side's figures after the months compared, or why there are none. */
export function selectMortgageBesidePension(
  input: MortgageBesidePensionInput,
): MortgageBesidePension {
  const { monthly, mortgageType, today } = input;
  const asked = Math.max(1, Math.round(input.years)) * 12;
  const compared = compareOverpaidMortgage({
    loanAmount: input.loanAmount,
    annualRatePct: input.annualRatePct,
    termYears: input.termYears,
    overpayment: Math.max(0, monthly),
    mortgageType,
    askedMonths: asked,
  });
  if (compared === null) {
    return none("mortgage-details");
  }
  if (!(monthly > 0)) {
    return none("amount");
  }
  if (compared === "cleared") {
    return none("cleared");
  }
  const { months, overpay } = compared;
  const { paidIn } = overpay;

  const paying = pensionPayments(input, months);
  if ("gap" in paying) {
    return none(paying.gap);
  }

  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, today));
  const afterTax = (pot: number): number => {
    const taxFree = calculatePensionTaxFreePart(
      pot,
      rules.pensionLumpSumAllowance ?? Number.POSITIVE_INFINITY,
    );
    return Math.round(pot - ((pot - taxFree) * input.withdrawalTaxPct) / 100);
  };
  const pot = potAfter(paying.payments, input.growthPct);
  const total = afterTax(pot);
  const relief = Math.round(paying.payments.reduce((sum, p) => sum + p, 0)) - paidIn;
  const { monthlyIn, monthlyInFromRule, notes } = paying;
  return {
    status: "ready",
    months,
    maxYears: Math.ceil(compared.lastMonth / 12),
    endsWithMortgage: compared.endsWithMortgage,
    overpay,
    pension: {
      paidIn,
      relief,
      growth: Math.round(pot) - paidIn - relief,
      tax: Math.round(pot) - total,
      total,
      range: {
        lower: afterTax(potAfter(paying.payments, PENSION_GROWTH_RANGE_PCT.lower)),
        higher: afterTax(potAfter(paying.payments, PENSION_GROWTH_RANGE_PCT.higher)),
      },
      monthlyIn,
      monthlyInFromRule,
      notes,
    },
  };
}

type Payments =
  | { gap: MortgageBesidePensionGap }
  | {
      payments: Array<number>;
      monthlyIn: number;
      monthlyInFromRule: number | null;
      notes: ReadonlyArray<string>;
    };

/** What reaches the pension in each month compared, for the same cost to take-home pay. */
function pensionPayments(input: MortgageBesidePensionInput, months: number): Payments {
  const { monthly, saved, today } = input;
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, today));
  const facts = savedContributionFacts(saved.profile);
  const goingIn =
    calculateWorkplacePensionContributions({
      annualSalary: facts.annualSalary,
      employeePercent: facts.employeePercent,
      employerPercent: facts.savedEmployerPercent ?? 0,
      isSalarySacrifice: facts.isSalarySacrifice,
      passEmployerNi: facts.isSalarySacrificeEmployerNi,
      taxYear: rules.year,
    }).monthlyTotal *
      12 +
    potPaymentsMonthly(pensionPagePots(saved.accounts, saved.details)) * 12;
  const aboveAllowance = (yearly: number) => goingIn + yearly > rules.pensionAnnualAllowance;

  if (input.payIn === "own") {
    // Relief at source is added at 20% in every UK nation, never a Scottish band.
    const monthlyIn = monthly * reliefAtSourceGrossUp(rules);
    if (monthlyIn * 12 > Math.max(PENSION_RELIEF_MINIMUM_GBP, facts.annualSalary)) {
      return { gap: "relief-limit" };
    }
    if (aboveAllowance(monthlyIn * 12)) {
      return { gap: "annual-allowance" };
    }
    return {
      payments: Array.from({ length: months }, () => monthlyIn),
      monthlyIn,
      monthlyInFromRule: null,
      notes: [],
    };
  }

  const { scenario, missing } = workScenario(saved.profile);
  if (missing.length > 0) {
    return { gap: "work-details" };
  }
  const checked = scenarioWithPublishedRates(scenario, { now: today });
  if (checked.status === "refused") {
    return { gap: "scottish-rates" };
  }
  const yearlyFor = (s: UkIncomeScenario) => pensionForTakeHome(s, monthly * 12, { now: today });
  const now = yearlyFor(checked.scenario);
  if (now === null) {
    return { gap: "pay-too-low" };
  }
  if (aboveAllowance(now)) {
    return { gap: "annual-allowance" };
  }
  const { notes } = checked;
  const monthlyIn = now / 12;
  const ruleMonth = monthsUntilSacrificeRule(today);
  if (months < ruleMonth) {
    return {
      payments: Array.from({ length: months }, () => monthlyIn),
      monthlyIn,
      monthlyInFromRule: null,
      notes,
    };
  }
  // It changes salary sacrifice alone, and only lowers what goes in, so the pay still covers it.
  const later =
    yearlyFor({
      ...checked.scenario,
      scheduledRules: ["ni.salarySacrificePensionCap2029"],
    }) ?? now;
  const laterMonthly = later / 12;
  return {
    payments: Array.from({ length: months }, (_, i) =>
      i + 1 >= ruleMonth ? laterMonthly : monthlyIn,
    ),
    monthlyIn,
    monthlyInFromRule: later === now ? null : laterMonthly,
    notes,
  };
}

/** Which payment, counted from 1 for next month's, is the first under the April 2029 rule. */
function monthsUntilSacrificeRule(today: Date): number {
  const [year, month] = getUkCalendarDateNumbers(today);
  const [ruleYear = 0, ruleMonth = 0] = UK_SCHEDULED_RULES[
    "ni.salarySacrificePensionCap2029"
  ].effectiveFrom
    .split("-")
    .map(Number);
  return ruleYear * 12 + ruleMonth - (year * 12 + month);
}
