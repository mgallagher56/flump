import type { ProfileFacts } from "./picture/input.js";
import { savedAdjustedNetIncome } from "./saved-adjusted-net-income.js";
import type { UkTaxYear } from "./types.js";
import type { HouseholdHigherIncome } from "./uk-hicbc.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";

/**
 * The Child Benefit charge for two incomes (E34 C6, plan docs/audit/plans/E34-C4-C6-plan.md,
 * "Child Benefit charge for two"). The charge falls on the partner with the higher adjusted net
 * income, whoever claims (ITEPA 2003 s.681B; see `calculateCoupleHicbc`), so a household member
 * needs to know only which of the two incomes is higher. This works that out and nothing more: the
 * answer is one of three words, never an amount, a percentage or an income (minimal reveal).
 *
 * Each income is the member's adjusted net income from their own saved profile alone
 * (`savedAdjustedNetIncome`), never from Budget and never from a what-if.
 * Children and who claims are not inputs. The number of children may be saved on the person's own
 * profile, and is never read for or shown to the household.
 */

export interface HouseholdIncomeComparison {
  /** Null when either member's saved profile cannot give an adjusted net income. */
  higherIncome: HouseholdHigherIncome | null;
  /** The rates year both incomes were worked out at. */
  taxYear: UkTaxYear;
}

/**
 * The rates year a comparison worked out at `at` uses. The backend keeps an answer for up to 30
 * days and reports it with the year it was worked out in, read from here.
 */
export function householdIncomeComparisonTaxYear(at?: Date): UkTaxYear {
  return getUkTaxYearContext(at).ratesYear;
}

/**
 * Which of two household members has the higher adjusted net income this tax year, from the
 * viewer's side: "you", "other" or "equal" (the same to the penny, the take-home core's rounding).
 * Null when either member's saved facts cannot give an income, so the answer never rests on one.
 * The one home of this comparison: the backend's GET /household/child-benefit-charge reads it.
 */
export function compareHouseholdAdjustedNetIncome(
  viewer: ProfileFacts,
  other: ProfileFacts,
  opts: { now?: Date } = {},
): HouseholdIncomeComparison {
  const taxYear = householdIncomeComparisonTaxYear(opts.now);
  const mine = savedAdjustedNetIncome(viewer, taxYear, opts.now);
  const theirs = savedAdjustedNetIncome(other, taxYear, opts.now);
  if (mine === null || theirs === null) {
    return { higherIncome: null, taxYear };
  }
  const higherIncome: HouseholdHigherIncome =
    mine > theirs ? "you" : mine < theirs ? "other" : "equal";
  return { higherIncome, taxYear };
}
