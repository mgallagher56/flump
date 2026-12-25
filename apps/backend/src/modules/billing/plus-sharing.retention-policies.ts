import { PRODUCT } from "@flump/product";
import type { RetentionPolicy } from "../../jobs/retention-policy";

export const PLUS_INVITATIONS_EXPIRED_POLICY: RetentionPolicy = {
  name: "plus_invitations_expired",
  table: "plus_invitations",
  where: `"expires_at" < $1::timestamptz`,
  reason: `a link to a ${PRODUCT.paidPlan.name} plan for two works for 7 days; once expired it is unusable and is deleted`,
};

export const PLUS_MEMBERS_ENDED_POLICY: RetentionPolicy = {
  name: "plus_members_ended",
  table: "plus_members",
  where: `"ends_at" < $1::timestamptz
          OR NOT EXISTS (
            SELECT 1 FROM "entitlement_grants" g
            WHERE g."user_id" = "plus_members"."payer_user_id" AND g."people" = 2
              AND g."current_period_end" >= $1::timestamptz - interval '30 days'
              AND (g."status" = 'active'
                   OR g."updated_at" >= $1::timestamptz - interval '30 days')
          )`,
  reason: `who pays for whose ${PRODUCT.paidPlan.name} is kept while it gives the second person Plus, and 30 days after the plan ends so a late payment does not break the pair`,
};
