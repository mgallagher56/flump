import { accountCategory } from "./account-category.js";
import type { AccountCategoryInput } from "./account-category.js";
import { isHomeAccount } from "./onboarding-held.js";
import {
  deriveOnboardingSummary,
  draftFromValues,
  INITIAL_VALUES,
  valuesFromProfile,
} from "./onboarding.js";
import type {
  OnboardingProfilePatch,
  OnboardingProfileSnapshot,
  OnboardingSummary,
  OnboardingValues,
} from "./onboarding.js";
import type { UkTaxYear } from "./types.js";

export type LeftOutValues = Pick<
  OnboardingValues,
  "age" | "grossSalary" | "monthlyTakeHome" | "taxRegion"
>;

export const NO_LEFT_OUT_VALUES: LeftOutValues = {
  age: null,
  grossSalary: null,
  monthlyTakeHome: null,
  taxRegion: null,
};

/** The answers typed after the file, as set-up's own, so both ways of setting up save alike. */
export const leftOutAsAnswers = (typed: LeftOutValues, ukRules: boolean): OnboardingValues => ({
  ...INITIAL_VALUES,
  ...typed,
  incomeMode: ukRules ? "gross" : "net",
});

/** What the last step saves: only what was typed, so nothing the file brought is cleared. */
export const leftOutProfileUpdate = (
  typed: LeftOutValues,
  ukRules: boolean,
  now?: Date,
): OnboardingProfilePatch => draftFromValues(leftOutAsAnswers(typed, ukRules), { now });

/** The last step's total: what was typed, over the answers already saved, as the file may hold some. */
export function leftOutSummary(
  typed: LeftOutValues,
  profile: OnboardingProfileSnapshot | null | undefined,
  { ukRules, taxYear }: { ukRules: boolean; taxYear?: UkTaxYear },
): { values: OnboardingValues; summary: OnboardingSummary } {
  const saved = valuesFromProfile(profile && { ...profile, onboardingCompleted: false });
  const values: OnboardingValues = {
    ...saved,
    age: typed.age ?? saved.age,
    grossSalary: typed.grossSalary ?? saved.grossSalary,
    monthlyTakeHome: typed.monthlyTakeHome ?? saved.monthlyTakeHome,
    taxRegion: typed.taxRegion ?? saved.taxRegion,
    pensionPercent: profile?.pensionPercent ?? null,
    isSalarySacrifice: profile?.isSalarySacrifice ?? null,
    incomeMode: ukRules ? "gross" : "net",
  };
  const studentLoanPlans = profile?.studentLoanPlans;
  return {
    values,
    summary: deriveOnboardingSummary(values, { ukRules, taxYear, studentLoanPlans }),
  };
}

/** The take-home pay to add to the budget, or 0 when no pay was typed: the file's own line stands. */
export const leftOutTakeHome = (
  typed: LeftOutValues,
  profile: OnboardingProfileSnapshot | null | undefined,
  rules: { ukRules: boolean; taxYear?: UkTaxYear },
): number =>
  typed.grossSalary === null && typed.monthlyTakeHome === null
    ? 0
    : leftOutSummary(typed, profile, rules).summary.monthlyTakeHome;

/** The accounts a file brought, as the answers that switch on their pages (`inferModules`). */
export function answersFromAccounts(
  accounts: ReadonlyArray<AccountCategoryInput & { accountSubtype?: string | null }>,
): Pick<OnboardingValues, "pensionPot" | "unsecuredDebt" | "propertyValue" | "mortgageBalance"> {
  const held = (is: (category: ReturnType<typeof accountCategory>) => boolean) =>
    accounts.some((account) => is(accountCategory(account))) ? 1 : null;
  return {
    pensionPot: held((category) => category === "pensions"),
    unsecuredDebt: held((category) => category === "debt"),
    propertyValue: accounts.some(isHomeAccount) ? 1 : null,
    mortgageBalance: held((category) => category === "mortgages"),
  };
}
