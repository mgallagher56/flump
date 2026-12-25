import type { FeatureKey } from "@flump/api-contract";
import { loadPublicFeatures } from "~/services/public-features.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { isFeatureOn } from "~/utils/rollout";

/**
 * The areas on for whoever opens a private link. A signed-in person's own list cannot be read before
 * they agree the terms, so the list for everyone answers then.
 */
const readAreas = async (accessToken: string | null | undefined, signal?: AbortSignal) =>
  (accessToken ? await loadRootFeatures(accessToken, signal) : null) ??
  (await loadPublicFeatures(signal));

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
