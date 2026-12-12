import type { FeatureState as FeatureStateValue } from "@flump/api-contract";
import { Check, Column, Entity, PrimaryColumn } from "typeorm";

/**
 * The rollout state the owner set for one area of Flump (FeatureStates1797200000000). An area with
 * no row takes its default from `features/feature-flags.ts`. No user id: testers are the beta
 * admins (`BETA_ADMIN_USER_IDS`). Read through FeatureStatesService, which reuses one read for 30
 * seconds.
 */
@Entity("feature_states")
@Check("CHK_feature_states_state", `"state" IN ('off', 'testers', 'on')`)
export class FeatureState {
  @PrimaryColumn({ name: "key", type: "varchar", length: 64 })
  key: string;

  @Column({ name: "state", type: "varchar", length: 8 })
  state: FeatureStateValue;

  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
