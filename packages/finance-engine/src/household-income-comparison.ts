import type { ProfileFacts } from "./picture/input.js";
import { incomeScenarioFromFacts } from "./picture/selectors/income-scenario.js";
import type { UkTaxYear } from "./types.js";
import type { HouseholdHigherIncome } from "./uk-hicbc.js";
import { computeUkTakeHomeCore, scenarioWithPublishedRates } from "./uk-take-home-core.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";

/**
 * The Child Benefit charge for two incomes (E34 C6, plan docs/audit/plans/E34-C4-C6-plan.md,
 * "Child Benefit charge for two"). The charge falls on the partner with the higher adjusted net
 * income, whoever claims (ITEPA 2003 s.681B; see `calculateCoupleHicbc`), so a household member
 * needs to know only which of the two incomes is higher. This works that out and nothing more: the
 * answer is one of three words, never an amount, a percentage or an income (minimal reveal).
 *
 * Each income is the member's adjusted net income from their own saved profile alone
 * (`incomeScenarioFromFacts`, then the take-home core), never from Budget and never from a what-if.
 * Children and who claims are not inputs: they stay in the person's own session (DECISIONS E25 D4).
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
 * One member's adjusted net income from their saved profile facts, in pounds to the penny, or null
 * when the facts cannot give one: a missing salary, employment type or pension answer
 * (`incomeScenarioFromFacts` reports it missing), or rates not published for their region
 * (`scenarioWithPublishedRates` refuses it). Nothing is assumed in place of a missing fact.
 */
function savedAdjustedNetIncome(
  facts: ProfileFacts,
  taxYear: UkTaxYear,
  now: Date | undefined,
): number | null {
  const { scenario, missing } = incomeScenarioFromFacts(facts, { taxYear });
  if (missing.length > 0) {
    return null;
  }
  const checked = scenarioWithPublishedRates(scenario, now ? { now } : {});
  if (checked.status === "refused") {
    return null;
  }
  return computeUkTakeHomeCore(checked.scenario, now ? { now } : {}).adjustedNetIncome;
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
