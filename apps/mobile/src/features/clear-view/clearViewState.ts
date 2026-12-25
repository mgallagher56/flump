import type { RolloutFeatures } from "../../data/features";
import type { AppProfile } from "../../data/profile";

/**
 * Whether Home gives way to Clear view, by web's rule (`clearViewRoute.ts`): the person chose it,
 * and the area is known to be open. `waiting` while a person who chose it waits for the first
 * answer on the areas (`usePhoneTabs().waiting`), so that Home's figures never flash first. If the
 * areas cannot be read, Home shows, which has everything Clear view has.
 */
export function clearViewState(
  profile: Pick<AppProfile, "clearView"> | null | undefined,
  features: RolloutFeatures,
  waiting: boolean,
): "shown" | "waiting" | "off" {
  if (profile?.clearView !== true) {
    return "off";
  }
  if (features?.includes("clearView")) {
    return "shown";
  }
  return features === null && waiting ? "waiting" : "off";
}
