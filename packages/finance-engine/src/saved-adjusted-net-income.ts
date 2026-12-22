import type { ProfileFacts } from "./picture/input.js";
import { incomeScenarioFromFacts } from "./picture/selectors/income-scenario.js";
import type { UkTaxYear } from "./types.js";
import { computeUkTakeHomeCore, scenarioWithPublishedRates } from "./uk-take-home-core.js";

/**
 * A person's adjusted net income from their saved profile facts, in pounds to the penny, or null
 * when the facts cannot give one: a missing salary, employment type or pension answer
 * (`incomeScenarioFromFacts` reports it missing), or rates not published for their region
 * (`scenarioWithPublishedRates` refuses it). Nothing is assumed in place of a missing fact.
 * Read by the household comparison and the Income page's Child Benefit section.
 */
export function savedAdjustedNetIncome(
  facts: ProfileFacts,
  taxYear: UkTaxYear,
  now?: Date,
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
