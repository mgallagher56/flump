import type { RetentionPolicy } from "../../jobs/retention-policy";

export const SIGN_IN_CODES_EXPIRED_POLICY: RetentionPolicy = {
  name: "sign_in_codes_expired",
  table: "sign_in_codes",
  // Each new code also clears the expired ones; this is for when nobody signs in for a while.
  where: `"expires_at" < LEAST($1::timestamptz, now())`,
  reason: "a sign-in code works for ten minutes; its digest is worth nothing after that",
};
