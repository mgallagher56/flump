import { workplacePensionFromProfile, workplaceSalaryNotSet } from "@flump/finance-engine";
import type {
  BudgetEntryItem,
  BuildRetirementPlanInputArgs,
  RawAccount,
  RetirementSavedPlanInput,
  WorkplacePensionInput,
} from "@flump/finance-engine";

/** The saved data the retirement route loads, as plain values. */
export interface RetirementLoaderData {
  userProfile: {
    birthYear?: number | null;
    housingStatus?: string | null;
    monthlyHousingCost?: number | null;
    /** Saved employment type: self-employed or other has no workplace pension. */
    employmentType?: string | null;
    /** Saved workplace pension facts, from the Pension page's details. */
    annualSalary?: number | null;
    pensionPercent?: number | null;
    pensionEmployerPercent?: number | null;
    isSalarySacrifice?: boolean | null;
    isSalarySacrificeEmployerNi?: boolean | null;
    /** Saved tax region, for income tax in retirement (Scotland has its own bands). */
    taxRegion?: string | null;
  } | null;
  accounts: ReadonlyArray<RawAccount>;
  budgetEntries: ReadonlyArray<BudgetEntryItem>;
  retirementPlan: RetirementSavedPlanInput | null;
}

const EMPLOYMENT_TYPES = ["employed", "self-employed", "other"] as const;

/**
 * The saved workplace pension from the profile's pension fields, or null without a salary or for
 * a self-employed or other employment type.
 */
function workplacePensionFromLoader(
  profile: RetirementLoaderData["userProfile"],
): WorkplacePensionInput | null {
  if (!profile) {
    return null;
  }
  const employmentType = EMPLOYMENT_TYPES.find((type) => type === profile.employmentType) ?? null;
  return workplacePensionFromProfile({
    employmentType,
    annualSalary: profile.annualSalary ?? null,
    pensionPercent: profile.pensionPercent ?? undefined,
    pensionEmployerPercent: profile.pensionEmployerPercent ?? undefined,
    isSalarySacrifice: profile.isSalarySacrifice ?? undefined,
    isSalarySacrificeEmployerNi: profile.isSalarySacrificeEmployerNi ?? undefined,
  });
}

/** True when a workplace pension rate is saved but no salary is (the engine's one rule). */
export function workplaceSalaryNotSetFromLoader(
  profile: RetirementLoaderData["userProfile"],
): boolean {
  if (!profile) {
    return false;
  }
  const employmentType = EMPLOYMENT_TYPES.find((type) => type === profile.employmentType) ?? null;
  return workplaceSalaryNotSet({
    employmentType,
    annualSalary: profile.annualSalary ?? null,
    pensionPercent: profile.pensionPercent ?? null,
    pensionEmployerPercent: profile.pensionEmployerPercent ?? null,
  });
}

/**
 * The web page's mapping into the shared engine builder (`buildRetirementPlanInput`). The MCP
 * tools use `retirementArgsFromContextInput` over the same saved data; a parity test keeps the two
 * giving identical figures.
 */
export function retirementArgsFromLoader(
  data: RetirementLoaderData,
  now: Date,
): BuildRetirementPlanInputArgs {
  const birthYear = data.userProfile?.birthYear;
  return {
    plan: data.retirementPlan,
    birthYear: typeof birthYear === "number" && Number.isInteger(birthYear) ? birthYear : null,
    now,
    housingStatus: data.userProfile?.housingStatus ?? null,
    monthlyHousingCostGbp: data.userProfile?.monthlyHousingCost ?? null,
    accounts: data.accounts,
    budgetEntries: data.budgetEntries,
    workplacePension: workplacePensionFromLoader(data.userProfile),
    taxRegion: data.userProfile?.taxRegion ?? null,
  };
}

/** True when the saved employment type is self-employed (E33 S7, the self-employed view). */
export function isSelfEmployedFromLoader(profile: RetirementLoaderData["userProfile"]): boolean {
  return profile?.employmentType === "self-employed";
}
