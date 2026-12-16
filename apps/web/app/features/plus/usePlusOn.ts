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
