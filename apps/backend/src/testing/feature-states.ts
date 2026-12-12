import type { FeatureKey } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { FeatureStatesService } from "../features/feature-states.service";

/** Rollout flags for specs that build a service by hand: every area is on, or only those named off. */
export class FakeFeatureStates extends FeatureStatesService {
  constructor(private readonly off: ReadonlySet<FeatureKey> = new Set()) {
    super(new DataSource({ type: "postgres" }));
  }
  override async isEnabled(key: FeatureKey): Promise<boolean> {
    return !this.off.has(key);
  }
}

/** Every area on, as with no saved state. */
export const ALL_AREAS_ON = new FakeFeatureStates();
