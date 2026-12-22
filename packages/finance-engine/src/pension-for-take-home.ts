import { computeUkTakeHomeCore } from "./uk-take-home-core.js";
import type { UkIncomeScenario, UkTakeHomeOptions } from "./uk-take-home-core.js";
import { roundPence } from "./uk-tax-year.js";

/** Halvings of the range: enough to pin any contribution well below a penny. */
const STEPS = 60;
/** Take-home is worked out to the penny, so a contribution "costs" an amount within half of one. */
const PENNY = 0.01;

/**
 * The extra pension contribution a year, to within a penny or so, that lowers take-home pay by exactly
 * `costAYear`, on top of what the scenario already pays in and by the same method. It is the
 * inverse of `whatIfSacrificeChange`: Income Tax, National Insurance and student loan repayments
 * all count.
 *
 * Child Benefit is left out of the sum. Its charge moves in steps, so take-home could rise as more
 * is paid in, and one cost could then have two answers.
 *
 * For relief at source the answer is what is paid from take-home, before the provider adds basic
 * rate relief, as `UkPensionInput.amount` is. With no pension in the scenario, salary sacrifice is
 * assumed, as `whatIfSacrificeChange` does. A cost of 0 or less gives 0. Null when the pay cannot
 * cover the cost, or an amount is not a number.
 */
export function pensionForTakeHome(
  scenario: UkIncomeScenario,
  costAYear: number,
  opts: UkTakeHomeOptions = {},
): number | null {
  if (!Number.isFinite(costAYear) || !Number.isFinite(scenario.salary)) {
    return null;
  }
  const { childBenefit: _leftOut, ...rest } = scenario;
  const before = computeUkTakeHomeCore(rest, opts);
  const method = scenario.pension?.method ?? "salary-sacrifice";
  const costOf = (extra: number): number =>
    before.takeHome -
    computeUkTakeHomeCore(
      {
        ...rest,
        taxYear: before.ratesYear,
        pension: { method, amount: before.pensionEmployee + extra },
      },
      opts,
    ).takeHome;
  // The core holds a contribution at the pay it comes out of, so past that the cost stops rising.
  let low = 0;
  let high = before.grossPay;
  if (costOf(high) < costAYear - PENNY / 2) {
    return null;
  }
  for (let i = 0; i < STEPS; i++) {
    const middle = (low + high) / 2;
    if (costOf(middle) < costAYear - PENNY / 2) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return roundPence(high);
}
