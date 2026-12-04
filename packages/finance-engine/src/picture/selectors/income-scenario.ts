import type { UkTaxYear } from "../../types.js";
import type { UkIncomeScenario } from "../../uk-take-home-core.js";
import type { UkStudentLoanPlanKey } from "../../uk-tax-year.js";
import { toStudentLoanPlanKey } from "../../uk-tax.js";
import type { FactKey, ProfileFacts } from "../input.js";

/**
 * Saved profile facts as a take-home scenario, on the take-home core alone, so the mobile app's
 * pension entry can build one without the vector catalogue (E12 S12). Moved from
 * `marginal-rate.ts`, which re-exports it.
 */

const UNDERGRADUATE_ORDER: ReadonlyArray<UkStudentLoanPlanKey> = [
  "plan1",
  "plan2",
  "plan4",
  "plan5",
  "postgrad",
];

interface IncomeScenarioFromFacts {
  scenario: UkIncomeScenario;
  missing: Array<FactKey>;
}

/**
 * The E25 engine scenario for saved profile facts: salary, region, pension percent (salary sacrifice
 * or net pay, as saved) and student loan plans, plus the facts still missing for it.
 */
export function incomeScenarioFromFacts(
  facts: ProfileFacts,
  opts: { taxYear?: UkTaxYear } = {},
): IncomeScenarioFromFacts {
  const missing: Array<FactKey> = [];
  if (facts.annualSalary === null || !(facts.annualSalary > 0)) {
    missing.push("annualSalary");
  }
  // The core works out PAYE pay; self-employed profits are not modelled here.
  if (facts.employmentType !== "employed") {
    missing.push("employmentType");
  }
  if (facts.pensionPercent === null) {
    missing.push("pensionPercent");
  }
  if (facts.isSalarySacrifice === null) {
    missing.push("isSalarySacrifice");
  }

  const picked = new Set(
    (facts.studentLoanPlans ?? [])
      .map((p) => toStudentLoanPlanKey(p))
      .filter((k): k is UkStudentLoanPlanKey => k !== undefined),
  );
  const studentLoans = UNDERGRADUATE_ORDER.filter((k) => picked.has(k));
  const pct = Math.max(0, facts.pensionPercent ?? 0);
  // Optional parts are left off (never set to undefined), so the engine labels an assumption itself.
  const scenario: UkIncomeScenario = { salary: Math.max(0, facts.annualSalary ?? 0) };
  if (opts.taxYear) {
    scenario.taxYear = opts.taxYear;
  }
  // An unanswered region is left out, so the engine labels the assumption itself.
  if (facts.taxRegion !== null) {
    scenario.region = facts.taxRegion === "SCOTLAND" ? "SCOTLAND" : "ENGLAND_NI_WALES";
  }
  // The saved method is kept even at 0%, so an extra contribution is modelled the way it is paid.
  if (facts.isSalarySacrifice !== null) {
    scenario.pension = { method: facts.isSalarySacrifice ? "salary-sacrifice" : "net-pay", pct };
  }
  if (studentLoans.length > 0) {
    scenario.studentLoans = studentLoans;
  }
  return { scenario, missing };
}
