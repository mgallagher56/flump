import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { PLANS_PHONE } from "../../../copy/plans";
import type { SavePlanResult } from "../../../data/savedPlans";

export function planSaveProblem(result: Exclude<SavePlanResult["result"], "saved">): string | null {
  switch (result) {
    case "atLimit":
      return null;
    case "offline":
      return PLAN_A_CHANGE.offline;
    case "conflict":
      return PLAN_A_CHANGE.conflict;
    case "gone":
      return PLANS_PHONE.deletedElsewhere;
    case "failed":
      return PLANS_PHONE.saveFailed;
  }
}
