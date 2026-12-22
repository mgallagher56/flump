import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { isFeatureOn } from "~/utils/rollout";

/**
 * Whether the Flump Plus area is on for this person (rollout flags). Every Plus surface (the Plus
 * page, the return page, the plan in Settings and each prompt) renders nothing while it is off,
 * so the app looks as it did before Plus. Unknown flags count as on, as for every area.
 */
export function usePlusOn(): boolean {
  return isFeatureOn(useRolloutFeatures(), "plus");
}

/**
 * Whether the plan for two is on sale to this person (the `plusForTwo` flag). Unlike an area, unknown
 * flags count as off: nobody should be shown a price the backend may refuse. The ways out of a plan
 * for two do not ask this.
 */
export function usePlusForTwoOn(): boolean {
  return useRolloutFeatures()?.includes("plusForTwo") ?? false;
}
