import { CHANGE_KIND_FEATURE, ChangeKind } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { featureDisabledException } from "./feature-gate.interceptor";
import type { FeatureStatesService } from "./feature-states.service";

/**
 * Refuses with 404 `feature_disabled` when any of these change kinds writes to an area that is off
 * for the caller. Change sets reach several areas through one route (`imports/:id/commit`) and
 * through Connect AI's `stage_changes`, which the route gate cannot see, so ImportsService asks
 * here at both.
 */
export async function assertChangeAreasOn(
  features: FeatureStatesService,
  userId: string,
  kinds: Iterable<string>,
): Promise<void> {
  const areas = new Set<FeatureKey>();
  for (const kind of kinds) {
    // An unknown kind is refused per change by the stage's own validation; it reaches no area.
    const parsed = ChangeKind.safeParse(kind);
    const area = parsed.success ? CHANGE_KIND_FEATURE[parsed.data] : null;
    if (area !== null) {
      areas.add(area);
    }
  }
  await assertAreasOn(features, userId, areas);
}

export async function assertAreasOn(
  features: FeatureStatesService,
  userId: string,
  areas: Iterable<FeatureKey>,
): Promise<void> {
  for (const area of new Set(areas)) {
    if (!(await features.isEnabled(area, userId))) {
      throw featureDisabledException();
    }
  }
}
