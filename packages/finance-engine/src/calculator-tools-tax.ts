/**
 * The Calculators tools' rules for the three tax tools (E12 S14): student loan, Section 24 and
 * income above £100,000. Limits, starting examples, floors, the refusals and which state each
 * set of inputs shows. Figures come from the engine's own sums; the words stay with each app's
 * copy. The debt and mortgage tools are in `calculator-tools.ts`.
 */

import { floorAtZero } from "./calculator-tools.js";
import type { ToolLimit } from "./calculator-tools.js";
import { evaluateUkStudentLoanOrRefusal } from "./debt-payoff.js";
import { calculateSection24LandlordTax } from "./section24.js";
import type { UkTaxRegion, UkTaxYear } from "./types.js";
import type { UkIncomeScenario } from "./uk-take-home-core.js";
import { scenarioWithPublishedRates } from "./uk-take-home-core.js";
import {
  getUkTaxYearContext,
  isSupportedUkTaxYear,
  ratesContextForYear,
} from "./uk-tax-year-calendar.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";
import { getUkTaxYearRules } from "./uk-tax-year.js";
import type { UkRefusal } from "./uk-tax-year.js";
import { whatIfGrossChange, whatIfSacrificeChange } from "./uk-what-if.js";
import type { UkWhatIfResult } from "./uk-what-if.js";

/** A percentage shows one decimal place unless it is whole. */
export const percentFractionDigits = (pct: number): 0 | 1 => (Number.isInteger(pct) ? 0 : 1);

// ---------------------------------------------------------------------------------------------
// Student loan

export type StudentLoanToolPlan = "plan1" | "plan2" | "plan4" | "plan5" | "postgrad";

export const STUDENT_LOAN_TOOL_LIMITS = {
  salary: { min: 0, max: 200_000, step: 500 },
  balance: { min: 0, max: 150_000, step: 500 },
} as const satisfies Record<string, ToolLimit>;

export const STUDENT_LOAN_TOOL_EXAMPLE = {
  plan: "plan2",
  salary: 38_000,
  balance: 45_000,
} as const satisfies { plan: StudentLoanToolPlan; salary: number; balance: number };

export interface StudentLoanToolInput {
  plan: StudentLoanToolPlan;
  salary: number | null;
  balance: number | null;
  /** The tax year whose thresholds apply; the current one when left out. */
  taxYear?: string;
}

/** The worded outcome: no balance, paid off before write-off, or written off first. */
export type StudentLoanToolOutcome = "nothingOwed" | "repaid" | "writtenOff";

export type StudentLoanToolState =
  | {
      /**
       * No estimate: the plan has no published threshold for the year (refused), or the year
       * collects nothing on the plan. The engine's one line stands in its place, never £0.
       */
      kind: "notice";
      notice: string;
    }
  | {
      kind: "estimate";
      outcome: StudentLoanToolOutcome;
      writeOffYears: number;
      monthlyRepayment: number;
      annualRepayment: number;
      threshold: number;
      /** The plan's repayment rate, rounded to a whole percentage for the working line. */
      ratePercent: number;
      /** The yearly interest the outcome assumes, to one decimal place. */
      interestPercent: number;
    };

export interface StudentLoanTool {
  inputs: { plan: StudentLoanToolPlan; salary: number; balance: number };
  state: StudentLoanToolState;
}

export function studentLoanTool(input: StudentLoanToolInput): StudentLoanTool {
  const salary = floorAtZero(input.salary);
  const balance = floorAtZero(input.balance);
  const inputs = { plan: input.plan, salary, balance };
  const result = evaluateUkStudentLoanOrRefusal(input.plan, salary, balance, input.taxYear);
  if (result.status === "refused") {
    return { inputs, state: { kind: "notice", notice: result.refusal.notice } };
  }
  const evaluation = result.evaluation;
  if (evaluation.noRepaymentDue) {
    return { inputs, state: { kind: "notice", notice: evaluation.reasoning } };
  }
  const outcome: StudentLoanToolOutcome =
    balance <= 0
      ? "nothingOwed"
      : evaluation.projectedOutcome === "repaid_before_write_off"
        ? "repaid"
        : "writtenOff";
  return {
    inputs,
    state: {
      kind: "estimate",
      outcome,
      writeOffYears: evaluation.writeOffYears,
      monthlyRepayment: evaluation.monthlyRepayment,
      annualRepayment: evaluation.annualRepayment,
      threshold: evaluation.threshold,
      ratePercent: Math.round(evaluation.rate),
      interestPercent: evaluation.interestPercent,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Section 24

export const SECTION24_TOOL_LIMITS = {
  rentalIncome: { min: 0, max: 100_000, step: 500 },
  mortgageInterest: { min: 0, max: 50_000, step: 250 },
  otherIncome: { min: 0, max: 150_000, step: 500 },
  allowableExpenses: { min: 0, max: 15_000, step: 250 },
  broughtForward: { min: 0, max: 50_000, step: 250 },
} as const satisfies Record<string, ToolLimit>;

export const SECTION24_TOOL_EXAMPLE = {
  rentalIncome: 18_000,
  mortgageInterest: 8000,
  allowableExpenses: 2000,
  otherIncome: 60_000,
  broughtForward: 0,
} as const;

/** The tool works for a sole owner: the whole of the rent and costs is the visitor's. */
export const SECTION24_TOOL_OWNERSHIP_PERCENT = 100;

export interface Section24ToolInput {
  rentalIncome: number | null;
  mortgageInterest: number | null;
  allowableExpenses: number | null;
  otherIncome: number | null;
  broughtForward: number | null;
}

export interface Section24Tool {
  inputs: {
    rentalIncome: number;
    mortgageInterest: number;
    allowableExpenses: number;
    otherIncome: number;
    broughtForward: number;
  };
  tax: number;
  /** Can be below zero: a landlord can owe tax and still make a cash loss (minus sign, no red). */
  cashLeft: number;
  effectiveTaxRate: number;
  /** Interest that could not be used this year (ITTOIA 2005 s.274AA(4)). */
  carriedForward: number;
  /** The carried forward sentence shows only when some interest carries forward. */
  showCarriedForward: boolean;
}

export function section24Tool(input: Section24ToolInput): Section24Tool {
  const inputs = {
    rentalIncome: floorAtZero(input.rentalIncome),
    mortgageInterest: floorAtZero(input.mortgageInterest),
    allowableExpenses: floorAtZero(input.allowableExpenses),
    otherIncome: floorAtZero(input.otherIncome),
    broughtForward: floorAtZero(input.broughtForward),
  };
  const result = calculateSection24LandlordTax(
    inputs.otherIncome,
    inputs.rentalIncome,
    inputs.mortgageInterest,
    inputs.allowableExpenses,
    SECTION24_TOOL_OWNERSHIP_PERCENT,
    undefined,
    inputs.broughtForward,
  );
  const carriedForward = result.financeCostsCarriedForwardGbp;
  return {
    inputs,
    tax: result.finalTaxDue,
    cashLeft: result.netRentalIncomeAfterTax,
    effectiveTaxRate: result.effectiveTaxRate,
    carriedForward,
    showCarriedForward: carriedForward > 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Income above £100,000 (pensions and the Personal Allowance)

export const TAX_TRAP_LIMITS = {
  grossIncome: { min: 0, max: 200_000, step: 500 },
  /** The ceiling of the input. Below it, the contribution is also held at the pay. */
  contribution: { min: 0, max: 60_000, step: 500 },
  taxableBenefits: { min: 0, max: 30_000, step: 100 },
  giftAid: { min: 0, max: 20_000, step: 50 },
} as const satisfies Record<string, ToolLimit>;

export const TAX_TRAP_EXAMPLE = {
  grossIncome: 115_000,
  contribution: 10_000,
  region: "ENGLAND_NI_WALES",
} as const satisfies { grossIncome: number; contribution: number; region: UkTaxRegion };

/** Tax-Free Childcare and the extended hours stop above this adjusted net income. */
export const TAX_TRAP_CHILDCARE_LIMIT = 100_000;

/** The "share deducted from the next £1,000" row works on this much more pay. */
export const TAX_TRAP_NEXT_POUNDS = 1000;

/** The most the contribution input takes: the ceiling, or the pay if that is lower. */
export const taxTrapContributionMax = (grossIncome: number): number =>
  Math.min(TAX_TRAP_LIMITS.contribution.max, Math.max(0, grossIncome));

export interface TaxTrapToolInput {
  grossIncome: number | null;
  contribution: number | null;
  region: UkTaxRegion;
  /** The taxable value of benefits from work, pounds a year. None when left out. */
  taxableBenefits?: number | null;
  /** Gift Aid donations as paid, pounds a year. None when left out. */
  giftAid?: number | null;
  /** The tax year whose rates apply; an unknown or missing year uses today's rates year. */
  taxYear?: string;
  /** The date today's tax year is worked out from. */
  now?: Date;
}

/** The rates banner: shown for a fallback or provisional year, with the year it names. */
export interface ToolRatesBanner {
  show: boolean;
  isFallback: boolean;
  kind: UkTaxYearContext["kind"];
  calendarYear: string;
}

/**
 * The contribution that brings adjusted net income to the taper start. Its share of pay is never
 * given without what it takes off take-home pay (compared with no contribution at all).
 */
export type TaxTrapReach =
  | { kind: "notAbove"; adjustedNetIncome: number }
  /** It would take more than the contribution input holds, or more than the pay. */
  | { kind: "overLimit"; maxContribution: number }
  | {
      kind: "estimate";
      /** Rounded up to a whole pound, so it never falls short. */
      contribution: number;
      /** The same as a share of pay before tax, rounded up to one decimal place. */
      sharePercent: number;
      /** Worked out on `contribution`, not on the rounded share. */
      takeHomeReduction: number;
    };

export interface TaxTrapTool {
  year: UkTaxYear;
  banner: ToolRatesBanner;
  /**
   * No estimate, one line instead: Scotland in a year with no Scottish rates, or tax on the
   * benefits that is more than the pay left to take it from.
   */
  refusal: Pick<UkRefusal, "notice"> | null;
  inputs: {
    grossIncome: number;
    contribution: number;
    region: UkTaxRegion;
    taxableBenefits: number;
    giftAid: number;
  };
  maxContribution: number;
  /** The contribution worked out: what was typed, held at `maxContribution`. */
  sacrifice: number;
  change: UkWhatIfResult;
  nextBefore: UkWhatIfResult;
  nextAfter: UkWhatIfResult;
  /**
   * The take-home card: a reduction (a positive amount under a "reduction" label) only when there
   * is a contribution and take-home falls by at least 50p; otherwise "change" and £0.
   */
  takeHome: TaxTrapCard;
  /** Income Tax plus NI: a reduction label at 50p or more down; the amount is its size. */
  taxAndNi: TaxTrapCard;
  hasContribution: boolean;
  /** The contribution as a share of pay before tax, to one decimal place. */
  contributionSharePercent: number;
  reach: TaxTrapReach;
  /** What £1 of Gift Aid takes off adjusted net income (1.25 at a 20% basic rate). */
  giftAidGrossUp: number;
  /** The year's standard annual allowance for pension contributions. */
  pensionAnnualAllowance: number;
  /** The Personal Allowance taper start and end, from the year's rules. */
  taperStart: number;
  taperEnd: number;
  childcareOver: boolean;
  unverified: boolean;
  /** The announcement's three figures, or null with no contribution (nothing is announced). */
  announcement: { contribution: number; takeHomeChange: number; reachesPension: number } | null;
}

/** One headline card: a reduction label or a change label, and the amount shown. */
export interface TaxTrapCard {
  down: boolean;
  amount: number;
}

export interface TaxTrapHeadline {
  takeHome: TaxTrapCard;
  taxAndNi: TaxTrapCard;
}

/**
 * The two headline cards. Take-home shows a reduction (a positive amount under a "reduction"
 * label) only with a contribution and a fall of at least 50p, otherwise "change" and £0. Income
 * Tax plus NI shows a reduction at 50p or more down, and its size either way.
 */
export function taxTrapHeadline(
  sacrifice: number,
  deltaTakeHome: number,
  taxAndNiChange: number,
): TaxTrapHeadline {
  const takeHomeCost = -deltaTakeHome;
  const takeHomeDown = sacrifice > 0 && takeHomeCost >= 0.5;
  return {
    takeHome: { down: takeHomeDown, amount: takeHomeDown ? takeHomeCost : 0 },
    taxAndNi: { down: taxAndNiChange <= -0.5, amount: Math.abs(taxAndNiChange) },
  };
}

function taxTrapReach(
  scenario: UkIncomeScenario,
  adjustedNetIncome: number,
  taperStart: number,
  maxContribution: number,
): TaxTrapReach {
  if (adjustedNetIncome <= taperStart) {
    return { kind: "notAbove", adjustedNetIncome };
  }
  const contribution = Math.ceil(adjustedNetIncome - taperStart);
  if (contribution > maxContribution) {
    return { kind: "overLimit", maxContribution };
  }
  return {
    kind: "estimate",
    contribution,
    // Whole tenths of a percent, from whole pounds times 1,000, so no float remainder rounds up.
    sharePercent: Math.ceil((contribution * 1000) / scenario.salary) / 10,
    takeHomeReduction: -whatIfSacrificeChange(scenario, contribution).deltaTakeHome,
  };
}

const TAX_OVER_PAY_NOTICE =
  "With these benefits, Income Tax and National Insurance come to more than the pay left after the contribution, so there is no estimate.";

const resolveTaxTrapYear = (year: string | undefined, fallback: UkTaxYear): UkTaxYear =>
  year && isSupportedUkTaxYear(year) ? year : fallback;

/**
 * TODO 6 April 2029: salary sacrifice above £2,000 a year then pays National Insurance
 * (`ni.salarySacrificePensionCap2029`). This tool does not apply that limit, so add it before the
 * 2029/30 rates go in; its test fails when they do.
 */
export function taxTrapTool(input: TaxTrapToolInput): TaxTrapTool {
  const context = getUkTaxYearContext(input.now);
  const year = resolveTaxTrapYear(input.taxYear, context.ratesYear);
  // The engine is always given an explicit year, so its own `isFallback` is always false. The
  // banner follows the calendar: today's tax year has no rates yet and this year stands in.
  const isFallback = context.isFallback && year === context.ratesYear;
  const kind = ratesContextForYear(year, context).kind;
  const rules = getUkTaxYearRules(year);
  const grossIncome = floorAtZero(input.grossIncome);
  const contribution = floorAtZero(input.contribution);
  const maxContribution = taxTrapContributionMax(grossIncome);
  const sacrifice = Math.min(contribution, maxContribution);
  const taxableBenefits = floorAtZero(input.taxableBenefits ?? 0);
  const giftAid = floorAtZero(input.giftAid ?? 0);

  const chosen: UkIncomeScenario = {
    taxYear: year,
    region: input.region,
    salary: grossIncome,
    taxableBenefits,
    giftAidNet: giftAid,
  };
  const checked = scenarioWithPublishedRates(chosen);
  const noRates = checked.status === "refused" ? checked.refusal : null;
  // With a refusal the figures are worked on the other UK bands; none of them is shown.
  const scenario: UkIncomeScenario = noRates ? { ...chosen, region: "ENGLAND_NI_WALES" } : chosen;
  const change = whatIfSacrificeChange(scenario, sacrifice);
  const nextBefore = whatIfGrossChange(scenario, TAX_TRAP_NEXT_POUNDS);
  const nextAfter = whatIfGrossChange(
    { ...scenario, pension: { method: "salary-sacrifice", amount: sacrifice } },
    TAX_TRAP_NEXT_POUNDS,
  );

  const taxOverPay = Math.min(change.before.takeHome, change.after.takeHome) < 0;
  const refusal = noRates ?? (taxOverPay ? { notice: TAX_OVER_PAY_NOTICE } : null);

  const headline = taxTrapHeadline(
    sacrifice,
    change.deltaTakeHome,
    change.components.incomeTax + change.components.nationalInsurance,
  );
  return {
    year,
    banner: {
      show: isFallback || kind === "provisional",
      isFallback,
      kind,
      calendarYear: kind === "provisional" ? year : context.calendarYear,
    },
    refusal,
    inputs: { grossIncome, contribution, region: input.region, taxableBenefits, giftAid },
    maxContribution,
    sacrifice,
    change,
    nextBefore,
    nextAfter,
    takeHome: headline.takeHome,
    taxAndNi: headline.taxAndNi,
    hasContribution: sacrifice > 0,
    contributionSharePercent:
      grossIncome > 0 ? Math.round((sacrifice * 1000) / grossIncome) / 10 : 0,
    reach: taxTrapReach(
      scenario,
      change.before.adjustedNetIncome,
      rules.ewni.personalAllowanceTaperStart,
      maxContribution,
    ),
    giftAidGrossUp: rules.giftAidGrossUp,
    pensionAnnualAllowance: rules.pensionAnnualAllowance,
    taperStart: rules.ewni.personalAllowanceTaperStart,
    taperEnd: rules.taperEnd,
    childcareOver: change.after.adjustedNetIncome > TAX_TRAP_CHILDCARE_LIMIT,
    unverified: change.before.isUnverifiedEstimate || change.after.isUnverifiedEstimate,
    announcement:
      sacrifice > 0
        ? {
            contribution: sacrifice,
            takeHomeChange: -change.deltaTakeHome,
            reachesPension: change.deltaPensionGross,
          }
        : null,
  };
}
