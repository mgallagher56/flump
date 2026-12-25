import type { FeatureKey } from "@flump/api-contract";
import { loadPublicFeatures } from "~/services/public-features.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { isFeatureOn } from "~/utils/rollout";

/**
 * Whether an area is open to whoever opens a private link: to this person when signed in, else to
 * everyone. Not known counts as closed, so no cookie is set for a link nobody can use. While an area
 * is open to testers only, a tester signs in before opening a link.
 */
export async function isAreaOpen(
  area: FeatureKey,
  accessToken: string | null | undefined,
  signal?: AbortSignal,
): Promise<boolean> {
  const features = accessToken
    ? await loadRootFeatures(accessToken, signal)
    : await loadPublicFeatures(signal);
  return features !== null && isFeatureOn(features, area);
}
