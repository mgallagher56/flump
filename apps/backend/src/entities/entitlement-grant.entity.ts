import { ENTITLEMENT_PLANS, ENTITLEMENT_SOURCES, ENTITLEMENT_STATUSES } from "@flump/api-contract";
import type {
  EntitlementPlan,
  EntitlementSource,
  EntitlementStatus,
  PlanPeople,
} from "@flump/api-contract";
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
  "CHK_entitlement_grants_people",
  `"people" = 1 OR ("people" = 2 AND "plan" IN ('monthly', 'annual'))`,
)
@Check("CHK_entitlement_grants_period_end", `"current_period_end" IS NOT NULL OR "plan" = 'manual'`)
export class EntitlementGrant {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "varchar", length: 16 })
  source: EntitlementSource;

  @Column({ type: "varchar", length: 16 })
  plan: EntitlementPlan;

  /**
   * How many people the plan covers. For 2, the person in `plus_members` whose payer is `user_id`
   * has Plus from this grant too.
   */
  @Column({ type: "smallint", default: 1 })
  people: PlanPeople;

  @Column({ name: "provider_ref", type: "varchar", length: 255 })
  providerRef: string;

  @Column({ type: "varchar", length: 16 })
  status: EntitlementStatus;

  /** End of current billing period in UTC; null for manual grants with no end. */
  @Column({ name: "current_period_end", type: "timestamptz", nullable: true })
  currentPeriodEnd: Date | null;

  /**
   * App Store and Google Play: when the purchase last applied here was made, so a late event of a
   * plan the person has since changed is told apart. Null for Stripe, whose state is re-read.
   */
  @Column({ name: "purchased_at", type: "timestamptz", nullable: true })
  purchasedAt: Date | null;

  /**
   * App Store and Google Play: when the last refund of this purchase, or the reversal of one, was
   * made, so the two take effect in that order however they arrive.
   */
  @Column({ name: "refund_decided_at", type: "timestamptz", nullable: true })
  refundDecidedAt: Date | null;

  /** App Store and Google Play: when the newest event that named the owner was made. */
  @Column({ name: "attributed_at", type: "timestamptz", nullable: true })
  attributedAt: Date | null;

  @Column({ name: "ended_reason", type: "varchar", length: 64, nullable: true })
  endedReason: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
