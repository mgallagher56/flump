import type { FeatureKey } from "@flump/api-contract";
import { computeRetirementPlan, retirementArgsFromRows } from "@flump/finance-engine/retirement";
import type {
  RetirementComputed,
  RetirementPageRows,
  RetirementSavedPlanInput,
} from "@flump/finance-engine/retirement";
import { IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { UserProfile } from "../../entities/user-profile.entity";

/** The profile facts the retirement plan reads, and nothing else of the profile. */
const PROFILE_COLUMNS = {
  birthYear: true,
  housingStatus: true,
  monthlyHousingCost: true,
  employmentType: true,
  annualSalary: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  taxRegion: true,
} as const;

/**
 * A saved plan row as the engine's builder reads it. The engine fills the same defaults the
 * retirement module's `savedPlanInputFromRow` does (2%, 5%, 8% growth and 2% inflation when not
 * set); household-retirement-rows.spec.ts checks the two give the same figures.
 */
const savedPlan = (row: RetirementPlan): RetirementSavedPlanInput => ({
  retirementAge: row.retirementAge,
  planToAge: row.planToAge,
  target: row.target,
  housingOverride: row.housingOverride,
  statePensionAge: row.statePensionAge,
  statePensionAnnualForecastGbp: row.statePensionAnnualForecastGbp,
  statePensionQualifyingYears: row.statePensionQualifyingYears,
  growthRates: row.growthRates,
  inflationRate: row.inflationRate,
  cashSavingsNominalRate: row.cashSavingsNominalRate,
  realRentGrowthRate: row.realRentGrowthRate,
  excludedAccountIds: row.excludedAccountIds,
  spendingSteps: row.spendingSteps,
  finalSalaryPensions: row.finalSalaryPensions,
});

/**
 * One member's saved rows for the retirement plan, read in the caller's transaction: their profile
 * facts, accounts, budget lines and saved plan, each filtered by that member's id in SQL. Read only:
 * nothing is created for a member with no profile or no plan (no plan reads as no estimate, as on
 * their own Retirement page). Called only for a member householdRetirementSources allows.
 */
export async function loadRetirementRows(
  manager: EntityManager,
  userId: string,
): Promise<RetirementPageRows> {
  const profile = await manager
    .getRepository(UserProfile)
    .findOne({ where: { userId }, select: PROFILE_COLUMNS });
  const accounts = await manager
    .getRepository(Account)
    .find({ where: { userId, closedOn: IsNull() }, order: { createdAt: "ASC" } });
  const budgetEntries = await manager
    .getRepository(BudgetEntry)
    .find({ where: { userId }, order: { createdAt: "ASC" } });
  const plan = await manager.getRepository(RetirementPlan).findOne({ where: { userId } });
  return {
    userProfile: profile,
    accounts,
    budgetEntries,
    retirementPlan: plan ? savedPlan(plan) : null,
  };
}

/**
 * The member's own estimate from their saved rows, as their own Retirement page works it out:
 * `features` are the areas on for that member, so each part of the estimate is counted here exactly
 * when it is counted there.
 */
export function computeMemberRetirement(
  rows: RetirementPageRows,
  features: ReadonlyArray<FeatureKey>,
  now: Date,
): RetirementComputed {
  return computeRetirementPlan({
    ...retirementArgsFromRows(rows, now),
    countSpendingSteps: features.includes("retirementSpendingByAge"),
    countLifetimeIsaBonus: features.includes("retirementLifetimeIsa"),
    countFinalSalary: features.includes("retirementFinalSalary"),
  });
}
