import { areaOfKey } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";

/**
 * The rollout flags as the web app sees them: the areas on for this person, or null when they could
 * not be read. Null shows everything the person chose; the backend still refuses an area that is
 * off, so the app never has to guess right for safety, only for tidiness.
 */
export type RolloutFeatures = ReadonlyArray<FeatureKey> | null;

/** Whether an area is on. With the flags unknown (null), every area counts as on. */
export function isFeatureOn(features: RolloutFeatures, key: FeatureKey): boolean {
  return features === null || features.includes(key);
}

/**
 * The pages and switches to show: the person's choice less any whose area is off. A key this app
 * does not know passes through unchanged.
 */
export function shownPages<K extends string>(
  enabledPages: ReadonlyArray<K>,
  features: RolloutFeatures,
): Array<K> {
  return enabledPages.filter((key) => {
    const area = areaOfKey(key);
    return area === undefined || isFeatureOn(features, area);
  });
}
