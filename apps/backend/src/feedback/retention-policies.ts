import type { RetentionPolicy } from "../jobs/retention-policy";

export const FEEDBACK_REPORTS_POLICY: RetentionPolicy = {
  name: "feedback_reports",
  table: "feedback_reports",
  // Owner, 11 Dec 2026: a fixed period replaces "kept until the owner deletes it". The owner can
  // still delete one sooner, and erasure deletes them all (USER_DATA_REGISTRY).
  where: `"created_at" < $1::timestamptz - interval '12 months'`,
  reason:
    "a note sent with Send feedback is kept 12 months after it was sent, then deleted (privacy notice 0.8)",
};
