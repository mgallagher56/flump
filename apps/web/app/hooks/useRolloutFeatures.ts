import { createContext, useContext } from "react";
import type { RolloutFeatures } from "~/utils/rollout";

/**
 * The rollout flags the root loader read for this person, provided by the app shell (null when
 * signed out, not read, or outside the shell such as in stories and component tests, which then
 * show every area).
 */
export const RolloutFeaturesContext = createContext<RolloutFeatures>(null);

/** The areas on for this person (rollout flags), or null when not known. */
export function useRolloutFeatures(): RolloutFeatures {
  return useContext(RolloutFeaturesContext);
}
