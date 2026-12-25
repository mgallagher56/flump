import type { RetentionPolicy } from "../../jobs/retention-policy";

export const VIEW_ACCESSES_LINKS_EXPIRED_POLICY: RetentionPolicy = {
  name: "view_accesses_links_expired",
  table: "view_accesses",
  where: `"link_expires_at" < $1::timestamptz`,
  reason:
    "a view-only link works for 7 days; one nobody opened goes with the address typed for it (DPIA view-only access, R10)",
};

export const VIEW_ACCESSES_ENDED_POLICY: RetentionPolicy = {
  name: "view_accesses_ended",
  table: "view_accesses",
  // Both ends are calendar dates. The date in UTC is never ahead of the person's own, so a record
  // can go some hours late and never early. LEAST passes over a null.
  where: `"link_expires_at" IS NULL
          AND LEAST("ended_on", "ends_on")
              < ($1::timestamptz AT TIME ZONE 'UTC')::date - interval '13 months'`,
  reason:
    "the giver can see who had view-only access for 13 months after it ends, like audit records (D4)",
};
