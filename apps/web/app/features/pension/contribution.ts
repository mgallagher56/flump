/**
 * The Pension page's and Profile's contribution words. The contribution rules and phrases the
 * Retirement planner shares (`MAX_CONTRIBUTION_PERCENT`, `savedPensionRate`, the four phrases)
 * live in the engine's Pension page (`pension-page.ts`, E12 S12), so the mobile app gives the same
 * answers.
 */
import { currencySymbol, currencyWords } from "@flump/format";

/** Shown wherever a pension answer has not been given (owner decision 3). Never 0 or 5%. */
export const NOT_SET = "Not set";

/**
 * How a contribution is entered or shown. The profile stores the percentage only; pounds a month
 * are worked out from it and the saved salary by the finance engine
 * (`contributionMonthlyFromPercent`, `contributionPercentFromMonthly`).
 */
export type ContributionUnit = "percent" | "monthly";

/** The one switch between the two forms (the shared Tabs), on the Profile page. */
export const CONTRIBUTION_UNIT_LABEL = "Enter pension contributions as";
export const contributionUnitItems = (): Array<{ value: ContributionUnit; label: string }> => [
  { value: "percent", label: "% of salary" },
  { value: "monthly", label: `${currencySymbol()} a month` },
];

/** Why "£ a month" is off: pounds turn into the stored percentage only with a saved salary. */
export const noSalaryForMonthly = () => `Add your salary to enter ${currencyWords()} a month.`;
