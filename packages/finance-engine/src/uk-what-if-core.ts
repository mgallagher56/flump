/**
 * The what-if difference and the pension contribution what-if on the take-home core alone (E12
 * S12, ruling 1). `uk-what-if.ts` builds `whatIfSacrificeChange` on the same steps with the
 * catalogue's sign-off label; `whatIfSacrificeChangeCore` uses the sign-off table, so the mobile
 * app's pension entry reaches neither the vector catalogue nor `uk-take-home.ts`. The figures are
 * the same core's; `uk-what-if-core.test.ts` runs the vector catalogue through both and finds
 * them equal.
 */

import type { UkIncomeScenario, UkTakeHomeOptions } from "./uk-take-home-core.js";
import type { UkTakeHomeBreakdown } from "./uk-take-home-label.js";
import { computeUkTakeHomeLabelled } from "./uk-take-home-signoff-table.js";
import { roundPence } from "./uk-tax-year.js";

/** Change in each deduction (positive means more is taken). They sum, with take-home, to the gross change. */
export interface UkComponentDeltas {
  incomeTax: number;
  nationalInsurance: number;
  studentLoan: number;
  hicbc: number;
  pension: number;
}

export interface UkWhatIfResult {
  before: UkTakeHomeBreakdown;
  after: UkTakeHomeBreakdown;
  /** Actual change in gross pay (salary is floored at 0). */
  deltaGross: number;
  deltaTakeHome: number;
  /** Change in what reaches the pension from the employee (after relief at source). */
  deltaPensionGross: number;
  components: UkComponentDeltas;
  /** deltaTakeHome / deltaGross x 100. 0 when gross does not change. */
  keepRatePct: number;
  /** 100 - keepRatePct. 0 when gross does not change. */
  effectiveMarginalRatePct: number;
}

const pct = (x: number) => Math.round(x * 10_000) / 100;

/** The difference between two take-home breakdowns. */
export function diffTakeHome(
  before: UkTakeHomeBreakdown,
  after: UkTakeHomeBreakdown,
): UkWhatIfResult {
  const deltaGross = roundPence(after.grossPay - before.grossPay);
  const deltaTakeHome = roundPence(after.takeHome - before.takeHome);
  const keep = deltaGross === 0 ? 0 : deltaTakeHome / deltaGross;
  return {
    before,
    after,
    deltaGross,
    deltaTakeHome,
    deltaPensionGross: roundPence(after.pensionGross - before.pensionGross),
    components: {
      incomeTax: roundPence(after.incomeTax - before.incomeTax),
      nationalInsurance: roundPence(after.nationalInsurance - before.nationalInsurance),
      studentLoan: roundPence(after.studentLoan - before.studentLoan),
      hicbc: roundPence(after.hicbc - before.hicbc),
      pension: roundPence(after.pensionEmployee - before.pensionEmployee),
    },
    keepRatePct: deltaGross === 0 ? 0 : pct(keep),
    effectiveMarginalRatePct: deltaGross === 0 ? 0 : pct(1 - keep),
  };
}

/** A labelled take-home breakdown for a scenario. */
export type UkTakeHomeCompute = (
  s: UkIncomeScenario,
  opts: UkTakeHomeOptions,
) => UkTakeHomeBreakdown;

/**
 * Take-home before and after the employee pension contribution changes by `deltaContribution`
 * pounds a year, with the take-home worked out by `compute`. See `whatIfSacrificeChange`.
 */
export function sacrificeChangeWith(
  compute: UkTakeHomeCompute,
  s: UkIncomeScenario,
  deltaContribution: number,
  opts: UkTakeHomeOptions = {},
): UkWhatIfResult {
  const before = compute(s, opts);
  const method = s.pension?.method ?? "salary-sacrifice";
  const assumedMethod = s.pension === undefined;
  const amount = Math.max(0, before.pensionEmployee + deltaContribution);
  const after = compute({ ...s, pension: { method, amount }, taxYear: before.ratesYear }, opts);
  const r = diffTakeHome(before, {
    ...after,
    taxYear: before.taxYear,
    isFallback: before.isFallback,
  });
  if (assumedMethod) {
    r.after.assumptions = [
      ...r.after.assumptions,
      { code: "pensionMethodAssumed", unverified: false },
    ];
  }
  return r;
}

/**
 * `whatIfSacrificeChange` on the take-home core, labelled from the sign-off table: the same
 * figures and the same label without the vector catalogue.
 */
export function whatIfSacrificeChangeCore(
  s: UkIncomeScenario,
  deltaContribution: number,
  opts: UkTakeHomeOptions = {},
): UkWhatIfResult {
  return sacrificeChangeWith(computeUkTakeHomeLabelled, s, deltaContribution, opts);
}
