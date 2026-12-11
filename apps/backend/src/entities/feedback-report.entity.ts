import type { FeedbackKind, FeedbackPlatform, FeedbackStatus } from "@flump/api-contract";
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
 * A note a signed-in person sent with "Send feedback" (AddFeedbackReports1797110000000). Only what
 * they typed plus kind, source, app version and platform: never figures, screenshots, app state or
 * device ids. Read by the owner in the admin inbox; deleted 12 months after `created_at` by the
 * retention purge (`jobs/retention.ts`), or sooner by the owner or with the account (USER_DATA_REGISTRY).
 */
@Entity("feedback_reports")
@Index("IDX_feedback_reports_user_created", ["userId", "createdAt"])
@Index("IDX_feedback_reports_created_at", ["createdAt"])
@Check(
  "CHK_feedback_reports_values",
  `"kind" IN ('bug', 'problem', 'idea') AND "platform" IN ('web', 'ios', 'android') AND "status" IN ('new', 'accepted', 'dismissed') AND char_length("message") BETWEEN 1 AND 4000`,
)
export class FeedbackReport {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ type: "varchar", length: 16 })
  kind: FeedbackKind;

  /** What the person typed, trimmed, 1 to 4,000 characters. Never logged. */
  @Column({ type: "text" })
  message: string;

  /** The route key or screen they sent it from, such as `app.budget` or `mobile.more`. */
  @Column({ type: "varchar", length: 64 })
  source: string;

  @Column({ name: "app_version", type: "varchar", length: 32 })
  appVersion: string;

  @Column({ type: "varchar", length: 16 })
  platform: FeedbackPlatform;

  /** The owner's triage: new until he accepts or dismisses it. */
  @Column({ type: "varchar", length: 16, default: "new" })
  status: FeedbackStatus;

  @Column({ name: "github_issue_url", type: "varchar", length: 300, nullable: true })
  githubIssueUrl: string | null;

  @Column({ name: "trello_card_url", type: "varchar", length: 300, nullable: true })
  trelloCardUrl: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
