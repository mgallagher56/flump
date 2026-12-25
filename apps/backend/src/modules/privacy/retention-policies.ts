import type { RetentionPolicy } from "../../jobs/retention-policy";

export const ACCOUNT_DELETION_TOMBSTONES_POLICY: RetentionPolicy = {
  name: "account_deletion_tombstones",
  table: "account_deletion_tombstones",
  where: `"expires_at" < $1::timestamptz`,
  reason: "deletion proofs are kept 24 months (D1); expires_at is set at deletion",
};
