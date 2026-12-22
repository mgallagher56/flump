/**
 * Future-dated rules (E25-T7). Policy for a year that is not yet a supported tax year.
 *
 * A scheduled rule is applied only when a scenario asks for it by id (`UkIncomeScenario.scheduledRules`),
 * never implicitly, and every result that uses one carries the "scheduledRuleIllustration" assumption so
 * the UI labels it as an illustration at the current rates year. The status is "enacted-regulations-pending"
 * while an Act has Royal Assent but the regulations that set the detail are not made; the owner rechecks it
 * before each release (E25 plan, OWNER STEPS 3).
 */

export type UkScheduledRuleId = "ni.salarySacrificePensionCap2029";

export interface UkScheduledRule {
  id: UkScheduledRuleId;
  /** ISO date the rule takes effect from. */
  effectiveFrom: string;
  status: "enacted-regulations-pending";
  /** Salary sacrifice into a pension above this many pounds a year stays liable to NI. */
  capGbp: number;
  /** The Act the figure was read from. */
  source: string;
  /** Always "UNVERIFIED: ..." while the regulations are pending. */
  note: string;
}

export const UK_SCHEDULED_RULES: Record<UkScheduledRuleId, UkScheduledRule> = {
  "ni.salarySacrificePensionCap2029": {
    id: "ni.salarySacrificePensionCap2029",
    effectiveFrom: "2029-04-06",
    status: "enacted-regulations-pending",
    capGbp: 2000,
    source: "https://www.legislation.gov.uk/ukpga/2026/15/enacted",
    note: "UNVERIFIED: an Act of 29 April 2026 (2026 c. 15) gives the power and sets the first limit at 2,000 for 2029-30; the regulations that apply it are not made yet. Employee and employer NI apply to pension salary sacrifice above 2,000 a year; the student loan treatment is not yet known and is left unchanged.",
  },
};

export const UK_SCHEDULED_RULE_IDS: ReadonlyArray<UkScheduledRuleId> = /* @__PURE__ */ Object.keys(
  UK_SCHEDULED_RULES,
) as Array<UkScheduledRuleId>;

/** Sacrifice above the 2029 cap, which the rule adds back to NI-able pay. Never negative. */
export function salarySacrificeAboveCap(sacrifice: number, rule: UkScheduledRule): number {
  return Math.max(0, (Number.isFinite(sacrifice) ? sacrifice : 0) - rule.capGbp);
}
