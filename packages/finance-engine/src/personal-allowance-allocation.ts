import type { UkTaxRegion } from "./types.js";
import {
  dividendBandLimits,
  incomeTaxBandLimits,
  propertyRatesFor,
  ukIncomeTaxBandLimits,
} from "./uk-tax-year.js";
import type { IncomeTaxBandLimit, UkTaxYearRules } from "./uk-tax-year.js";

/**
 * Where the Personal Allowance is set against income (ITA 2007 s.25(2)): "in the way which will
 * result in the greatest reduction in the taxpayer's liability to income tax". That is not always
 * non-savings income first. Allowance spent on interest the starting rate (s.12) or the Personal
 * Savings Allowance (s.12B) would cover anyway is better spent on dividends, and a nil band that
 * straddles the basic rate limit pays more above it (HMRC Dividend Allowance factsheet, 2015,
 * example 6, splits the allowance part-way). From 2027/28, s.25(3A) sets the allowance against
 * income other than property, savings and dividend income first; only what is left is shared.
 */
export interface PersonalAllowanceAllocationInput {
  rules: UkTaxYearRules;
  /** Scottish rates apply to non-savings income only (s.11A); savings and dividends use UK bands. */
  region: UkTaxRegion;
  /** The Personal Allowance after the taper. Only as much as there is income is used. */
  allowance: number;
  /** Non-savings income: salary, trading profit and property profit. */
  nonSavings: number;
  savings: number;
  dividends: number;
  /** The Personal Savings Allowance for the year's taxable income (s.12B). */
  personalSavingsAllowance: number;
  /**
   * Grossed-up Gift Aid (ITA 2007 s.414) and relief-at-source pension contributions (FA 2004
   * s.192(4)): raise the basic and higher rate limits, so they move the band edges searched.
   */
  bandExtension?: number;
  /**
   * s.25(3A), 2027/28 on: the part of `nonSavings` that is not property income. The allowance
   * goes against it first. Left out before 2027/28; always given from 2027/28, where the search
   * charges the non-savings income it can move at the property rates. Never more than
   * `nonSavings`.
   */
  otherIncomeFirst?: number;
}

export interface PersonalAllowanceAllocation {
  onNonSavings: number;
  onSavings: number;
  onDividends: number;
}

/** s.25(3A) applies from 2027/28 (inserted by Finance Act 2026 s.6). */
export function allowanceGoesToOtherIncomeFirst(rules: UkTaxYearRules): boolean {
  return Number(rules.year.slice(0, 4)) >= 2027;
}

/** Tax on the slice [lo, hi] of taxable income, at each band's rate. */
function taxBetween(bands: ReadonlyArray<IncomeTaxBandLimit>, lo: number, hi: number): number {
  let tax = 0;
  for (const band of bands) {
    tax += band.rate * Math.max(0, Math.min(hi, band.upper) - Math.max(lo, band.lower));
  }
  return tax;
}

/**
 * The allocation with the lowest Income Tax. With the allowance used and total taxable income T
 * fixed, the tax depends on two positions: n, the top of taxable non-savings income, and m, the
 * top of taxable savings. It is continuous and piecewise linear in (n, m), cut by lines of three
 * kinds: n constant, m constant and m - n constant. It is lowest at a corner of the pieces, so
 * every crossing of two such lines is tried (the function is not convex, so no local search). The tax of each is compared in pence. The allocation moves away from today's
 * order (non-savings, then savings, then dividends) only when strictly lower, and among equal
 * lowest allocations takes the one closest to it: the most on non-savings, then on savings.
 */
export function allocatePersonalAllowance(
  i: PersonalAllowanceAllocationInput,
): PersonalAllowanceAllocation {
  const { rules, nonSavings, savings, dividends } = i;
  if (allowanceGoesToOtherIncomeFirst(rules) && i.otherIncomeFirst === undefined) {
    // From 2027/28 the search charges movable non-savings income at property rates, so the
    // other income must be given; it is never guessed.
    throw new Error(`otherIncomeFirst is required for ${rules.year} (ITA 2007 s.25(3A))`);
  }
  const psa = i.personalSavingsAllowance;
  const used = Math.min(i.allowance, nonSavings + savings + dividends);
  const total = nonSavings + savings + dividends - used;
  const lock = Math.min(used, i.otherIncomeFirst ?? 0);
  // From 2027/28 (England, Wales and NI) the allowance can only move off property income: other
  // income takes it first (s.25(3A)), so when any is left to share, other income is not taxable
  // and every taxable pound of non-savings income is property, at the property rates (s.11CA).
  const nonSavingsBands = incomeTaxBandLimits(
    rules,
    i.region,
    i.bandExtension,
    propertyRatesFor(rules, i.region) ?? undefined,
  );
  // Savings at the savings rates: the main rates to 2026/27, their own from 2027/28 (FA 2026 s.5).
  const ukBands = ukIncomeTaxBandLimits(rules, i.bandExtension, rules.savingsRates);
  const dividendBands = dividendBandLimits(rules, i.bandExtension);
  const dividendAllowance = rules.dividends.allowance;
  const startingRate = rules.savings.startingRateBand;

  // Income Tax with non-savings taxable to n and savings taxable to m (ITA 2007 s.16 order).
  // Savings are nil-rated up to the starting rate and then the PSA; dividends up to the dividend
  // allowance. Both nil bands still use band space.
  const tax = (n: number, m: number): number => {
    const nilSavingsTop = Math.min(Math.max(n, startingRate) + psa, m);
    return (
      taxBetween(nonSavingsBands, 0, n) +
      taxBetween(ukBands, nilSavingsTop, m) +
      taxBetween(dividendBands, Math.min(m + dividendAllowance, total), total)
    );
  };
  // Rounded to pence here and nowhere else in the search. The float sum is first snapped to a
  // millionth of a pound, so an exact half penny reached two ways (x.4999... and x.5000...)
  // rounds the same way and an equal corner is never counted as a penny lower.
  const pence = (n: number, m: number): number => Math.round(Math.round(tax(n, m) * 1e6) / 1e4);

  // Feasible region: allowance on each income between nothing and the whole income, and at
  // least `lock` on non-savings income.
  const nMin = Math.max(0, nonSavings - used);
  const nMax = Math.min(nonSavings - lock, total);
  const place = (n: number, m: number): [number, number] => {
    const nIn = Math.min(Math.max(n, nMin), nMax);
    const mIn = Math.min(Math.max(m, total - dividends, nIn), Math.min(total, nIn + savings));
    return [nIn, mIn];
  };

  // The lines to try: the region's own bounds and every line where the tax bends upwards
  // (its slope rises as the line is crossed):
  // - n: the non-savings band limits (extended);
  // - m: the UK band limits (extended), the top of the starting rate and the PSA together, and
  //   where the dividend allowance reaches the top of the income;
  // - m - n: where the savings equal the PSA.
  // The other bends (the starting rate limit itself, the top of the PSA band or of the dividend
  // allowance reaching a band limit) only lower the slope. A function that bends only downwards
  // on a convex piece is concave there, and a concave function is still lowest at a corner of
  // the piece, so those lines need no corners of their own.
  const nLines = [nMin, nMax, ...nonSavingsBands.map((b) => b.lower)];
  const mLines = [
    total - dividends,
    total,
    startingRate + psa,
    total - dividendAllowance,
    ...ukBands.map((b) => b.lower),
  ];
  const kLines = [0, savings, psa];
  const points: Array<[number, number]> = [];
  for (const n of nLines) {
    for (const m of mLines) {
      points.push(place(n, m));
    }
    for (const k of kLines) {
      points.push(place(n, n + k));
    }
  }
  for (const m of mLines) {
    for (const k of kLines) {
      points.push(place(m - k, m));
    }
  }
  // Sorted by n, then m: the first point is today's order (the least taxable non-savings income,
  // then the least taxable savings), and each later point gives less allowance to non-savings,
  // then to savings. So keeping the first point strictly lower picks, among equal lowest, the one
  // closest to today's.
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // Never empty: nLines and mLines each hold fixed entries, so the loops above push many points.
  const firstPoint = points[0];
  if (firstPoint === undefined) {
    throw new Error("No allowance placements to compare");
  }
  let best = 0;
  let bestPoint = firstPoint;
  let bestPence = pence(...firstPoint);
  for (const [k, point] of points.entries()) {
    const p = pence(...point);
    if (p < bestPence) {
      best = k;
      bestPoint = point;
      bestPence = p;
    }
  }
  if (best === 0) {
    const onNonSavings = Math.min(used, nonSavings);
    const onSavings = Math.min(used - onNonSavings, savings);
    return { onNonSavings, onSavings, onDividends: used - onNonSavings - onSavings };
  }
  const [n, m] = bestPoint;
  return {
    onNonSavings: nonSavings - n,
    onSavings: savings - (m - n),
    onDividends: dividends - (total - m),
  };
}
