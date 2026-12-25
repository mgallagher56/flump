import type { RetentionPolicy } from "../../jobs/retention-policy";

export const BANK_OAUTH_STATES_POLICY: RetentionPolicy = {
  name: "bank_oauth_states",
  table: "bank_oauth_states",
  where: `"expires_at" < $1::timestamptz - interval '1 day'`,
  reason: "a pending bank consent is single-use and lives ten minutes; a day's grace for support",
};
