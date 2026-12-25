import type { RolloutFeatures } from "~/utils/rollout";

export const CLEAR_VIEW_ROUTE = "/app/clear-view";

/** Whether the person has chosen Clear view. Loaders hold the profile loosely typed. */
export const choseClearView = (profile: unknown): boolean =>
  typeof profile === "object" &&
  profile !== null &&
  "clearView" in profile &&
  profile.clearView === true;

/**
 * Whether Home gives way to Clear view: the person chose it, and the area is known to be open. While
 * the areas cannot be read, Home shows, which has everything Clear view has.
 */
export function showsClearView(
  profile: unknown,
  features: RolloutFeatures | null | undefined,
): boolean {
  return choseClearView(profile) && features?.includes("clearView") === true;
}
