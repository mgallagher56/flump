import type { FeatureReviewStep } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * One review step the owner recorded for an area of Flump (FeatureReviews1797300000000), such as
 * "copy checked on 3 December". Advisory: a missing step never stops a state change. `checkedBy`
 * is the name typed by the owner, not a user id. Read and written by FeatureAdminService.
 */
@Entity("feature_reviews")
@Index("IDX_feature_reviews_feature_key", ["featureKey"])
@Check(
  "CHK_feature_reviews_step",
  `"step" IN ('walkThrough', 'automatedTests', 'accessibility', 'copy', 'signOff', 'phoneOffline', 'testerWeek')`,
)
export class FeatureReview {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "feature_key", type: "varchar", length: 64 })
  featureKey: string;

  @Column({ name: "step", type: "varchar", length: 32 })
  step: FeatureReviewStep;

  @Column({ name: "checked_by", type: "varchar", length: 80 })
  checkedBy: string;

  @Column({ name: "checked_on", type: "date" })
  checkedOn: string;

  @Column({ name: "link", type: "varchar", length: 500, nullable: true })
  link: string | null;

  @Column({ name: "note", type: "varchar", length: 500, nullable: true })
  note: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
