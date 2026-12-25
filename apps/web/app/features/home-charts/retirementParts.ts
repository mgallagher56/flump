import type { FeatureKey } from "@flump/api-contract";

/** The parts of the retirement plan that are open to the person. */
export const openRetirementParts = (features: ReadonlyArray<FeatureKey>) => ({
  countSpendingSteps: features.includes("retirementSpendingByAge"),
  countLifetimeIsaBonus: features.includes("retirementLifetimeIsa"),
  countFinalSalary: features.includes("retirementFinalSalary"),
});
