import type { RolloutFeatures } from "../../data/features";
import type { AppProfile } from "../../data/profile";

/**
 * Whether Home gives way to Clear view, by web's rule (`clearViewRoute.ts`): the person chose it,
 * and the area is known to be open. While the areas are not known, Home shows, which has everything
 * Clear view has.
 */
export function showsClearView(
  profile: Pick<AppProfile, "clearView"> | null | undefined,
  features: RolloutFeatures,
): boolean {
  return profile?.clearView === true && features?.includes("clearView") === true;
}
