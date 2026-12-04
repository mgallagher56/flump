import { MORTGAGE_LTV_RATE_BANDS } from "./mortgage-rate-assumptions.js";
import type { MortgageRateBand } from "./mortgage-rate-assumptions.js";
import { calculateLoanFromMonthlyPayment } from "./mortgage.js";
import { solvePropertyPrice } from "./property-price-solver.js";
import type { PropertyPriceSolution, PropertyPriceTaxAnswers } from "./property-price-solver.js";

/** Default lower income multiple assumption (E39 section 10a, MA2). */
export const DEFAULT_INCOME_MULTIPLE_LOW = 4;

/** Default upper income multiple assumption (E39 section 10a, MA2). */
export const DEFAULT_INCOME_MULTIPLE_HIGH = 4.5;

/**
 * Term assumed for a mortgage estimate when no saved mortgage term is known: 25 years
 * (300 months). Shown as an assumption the user can change.
 */
export const DEFAULT_ESTIMATE_TERM_MONTHS = 300;

export interface SavedMortgageTermInput {
  /** Saved remaining term in months, the preferred source. */
  remainingTermMonths?: number | null;
  /** Saved remaining term in years, used when no month count is saved. */
  remainingTermYears?: number | null;
}

/** `Number.isFinite` as a type guard: true only for a finite number, as `Number.isFinite` is. */
function isFiniteNumber(value: number | null | undefined): value is number {
  return Number.isFinite(value);
}

function positiveNumber(value: number | null | undefined): number | null {
  return isFiniteNumber(value) && value > 0 ? value : null;
}

/**
 * Term in whole months for a mortgage estimate (E39 section 4c): the saved remaining term in
 * months as saved, else the saved term in years times 12, else `DEFAULT_ESTIMATE_TERM_MONTHS`.
 * The saved month count is never rounded to whole years.
 */
export function resolveEstimateTermMonths(saved: SavedMortgageTermInput | null): number {
  const months = positiveNumber(saved?.remainingTermMonths);
  if (months !== null) {
    return Math.round(months);
  }
  const years = positiveNumber(saved?.remainingTermYears);
  if (years !== null) {
    return Math.round(years * 12);
  }
  return DEFAULT_ESTIMATE_TERM_MONTHS;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round1 = (n: number): number => Math.round(n * 10) / 10;

function nonNegativeFinite(value: number | null | undefined): number {
  return isFiniteNumber(value) && value > 0 ? value : 0;
}

interface PropertyPriceFor {
  priceGbp: number | null;
  solution: PropertyPriceSolution | null;
}

/**
 * Property price for a loan and a positive deposit. Without tax answers it is loan plus the deposit
 * left after other buying costs. With them, the estimated property transaction tax comes off the
 * deposit too, so the price is solved (`solvePropertyPrice`, E39 S1c), and is `null` when the
 * deposit does not cover the costs and tax.
 */
function propertyPriceFor(
  loanGbp: number,
  depositGbp: number,
  buyingCostsGbp: number,
  netDepositGbp: number,
  propertyTax: PropertyPriceTaxAnswers | null | undefined,
): PropertyPriceFor {
  if (!propertyTax) {
    return { priceGbp: round2(loanGbp + netDepositGbp), solution: null };
  }
  const solution = solvePropertyPrice({
    loanGbp,
    depositGbp,
    otherBuyingCostsGbp: buyingCostsGbp,
    jurisdiction: propertyTax.jurisdiction,
    isFirstTimeBuyer: propertyTax.isFirstTimeBuyer,
  });
  return {
    priceGbp: solution.status === "solved" ? solution.propertyPriceGbp : null,
    solution,
  };
}

/** Loan to value at one decimal place. A price is never 0: it holds a positive deposit or a solved price above 0. */
const ltvFor = (loanGbp: number, priceGbp: number | null): number | null =>
  priceGbp === null ? null : round1((loanGbp / priceGbp) * 100);

export interface IncomeMultipleRangeInput {
  /** Primary applicant's yearly income before tax, in pounds. */
  primaryAnnualIncomeGbp: number;
  /** Optional second applicant's yearly income before tax, in pounds (typed, not stored; MA8). */
  secondAnnualIncomeGbp?: number | null;
  /** Lower multiple of combined yearly income; defaults to `DEFAULT_INCOME_MULTIPLE_LOW` (4). */
  lowMultiple?: number;
  /** Upper multiple of combined yearly income; defaults to `DEFAULT_INCOME_MULTIPLE_HIGH` (4.5). */
  highMultiple?: number;
  /** Optional deposit in pounds. */
  depositGbp?: number | null;
  /** Optional buying costs in pounds, deducted from `depositGbp` before computing property price. */
  buyingCostsGbp?: number | null;
  /**
   * Where the property is and who is buying. When given, the estimated property transaction tax
   * is taken off the deposit as well, and each property price is solved (E39 S1c).
   */
  propertyTax?: PropertyPriceTaxAnswers | null;
}

/** What the solver found for one property price, or `null` when no tax answers or deposit were given. */
export interface PropertyPriceSolutions {
  /** Solver result at `lowLoanGbp`. */
  lowPriceSolution: PropertyPriceSolution | null;
  /** Solver result at `highLoanGbp`. */
  highPriceSolution: PropertyPriceSolution | null;
}

export interface IncomeMultipleRangeResult extends PropertyPriceSolutions {
  primaryAnnualIncomeGbp: number;
  secondAnnualIncomeGbp: number;
  combinedAnnualIncomeGbp: number;
  lowMultiple: number;
  highMultiple: number;
  lowLoanGbp: number;
  highLoanGbp: number;
  /** Deposit remaining for the property price after deducting `buyingCostsGbp` (floored at 0), or `null` when no deposit is provided. */
  netDepositGbp: number | null;
  lowPropertyPriceGbp: number | null;
  highPropertyPriceGbp: number | null;
  /** Loan to value at `lowLoanGbp` (one decimal place), or `null` when no positive net deposit is present. */
  lowLtvPct: number | null;
  /** Loan to value at `highLoanGbp` (one decimal place), or `null` when no positive net deposit is present. */
  highLtvPct: number | null;
}

/**
 * Estimates a mortgage borrowing range from yearly income before tax and an editable low/high
 * income multiple range (E39 section 4a & section 10a MA2). When `lowMultiple` and `highMultiple`
 * are passed in reverse order, they are normalised so `lowLoanGbp <= highLoanGbp`.
 */
export function calculateIncomeMultipleRange(
  input: IncomeMultipleRangeInput,
): IncomeMultipleRangeResult {
  const primaryAnnualIncomeGbp = round2(nonNegativeFinite(input.primaryAnnualIncomeGbp));
  const secondAnnualIncomeGbp = round2(nonNegativeFinite(input.secondAnnualIncomeGbp));
  const combinedAnnualIncomeGbp = round2(primaryAnnualIncomeGbp + secondAnnualIncomeGbp);

  const rawLow = isFiniteNumber(input.lowMultiple)
    ? Math.max(0, input.lowMultiple)
    : DEFAULT_INCOME_MULTIPLE_LOW;
  const rawHigh = isFiniteNumber(input.highMultiple)
    ? Math.max(0, input.highMultiple)
    : DEFAULT_INCOME_MULTIPLE_HIGH;

  const lowMultiple = Math.min(rawLow, rawHigh);
  const highMultiple = Math.max(rawLow, rawHigh);

  const lowLoanGbp = round2(combinedAnnualIncomeGbp * lowMultiple);
  const highLoanGbp = round2(combinedAnnualIncomeGbp * highMultiple);

  const depositGbp =
    isFiniteNumber(input.depositGbp) && input.depositGbp > 0 ? input.depositGbp : null;
  if (depositGbp === null) {
    return {
      primaryAnnualIncomeGbp,
      secondAnnualIncomeGbp,
      combinedAnnualIncomeGbp,
      lowMultiple,
      highMultiple,
      lowLoanGbp,
      highLoanGbp,
      netDepositGbp: null,
      lowPropertyPriceGbp: null,
      highPropertyPriceGbp: null,
      lowLtvPct: null,
      highLtvPct: null,
      lowPriceSolution: null,
      highPriceSolution: null,
    };
  }

  const buyingCosts = nonNegativeFinite(input.buyingCostsGbp);
  const netDepositGbp = round2(Math.max(0, depositGbp - buyingCosts));
  if (!(netDepositGbp > 0)) {
    return {
      primaryAnnualIncomeGbp,
      secondAnnualIncomeGbp,
      combinedAnnualIncomeGbp,
      lowMultiple,
      highMultiple,
      lowLoanGbp,
      highLoanGbp,
      netDepositGbp: 0,
      lowPropertyPriceGbp: null,
      highPropertyPriceGbp: null,
      lowLtvPct: null,
      highLtvPct: null,
      lowPriceSolution: null,
      highPriceSolution: null,
    };
  }

  const low = propertyPriceFor(
    lowLoanGbp,
    depositGbp,
    buyingCosts,
    netDepositGbp,
    input.propertyTax,
  );
  const high = propertyPriceFor(
    highLoanGbp,
    depositGbp,
    buyingCosts,
    netDepositGbp,
    input.propertyTax,
  );

  return {
    primaryAnnualIncomeGbp,
    secondAnnualIncomeGbp,
    combinedAnnualIncomeGbp,
    lowMultiple,
    highMultiple,
    lowLoanGbp,
    highLoanGbp,
    netDepositGbp,
    lowPropertyPriceGbp: low.priceGbp,
    highPropertyPriceGbp: high.priceGbp,
    lowLtvPct: ltvFor(lowLoanGbp, low.priceGbp),
    highLtvPct: ltvFor(highLoanGbp, high.priceGbp),
    lowPriceSolution: low.solution,
    highPriceSolution: high.solution,
  };
}

export interface BudgetLoanEstimateInput {
  /** Monthly mortgage payment in pounds. */
  monthlyPaymentGbp: number;
  /** Mortgage term in whole months. */
  termMonths: number;
  /**
   * User-chosen single annual interest rate in percent (including `0`). When provided, overrides
   * any rate band.
   */
  annualRatePct?: number | null;
  /**
   * Explicit low/high annual interest rate band in percent. When omitted and `annualRatePct` is
   * not set, the engine resolves the LTV default band from `depositGbp` (E39 section 10a, MA5).
   */
  rateBand?: { lowAnnualRatePct: number; highAnnualRatePct: number } | null;
  /** Optional deposit in pounds. */
  depositGbp?: number | null;
  /** Optional buying costs in pounds, deducted from `depositGbp`. */
  buyingCostsGbp?: number | null;
  /**
   * Where the property is and who is buying. When given, the estimated property transaction tax
   * is taken off the deposit as well, each property price is solved (E39 S1c), and the default
   * rate band is chosen on the loan to value after tax.
   */
  propertyTax?: PropertyPriceTaxAnswers | null;
}

export interface BudgetLoanEstimateResult extends PropertyPriceSolutions {
  monthlyPaymentGbp: number;
  termMonths: number;
  /** Deposit remaining after deducting `buyingCostsGbp`, or `null` when no deposit was given. */
  netDepositGbp: number | null;
  /** Lower annual interest rate used (remembered that the higher rate yields the lower loan). */
  lowAnnualRatePct: number | null;
  /** Higher annual interest rate used. Equals `lowAnnualRatePct` when a single rate is used. */
  highAnnualRatePct: number | null;
  /** Matched LTV default rate band when derived from the table, else `null`. */
  matchedRateBand: MortgageRateBand | null;
  /** Single loan estimate when a single rate is given, else `null`. */
  loanGbp: number | null;
  /** Lower loan estimate (computed at `highAnnualRatePct`), or `null` when no rate is known. */
  lowLoanGbp: number | null;
  /** Higher loan estimate (computed at `lowAnnualRatePct`), or `null` when no rate is known. */
  highLoanGbp: number | null;
  propertyPriceGbp: number | null;
  lowPropertyPriceGbp: number | null;
  highPropertyPriceGbp: number | null;
  ltvPct: number | null;
  lowLtvPct: number | null;
  highLtvPct: number | null;
}

/**
 * Resolves the default LTV rate band (`MORTGAGE_LTV_RATE_BANDS`) for a given monthly payment,
 * term and net deposit when the user has not typed a custom interest rate (E39 section 10a, MA5).
 * Because a lower LTV band has a lower interest rate (and therefore a slightly larger loan for the
 * same payment), bands are checked from lowest `maxLtvPct` upwards and the first band whose
 * high-loan LTV fits within `band.maxLtvPct` is chosen. Returns `null` when the deposit is not
 * large enough to keep LTV at or below 90%. With tax answers the price for each band is solved, so
 * the band matches the loan to value after tax; a band whose price the deposit cannot reach does
 * not fit. At most one solve per band, so this always ends.
 */
function resolveLtvBandFromDeposit(
  monthlyPaymentGbp: number,
  termMonths: number,
  depositGbp: number,
  buyingCostsGbp: number,
  netDepositGbp: number,
  propertyTax: PropertyPriceTaxAnswers | null | undefined,
): MortgageRateBand | null {
  for (const band of MORTGAGE_LTV_RATE_BANDS) {
    const highLoan = calculateLoanFromMonthlyPayment(
      monthlyPaymentGbp,
      band.lowAnnualRatePct,
      termMonths,
    );
    const price = propertyTax
      ? propertyPriceFor(highLoan, depositGbp, buyingCostsGbp, netDepositGbp, propertyTax).priceGbp
      : highLoan + netDepositGbp;
    if (price === null) {
      continue;
    }
    const ltvPct = (highLoan / price) * 100;
    if (ltvPct <= band.maxLtvPct) {
      return band;
    }
  }
  return null;
}

/**
 * Estimates the repayment loan size (or low/high loan range), property price and loan to value
 * from a monthly payment, term, and either a single rate, an explicit rate band, or the LTV
 * default rate table (E39 section 4a & section 10a MA5).
 */
export function calculateBudgetLoanEstimate(
  input: BudgetLoanEstimateInput,
): BudgetLoanEstimateResult {
  const monthlyPaymentGbp = round2(nonNegativeFinite(input.monthlyPaymentGbp));
  const termMonths =
    Number.isFinite(input.termMonths) && input.termMonths > 0 ? Math.trunc(input.termMonths) : 0;

  const depositGbp =
    isFiniteNumber(input.depositGbp) && input.depositGbp > 0 ? input.depositGbp : null;
  const buyingCosts = nonNegativeFinite(input.buyingCostsGbp);
  const netDepositGbp = depositGbp !== null ? round2(Math.max(0, depositGbp - buyingCosts)) : null;
  const positiveDeposit = netDepositGbp !== null && netDepositGbp > 0 ? netDepositGbp : null;

  const singleRatePct =
    isFiniteNumber(input.annualRatePct) && input.annualRatePct >= 0 ? input.annualRatePct : null;
  const hasSingleRate = singleRatePct !== null;

  let lowAnnualRatePct: number | null = null;
  let highAnnualRatePct: number | null = null;
  let matchedRateBand: MortgageRateBand | null = null;

  if (singleRatePct !== null) {
    lowAnnualRatePct = singleRatePct;
    highAnnualRatePct = singleRatePct;
  } else if (
    input.rateBand &&
    Number.isFinite(input.rateBand.lowAnnualRatePct) &&
    Number.isFinite(input.rateBand.highAnnualRatePct) &&
    input.rateBand.lowAnnualRatePct >= 0 &&
    input.rateBand.highAnnualRatePct >= 0
  ) {
    lowAnnualRatePct = Math.min(input.rateBand.lowAnnualRatePct, input.rateBand.highAnnualRatePct);
    highAnnualRatePct = Math.max(input.rateBand.lowAnnualRatePct, input.rateBand.highAnnualRatePct);
  } else if (positiveDeposit !== null && depositGbp !== null) {
    // A positive net deposit is only ever set from a deposit, so the second test never differs.
    matchedRateBand = resolveLtvBandFromDeposit(
      monthlyPaymentGbp,
      termMonths,
      depositGbp,
      buyingCosts,
      positiveDeposit,
      input.propertyTax,
    );
    if (matchedRateBand) {
      lowAnnualRatePct = matchedRateBand.lowAnnualRatePct;
      highAnnualRatePct = matchedRateBand.highAnnualRatePct;
    }
  }

  if (
    lowAnnualRatePct === null ||
    highAnnualRatePct === null ||
    !(monthlyPaymentGbp > 0) ||
    !(termMonths > 0)
  ) {
    return {
      monthlyPaymentGbp,
      termMonths,
      netDepositGbp,
      lowAnnualRatePct,
      highAnnualRatePct,
      matchedRateBand,
      loanGbp: null,
      lowLoanGbp: null,
      highLoanGbp: null,
      propertyPriceGbp: null,
      lowPropertyPriceGbp: null,
      highPropertyPriceGbp: null,
      ltvPct: null,
      lowLtvPct: null,
      highLtvPct: null,
      lowPriceSolution: null,
      highPriceSolution: null,
    };
  }

  // At a fixed monthly payment, the higher interest rate produces the smaller loan and the lower
  // interest rate produces the larger loan.
  const lowLoanGbp = calculateLoanFromMonthlyPayment(
    monthlyPaymentGbp,
    highAnnualRatePct,
    termMonths,
  );
  const highLoanGbp = calculateLoanFromMonthlyPayment(
    monthlyPaymentGbp,
    lowAnnualRatePct,
    termMonths,
  );
  const isSingle = hasSingleRate || lowAnnualRatePct === highAnnualRatePct;
  const loanGbp = isSingle ? lowLoanGbp : null;

  const priceAt = (loan: number) =>
    positiveDeposit !== null && depositGbp !== null
      ? propertyPriceFor(loan, depositGbp, buyingCosts, positiveDeposit, input.propertyTax)
      : { priceGbp: null, solution: null };
  const low = priceAt(lowLoanGbp);
  const high = priceAt(highLoanGbp);
  const lowPropertyPriceGbp = low.priceGbp;
  const highPropertyPriceGbp = high.priceGbp;
  const propertyPriceGbp = isSingle ? lowPropertyPriceGbp : null;

  const lowLtvPct = ltvFor(lowLoanGbp, lowPropertyPriceGbp);
  const highLtvPct = ltvFor(highLoanGbp, highPropertyPriceGbp);
  const ltvPct = isSingle ? lowLtvPct : null;

  return {
    monthlyPaymentGbp,
    termMonths,
    netDepositGbp,
    lowAnnualRatePct,
    highAnnualRatePct,
    matchedRateBand,
    loanGbp,
    lowLoanGbp,
    highLoanGbp,
    propertyPriceGbp,
    lowPropertyPriceGbp,
    highPropertyPriceGbp,
    ltvPct,
    lowLtvPct,
    highLtvPct,
    lowPriceSolution: low.solution,
    highPriceSolution: high.solution,
  };
}
