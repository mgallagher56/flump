import type { EveryHomeChartRow } from "@flump/finance-engine/home-charts";
import type { RolloutFeatures } from "../../data/features";
import type { AppRetirementPlan } from "../../data/retirementPlan";

/** The retirement plan with the parts of it open to this person, or null when it could not be read. */
export const savedRetirement = (
  plan: AppRetirementPlan | null | undefined,
  features: RolloutFeatures,
): EveryHomeChartRow["retirement"] =>
  plan === undefined
    ? null
    : {
        plan,
        parts: {
          countSpendingSteps: features?.includes("retirementSpendingByAge") === true,
          countLifetimeIsaBonus: features?.includes("retirementLifetimeIsa") === true,
          countFinalSalary: features?.includes("retirementFinalSalary") === true,
        },
      };
