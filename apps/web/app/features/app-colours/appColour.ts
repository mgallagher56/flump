import { resolveAppColour } from "@flump/api-contract";
import type { AppColourKey } from "@flump/api-contract";
import type { UserProfile } from "~/hooks/useUserProfile";
import type { RolloutFeatures } from "~/utils/rollout";

/**
 * Whether app colours are open to this person: their own area and Flump Plus, both known to be open.
 * An area nobody has yet, so with the flags unknown nothing of theirs is missing.
 */
export const appColoursOpen = (features: RolloutFeatures | undefined): boolean =>
  Boolean(features?.includes("appColours") && features.includes("plus"));

/** The colour the app shows, or null for mint. A saved one waits, unshown, while there is no Plus. */
export const shownAppColour = (
  profile: Pick<UserProfile, "appColour" | "plusLook"> | null | undefined,
): AppColourKey | null => (profile?.plusLook ? resolveAppColour(profile.appColour) : null);
