import { ENTITLEMENT_PLANS, ENTITLEMENT_SOURCES, ENTITLEMENT_STATUSES } from "@flump/api-contract";
import type { EntitlementPlan, EntitlementSource, EntitlementStatus } from "@flump/api-contract";
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

/**
 * Grants Flump Plus access for a user from a billing provider or manual grant.
 * Unique per `(source, provider_ref)` so webhook upserts are idempotent.
 */
@Entity("entitlement_grants")
@Index("IDX_entitlement_grants_user_status", ["userId", "status"])
@Index("UQ_entitlement_grants_source_provider_ref", ["source", "providerRef"], { unique: true })
@Check(
  "CHK_entitlement_grants_enums",
  `"source" IN (${ENTITLEMENT_SOURCES.map((s) => `'${s}'`).join(", ")}) AND "plan" IN (${ENTITLEMENT_PLANS.map((p) => `'${p}'`).join(", ")}) AND "status" IN (${ENTITLEMENT_STATUSES.map((s) => `'${s}'`).join(", ")})`,
)
@Check(
  "CHK_entitlement_grants_period_end",
  `"current_period_end" IS NOT NULL OR "plan" IN ('lifetime', 'manual')`,
)
export class EntitlementGrant {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "varchar", length: 16 })
  source: EntitlementSource;

  @Column({ type: "varchar", length: 16 })
  plan: EntitlementPlan;

  @Column({ name: "provider_ref", type: "varchar", length: 255 })
  providerRef: string;

  @Column({ type: "varchar", length: 16 })
  status: EntitlementStatus;

  /** End of current billing period in UTC; null for lifetime grants. */
  @Column({ name: "current_period_end", type: "timestamptz", nullable: true })
  currentPeriodEnd: Date | null;

  @Column({ name: "ended_reason", type: "varchar", length: 64, nullable: true })
  endedReason: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
