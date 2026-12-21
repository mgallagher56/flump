import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { envAllows } from "../features/env-ceilings";
import { FeatureStatesService } from "../features/feature-states.service";

/**
 * Rollout flags for specs that build a service by hand: every area's flag is on, or only those
 * named off. The older switches still apply as ceilings (env-ceilings.ts), as in the real service.
 */
export class FakeFeatureStates extends FeatureStatesService {
  constructor(private readonly off: ReadonlySet<FeatureKey> = new Set()) {
    super(new DataSource({ type: "postgres" }));
  }
  override async isEnabled(key: FeatureKey, userId: string): Promise<boolean> {
    return !this.off.has(key) && envAllows(key, process.env, userId);
  }
  override async enabledFor(userId: string): Promise<Array<FeatureKey>> {
    return FEATURE_KEYS.filter((key) => !this.off.has(key) && envAllows(key, process.env, userId));
  }
  override async ukRulesFor(): Promise<boolean> {
    return true;
  }
}

/** Every area's flag on, as with no saved state. */
export const ALL_AREAS_ON = new FakeFeatureStates();
