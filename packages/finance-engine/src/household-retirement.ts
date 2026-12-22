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
 *   that point, else their income once their pensions have joined, else their first year of
 *   retirement. Pots are drawn evenly in real terms, so a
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
  /**
   * The age the member's pensions join, when that is after they retire, and their income after
   * income tax from then; both null when pensions count from the start or never join the plan.
   */
  pensionStartAge: number | null;
  yearlyIncomeFromPensionAccessAgeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /** The member's State Pension age, or null when the State Pension is left out. */
  statePensionAge: number | null;
  /** The member's own State Pension a year, before tax, in today's prices; null when left out. */
  statePensionYearlyGbp: number | null;
}

/**
 * The household total once both members have retired: the members' figures added together. It
 * carries no age or date. It does not hide timing: a member who changes their own retirement age
 * and watches `fromLaterRetirement`, next to the other's retirement age, can work out roughly how
 * old the other member is.
 */
export interface HouseholdRetirementCombined {
  /** True when the members retire in different years, so the figure starts at the later one. */
  fromLaterRetirement: boolean;
  /** The members' after-tax incomes added together, per growth case. */
  yearlyIncomeAfterTaxGbp: RetirementGrowthBand<number>;
}

/**
 * Why a member has no income when the combined figure starts: `taxNotWorkedOut` when their
 * income tax could not be worked out (for example a Scottish taxpayer in a year with no Scottish
 * rates), `planEnded` when their plan has ended by the time the other member retires.
 */
export type HouseholdRetirementIncomeUnavailable = "planEnded" | "taxNotWorkedOut";

/** The household target compared with the combined figure. */
export interface HouseholdRetirementTargetComparison {
  yearlyGbp: number;
  /** Combined income less the target, per case (negative when below it); null with no total. */
  differenceGbp: RetirementGrowthBand<number> | null;
}

/**
 * One member's own figures as shown side by side: never merged, State Pension their own. The
 * income is the one in force when the combined figure starts, so the members' figures add up to
 * the combined one. No current age is sent, and no retirement age once it has passed (which would
 * be the current age), but the retirement age while it is ahead can let the other member work out
 * roughly how old this member is (see `HouseholdRetirementCombined`).
 */
export interface HouseholdRetirementMemberFigures {
  addedBy: "you" | "other";
  /** The member's retirement age while it is still ahead; null when `alreadyRetired`. */
  retirementAge: number | null;
  /** True when the member's retirement age is this year or has passed. */
  alreadyRetired: boolean;
  /**
   * Yearly income after the member's own income tax, in force when the combined figure starts;
   * null when their income tax could not be worked out or their plan has ended by then.
   */
  yearlyIncomeAfterTaxGbp: RetirementGrowthBand<number> | null;
  /** Why `yearlyIncomeAfterTaxGbp` is null; null when an income is given. */
  incomeUnavailable: HouseholdRetirementIncomeUnavailable | null;
  /** True when `yearlyIncomeAfterTaxGbp` includes the member's own State Pension. */
  includesStatePension: boolean;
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
    pensionStartAge:
      plan.estimatedYearlyIncomeFromPensionAccessAgeGbp === null
        ? null
        : plan.pensionAccess.startAge,
    yearlyIncomeFromPensionAccessAgeAfterTaxGbp:
      plan.estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp,
    statePensionAge: plan.statePension?.statePensionAge ?? null,
    statePensionYearlyGbp: plan.statePension ? plan.statePension.annualAmountGbp : null,
  };
}

interface IncomeInForce {
  income: RetirementGrowthBand<number> | null;
  incomeUnavailable: HouseholdRetirementIncomeUnavailable | null;
  includesStatePension: boolean;
}

/** The member's after-tax income at `age` and whether it includes their State Pension. */
function incomeAt(member: HouseholdRetirementMember, age: number): IncomeInForce {
  // Income tax is refused for the whole plan or not at all, so a null first-year figure means it
  // could not be worked out. That reason wins over a plan that has also ended.
  if (member.yearlyIncomeAfterTaxGbp === null) {
    return { income: null, incomeUnavailable: "taxNotWorkedOut", includesStatePension: false };
  }
  if (age >= member.planToAge) {
    return { income: null, incomeUnavailable: "planEnded", includesStatePension: false };
  }
  const statePensionAge = member.statePensionAge;
  const statePensionStarted = statePensionAge !== null && age >= statePensionAge;
  // Pensions join after the member retires, and nothing has started since: that year's income.
  if (
    member.pensionStartAge !== null &&
    age >= member.pensionStartAge &&
    member.yearlyIncomeFromPensionAccessAgeAfterTaxGbp !== null &&
    !(statePensionStarted && statePensionAge > member.pensionStartAge)
  ) {
    return {
      income: member.yearlyIncomeFromPensionAccessAgeAfterTaxGbp,
      incomeUnavailable: null,
      includesStatePension: statePensionStarted,
    };
  }
  if (statePensionStarted && member.yearlyIncomeFromStatePensionAgeAfterTaxGbp !== null) {
    return {
      income: member.yearlyIncomeFromStatePensionAgeAfterTaxGbp,
      incomeUnavailable: null,
      includesStatePension: true,
    };
  }
  // The first year of retirement holds the State Pension only when it had started by then.
  return {
    income: member.yearlyIncomeAfterTaxGbp,
    incomeUnavailable: null,
    includesStatePension: statePensionAge !== null && member.retirementAge >= statePensionAge,
  };
}

interface IncomesAtCombinedStart {
  incomes: Array<IncomeInForce>;
  fromLaterRetirement: boolean;
}

/** Each member's income in force when the last of them has retired, in the order given. */
function incomesAtCombinedStart(
  members: ReadonlyArray<HouseholdRetirementMember>,
): IncomesAtCombinedStart {
  const startsIn = members.map((m) => Math.max(0, m.retirementAge - m.currentAge));
  const yearsFromNow = Math.max(0, ...startsIn);
  return {
    incomes: members.map((m) => incomeAt(m, m.currentAge + yearsFromNow)),
    fromLaterRetirement: new Set(startsIn).size > 1,
  };
}

function combine(
  incomes: ReadonlyArray<IncomeInForce>,
  fromLaterRetirement: boolean,
): HouseholdRetirementCombined | null {
  const bands: Array<RetirementGrowthBand<number>> = [];
  for (const { income } of incomes) {
    if (income === null) {
      return null;
    }
    bands.push(income);
  }
  if (bands.length === 0) {
    return null;
  }
  return {
    fromLaterRetirement,
    yearlyIncomeAfterTaxGbp: bandOf((c) => bands.reduce((sum, band) => sum + band[c], 0)),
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
  const { incomes, fromLaterRetirement } = incomesAtCombinedStart(members);
  const combined = combine(incomes, fromLaterRetirement);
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
    members: members.map((m, i) => {
      // The builder lifts a past retirement age to the current age, so an age not ahead of now
      // would give the current age away.
      const alreadyRetired = m.retirementAge <= m.currentAge;
      return {
        addedBy: m.addedBy,
        retirementAge: alreadyRetired ? null : m.retirementAge,
        alreadyRetired,
        yearlyIncomeAfterTaxGbp: incomes[i]?.income ?? null,
        incomeUnavailable: incomes[i]?.incomeUnavailable ?? null,
        includesStatePension: incomes[i]?.includesStatePension ?? false,
        statePensionYearlyGbp: m.statePensionYearlyGbp,
      };
    }),
    combined,
    target,
  };
}
