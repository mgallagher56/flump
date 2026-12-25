import type { FeatureKey } from "@flump/api-contract";
import { loadPublicFeatures } from "~/services/public-features.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { isFeatureOn } from "~/utils/rollout";

/** The areas on for whoever opens a private link: for this person when signed in, else for everyone. */
const readAreas = (accessToken: string | null | undefined, signal?: AbortSignal) =>
  accessToken ? loadRootFeatures(accessToken, signal) : loadPublicFeatures(signal);

/**
 * Whether an area is open to whoever opens a private link. Not known counts as closed, so no cookie
 * is set for a link nobody can use. While an area is open to testers only, a tester signs in before
 * opening a link.
 */
export async function isAreaOpen(
  area: FeatureKey,
  accessToken: string | null | undefined,
  signal?: AbortSignal,
): Promise<boolean> {
  const features = await readAreas(accessToken, signal);
  return features !== null && isFeatureOn(features, area);
}

/**
 * Whether an area is known to be off, where a link must not be lost while that is not known: the
 * list of areas cannot be read before the terms are agreed, or when the read fails. The backend
 * still refuses the link while the area is off.
 */
export async function isAreaKnownOff(
  area: FeatureKey,
  accessToken: string | null | undefined,
  signal?: AbortSignal,
): Promise<boolean> {
  return !isFeatureOn(await readAreas(accessToken, signal), area);
}
