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
 * set); household-retirement-rows.spec.ts checks the two give the same figures. Spending changes
 * (`spendingSteps`) are left out: the household's figures are for one target at every age. Final
 * salary pensions (`finalSalaryPensions`) are left out until the household view has words for them.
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
 * The member's own estimate from their saved rows, as their own Retirement page works it out, less
 * two dark areas it leaves out: spending changes and the Lifetime ISA bonus.
 */
export async function computeMemberRetirement(
  manager: EntityManager,
  userId: string,
  now: Date,
): Promise<RetirementComputed> {
  return computeRetirementPlan(
    retirementArgsFromRows(await loadRetirementRows(manager, userId), now),
  );
}
