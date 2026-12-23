import { accountCategory, categorizeAccountType, isLiabilityCategory } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { AccountShareInput } from "./joint-share.js";
import { amortiseOneMonth, calculateMonthlyMortgagePayment } from "./mortgage.js";
import { NET_WORTH_BASIS_WITH_PENSION } from "./net-worth-basis.js";
import { budgetRowMonthly, SAVINGS_CATEGORY } from "./picture/selectors/budget-totals.js";
import {
  calculateRealRate,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
} from "./real-rate.js";
import { retirementYearIncomeTax, taxFreeLumpSum, ufplsTaxFreePart } from "./retirement-tax.js";
import type { RetirementWithdrawalMethod } from "./retirement-tax.js";
import { selectNetWorthSeries } from "./snapshots.js";
import type { SnapshotRow } from "./snapshots.js";
import type { UkTaxRegion, UkTaxYear } from "./types.js";
import { isLifetimeIsa, UK_LIFETIME_ISA_RULES } from "./uk-lifetime-isa.js";
import { UK_PENSION_ACCESS_RULES } from "./uk-pension-access.js";
import {
  getUkPensionAllowances,
  getUkStatePensionRules,
  getUkTaxYearRules,
  resolveUkTaxYear,
  roundPence,
  scottishRatesRefusal,
} from "./uk-tax-year.js";
import type { UkRefusal } from "./uk-tax-year.js";
import { calculateWorkplacePensionContributions } from "./workplace-pension.js";
import type { WorkplacePensionContributions, WorkplacePensionInput } from "./workplace-pension.js";

export { calculateRealRate, DEFAULT_RETIREMENT_GROWTH_CASES, DEFAULT_RETIREMENT_INFLATION_RATE };

/**
 * Retirement plan model in today's prices (E33 Slices S0-S1).
 *
 * All figures are expressed in real terms (today's money) using the Fisher relation:
 *   realRate = (1 + nominalRate) / (1 + inflationRate) - 1
 *
 * Compliance (R1-R8):
 * - The target is always set by the person (typed or built from their own budget lines), never
 *   proposed from age, income or housing status.
 * - Output is purely descriptive (estimated yearly income, target yearly income, and their signed
 *   difference `estimated - target`), with no advice, grading or judgement language.
 */

export const DEFAULT_REAL_RENT_GROWTH_RATE = 0;

export type RetirementGrowthCase = "lower" | "middle" | "higher";

export interface RetirementGrowthBand<T = number> {
  lower: T;
  middle: T;
  higher: T;
}

export interface RetirementAssumptionsInput {
  /**
   * Nominal annual growth rates for pensions and investments as decimals (0.02 = 2%).
   * Defaults to lower: 0.02, middle: 0.05, higher: 0.08.
   */
  growthRates?: Partial<RetirementGrowthBand<number>>;
  /**
   * Nominal annual interest rate for cash savings as a decimal (0.04 = 4%).
   * When omitted, each savings pot uses its own saved interest rate (or 0% nominal when unset).
   */
  cashSavingsNominalRate?: number;
  /**
   * Annual inflation rate as a decimal (0.02 = 2%). Defaults to 0.02.
   */
  inflationRate?: number;
  /**
   * Real annual rent growth rate as a decimal (0 = rent grows in line with inflation).
   * Defaults to 0.
   */
  realRentGrowthRate?: number;
}

export interface ResolvedRetirementAssumptions {
  growthRates: RetirementGrowthBand<number>;
  realGrowthRates: RetirementGrowthBand<number>;
  cashSavingsNominalRate: number | null;
  inflationRate: number;
  realRentGrowthRate: number;
}

export function resolveRetirementAssumptions(
  input: RetirementAssumptionsInput = {},
): ResolvedRetirementAssumptions {
  const inflationRate = input.inflationRate ?? DEFAULT_RETIREMENT_INFLATION_RATE;
  const lower = input.growthRates?.lower ?? DEFAULT_RETIREMENT_GROWTH_CASES.lower;
  const middle = input.growthRates?.middle ?? DEFAULT_RETIREMENT_GROWTH_CASES.middle;
  const higher = input.growthRates?.higher ?? DEFAULT_RETIREMENT_GROWTH_CASES.higher;
  const realRentGrowthRate = input.realRentGrowthRate ?? DEFAULT_REAL_RENT_GROWTH_RATE;
  const cashSavingsNominalRate =
    input.cashSavingsNominalRate !== undefined && Number.isFinite(input.cashSavingsNominalRate)
      ? input.cashSavingsNominalRate
      : null;

  return {
    growthRates: { lower, middle, higher },
    realGrowthRates: {
      lower: calculateRealRate(lower, inflationRate),
      middle: calculateRealRate(middle, inflationRate),
      higher: calculateRealRate(higher, inflationRate),
    },
    cashSavingsNominalRate,
    inflationRate,
    realRentGrowthRate,
  };
}

export interface RealPotProjectionInput {
  initialBalance: number;
  monthlyContribution?: number;
  /** Replaces the monthly contribution from the start of a whole year (0 is today). */
  laterContribution?: { fromYear: number; monthlyContribution: number } | null;
  nominalRate: number;
  inflationRate?: number;
  years: number;
}

export interface RealPotProjectionResult {
  initialBalance: number;
  monthlyContribution: number;
  years: number;
  nominalAnnualRate: number;
  inflationAnnualRate: number;
  realAnnualRate: number;
  totalContributions: number;
  endBalance: number;
  endBalanceRounded: number;
  realGrowth: number;
  /** Balance at the end of each whole year (index 0 is the end of year 1), in today's prices. */
  yearEndBalances: Array<number>;
  /** Contributions paid in by the end of each whole year (same indexing). */
  yearEndContributions: Array<number>;
}

/**
 * Projects a single pot in today's prices over `years` with monthly contributions.
 * Uses the compound monthly rate equivalent to `realAnnualRate`, so zero-contribution projections
 * over whole years equal `initialBalance * (1 + realAnnualRate) ** years` (vector RV3).
 */
export function projectRealPotBalance(input: RealPotProjectionInput): RealPotProjectionResult {
  const initialBalance = Math.max(
    0,
    Number.isFinite(input.initialBalance) ? input.initialBalance : 0,
  );
  const monthlyContribution = Math.max(
    0,
    Number.isFinite(input.monthlyContribution) ? (input.monthlyContribution ?? 0) : 0,
  );
  const years = Math.max(0, Number.isFinite(input.years) ? input.years : 0);
  const inflationAnnualRate = input.inflationRate ?? DEFAULT_RETIREMENT_INFLATION_RATE;
  const nominalAnnualRate = input.nominalRate;
  const realAnnualRate = calculateRealRate(nominalAnnualRate, inflationAnnualRate);

  const totalMonths = Math.round(years * 12);
  if (1 + realAnnualRate < 0) {
    throw new RangeError("Nominal rate cannot be less than -100%.");
  }
  const monthlyRealRate = 1 + realAnnualRate === 0 ? -1 : (1 + realAnnualRate) ** (1 / 12) - 1;

  let balance = initialBalance;
  let contributed = 0;
  const yearEndBalances: Array<number> = [];
  const yearEndContributions: Array<number> = [];

  const later = input.laterContribution ?? null;
  if (monthlyContribution === 0 && later === null && Number.isInteger(years)) {
    for (let y = 1; y <= years; y++) {
      yearEndBalances.push(roundPence(initialBalance * (1 + realAnnualRate) ** y));
      yearEndContributions.push(0);
    }
    balance = initialBalance * (1 + realAnnualRate) ** years;
  } else {
    for (let m = 0; m < totalMonths; m++) {
      const paidIn =
        later !== null && m >= later.fromYear * 12
          ? later.monthlyContribution
          : monthlyContribution;
      balance = balance * (1 + monthlyRealRate) + paidIn;
      contributed += paidIn;
      if ((m + 1) % 12 === 0) {
        yearEndBalances.push(roundPence(balance));
        yearEndContributions.push(roundPence(contributed));
      }
    }
  }

  const totalContributions = roundPence(contributed);
  const endBalance = roundPence(balance);
  const endBalanceRounded = Math.round(balance);
  const realGrowth = roundPence(balance - initialBalance - contributed);

  return {
    initialBalance: roundPence(initialBalance),
    monthlyContribution: roundPence(monthlyContribution),
    years,
    nominalAnnualRate,
    inflationAnnualRate,
    realAnnualRate,
    totalContributions,
    endBalance,
    endBalanceRounded,
    realGrowth,
    yearEndBalances,
    yearEndContributions,
  };
}

// ---------------------------------------------------------------------------
// Target (typed or built from non-housing budget lines)
// ---------------------------------------------------------------------------

export type BudgetLineRetirementStatus =
  | "continues"
  | "stops"
  | { kind: "changes"; monthlyAmount: number };

export interface RetirementBudgetTargetLine {
  id?: string;
  name?: string;
  category?: string;
  /** Monthly amount in pounds (used directly when set; otherwise `amount` and `frequency` are read). */
  monthlyAmount?: number;
  amount?: number;
  frequency?: BudgetEntryItem["frequency"];
  isIncome?: boolean;
  isHousing?: boolean;
  /** E34 C1 (audit JO-4): a joint line counts at `sharePercent` (50 when unset), as on Budget. */
  ownership?: BudgetEntryItem["ownership"];
  sharePercent?: BudgetEntryItem["sharePercent"];
  status: BudgetLineRetirementStatus;
}

export type RetirementTargetInput =
  | { kind: "typed"; yearlyAmount: number }
  | { kind: "budget"; lines: ReadonlyArray<RetirementBudgetTargetLine> };

export interface RetirementTargetResult {
  source: "typed" | "budget";
  monthlyAmount: number;
  yearlyAmount: number;
  includedLineCount: number;
  excludedHousingLineCount: number;
}

const HOUSING_CATEGORIES = new Set(["housing", "rent", "mortgage"]);

export function isHousingBudgetLine(
  line: Pick<RetirementBudgetTargetLine, "category" | "isHousing">,
): boolean {
  if (line.isHousing === true) {
    return true;
  }
  if (!line.category) {
    return false;
  }
  return HOUSING_CATEGORIES.has(line.category.trim().toLowerCase());
}

function resolveLineMonthlyAmount(line: RetirementBudgetTargetLine): number {
  if (typeof line.monthlyAmount === "number" && Number.isFinite(line.monthlyAmount)) {
    return Math.max(0, line.monthlyAmount);
  }
  return Math.max(
    0,
    budgetRowMonthly({
      amount: line.amount ?? 0,
      frequency: line.frequency ?? "monthly",
      ownership: line.ownership,
      sharePercent: line.sharePercent,
    }),
  );
}

/**
 * Builds the yearly retirement spending target from saved budget lines (vector RV8).
 * Income rows, savings transfers, and housing rows are excluded because housing in retirement is
 * modelled on its own.
 */
export function calculateTargetFromBudgetLines(
  lines: ReadonlyArray<RetirementBudgetTargetLine>,
): RetirementTargetResult {
  let monthlyTotal = 0;
  let includedLineCount = 0;
  let excludedHousingLineCount = 0;

  for (const line of lines) {
    if (line.isIncome) {
      continue;
    }
    if (isHousingBudgetLine(line)) {
      excludedHousingLineCount++;
      continue;
    }
    if (line.category?.trim().toLowerCase() === SAVINGS_CATEGORY) {
      continue;
    }

    if (line.status === "stops") {
      includedLineCount++;
      continue;
    }
    if (line.status === "continues") {
      monthlyTotal += resolveLineMonthlyAmount(line);
      includedLineCount++;
      continue;
    }
    if (typeof line.status === "object" && line.status?.kind === "changes") {
      const changed = Number(line.status.monthlyAmount);
      if (Number.isFinite(changed) && changed > 0) {
        monthlyTotal += changed;
      }
      includedLineCount++;
    }
  }

  const monthlyAmount = roundPence(monthlyTotal);
  const yearlyAmount = roundPence(monthlyTotal * 12);

  return {
    source: "budget",
    monthlyAmount,
    yearlyAmount,
    includedLineCount,
    excludedHousingLineCount,
  };
}

/**
 * Resolves the user's retirement target from either a direct yearly figure or budget lines.
 * Returns `null` when no target is provided (never invents a target from age or income, per R4).
 */
export function resolveRetirementTarget(
  target: RetirementTargetInput | number | null | undefined,
): RetirementTargetResult | null {
  if (target === null || target === undefined) {
    return null;
  }
  if (typeof target === "number") {
    if (!Number.isFinite(target) || target < 0) {
      return null;
    }
    const yearlyAmount = roundPence(target);
    return {
      source: "typed",
      monthlyAmount: roundPence(yearlyAmount / 12),
      yearlyAmount,
      includedLineCount: 0,
      excludedHousingLineCount: 0,
    };
  }
  if (target.kind === "typed") {
    if (!Number.isFinite(target.yearlyAmount) || target.yearlyAmount < 0) {
      return null;
    }
    const yearlyAmount = roundPence(target.yearlyAmount);
    return {
      source: "typed",
      monthlyAmount: roundPence(yearlyAmount / 12),
      yearlyAmount,
      includedLineCount: 0,
      excludedHousingLineCount: 0,
    };
  }
  return calculateTargetFromBudgetLines(target.lines);
}

// ---------------------------------------------------------------------------
// Housing in retirement (vectors RV4, RV5, RV6)
// ---------------------------------------------------------------------------

export type RetirementHousingKind =
  | "mortgage-ends-before-retirement"
  | "mortgage-continues"
  | "rent-for-life"
  | "own-outright"
  | "custom";

export interface RetirementMortgageDetailsInput {
  balanceGbp?: number | null;
  interestRateApr?: number | null;
  remainingTermMonths?: number | null;
  monthlyPaymentGbp?: number | null;
}

export type RetirementHousingOverride =
  | { kind: "own-outright" }
  | { kind: "rent-for-life"; monthlyRentGbp: number; realRentGrowthRate?: number }
  | { kind: "custom"; monthlyAmountGbp: number }
  | { kind: "mortgage-ends-before-retirement" }
  | {
      kind: "mortgage-continues";
      monthlyPaymentGbp: number;
      remainingYearsInRetirement: number;
    };

export interface RetirementHousingInput {
  currentAge: number;
  retirementAge: number;
  planToAge: number;
  /** Saved housing status from the user's profile. */
  housingStatus?: "renting" | "mortgage" | "own_outright" | "living_with_family" | null;
  /** Saved monthly rent or housing payment from the user's profile. */
  monthlyHousingCostGbp?: number | null;
  /** Saved mortgage account details when `housingStatus === "mortgage"`. */
  mortgage?: RetirementMortgageDetailsInput | null;
  /** Real annual rent growth rate (defaults to 0, meaning rent grows at inflation). */
  realRentGrowthRate?: number;
  /**
   * Annual inflation rate as a decimal (defaults to `DEFAULT_RETIREMENT_INFLATION_RATE`). A
   * mortgage payment is a fixed number of pounds, so it falls in today's prices at this rate.
   */
  inflationRate?: number;
  /** Optional explicit user override of the housing case in retirement. */
  override?: RetirementHousingOverride | null;
}

export interface RetirementHousingYearPoint {
  age: number;
  yearOfRetirement: number;
  annualCostGbp: number;
}

export interface RetirementHousingResult {
  kind: RetirementHousingKind;
  overridden: boolean;
  /** Monthly housing cost at the start of retirement in today's prices. */
  monthlyCostAtRetirementGbp: number;
  /** Annual housing cost in the first year of retirement in today's prices. */
  annualCostAtRetirementGbp: number;
  /** Average annual housing cost across the retirement span (`retirementAge` to `planToAge`). */
  averageAnnualCostGbp: number;
  /** Total housing cost across the retirement span in today's prices. */
  totalRetirementHousingCostGbp: number;
  /** Age at which mortgage payments end (for mortgage cases), or `null` when not applicable. */
  mortgageEndAge: number | null;
  /** Years of mortgage payments falling inside retirement (`0` when it ends before retirement). */
  mortgageYearsInRetirement: number;
  /** Year-by-year housing cost schedule from `retirementAge` to `planToAge - 1`. */
  yearlySchedule: Array<RetirementHousingYearPoint>;
}

function resolveMortgageTermAndPayment(mortgage: RetirementMortgageDetailsInput): {
  monthlyPayment: number;
  remainingMonths: number;
} | null {
  const balance = Number(mortgage.balanceGbp ?? 0);
  const rateApr = Number(mortgage.interestRateApr ?? 0);
  const termMonths = Number(mortgage.remainingTermMonths ?? 0);
  const explicitPayment = Number(mortgage.monthlyPaymentGbp ?? 0);

  if (Number.isFinite(termMonths) && termMonths > 0) {
    const months = Math.round(termMonths);
    if (Number.isFinite(explicitPayment) && explicitPayment > 0) {
      return { monthlyPayment: roundPence(explicitPayment), remainingMonths: months };
    }
    if (Number.isFinite(balance) && balance > 0 && Number.isFinite(rateApr) && rateApr >= 0) {
      const payment = calculateMonthlyMortgagePayment(balance, rateApr, months);
      if (payment > 0) {
        return { monthlyPayment: payment, remainingMonths: months };
      }
    }
  }

  // If balance, rate, and monthly payment are given without termMonths, step amortiseOneMonth
  if (
    Number.isFinite(balance) &&
    balance > 0 &&
    Number.isFinite(explicitPayment) &&
    explicitPayment > 0 &&
    Number.isFinite(rateApr) &&
    rateApr >= 0
  ) {
    const monthlyRate = rateApr / 100 / 12;
    if (explicitPayment <= balance * monthlyRate) {
      return null;
    }
    let bal = balance;
    let months = 0;
    const maxMonths = 1200;
    while (bal > 0.01 && months < maxMonths) {
      months++;
      bal = amortiseOneMonth(bal, monthlyRate, explicitPayment).balanceGbp;
    }
    return { monthlyPayment: roundPence(explicitPayment), remainingMonths: months };
  }

  return null;
}

/**
 * Resolves housing costs in retirement from saved housing details or an explicit user override
 * (vectors RV4, RV5, RV6).
 */
export function resolveRetirementHousing(input: RetirementHousingInput): RetirementHousingResult {
  const currentAge = input.currentAge;
  const retirementAge = input.retirementAge;
  const planToAge = Math.max(retirementAge + 1, input.planToAge);
  const retirementYears = Math.max(1, Math.round(planToAge - retirementAge));
  const yearsUntilRetirement = Math.max(0, retirementAge - currentAge);
  const monthsUntilRetirement = Math.round(yearsUntilRetirement * 12);
  const defaultRealRentGrowth = input.realRentGrowthRate ?? DEFAULT_REAL_RENT_GROWTH_RATE;
  const inflationRate =
    typeof input.inflationRate === "number" &&
    Number.isFinite(input.inflationRate) &&
    input.inflationRate > -1
      ? input.inflationRate
      : DEFAULT_RETIREMENT_INFLATION_RATE;

  const buildZeroResult = (
    kind: "own-outright" | "mortgage-ends-before-retirement" | "custom",
    overridden: boolean,
    mortgageEndAge: number | null = null,
  ): RetirementHousingResult => ({
    kind,
    overridden,
    monthlyCostAtRetirementGbp: 0,
    annualCostAtRetirementGbp: 0,
    averageAnnualCostGbp: 0,
    totalRetirementHousingCostGbp: 0,
    mortgageEndAge,
    mortgageYearsInRetirement: 0,
    yearlySchedule: Array.from({ length: retirementYears }, (_, i) => ({
      age: retirementAge + i,
      yearOfRetirement: i + 1,
      annualCostGbp: 0,
    })),
  });

  const buildRentResult = (
    monthlyRent: number,
    realRentGrowthRate: number,
    overridden: boolean,
  ): RetirementHousingResult => {
    const baseMonthly = Math.max(0, monthlyRent);
    const yearlySchedule: Array<RetirementHousingYearPoint> = [];
    let totalCost = 0;

    for (let i = 0; i < retirementYears; i++) {
      const yearsFromNow = yearsUntilRetirement + i;
      const factor = (1 + realRentGrowthRate) ** yearsFromNow;
      const annualCost = roundPence(baseMonthly * 12 * factor);
      yearlySchedule.push({
        age: retirementAge + i,
        yearOfRetirement: i + 1,
        annualCostGbp: annualCost,
      });
      totalCost += annualCost;
    }

    const firstYearAnnual = yearlySchedule[0]?.annualCostGbp ?? roundPence(baseMonthly * 12);
    return {
      kind: "rent-for-life",
      overridden,
      monthlyCostAtRetirementGbp: roundPence(firstYearAnnual / 12),
      annualCostAtRetirementGbp: firstYearAnnual,
      averageAnnualCostGbp: roundPence(totalCost / retirementYears),
      totalRetirementHousingCostGbp: roundPence(totalCost),
      mortgageEndAge: null,
      mortgageYearsInRetirement: 0,
      yearlySchedule,
    };
  };

  const buildConstantCustomResult = (
    monthlyAmount: number,
    overridden: boolean,
  ): RetirementHousingResult => {
    const monthly = roundPence(Math.max(0, monthlyAmount));
    const annual = roundPence(monthly * 12);
    const yearlySchedule: Array<RetirementHousingYearPoint> = Array.from(
      { length: retirementYears },
      (_, i) => ({
        age: retirementAge + i,
        yearOfRetirement: i + 1,
        annualCostGbp: annual,
      }),
    );
    return {
      kind: "custom",
      overridden,
      monthlyCostAtRetirementGbp: monthly,
      annualCostAtRetirementGbp: annual,
      averageAnnualCostGbp: annual,
      totalRetirementHousingCostGbp: roundPence(annual * retirementYears),
      mortgageEndAge: null,
      mortgageYearsInRetirement: 0,
      yearlySchedule,
    };
  };

  const buildMortgageContinuesResult = (
    monthlyPayment: number,
    monthsInRetirement: number,
    mortgageEndAge: number,
    overridden: boolean,
  ): RetirementHousingResult => {
    // The payment is a fixed number of pounds, so in today's prices it falls with inflation:
    // retirement year i (0-based) costs payment × activeMonths ÷ (1 + inflation)^(yearsAway + i).
    const nominalMonthly = roundPence(Math.max(0, monthlyPayment));
    const deflator = (yearsAway: number) => (1 + inflationRate) ** yearsAway;
    const monthly = roundPence(nominalMonthly / deflator(yearsUntilRetirement));
    const yearlySchedule: Array<RetirementHousingYearPoint> = [];
    let totalCost = 0;

    for (let i = 0; i < retirementYears; i++) {
      const activeMonths = Math.max(0, Math.min(12, monthsInRetirement - i * 12));
      const annualCost = roundPence(
        (nominalMonthly * activeMonths) / deflator(yearsUntilRetirement + i),
      );
      yearlySchedule.push({
        age: retirementAge + i,
        yearOfRetirement: i + 1,
        annualCostGbp: annualCost,
      });
      totalCost += annualCost;
    }

    const firstYearAnnual = yearlySchedule[0]?.annualCostGbp ?? 0;
    return {
      kind: "mortgage-continues",
      overridden,
      monthlyCostAtRetirementGbp: monthsInRetirement > 0 ? monthly : 0,
      annualCostAtRetirementGbp: firstYearAnnual,
      averageAnnualCostGbp: roundPence(totalCost / retirementYears),
      totalRetirementHousingCostGbp: roundPence(totalCost),
      mortgageEndAge: Math.round(mortgageEndAge * 100) / 100,
      mortgageYearsInRetirement: Math.round((monthsInRetirement / 12) * 100) / 100,
      yearlySchedule,
    };
  };

  // 1. Explicit user override
  if (input.override) {
    const ov = input.override;
    if (ov.kind === "own-outright") {
      return buildZeroResult("own-outright", true);
    }
    if (ov.kind === "mortgage-ends-before-retirement") {
      return buildZeroResult("mortgage-ends-before-retirement", true, retirementAge);
    }
    if (ov.kind === "rent-for-life") {
      return buildRentResult(
        ov.monthlyRentGbp,
        ov.realRentGrowthRate ?? defaultRealRentGrowth,
        true,
      );
    }
    if (ov.kind === "custom") {
      return buildConstantCustomResult(ov.monthlyAmountGbp, true);
    }
    if (ov.kind === "mortgage-continues") {
      const monthsInRetirement = Math.max(0, Math.round(ov.remainingYearsInRetirement * 12));
      if (monthsInRetirement === 0) {
        return buildZeroResult("mortgage-ends-before-retirement", true, retirementAge);
      }
      return buildMortgageContinuesResult(
        ov.monthlyPaymentGbp,
        monthsInRetirement,
        retirementAge + monthsInRetirement / 12,
        true,
      );
    }
  }

  // 2. Derived from saved housing details
  const status = input.housingStatus ?? null;
  const savedMonthly = Math.max(0, Number(input.monthlyHousingCostGbp ?? 0) || 0);

  if (status === "own_outright") {
    return buildZeroResult("own-outright", false);
  }

  if (status === "renting") {
    return buildRentResult(savedMonthly, defaultRealRentGrowth, false);
  }

  if (status === "mortgage") {
    const resolvedMortgage = input.mortgage ? resolveMortgageTermAndPayment(input.mortgage) : null;
    if (resolvedMortgage) {
      const { monthlyPayment, remainingMonths } = resolvedMortgage;
      const mortgageEndAge = currentAge + remainingMonths / 12;
      if (remainingMonths <= monthsUntilRetirement) {
        return buildZeroResult("mortgage-ends-before-retirement", false, mortgageEndAge);
      }
      const monthsInRetirement = remainingMonths - monthsUntilRetirement;
      return buildMortgageContinuesResult(
        monthlyPayment,
        monthsInRetirement,
        mortgageEndAge,
        false,
      );
    }
    // If mortgage status is set without term details, fall back to saved monthly payment
    if (savedMonthly > 0) {
      return buildConstantCustomResult(savedMonthly, false);
    }
    return buildZeroResult("own-outright", false);
  }

  if (status === "living_with_family") {
    return buildConstantCustomResult(savedMonthly, false);
  }

  if (savedMonthly > 0) {
    return buildConstantCustomResult(savedMonthly, false);
  }

  return buildZeroResult("own-outright", false);
}

// ---------------------------------------------------------------------------
// State Pension (vectors RV1, RV2, RV7)
// ---------------------------------------------------------------------------

export interface RetirementStatePensionInput {
  /**
   * The State Pension age the user typed (decision RD10). There is no default: without it the
   * State Pension is left out of the plan.
   */
  statePensionAge?: number | null;
  /** User-entered annual State Pension forecast in pounds (from gov.uk). Takes precedence when set. */
  annualForecastGbp?: number | null;
  /** National Insurance qualifying years (0 to 35+). Used when `annualForecastGbp` is not set. */
  qualifyingYears?: number | null;
  /** Tax year for looking up the full new State Pension rate (defaults to current/latest supported). */
  taxYear?: string;
}

export interface RetirementStatePensionResult {
  source: "forecast" | "qualifying-years" | "none";
  taxYear: string;
  /** The age the user typed, or `null` when none was given. */
  statePensionAge: number | null;
  weeklyAmountGbp: number;
  annualAmountGbp: number;
  qualifyingYearsUsed: number | null;
}

/**
 * Resolves the annual and weekly State Pension in today's prices from either a user-typed
 * forecast or a count of qualifying years (`fullNewWeekly * 52 * min(max(years, 0), 35) / 35`
 * for 10+ qualifying years, £0 below 10 qualifying years).
 */
export function calculateRetirementStatePension(
  input: RetirementStatePensionInput = {},
): RetirementStatePensionResult {
  const taxYear = input.taxYear ?? resolveUkTaxYear();
  const rules = getUkStatePensionRules(taxYear);
  const statePensionAge =
    typeof input.statePensionAge === "number" &&
    Number.isFinite(input.statePensionAge) &&
    input.statePensionAge > 0
      ? input.statePensionAge
      : null;

  if (
    typeof input.annualForecastGbp === "number" &&
    Number.isFinite(input.annualForecastGbp) &&
    input.annualForecastGbp >= 0
  ) {
    const annualAmountGbp = roundPence(input.annualForecastGbp);
    return {
      source: "forecast",
      taxYear,
      statePensionAge,
      weeklyAmountGbp: roundPence(annualAmountGbp / 52),
      annualAmountGbp,
      qualifyingYearsUsed: null,
    };
  }

  if (typeof input.qualifyingYears === "number" && Number.isFinite(input.qualifyingYears)) {
    const clampedYears = Math.min(
      rules.qualifyingYearsForFull,
      Math.max(0, Math.floor(input.qualifyingYears)),
    );
    if (clampedYears < rules.minQualifyingYears) {
      return {
        source: "qualifying-years",
        taxYear,
        statePensionAge,
        weeklyAmountGbp: 0,
        annualAmountGbp: 0,
        qualifyingYearsUsed: clampedYears,
      };
    }
    const proportion = clampedYears / rules.qualifyingYearsForFull;
    const weeklyAmountGbp = roundPence(rules.fullNewWeekly * proportion);
    const annualAmountGbp = roundPence(rules.fullNewWeekly * 52 * proportion);
    return {
      source: "qualifying-years",
      taxYear,
      statePensionAge,
      weeklyAmountGbp,
      annualAmountGbp,
      qualifyingYearsUsed: clampedYears,
    };
  }

  return {
    source: "none",
    taxYear,
    statePensionAge,
    weeklyAmountGbp: 0,
    annualAmountGbp: 0,
    qualifyingYearsUsed: null,
  };
}

/**
 * Returns the State Pension income in a single year at `age` (vector RV7):
 * £0 before `statePensionAge`, and the full annual amount from `statePensionAge` onwards.
 */
export function statePensionAnnualAtAge(
  age: number,
  statePension: Pick<RetirementStatePensionResult, "statePensionAge" | "annualAmountGbp">,
): number {
  if (statePension.statePensionAge === null) {
    return 0;
  }
  return age >= statePension.statePensionAge ? statePension.annualAmountGbp : 0;
}

/**
 * True when the State Pension can go into a plan: the user typed both an age and an amount
 * source (a forecast or qualifying years). Until then the estimate leaves it out.
 */
export function isStatePensionIncluded(
  statePension: Pick<RetirementStatePensionResult, "statePensionAge" | "source">,
): boolean {
  return statePension.statePensionAge !== null && statePension.source !== "none";
}

// ---------------------------------------------------------------------------
// What counts towards retirement & pot accumulation / drawdown
// ---------------------------------------------------------------------------

export interface RetirementPotAccountInput {
  id?: string;
  name?: string;
  type?: string | null;
  /** Read for one thing only: whether the account is a Lifetime ISA. */
  accountSubtype?: string | null;
  /** Savings and investment accounts: marked "This is a child's money". */
  childMoney?: boolean | null;
  balanceGbp: number;
  monthlyContributionGbp?: number | null;
  /** Saved annual interest rate in percent (for example 4.5 for 4.5% AER on cash savings). */
  interestRatePct?: number | null;
  /**
   * Explicit user choice for whether this account counts towards retirement.
   * When omitted, defaults by category: pensions, investments/ISAs, and savings count;
   * current accounts, property, and debts do not.
   */
  countsTowardsRetirement?: boolean | null;
  /** The day it was closed: in the monthly series only up to that month. */
  closedOn?: string | null;
  /** Joint ownership fields (E34), passed through to the monthly series so it can apply the share. */
  ownership?: AccountShareInput["ownership"];
  sharePercent?: AccountShareInput["sharePercent"];
}

/**
 * Default eligibility by account type/category (E33 Section 4):
 * pensions, investments (including ISAs) and savings count; current accounts, property and
 * debt/mortgage/student-loan accounts do not.
 */
export function defaultCountsTowardsRetirement(rawType?: string | null): boolean {
  const category: AccountCategory = categorizeAccountType(rawType);
  return category === "pensions" || category === "investments" || category === "savings";
}

export function doesAccountCountTowardsRetirement(
  account: Pick<RetirementPotAccountInput, "type" | "countsTowardsRetirement" | "childMoney">,
): boolean {
  const category = accountCategory(account);
  // A child's money is not the person's own, so no choice counts it.
  if (category === "childSavings") {
    return false;
  }
  // Property never counts (decision RD8): selling or downsizing a home is a what-if only.
  if (category === "property") {
    return false;
  }
  if (typeof account.countsTowardsRetirement === "boolean") {
    if (isLiabilityCategory(category) || category === "studentLoans") {
      return false;
    }
    return account.countsTowardsRetirement;
  }
  return defaultCountsTowardsRetirement(account.type);
}

/** "£20,000 a year from 75": spending after tax, in today's money, from an age on. */
export interface RetirementSpendingStep {
  fromAge: number;
  yearlyAmount: number;
}

/**
 * A final salary, career average or other defined benefit pension: a set amount a year under the
 * scheme's rules, never a pot. Rules and sources: `docs/tax-sources/final-salary-pensions.md`.
 */
export interface RetirementFinalSalaryPension {
  /** The age the scheme pays `yearlyAmount` from. */
  fromAge: number;
  /** Before tax, in today's money, as typed: no reduction, uplift or further build-up is added. */
  yearlyAmount: number;
  /** True: goes up with prices once paid. False: the same pounds each year, so worth less. */
  risesWithPrices: boolean;
  /** The saved salary percentages pay for this pension, so they build no pot. */
  paidFromSalary: boolean;
}

/** Pay before tax from an age before retirement, in today's money. */
export interface RetirementLowerPay {
  fromAge: number;
  annualSalary: number;
}

export interface RetirementPlanInput {
  currentAge: number;
  retirementAge: number;
  planToAge: number;
  /**
   * The minimum age pension money is counted from (`pensionAccessAgeForBirthYear`). The builder
   * every page and tool uses always passes it; left out, the later (57) age applies.
   */
  pensionAccessAge?: number;
  accounts: ReadonlyArray<RetirementPotAccountInput>;
  /**
   * Add the 25% government bonus to what is paid into a Lifetime ISA (`retirementLifetimeIsa`, a
   * dark area). The other Lifetime ISA rules always apply.
   */
  countLifetimeIsaBonus?: boolean;
  /** Extra monthly pension contribution (for example workplace salary-based contribution not on an account row). */
  additionalMonthlyPensionContributionGbp?: number;
  /** Extra monthly savings/investment contribution not already attached to an account row. */
  additionalMonthlySavingsContributionGbp?: number;
  /**
   * Workplace pension paid from salary (your and your employer's percentages), on top of any
   * monthly amounts saved on pension accounts. Null or absent when no salary is saved.
   */
  workplacePension?: WorkplacePensionInput | null;
  /**
   * What-if only: lower pay from an age before retirement. The workplace contributions are worked
   * out on that pay from then, at the same rates. Left out: the saved salary until retirement.
   */
  lowerPay?: RetirementLowerPay | null;
  target?: RetirementTargetInput | number | null;
  /**
   * Spending that changes with age: from each age the yearly amount (after tax, in today's money)
   * takes the place of the whole target. Pots are then drawn in proportion to that spending, not
   * evenly. Used only with a target above 0; left out, nothing changes.
   */
  spendingSteps?: ReadonlyArray<RetirementSpendingStep> | null;
  /** Pensions that pay a set amount a year. Those paid from `planToAge` or later are not counted. */
  finalSalaryPensions?: ReadonlyArray<RetirementFinalSalaryPension> | null;
  housing?: Omit<
    RetirementHousingInput,
    "currentAge" | "retirementAge" | "planToAge" | "inflationRate"
  >;
  /**
   * The user's State Pension details. Left out of the plan unless both an age and an amount
   * source (forecast or qualifying years) are given.
   */
  statePension?: RetirementStatePensionInput | null;
  assumptions?: RetirementAssumptionsInput;
  /** Income tax in retirement (E33 S6). Left out: UFPLS, the current tax year, an assumed region. */
  tax?: RetirementTaxInput | null;
}

/** How income tax in retirement is worked out (decisions D2, D3 and D5 of E33 S6). */
export interface RetirementTaxInput {
  /** Defaults to "ufpls", the method the saved figures use. "lumpSum" is a what-if only. */
  withdrawalMethod?: RetirementWithdrawalMethod;
  /**
   * The tax year whose allowances and bands apply to every retirement year, in today's money.
   * Defaults to the current tax year (`resolveUkTaxYear`).
   */
  taxYear?: string;
  /** The user's saved tax region. Null or left out: England, Wales and NI, and `regionAssumed`. */
  region?: UkTaxRegion | null;
}

export interface RetirementTaxResult {
  withdrawalMethod: RetirementWithdrawalMethod;
  taxYear: UkTaxYear;
  region: UkTaxRegion;
  /** True when no tax region is saved, so England, Wales and NI bands are used. */
  regionAssumed: boolean;
  /** The lump sum allowance of `taxYear` (`getUkPensionAllowances`). */
  lumpSumAllowanceGbp: number;
  /**
   * With "lumpSum": the tax-free lump sum at `pensionAccess.startAge` for each growth case, outside
   * yearly income (25% of the pension pot, at most the allowance). Null with "ufpls".
   */
  taxFreeLumpSumGbp: RetirementGrowthBand<number> | null;
  /**
   * Set when income tax cannot be estimated (a Scottish taxpayer in a year whose Scottish rates
   * are not published). Every after-tax and tax field is then null; the before-tax figures stand,
   * and `refusal.notice` says why.
   */
  refusal: UkRefusal | null;
}

export interface RetirementYearProjectionPoint {
  age: number;
  yearOfRetirement: number;
  potDrawdownYearly: RetirementGrowthBand<number>;
  statePensionYearlyGbp: number;
  /** Final salary pensions being paid that year, before tax, in today's money. */
  finalSalaryYearlyGbp: number;
  housingCostYearlyGbp: number;
  /** Before income tax: pots, final salary pensions and the State Pension. */
  grossYearlyIncome: RetirementGrowthBand<number>;
  /** Before income tax, less housing. */
  yearlyIncomeAfterHousing: RetirementGrowthBand<number>;
  /** The year's pension withdrawal before tax (part of `potDrawdownYearly`); 0 before access. */
  pensionWithdrawalYearly: RetirementGrowthBand<number>;
  /**
   * The tax-free part of the pension withdrawal (UFPLS only; 0 with a lump sum at retirement).
   * This and the four fields below are null when income tax is refused (`tax.refusal`).
   */
  taxFreePensionYearly: RetirementGrowthBand<number> | null;
  /** The pension withdrawal less its tax-free part, plus final salary and State Pension. */
  taxableIncomeYearly: RetirementGrowthBand<number> | null;
  /** Estimated income tax on `taxableIncomeYearly`. */
  incomeTaxYearly: RetirementGrowthBand<number> | null;
  /** `grossYearlyIncome - incomeTaxYearly`. */
  yearlyIncomeAfterTax: RetirementGrowthBand<number> | null;
  /** `yearlyIncomeAfterTax - housingCostYearlyGbp`. */
  yearlyIncomeAfterTaxAndHousing: RetirementGrowthBand<number> | null;
}

/** One year on the way to retirement, in today's prices. */
export interface RetirementAccumulationPoint {
  age: number;
  /** Whole years from now (0 is today). */
  yearIndex: number;
  /** Total of the counted pots for each growth case. */
  potGbp: RetirementGrowthBand<number>;
  /** Today's counted balances plus everything paid in so far (the same in every case). */
  paidInGbp: number;
}

export interface RetirementLifetimeIsaResult {
  startAge: number;
  startsLater: boolean;
  insidePlan: boolean;
  /** Yearly income from `startAge`, untaxed; 0 when the plan ends first. */
  yearlyIncomeGbp: number;
  /** What the person pays in a year now, as saved, before the bonus. */
  enteredYearlyGbp: number;
  /** The part of it counted: at most the yearly limit, and 0 from the year they turn 50. */
  countedYearlyGbp: number;
  /** True when the limit leaves out £1 a year or more of what is entered. */
  paymentLimitApplied: boolean;
  /** True when payments run until the year they turn 50, so before they retire. */
  paymentsEndAtAgeLimit: boolean;
  bonusCounted: boolean;
}

export interface RetirementFinalSalaryResult extends RetirementFinalSalaryPension {
  /** The later of `fromAge` and the retirement age: income while working is not in the plan. */
  countedFromAge: number;
  /** False when the plan ends by `fromAge`, so none of it is counted. */
  insidePlan: boolean;
  /** The amount at `countedFromAge`, before tax, in today's money. */
  firstYearGbp: number;
}

export interface RetirementPlanResult {
  currentAge: number;
  retirementAge: number;
  planToAge: number;
  yearsToRetirement: number;
  yearsInRetirement: number;
  assumptions: ResolvedRetirementAssumptions;
  /** Current total balance of accounts that count towards retirement. */
  currentCountedPotGbp: number;
  /** Projected total pot at `retirementAge` in today's prices for each growth case. */
  projectedPotAtRetirementGbp: RetirementGrowthBand<number>;
  /** Breakdown of projected pots at `retirementAge` by category group. */
  projectedPotByGroupGbp: {
    pensions: RetirementGrowthBand<number>;
    investments: RetirementGrowthBand<number>;
    savings: number;
  };
  /**
   * When pension money joins. `startAge` is the later of the retirement age and the minimum age
   * for taking a pension; `startsLater` when that leaves years with no pension money, and
   * `insidePlan` false when the plan ends first, so no pension income is in it.
   */
  pensionAccess: {
    minimumAge: number;
    startAge: number;
    startsLater: boolean;
    insidePlan: boolean;
  };
  /**
   * How Lifetime ISAs are counted, or null with none. `startAge` is the later of the retirement age
   * and 60; `insidePlan` is false when the plan ends first, so no income from them is in it.
   */
  lifetimeIsa: RetirementLifetimeIsaResult | null;
  /** Each final salary pension given, by age, and how it is counted. Empty with none. */
  finalSalaryPensions: Array<RetirementFinalSalaryResult>;
  /**
   * Annual income before tax from the pots once pensions have joined: savings and investments
   * drawn evenly in real terms from `retirementAge` to `planToAge`, pensions from
   * `pensionAccess.startAge` (they keep growing until then). With a tax-free lump sum, the pension
   * part is drawn from the pot left after it. With `spendingSteps` the income differs by year: this
   * and the two parts below are then the year at `pensionAccess.startAge`.
   */
  annualPotIncomeGbp: RetirementGrowthBand<number>;
  /** The pension part of `annualPotIncomeGbp`, before tax, from `pensionAccess.startAge`. */
  annualPensionWithdrawalGbp: RetirementGrowthBand<number>;
  /** The ISA, investment and savings part of `annualPotIncomeGbp`, untaxed in this estimate. */
  annualOtherPotIncomeGbp: RetirementGrowthBand<number>;
  /** How income tax is worked out, and the tax-free lump sum when one is taken. */
  tax: RetirementTaxResult;
  /**
   * State Pension details and annual amount from `statePensionAge`, or `null` when it is left out
   * (no age or no amount source given).
   */
  statePension: RetirementStatePensionResult | null;
  /** Housing cost in retirement derived from saved details or override. */
  housing: RetirementHousingResult;
  /**
   * Estimated yearly income from `retirementAge` in today's prices for each growth case: the
   * income in the first year of retirement (pots, plus State Pension only when it has started by
   * then). Never an average across years.
   */
  estimatedYearlyIncomeGbp: RetirementGrowthBand<number>;
  /**
   * Yearly income in the first year of retirement when the State Pension starts later (pots only,
   * without pensions while they cannot be taken yet), or `null` when the State Pension is left out
   * or retirement starts at or after State Pension age.
   */
  estimatedYearlyIncomeBeforeStatePensionAgeGbp: RetirementGrowthBand<number> | null;
  /**
   * Yearly income in the first year from State Pension age (pots plus the full State Pension), or `null`
   * when the State Pension is left out.
   */
  estimatedYearlyIncomeFromStatePensionAgeGbp: RetirementGrowthBand<number> | null;
  /**
   * The first year pensions are counted, when that is after `retirementAge` and inside the plan:
   * every pot, plus the State Pension when it has started. Null otherwise.
   */
  estimatedYearlyIncomeFromPensionAccessAgeGbp: RetirementGrowthBand<number> | null;
  /** The figure above after income tax. */
  estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /**
   * `estimatedYearlyIncomeGbp` after income tax: the first year of retirement. This and every
   * other after-tax or tax figure is null when income tax is refused (`tax.refusal`).
   */
  estimatedYearlyIncomeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeBeforeStatePensionAgeGbp` after income tax (the first year), or null. */
  estimatedYearlyIncomeBeforeStatePensionAgeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /**
   * `estimatedYearlyIncomeFromStatePensionAgeGbp` after income tax, in the first year from State
   * Pension age (or the first year of retirement when it has started by then), or null. When the
   * State Pension starts at or after `planToAge` it is, like the before-tax figure, the pots'
   * yearly income plus the State Pension, taxed with the lump sum allowance left at the end of the
   * plan (no withdrawals are assumed between the plan's end and State Pension age).
   */
  estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /** Estimated income tax in the first year of retirement. */
  estimatedIncomeTaxYearlyGbp: RetirementGrowthBand<number> | null;
  /**
   * Yearly income after income tax by source, in the first year every source has started: the
   * latest of the retirement age, State Pension age, the age pensions join and the age each final
   * salary pension starts (when each is in the plan). `pensionsGbp` holds both kinds. The
   * State Pension carries the tax it would bear on its own; pensions carry the rest of the year's
   * tax; ISAs, investments and savings are untaxed. The three add up to that year's income after
   * tax.
   */
  incomeAfterTaxBySource: {
    age: number;
    statePensionGbp: number;
    pensionsGbp: RetirementGrowthBand<number>;
    otherPotsGbp: RetirementGrowthBand<number>;
  } | null;
  /**
   * The user's own yearly target (including retirement housing costs when built from non-housing
   * budget lines, or the direct typed figure when typed). `null` when no target has been set.
   */
  targetYearlyIncome: number | null;
  /**
   * The spending changes inside the plan, in age order: each after `retirementAge` and before
   * `planToAge`. One at or before the retirement age is already in `targetYearlyIncome`.
   */
  spendingSteps: Array<RetirementSpendingStep>;
  /** True when pots are drawn in proportion to spending that changes with age, not evenly. */
  incomeFollowsSpending: boolean;
  /** Detailed target breakdown, or `null` when no target is set. */
  targetDetail: RetirementTargetResult | null;
  /**
   * Signed yearly difference (`estimatedYearlyIncomeGbp[case] - targetYearlyIncome`) for each
   * growth case, or `null` when no target has been set.
   */
  differenceYearly: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeBeforeStatePensionAgeGbp - target`, or `null` when either is unset. */
  differenceBeforeStatePensionAgeYearly: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeFromStatePensionAgeGbp - target`, or `null` when either is unset. */
  differenceFromStatePensionAgeYearly: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeFromPensionAccessAgeGbp - target`, or `null` when either is unset. */
  differenceFromPensionAccessAgeYearly: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp - target`, or `null`. */
  differenceFromPensionAccessAgeYearlyAfterTax: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeAfterTaxGbp - target`, or `null` when no target has been set. */
  differenceYearlyAfterTax: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeBeforeStatePensionAgeAfterTaxGbp - target`, or `null`. */
  differenceBeforeStatePensionAgeYearlyAfterTax: RetirementGrowthBand<number> | null;
  /** `estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp - target`, or `null`. */
  differenceFromStatePensionAgeYearlyAfterTax: RetirementGrowthBand<number> | null;
  /** Year-by-year retirement schedule from `retirementAge` to `planToAge - 1`. */
  yearlySchedule: Array<RetirementYearProjectionPoint>;
  /** Year-by-year counted pots from `currentAge` (index 0, today) to `retirementAge`. */
  accumulation: Array<RetirementAccumulationPoint>;
  /** Workplace contributions taken from salary, or null when none are saved. */
  workplacePension: WorkplacePensionContributions | null;
  /**
   * Paid into pensions each year: workplace contributions, monthly amounts on counted pension
   * accounts and any extra pension contribution. For the annual allowance line.
   */
  pensionPaidInYearlyGbp: number;
  /** Neutral factual summary lines (R1 compliant: identical phrasing whether difference is positive or negative). */
  summary: {
    estimatedMiddleYearlyGbp: number;
    targetYearlyGbp: number | null;
    differenceMiddleYearlyGbp: number | null;
    estimatedMiddleYearlyAfterTaxGbp: number | null;
    differenceMiddleYearlyAfterTaxGbp: number | null;
  };
}

/**
 * Calculates the constant real annual withdrawal that depletes `potGbp` evenly over `years`
 * at `realAnnualRate` (ordinary annuity: `P * r / (1 - (1 + r)^-N)`), falling back to
 * `potGbp / years` when `|realAnnualRate| < 1e-12` or `1 + realAnnualRate <= 0`.
 */
export function calculateEvenRealDrawdown(
  potGbp: number,
  realAnnualRate: number,
  years: number,
): number {
  if (!(potGbp > 0) || !(years > 0)) {
    return 0;
  }
  if (Math.abs(realAnnualRate) < 1e-12 || 1 + realAnnualRate <= 0) {
    return potGbp / years;
  }
  // 1 - (1 + r)^-N written with expm1 and log1p, so a rate very close to 0 keeps its precision.
  return (potGbp * realAnnualRate) / -Math.expm1(-years * Math.log1p(realAnnualRate));
}

/**
 * The amount a pot pays for each pound of a year's spending, when it is drawn in proportion to
 * `spending` (one figure a year, taken at each year end as `calculateEvenRealDrawdown` does) and
 * is used up at the end: `P / sum(T_j / (1 + r)^j)`. Equal spending gives the even drawdown.
 */
export function calculateDrawdownPerPoundSpent(
  potGbp: number,
  realAnnualRate: number,
  spending: ReadonlyArray<number>,
): number {
  const growth = 1 + realAnnualRate;
  // As the even drawdown: a rate of -100% or less has no discount, so the pot is shared as it is.
  const discounted = spending.reduce(
    (sum, amount, i) => sum + (growth > 0 ? amount / growth ** (i + 1) : amount),
    0,
  );
  return potGbp > 0 && discounted > 0 ? potGbp / discounted : 0;
}

/**
 * What a final salary pension pays at `age`, before tax, in today's money: nothing before it
 * starts. One that does not rise is worth less for each year it has been paid. The typed amount is
 * today's, so one already being paid loses value from now, not from when it started.
 */
export function finalSalaryAtAge(
  pension: Pick<RetirementFinalSalaryPension, "fromAge" | "yearlyAmount" | "risesWithPrices">,
  age: number,
  currentAge: number,
  inflationRate: number,
): number {
  if (age < pension.fromAge) {
    return 0;
  }
  const yearsPaid = Math.max(0, age - Math.max(pension.fromAge, currentAge));
  return roundPence(
    pension.risesWithPrices
      ? pension.yearlyAmount
      : pension.yearlyAmount / (1 + inflationRate) ** yearsPaid,
  );
}

/**
 * Projects eligible retirement pots in today's prices to `retirementAge`, then draws them down
 * evenly in real terms to `planToAge` alongside State Pension and retirement housing costs. Savings
 * and investments are drawn from `retirementAge`; pensions keep growing, with nothing paid in, until
 * the minimum age for taking them and are drawn from then.
 */
export function calculateRetirementPlan(input: RetirementPlanInput): RetirementPlanResult {
  if (!Number.isInteger(input.currentAge) || input.currentAge < 0) {
    throw new RangeError("currentAge must be a non-negative integer.");
  }
  if (!Number.isInteger(input.retirementAge) || input.retirementAge < input.currentAge) {
    throw new RangeError("retirementAge must be an integer greater than or equal to currentAge.");
  }
  if (!Number.isInteger(input.planToAge) || input.planToAge <= input.retirementAge) {
    throw new RangeError("planToAge must be an integer greater than retirementAge.");
  }
  const minimumPensionAge = input.pensionAccessAge ?? UK_PENSION_ACCESS_RULES.ageFrom;
  if (!Number.isInteger(minimumPensionAge) || minimumPensionAge < 0) {
    throw new RangeError("pensionAccessAge must be a non-negative integer.");
  }

  const currentAge = input.currentAge;
  const retirementAge = input.retirementAge;
  const planToAge = input.planToAge;
  const yearsToRetirement = Math.max(0, retirementAge - currentAge);
  const yearsInRetirement = Math.max(1, planToAge - retirementAge);
  const pensionStartAge = Math.max(retirementAge, minimumPensionAge);
  /** Whole years of retirement before pension money can be taken. */
  const pensionGapYears = pensionStartAge - retirementAge;
  const pensionYears = Math.max(0, planToAge - pensionStartAge);

  const assumptions = resolveRetirementAssumptions(input.assumptions);
  const statePensionDetail = input.statePension
    ? calculateRetirementStatePension(input.statePension)
    : null;
  const statePension =
    statePensionDetail && isStatePensionIncluded(statePensionDetail) ? statePensionDetail : null;
  const housing = resolveRetirementHousing({
    currentAge,
    retirementAge,
    planToAge,
    housingStatus: input.housing?.housingStatus,
    monthlyHousingCostGbp: input.housing?.monthlyHousingCostGbp,
    mortgage: input.housing?.mortgage,
    realRentGrowthRate: input.housing?.realRentGrowthRate ?? assumptions.realRentGrowthRate,
    inflationRate: assumptions.inflationRate,
    override: input.housing?.override,
  });

  const targetDetail = resolveRetirementTarget(input.target);
  // When the target is built from non-housing budget lines, add the average annual retirement housing cost
  // so total retirement spending includes both non-housing lines and the retirement housing model.
  const baseTargetYearly =
    targetDetail === null
      ? null
      : targetDetail.source === "budget"
        ? roundPence(targetDetail.yearlyAmount + housing.averageAnnualCostGbp)
        : targetDetail.yearlyAmount;
  /** The changes that can apply, latest age first. */
  const usedSteps =
    baseTargetYearly !== null && baseTargetYearly > 0
      ? (input.spendingSteps ?? [])
          .filter((step) => step.yearlyAmount > 0 && step.fromAge < planToAge)
          .sort((a, b) => b.fromAge - a.fromAge)
      : [];
  /** The target at an age: the latest change by then, or the plan's own. */
  const targetAtAge = (age: number): number | null =>
    usedSteps.find((step) => step.fromAge <= age)?.yearlyAmount ?? baseTargetYearly;
  const targetYearlyIncome = targetAtAge(retirementAge);
  // Each year's spending, or null when it is the same every year and pots are drawn evenly.
  const spendingByYear = Array.from(
    { length: yearsInRetirement },
    (_, i) => targetAtAge(retirementAge + i) ?? 0,
  );
  const incomeFollowsSpending = spendingByYear.some((amount) => amount !== spendingByYear[0]);

  let currentCountedPotGbp = 0;
  const pensionsAtRetirement: RetirementGrowthBand<number> = { lower: 0, middle: 0, higher: 0 };
  const investmentsAtRetirement: RetirementGrowthBand<number> = { lower: 0, middle: 0, higher: 0 };
  let savingsAtRetirement = 0;
  let savingsDrawdownAnnual = 0;
  /** What savings pay for each pound spent, summed over accounts that each have their own rate. */
  let savingsPerPoundSpent = 0;

  const cases: ReadonlyArray<RetirementGrowthCase> = ["lower", "middle", "higher"];

  // Year-by-year path to retirement, summed from the same per-pot projections.
  const pathPot: RetirementGrowthBand<Array<number>> = {
    lower: Array.from({ length: yearsToRetirement + 1 }, () => 0),
    middle: Array.from({ length: yearsToRetirement + 1 }, () => 0),
    higher: Array.from({ length: yearsToRetirement + 1 }, () => 0),
  };
  const pathPaidIn: Array<number> = Array.from({ length: yearsToRetirement + 1 }, () => 0);
  const addToPath = (
    projected: RealPotProjectionResult,
    forCases: ReadonlyArray<RetirementGrowthCase>,
    countPaidIn: boolean,
  ) => {
    for (let y = 0; y <= yearsToRetirement; y++) {
      const value = y === 0 ? projected.initialBalance : (projected.yearEndBalances[y - 1] ?? 0);
      for (const c of forCases) {
        pathPot[c][y] = (pathPot[c][y] ?? 0) + value;
      }
      if (countPaidIn) {
        const paid =
          projected.initialBalance + (y === 0 ? 0 : (projected.yearEndContributions[y - 1] ?? 0));
        pathPaidIn[y] = (pathPaidIn[y] ?? 0) + paid;
      }
    }
  };
  /** Projects one pension or investment pot in each growth case and adds it to `target`. */
  const projectGrowthCases = (
    initialBalance: number,
    monthlyContribution: number,
    target: RetirementGrowthBand<number>,
    laterContribution: RealPotProjectionInput["laterContribution"] = null,
  ) => {
    for (const c of cases) {
      const projected = projectRealPotBalance({
        initialBalance,
        monthlyContribution,
        laterContribution,
        nominalRate: assumptions.growthRates[c],
        inflationRate: assumptions.inflationRate,
        years: yearsToRetirement,
      });
      target[c] += projected.endBalance;
      addToPath(projected, [c], c === "middle");
    }
  };
  let pensionMonthlyFromAccounts = 0;

  // Lifetime ISAs: paid into until the year the person turns 50, at most the yearly limit across
  // all of them, and drawn from 60. They grow until then with nothing paid in.
  const lifetimeIsas = input.accounts.filter(
    (account) => isLifetimeIsa(account) && doesAccountCountTowardsRetirement(account),
  );
  const lifetimeIsaMonthly = lifetimeIsas.reduce(
    (sum, account) => sum + Math.max(0, Number(account.monthlyContributionGbp) || 0),
    0,
  );
  const lifetimeIsaMonthlyLimit = UK_LIFETIME_ISA_RULES.yearlyPaymentLimitGbp / 12;
  /** The part of each Lifetime ISA payment that is counted. */
  const lifetimeIsaCountedShare =
    lifetimeIsaMonthly > lifetimeIsaMonthlyLimit ? lifetimeIsaMonthlyLimit / lifetimeIsaMonthly : 1;
  const lifetimeIsaPayYears = Math.max(
    0,
    Math.min(retirementAge, UK_LIFETIME_ISA_RULES.paymentsEndAge) - currentAge,
  );
  const lifetimeIsaStartAge = Math.max(retirementAge, UK_LIFETIME_ISA_RULES.freeAccessAge);
  const lifetimeIsaGapYears = lifetimeIsaStartAge - retirementAge;
  const lifetimeIsaYears = Math.max(0, planToAge - lifetimeIsaStartAge);
  let lifetimeIsaDrawdownAnnual = 0;
  let lifetimeIsaPerPoundSpent = 0;

  for (const account of input.accounts) {
    if (!doesAccountCountTowardsRetirement(account)) {
      continue;
    }
    const balance = Math.max(0, Number(account.balanceGbp) || 0);
    const monthly = Math.max(0, Number(account.monthlyContributionGbp) || 0);
    currentCountedPotGbp += balance;

    const category = categorizeAccountType(account.type);
    if (category === "pensions") {
      pensionMonthlyFromAccounts += monthly;
    }
    if (category === "savings" || category === "cash") {
      const savedNominalRate =
        assumptions.cashSavingsNominalRate !== null
          ? assumptions.cashSavingsNominalRate
          : typeof account.interestRatePct === "number" && Number.isFinite(account.interestRatePct)
            ? account.interestRatePct / 100
            : 0;
      const lifetimeIsa = isLifetimeIsa(account);
      const paidIn = lifetimeIsa
        ? lifetimeIsaPayYears === 0
          ? 0
          : monthly *
            lifetimeIsaCountedShare *
            (input.countLifetimeIsaBonus === true ? 1 + UK_LIFETIME_ISA_RULES.bonusRate : 1)
        : monthly;
      const projected = projectRealPotBalance({
        initialBalance: balance,
        monthlyContribution: paidIn,
        laterContribution:
          lifetimeIsa && paidIn > 0 && lifetimeIsaPayYears < yearsToRetirement
            ? { fromYear: lifetimeIsaPayYears, monthlyContribution: 0 }
            : null,
        nominalRate: savedNominalRate,
        inflationRate: assumptions.inflationRate,
        years: yearsToRetirement,
      });
      savingsAtRetirement += projected.endBalance;
      addToPath(projected, cases, true);
      if (lifetimeIsa) {
        const potAtStart = projectRealPotBalance({
          initialBalance: projected.endBalance,
          nominalRate: savedNominalRate,
          inflationRate: assumptions.inflationRate,
          years: lifetimeIsaGapYears,
        }).endBalance;
        lifetimeIsaDrawdownAnnual += calculateEvenRealDrawdown(
          potAtStart,
          projected.realAnnualRate,
          lifetimeIsaYears,
        );
        lifetimeIsaPerPoundSpent += calculateDrawdownPerPoundSpent(
          potAtStart,
          projected.realAnnualRate,
          spendingByYear.slice(lifetimeIsaGapYears),
        );
        continue;
      }
      savingsDrawdownAnnual += calculateEvenRealDrawdown(
        projected.endBalance,
        projected.realAnnualRate,
        yearsInRetirement,
      );
      savingsPerPoundSpent += calculateDrawdownPerPoundSpent(
        projected.endBalance,
        projected.realAnnualRate,
        spendingByYear,
      );
    } else {
      const target = category === "pensions" ? pensionsAtRetirement : investmentsAtRetirement;
      projectGrowthCases(balance, monthly, target);
    }
  }

  const workplacePension = input.workplacePension
    ? calculateWorkplacePensionContributions(input.workplacePension)
    : null;
  const ownExtraPensionMonthly = Math.max(
    0,
    Number(input.additionalMonthlyPensionContributionGbp) || 0,
  );
  const extraPensionMonthly = ownExtraPensionMonthly + (workplacePension?.monthlyTotal ?? 0);
  const laterPension =
    input.workplacePension && input.lowerPay
      ? {
          fromYear: Math.max(0, input.lowerPay.fromAge - currentAge),
          monthlyContribution:
            ownExtraPensionMonthly +
            calculateWorkplacePensionContributions({
              ...input.workplacePension,
              annualSalary: input.lowerPay.annualSalary,
            }).monthlyTotal,
        }
      : null;
  if (extraPensionMonthly > 0) {
    projectGrowthCases(0, extraPensionMonthly, pensionsAtRetirement, laterPension);
  }
  // Lower pay that starts today is what is paid in now.
  const extraPensionMonthlyNow =
    laterPension?.fromYear === 0 ? laterPension.monthlyContribution : extraPensionMonthly;
  const pensionPaidInYearlyGbp = roundPence(
    (pensionMonthlyFromAccounts + extraPensionMonthlyNow) * 12,
  );

  const extraSavingsMonthly = Math.max(
    0,
    Number(input.additionalMonthlySavingsContributionGbp) || 0,
  );
  if (extraSavingsMonthly > 0) {
    const cashNominal = assumptions.cashSavingsNominalRate ?? 0;
    const projected = projectRealPotBalance({
      initialBalance: 0,
      monthlyContribution: extraSavingsMonthly,
      nominalRate: cashNominal,
      inflationRate: assumptions.inflationRate,
      years: yearsToRetirement,
    });
    savingsAtRetirement += projected.endBalance;
    savingsDrawdownAnnual += calculateEvenRealDrawdown(
      projected.endBalance,
      projected.realAnnualRate,
      yearsInRetirement,
    );
    savingsPerPoundSpent += calculateDrawdownPerPoundSpent(
      projected.endBalance,
      projected.realAnnualRate,
      spendingByYear,
    );
    addToPath(projected, cases, true);
  }

  const accumulation: Array<RetirementAccumulationPoint> = pathPaidIn.map((paid, y) => ({
    age: currentAge + y,
    yearIndex: y,
    potGbp: {
      lower: roundPence(pathPot.lower[y] ?? 0),
      middle: roundPence(pathPot.middle[y] ?? 0),
      higher: roundPence(pathPot.higher[y] ?? 0),
    },
    paidInGbp: roundPence(paid),
  }));

  const projectedPotByGroupGbp = {
    pensions: {
      lower: roundPence(pensionsAtRetirement.lower),
      middle: roundPence(pensionsAtRetirement.middle),
      higher: roundPence(pensionsAtRetirement.higher),
    },
    investments: {
      lower: roundPence(investmentsAtRetirement.lower),
      middle: roundPence(investmentsAtRetirement.middle),
      higher: roundPence(investmentsAtRetirement.higher),
    },
    savings: roundPence(savingsAtRetirement),
  };

  const projectedPotAtRetirementGbp: RetirementGrowthBand<number> = {
    lower: roundPence(
      projectedPotByGroupGbp.pensions.lower +
        projectedPotByGroupGbp.investments.lower +
        projectedPotByGroupGbp.savings,
    ),
    middle: roundPence(
      projectedPotByGroupGbp.pensions.middle +
        projectedPotByGroupGbp.investments.middle +
        projectedPotByGroupGbp.savings,
    ),
    higher: roundPence(
      projectedPotByGroupGbp.pensions.higher +
        projectedPotByGroupGbp.investments.higher +
        projectedPotByGroupGbp.savings,
    ),
  };

  const mapBand = (fn: (c: RetirementGrowthCase) => number): RetirementGrowthBand<number> => ({
    lower: fn("lower"),
    middle: fn("middle"),
    higher: fn("higher"),
  });

  // Income tax in retirement (E33 S6): one tax year's rules for every year, in today's money (D3).
  const withdrawalMethod = input.tax?.withdrawalMethod ?? "ufpls";
  const taxYear = resolveUkTaxYear(input.tax?.taxYear);
  const regionAssumed = input.tax?.region == null;
  const region: UkTaxRegion = input.tax?.region ?? "ENGLAND_NI_WALES";
  const lumpSumAllowanceGbp = getUkPensionAllowances(taxYear).pensionLumpSumAllowance;
  if (lumpSumAllowanceGbp === null) {
    throw new RangeError(`The ${taxYear} tax year has no lump sum allowance.`);
  }
  // Pension money cannot be taken before the minimum age, so it stays invested until then. Nothing
  // is paid in after the retirement age.
  const pensionPotAtStart = mapBand(
    (c) =>
      projectRealPotBalance({
        initialBalance: pensionsAtRetirement[c],
        nominalRate: assumptions.growthRates[c],
        inflationRate: assumptions.inflationRate,
        years: pensionGapYears,
      }).endBalance,
  );
  const taxFreeLumpSumGbp =
    withdrawalMethod === "lumpSum"
      ? mapBand((c) =>
          pensionYears === 0 ? 0 : taxFreeLumpSum(pensionPotAtStart[c], lumpSumAllowanceGbp),
        )
      : null;

  // Even real-terms drawdown to planToAge: savings and investments from retirementAge, pensions
  // from pensionStartAge. With a tax-free lump sum the pension is drawn from what is left after it.
  const drawdown = (pot: number, c: RetirementGrowthCase, years: number) =>
    calculateEvenRealDrawdown(pot, assumptions.realGrowthRates[c], years);
  const evenPensionWithdrawal = mapBand((c) =>
    roundPence(drawdown(pensionPotAtStart[c] - (taxFreeLumpSumGbp?.[c] ?? 0), c, pensionYears)),
  );
  const evenInvestmentIncome = mapBand((c) =>
    drawdown(projectedPotByGroupGbp.investments[c], c, yearsInRetirement),
  );

  // Spending that changes with age: every pot is drawn in proportion to it over its own years.
  const pensionPerPoundSpent = mapBand((c) =>
    calculateDrawdownPerPoundSpent(
      pensionPotAtStart[c] - (taxFreeLumpSumGbp?.[c] ?? 0),
      assumptions.realGrowthRates[c],
      spendingByYear.slice(pensionGapYears),
    ),
  );
  const investmentsPerPoundSpent = mapBand((c) =>
    calculateDrawdownPerPoundSpent(
      projectedPotByGroupGbp.investments[c],
      assumptions.realGrowthRates[c],
      spendingByYear,
    ),
  );
  /** Spending in year `i` of retirement; past the plan, the plan's last year. */
  const spendingInYear = (i: number) => spendingByYear[Math.min(i, yearsInRetirement - 1)] ?? 0;

  const finalSalaryPensions = [...(input.finalSalaryPensions ?? [])]
    .sort((a, b) => a.fromAge - b.fromAge)
    .map((pension) => {
      const countedFromAge = Math.max(pension.fromAge, retirementAge);
      return {
        ...pension,
        countedFromAge,
        insidePlan: pension.fromAge < planToAge,
        firstYearGbp: finalSalaryAtAge(
          pension,
          countedFromAge,
          currentAge,
          assumptions.inflationRate,
        ),
      };
    });
  const paidInPlan = finalSalaryPensions.filter((pension) => pension.insidePlan);
  /** What final salary pensions pay in year `i` of retirement: the same in every growth case. */
  const finalSalaryInYear = (i: number) =>
    roundPence(
      paidInPlan.reduce(
        (sum, pension) =>
          sum + finalSalaryAtAge(pension, retirementAge + i, currentAge, assumptions.inflationRate),
        0,
      ),
    );

  const noPension: RetirementGrowthBand<number> = { lower: 0, middle: 0, higher: 0 };
  /** The pension withdrawal in year `i` of retirement: none before the minimum age. */
  const pensionInYear = (i: number) => {
    if (i < pensionGapYears) {
      return noPension;
    }
    return incomeFollowsSpending
      ? mapBand((c) => roundPence(pensionPerPoundSpent[c] * spendingInYear(i)))
      : evenPensionWithdrawal;
  };
  /** What Lifetime ISAs pay in year `i` of retirement: nothing before 60. */
  const lifetimeIsaInYear = (i: number) => {
    if (i < lifetimeIsaGapYears) {
      return 0;
    }
    return incomeFollowsSpending
      ? lifetimeIsaPerPoundSpent * spendingInYear(i)
      : lifetimeIsaDrawdownAnnual;
  };
  /** What every pot pays in year `i` of retirement. */
  const potIncomeInYear = (i: number) => {
    const pension = pensionInYear(i);
    const lifetimeIsaIncome = lifetimeIsaInYear(i);
    return mapBand((c) =>
      roundPence(
        pension[c] +
          (incomeFollowsSpending
            ? (investmentsPerPoundSpent[c] + savingsPerPoundSpent) * spendingInYear(i)
            : evenInvestmentIncome[c] + savingsDrawdownAnnual) +
          lifetimeIsaIncome,
      ),
    );
  };
  /** What ISAs, investments and savings pay in year `i` of retirement. */
  const otherPotIncomeInYear = (i: number) => {
    const all = potIncomeInYear(i);
    const pension = pensionInYear(i);
    return mapBand((c) => roundPence(all[c] - pension[c]));
  };
  // The first year with pensions, or the first year of all when the plan ends before they join.
  const mainYear = pensionYears > 0 ? pensionGapYears : 0;
  const annualPensionWithdrawalGbp = pensionInYear(mainYear);
  const annualPotIncomeGbp = potIncomeInYear(mainYear);
  const annualOtherPotIncomeGbp = otherPotIncomeInYear(mainYear);

  // The first year from State Pension age, as an index from the retirement age (0 when it has
  // started by then). It can fall after planToAge, when the State Pension starts after the plan.
  // An included State Pension always has an age (isStatePensionIncluded).
  // Null without a State Pension; an included one always has a non-null age.
  const includedStatePensionAge = statePension?.statePensionAge ?? null;
  const statePensionYearIndex =
    includedStatePensionAge === null ? null : Math.max(0, includedStatePensionAge - retirementAge);

  // A Scottish taxpayer in a year with no Scottish rates: no tax figures, the before-tax ones stand.
  const taxRefusal = scottishRatesRefusal(getUkTaxYearRules(taxYear), region);

  interface YearTax {
    taxFree: RetirementGrowthBand<number>;
    taxable: RetirementGrowthBand<number>;
    tax: RetirementGrowthBand<number>;
  }
  const statePensionInYear = (i: number) =>
    statePension ? statePensionAnnualAtAge(retirementAge + i, statePension) : 0;
  /** The tax for year `i` with `allowance` left, using it up when `useAllowance` is true. */
  const yearTax = (
    i: number,
    allowance: RetirementGrowthBand<number>,
    useAllowance: boolean,
  ): YearTax => {
    const spYearly = statePensionInYear(i);
    const finalSalary = finalSalaryInYear(i);
    const pension = pensionInYear(i);
    const taxFree = mapBand((c) => {
      if (withdrawalMethod !== "ufpls") {
        return 0;
      }
      const part = ufplsTaxFreePart(pension[c], allowance[c]);
      if (useAllowance) {
        allowance[c] = roundPence(allowance[c] - part);
      }
      return part;
    });
    return {
      taxFree,
      taxable: mapBand((c) => roundPence(pension[c] - taxFree[c] + finalSalary + spYearly)),
      tax: mapBand((c) =>
        retirementYearIncomeTax({
          taxablePensionGbp: pension[c] - taxFree[c] + finalSalary,
          statePensionGbp: spYearly,
          taxYear,
          region,
        }),
      ),
    };
  };
  // UFPLS: 25% of each withdrawal is tax-free until the lump sum allowance is used up (D2).
  const allowanceLeft = mapBand(() => lumpSumAllowanceGbp);
  const yearTaxes: Array<YearTax> = [];
  if (taxRefusal === null) {
    for (let i = 0; i < yearsInRetirement; i++) {
      yearTaxes.push(yearTax(i, allowanceLeft, true));
    }
  }
  /**
   * The tax for year `i` of retirement, or null when tax is refused. A year past the plan (only
   * asked for when the State Pension starts at or after planToAge) is taxed with the allowance
   * left at the end of the plan, without using it.
   */
  const taxForYear = (i: number): YearTax | null => {
    if (taxRefusal !== null) {
      return null;
    }
    return yearTaxes[i] ?? yearTax(i, allowanceLeft, false);
  };

  const yearlySchedule: Array<RetirementYearProjectionPoint> = [];

  for (let i = 0; i < yearsInRetirement; i++) {
    const age = retirementAge + i;
    const spYearly = statePensionInYear(i);
    const finalSalaryYearlyGbp = finalSalaryInYear(i);
    const housingYearly = housing.yearlySchedule[i]?.annualCostGbp ?? 0;
    const taxed = taxForYear(i);

    const potDrawdownYearly = potIncomeInYear(i);
    const grossYearlyIncome = mapBand((c) =>
      roundPence(potDrawdownYearly[c] + finalSalaryYearlyGbp + spYearly),
    );
    const yearlyIncomeAfterHousing = mapBand((c) =>
      roundPence(grossYearlyIncome[c] - housingYearly),
    );
    const yearlyIncomeAfterTax = taxed
      ? mapBand((c) => roundPence(grossYearlyIncome[c] - taxed.tax[c]))
      : null;

    yearlySchedule.push({
      age,
      yearOfRetirement: i + 1,
      potDrawdownYearly,
      statePensionYearlyGbp: spYearly,
      finalSalaryYearlyGbp,
      housingCostYearlyGbp: housingYearly,
      grossYearlyIncome,
      yearlyIncomeAfterHousing,
      pensionWithdrawalYearly: pensionInYear(i),
      taxFreePensionYearly: taxed?.taxFree ?? null,
      taxableIncomeYearly: taxed?.taxable ?? null,
      incomeTaxYearly: taxed?.tax ?? null,
      yearlyIncomeAfterTax,
      yearlyIncomeAfterTaxAndHousing: yearlyIncomeAfterTax
        ? mapBand((c) => roundPence(yearlyIncomeAfterTax[c] - housingYearly))
        : null,
    });
  }

  const addToBand = (band: RetirementGrowthBand<number>, amount: number) => ({
    lower: roundPence(band.lower + amount),
    middle: roundPence(band.middle + amount),
    higher: roundPence(band.higher + amount),
  });
  const lessTax = (band: RetirementGrowthBand<number> | null, yearIndex: number) => {
    const taxed = taxForYear(yearIndex);
    return band === null || taxed === null
      ? null
      : mapBand((c) => roundPence(band[c] - taxed.tax[c]));
  };

  const estimatedYearlyIncomeFromStatePensionAgeGbp = statePension
    ? addToBand(
        potIncomeInYear(statePensionYearIndex ?? 0),
        finalSalaryInYear(statePensionYearIndex ?? 0) + statePension.annualAmountGbp,
      )
    : null;
  const statePensionStartsLater =
    statePension !== null &&
    statePension.statePensionAge !== null &&
    retirementAge < statePension.statePensionAge;
  const estimatedYearlyIncomeBeforeStatePensionAgeGbp = statePensionStartsLater
    ? addToBand(potIncomeInYear(0), finalSalaryInYear(0))
    : null;
  // The income in the first year of retirement, never an average across years.
  const estimatedYearlyIncomeGbp =
    estimatedYearlyIncomeBeforeStatePensionAgeGbp ??
    estimatedYearlyIncomeFromStatePensionAgeGbp ??
    addToBand(potIncomeInYear(0), finalSalaryInYear(0));
  const pensionsJoinLater = pensionGapYears > 0 && pensionYears > 0;
  const estimatedYearlyIncomeFromPensionAccessAgeGbp = pensionsJoinLater
    ? addToBand(
        annualPotIncomeGbp,
        finalSalaryInYear(pensionGapYears) + statePensionInYear(pensionGapYears),
      )
    : null;
  const estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp = lessTax(
    estimatedYearlyIncomeFromPensionAccessAgeGbp,
    pensionGapYears,
  );

  const estimatedYearlyIncomeAfterTaxGbp = lessTax(estimatedYearlyIncomeGbp, 0);
  const estimatedYearlyIncomeBeforeStatePensionAgeAfterTaxGbp = lessTax(
    estimatedYearlyIncomeBeforeStatePensionAgeGbp,
    0,
  );
  const estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp = lessTax(
    estimatedYearlyIncomeFromStatePensionAgeGbp,
    statePensionYearIndex ?? 0,
  );
  const everySourceYearIndex = Math.max(
    statePensionYearIndex ?? 0,
    pensionsJoinLater ? pensionGapYears : 0,
    ...paidInPlan.map((pension) => pension.countedFromAge - retirementAge),
  );
  // A final salary pension is counted inside the plan only, so its year is no later than the last.
  const sourceYearIndex =
    paidInPlan.length > 0
      ? Math.min(everySourceYearIndex, yearsInRetirement - 1)
      : everySourceYearIndex;
  const sourceYearTax = taxForYear(sourceYearIndex);
  let incomeAfterTaxBySource: RetirementPlanResult["incomeAfterTaxBySource"] = null;
  if (sourceYearTax) {
    const ownTaxOn = (statePensionGbp: number) =>
      retirementYearIncomeTax({ taxablePensionGbp: 0, statePensionGbp, taxYear, region });
    const statePensionOwnTax = ownTaxOn(statePensionInYear(sourceYearIndex));
    // The same every year once it is paid, so it is read in the year it starts.
    const statePensionPaid = statePensionInYear(statePensionYearIndex ?? sourceYearIndex);
    incomeAfterTaxBySource = {
      age: retirementAge + sourceYearIndex,
      statePensionGbp: roundPence(statePensionPaid - ownTaxOn(statePensionPaid)),
      pensionsGbp: mapBand((c) =>
        roundPence(
          pensionInYear(sourceYearIndex)[c] +
            finalSalaryInYear(sourceYearIndex) -
            (sourceYearTax.tax[c] - statePensionOwnTax),
        ),
      ),
      otherPotsGbp: otherPotIncomeInYear(sourceYearIndex),
    };
  }

  /** The income less the target at the age it is for; past the plan, the plan's last year. */
  const differenceFrom = (band: RetirementGrowthBand<number> | null, yearIndex: number) => {
    const target = targetAtAge(retirementAge + Math.min(yearIndex, yearsInRetirement - 1));
    return band === null || target === null ? null : addToBand(band, -target);
  };
  const differenceYearly = differenceFrom(estimatedYearlyIncomeGbp, 0);
  const differenceBeforeStatePensionAgeYearly = differenceFrom(
    estimatedYearlyIncomeBeforeStatePensionAgeGbp,
    0,
  );
  const differenceFromStatePensionAgeYearly = differenceFrom(
    estimatedYearlyIncomeFromStatePensionAgeGbp,
    statePensionYearIndex ?? 0,
  );
  const differenceYearlyAfterTax = differenceFrom(estimatedYearlyIncomeAfterTaxGbp, 0);

  return {
    currentAge,
    retirementAge,
    planToAge,
    yearsToRetirement,
    yearsInRetirement,
    assumptions,
    currentCountedPotGbp: roundPence(currentCountedPotGbp),
    projectedPotAtRetirementGbp,
    projectedPotByGroupGbp,
    pensionAccess: {
      minimumAge: minimumPensionAge,
      startAge: pensionStartAge,
      startsLater: pensionGapYears > 0,
      insidePlan: pensionYears > 0,
    },
    lifetimeIsa:
      lifetimeIsas.length === 0
        ? null
        : {
            startAge: lifetimeIsaStartAge,
            startsLater: lifetimeIsaGapYears > 0,
            insidePlan: lifetimeIsaYears > 0,
            yearlyIncomeGbp:
              lifetimeIsaYears > 0 ? roundPence(lifetimeIsaInYear(lifetimeIsaGapYears)) : 0,
            enteredYearlyGbp: roundPence(lifetimeIsaMonthly * 12),
            countedYearlyGbp:
              lifetimeIsaPayYears > 0
                ? roundPence(lifetimeIsaMonthly * lifetimeIsaCountedShare * 12)
                : 0,
            paymentLimitApplied:
              lifetimeIsaPayYears > 0 &&
              Math.round(lifetimeIsaMonthly * 12) > UK_LIFETIME_ISA_RULES.yearlyPaymentLimitGbp,
            paymentsEndAtAgeLimit: retirementAge > UK_LIFETIME_ISA_RULES.paymentsEndAge,
            bonusCounted: input.countLifetimeIsaBonus === true,
          },
    finalSalaryPensions,
    annualPotIncomeGbp,
    annualPensionWithdrawalGbp,
    annualOtherPotIncomeGbp,
    tax: {
      withdrawalMethod,
      taxYear,
      region,
      regionAssumed,
      lumpSumAllowanceGbp,
      taxFreeLumpSumGbp,
      refusal: taxRefusal,
    },
    statePension,
    housing,
    estimatedYearlyIncomeGbp,
    estimatedYearlyIncomeBeforeStatePensionAgeGbp,
    estimatedYearlyIncomeFromStatePensionAgeGbp,
    estimatedYearlyIncomeFromPensionAccessAgeGbp,
    estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp,
    estimatedYearlyIncomeAfterTaxGbp,
    estimatedYearlyIncomeBeforeStatePensionAgeAfterTaxGbp,
    estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp,
    estimatedIncomeTaxYearlyGbp: taxForYear(0)?.tax ?? null,
    incomeAfterTaxBySource,
    targetYearlyIncome,
    spendingSteps: usedSteps.filter((step) => step.fromAge > retirementAge).reverse(),
    incomeFollowsSpending,
    targetDetail,
    differenceYearly,
    differenceBeforeStatePensionAgeYearly,
    differenceFromStatePensionAgeYearly,
    differenceFromPensionAccessAgeYearly: differenceFrom(
      estimatedYearlyIncomeFromPensionAccessAgeGbp,
      pensionGapYears,
    ),
    differenceFromPensionAccessAgeYearlyAfterTax: differenceFrom(
      estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp,
      pensionGapYears,
    ),
    differenceYearlyAfterTax,
    differenceBeforeStatePensionAgeYearlyAfterTax: differenceFrom(
      estimatedYearlyIncomeBeforeStatePensionAgeAfterTaxGbp,
      0,
    ),
    differenceFromStatePensionAgeYearlyAfterTax: differenceFrom(
      estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp,
      statePensionYearIndex ?? 0,
    ),
    yearlySchedule,
    accumulation,
    workplacePension,
    pensionPaidInYearlyGbp,
    summary: {
      estimatedMiddleYearlyGbp: estimatedYearlyIncomeGbp.middle,
      targetYearlyGbp: targetYearlyIncome,
      differenceMiddleYearlyGbp: differenceYearly ? differenceYearly.middle : null,
      estimatedMiddleYearlyAfterTaxGbp: estimatedYearlyIncomeAfterTaxGbp?.middle ?? null,
      differenceMiddleYearlyAfterTaxGbp: differenceYearlyAfterTax
        ? differenceYearlyAfterTax.middle
        : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Monthly counted-pots tracking series (vector RV9)
// ---------------------------------------------------------------------------

export interface RetirementCountedPoint {
  /** "YYYY-MM". */
  month: string;
  /** Sum of accounts that count towards retirement for this month. */
  totalCountedGbp: number;
  /** True when at least one counted account value in this month is carried forward from an earlier month. */
  hasCarriedForward: boolean;
  /** True when every counted account value in this month is carried forward. */
  allCarried: boolean;
  /** Per-account values for this month, flagging carried-forward values. */
  accounts: Array<{
    accountId: string;
    value: number;
    carried: boolean;
  }>;
  /** Change from the previous month (`current - previous`), or `null` for the first month. */
  changeFromPreviousGbp: number | null;
}

/**
 * Selects the monthly series of accounts that count towards retirement (E33 Section 5, vector RV9).
 * Carried-forward months are computed at read time and flagged (`carried: true`), never stored.
 */
export function selectRetirementCountedSeries(
  accounts: ReadonlyArray<RetirementPotAccountInput & { id: string }>,
  rows: ReadonlyArray<SnapshotRow>,
  options: { through?: string; currentBalances?: ReadonlyMap<string, number> } = {},
): Array<RetirementCountedPoint> {
  const countedAccounts = accounts.flatMap((a) =>
    Boolean(a.id) && doesAccountCountTowardsRetirement(a)
      ? [
          {
            id: String(a.id),
            type: String(a.type ?? "Pension"),
            // The name too, so the share resolves as it does for the balance (an ISA cannot be joint).
            ...(a.name !== undefined ? { name: a.name } : {}),
            closedOn: a.closedOn ?? null,
            ...(a.ownership !== undefined ? { ownership: a.ownership } : {}),
            ...(a.sharePercent !== undefined ? { sharePercent: a.sharePercent } : {}),
          },
        ]
      : [],
  );

  if (countedAccounts.length === 0) {
    return [];
  }

  // Pensions are what this series is about, so they count here whatever the user's net worth choice.
  const points = selectNetWorthSeries(countedAccounts, rows, NET_WORTH_BASIS_WITH_PENSION, options);

  return points.map((pt, idx) => {
    // At the first point there is no earlier one: index -1 reads as undefined.
    const prev = points[idx - 1];
    const totalCountedGbp = roundPence(pt.netWorth);
    const prevTotal = prev !== undefined ? roundPence(prev.netWorth) : null;
    const accountEntries = pt.accounts.map((a) => ({
      accountId: a.accountId,
      value: a.value,
      carried: a.carried,
    }));

    return {
      month: pt.month,
      totalCountedGbp,
      hasCarriedForward: accountEntries.some((a) => a.carried),
      allCarried: pt.allCarried,
      accounts: accountEntries,
      changeFromPreviousGbp: prevTotal !== null ? roundPence(totalCountedGbp - prevTotal) : null,
    };
  });
}
