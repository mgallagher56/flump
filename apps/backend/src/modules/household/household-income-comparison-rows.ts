import { profileFactsFromProfile } from "@flump/finance-engine";
import type { ProfileFacts } from "@flump/finance-engine";
import type { EntityManager } from "typeorm";
import { UserProfile } from "../../entities/user-profile.entity";

/**
 * The profile facts a take-home scenario reads (incomeScenarioFromFacts), and nothing else of the
 * profile: no Budget line, account or other figure.
 */
const PROFILE_COLUMNS = {
  employmentType: true,
  annualSalary: true,
  pensionPercent: true,
  isSalarySacrifice: true,
  taxRegion: true,
  studentLoanPlans: true,
} as const;

/**
 * One member's saved profile facts for the Child Benefit income comparison (E34 C6), read in the
 * caller's transaction and filtered by that member's id in SQL. Read only: a member with no profile
 * reads as one with no salary, so the comparison gives no answer. Called only for the pair
 * householdIncomeComparisonSources allows.
 */
export async function loadIncomeComparisonFacts(
  manager: EntityManager,
  userId: string,
): Promise<ProfileFacts> {
  const profile = await manager
    .getRepository(UserProfile)
    .findOne({ where: { userId }, select: PROFILE_COLUMNS });
  if (!profile) {
    return profileFactsFromProfile(null);
  }
  // Only the columns read above; an unanswered one stays unanswered (the engine never invents one).
  return profileFactsFromProfile({
    annualSalary: profile.annualSalary ?? undefined,
    employmentType: profile.employmentType ?? undefined,
    pensionPercent: profile.pensionPercent ?? undefined,
    isSalarySacrifice: profile.isSalarySacrifice ?? undefined,
    taxRegion: profile.taxRegion ?? undefined,
    studentLoanPlans: profile.studentLoanPlans ?? undefined,
  });
}
