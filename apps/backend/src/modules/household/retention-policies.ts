import type { RetentionPolicy } from "../../jobs/retention-policy";

export const HOUSEHOLD_INVITATIONS_EXPIRED_POLICY: RetentionPolicy = {
  name: "household_invitations_expired",
  table: "household_invitations",
  // An expired link can never be used (accept and preview check expires_at), so it goes at once.
  where: `"expires_at" < $1::timestamptz`,
  reason:
    "a household invitation link works for 48 hours; once expired it is unusable and is deleted (E34 C3, G4)",
};
