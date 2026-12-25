import type { RetentionPolicy } from "../jobs/retention-policy";

export const AUDIT_EVENTS_POLICY: RetentionPolicy = {
  name: "audit_events",
  table: "audit_events",
  where: `"created_at" < $1::timestamptz - interval '13 months'`,
  reason: "audit records are kept 13 months (D4)",
  guardedAuditDelete: true,
};
