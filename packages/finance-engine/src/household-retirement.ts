import type { RetirementGrowthBand, RetirementPlanResult } from "./retirement.js";
import { roundPence } from "./uk-tax-year.js";

/**
 * Retirement for two (E34 C6, plan docs/audit/plans/E34-C4-C6-plan.md, PR 2). Pure: it adds up
 * estimates each member already worked out on their own saved rows, and works out no tax itself.
 *
 * - Tax stays per person: each member's figure is already after their own income tax, so the
 *   household figure is a plain sum per growth case. Nothing here taxes a combined income.
 * - State Pension stays per person: it is never pooled into one household amount.
 * - Different retirement times: the combined figure starts only once both members have retired,
 *   at the later of the two, and says so (`fromLaterRetirement`). Each member's figure is the one
 *   in force then: their income from State Pension age once their State Pension has started by
 *   that point, else their first year of retirement. Pots are drawn evenly in real terms, so a
 *   member's income is the same in every year of the same phase.
 * - No combined figure when a member's income tax could not be worked out (a before-tax figure
 *   cannot be added to an after-tax one), or when a member's plan has ended by the time the other
 *   retires (their pots are spent, so their first-year figure no longer holds).
 * - One member only: the combined figure is that member's own, from their own retirement.
 * - Only members who share their estimate are passed in, so nothing here can tell "does not
 *   share" from "has no plan" (G3).
 */

/** One member's own estimate, as the household figure reads it. */
export interface HouseholdRetirementMember {
  addedBy: "you" | "other";
  currentAge: number;
  retirementAge: number;
  planToAge: number;
  /** Income in the first year of retirement, after the member's own income tax; null if refused. */
  yearlyIncomeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /** Income from State Pension age, after income tax; null when left out or tax is refused. */
  yearlyIncomeFromStatePensionAgeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /** The member's State Pension age, or null when the State Pension is left out. */
  statePensionAge: number | null;
  /** The member's own State Pension a year, before tax, in today's prices; null when left out. */
  statePensionYearlyGbp: number | null;
}

/** The household total once both members have retired. */
export interface HouseholdRetirementCombined {
  /** Whole years from now until the later member's retirement (0 when it has already begun). */
  yearsFromNow: number;
  /** Each member's age when the combined figure starts, in the order given. */
  ages: Array<{ addedBy: "you" | "other"; age: number }>;
  /** True when the members retire in different years, so the figure starts at the later one. */
  fromLaterRetirement: boolean;
  /** The members' after-tax incomes added together, per growth case. */
  yearlyIncomeAfterTaxGbp: RetirementGrowthBand<number>;
}

/** The household target compared with the combined figure. */
export interface HouseholdRetirementTargetComparison {
  yearlyGbp: number;
  /** Combined income less the target, per case (negative when below it); null with no total. */
  differenceGbp: RetirementGrowthBand<number> | null;
}

/** One member's own figures as shown side by side: never merged, State Pension their own. */
export interface HouseholdRetirementMemberFigures {
  addedBy: "you" | "other";
  fromAge: number;
  yearlyIncomeAfterTaxGbp: RetirementGrowthBand<number> | null;
  statePensionYearlyGbp: number | null;
}

export interface HouseholdRetirementResult {
  members: Array<HouseholdRetirementMemberFigures>;
  combined: HouseholdRetirementCombined | null;
  target: HouseholdRetirementTargetComparison | null;
}

const CASES = ["lower", "middle", "higher"] as const;

const bandOf = (value: (c: (typeof CASES)[number]) => number): RetirementGrowthBand<number> => ({
  lower: roundPence(value("lower")),
  middle: roundPence(value("middle")),
  higher: roundPence(value("higher")),
});

/** One member's figures from their own computed plan (`computeRetirementPlan`). */
export function householdRetirementMemberFromPlan(
  addedBy: "you" | "other",
  plan: RetirementPlanResult,
): HouseholdRetirementMember {
  return {
    addedBy,
    currentAge: plan.currentAge,
    retirementAge: plan.retirementAge,
    planToAge: plan.planToAge,
    yearlyIncomeAfterTaxGbp: plan.estimatedYearlyIncomeAfterTaxGbp,
    yearlyIncomeFromStatePensionAgeAfterTaxGbp:
      plan.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp,
    statePensionAge: plan.statePension?.statePensionAge ?? null,
    statePensionYearlyGbp: plan.statePension ? plan.statePension.annualAmountGbp : null,
  };
}

/** The member's after-tax income at `age`, or null when it cannot be given. */
function incomeAt(
  member: HouseholdRetirementMember,
  age: number,
): RetirementGrowthBand<number> | null {
  if (member.yearlyIncomeAfterTaxGbp === null || age >= member.planToAge) {
    return null;
  }
  const statePensionStarted = member.statePensionAge !== null && age >= member.statePensionAge;
  if (statePensionStarted && member.yearlyIncomeFromStatePensionAgeAfterTaxGbp !== null) {
    return member.yearlyIncomeFromStatePensionAgeAfterTaxGbp;
  }
  return member.yearlyIncomeAfterTaxGbp;
}

function combine(
  members: ReadonlyArray<HouseholdRetirementMember>,
): HouseholdRetirementCombined | null {
  if (members.length === 0) {
    return null;
  }
  const startsIn = members.map((m) => Math.max(0, m.retirementAge - m.currentAge));
  const yearsFromNow = Math.max(...startsIn);
  const ages = members.map((m) => ({ addedBy: m.addedBy, age: m.currentAge + yearsFromNow }));
  const incomes: Array<RetirementGrowthBand<number>> = [];
  for (const member of members) {
    const income = incomeAt(member, member.currentAge + yearsFromNow);
    if (income === null) {
      return null;
    }
    incomes.push(income);
  }
  return {
    yearsFromNow,
    ages,
    fromLaterRetirement: new Set(startsIn).size > 1,
    yearlyIncomeAfterTaxGbp: bandOf((c) => incomes.reduce((sum, band) => sum + band[c], 0)),
  };
}

/**
 * The household's combined retirement income and its comparison with the household target. The
 * members are only those who share their estimate; the target is the household's own yearly
 * figure, or null when neither member has set one.
 */
export function combineHouseholdRetirement(
  members: ReadonlyArray<HouseholdRetirementMember>,
  targetYearlyGbp: number | null,
): HouseholdRetirementResult {
  const combined = combine(members);
  const target =
    targetYearlyGbp === null
      ? null
      : {
          yearlyGbp: targetYearlyGbp,
          differenceGbp: combined
            ? bandOf((c) => combined.yearlyIncomeAfterTaxGbp[c] - targetYearlyGbp)
            : null,
        };
  return {
    members: members.map((m) => ({
      addedBy: m.addedBy,
      fromAge: m.retirementAge,
      yearlyIncomeAfterTaxGbp: m.yearlyIncomeAfterTaxGbp,
      statePensionYearlyGbp: m.statePensionYearlyGbp,
    })),
    combined,
    target,
  };
}
