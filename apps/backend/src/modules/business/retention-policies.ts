import type { RetentionPolicy } from "../../jobs/retention-policy";

export const BUSINESS_INVITATIONS_EXPIRED_POLICY: RetentionPolicy = {
  name: "business_invitations_expired",
  table: "business_members",
  where: `"invite_expires_at" < $1::timestamptz`,
  clear: `"invite_token_hash" = NULL, "invite_expires_at" = NULL`,
  reason:
    "a link to join a business works for 7 days; once expired it is unusable and is cleared, and the person's name stays with the business",
};
