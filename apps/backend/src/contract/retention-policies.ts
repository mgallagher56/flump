import { IDEMPOTENCY_KEY_TTL_HOURS } from "@flump/api-contract";
import type { RetentionPolicy } from "../jobs/retention-policy";

export const IDEMPOTENCY_KEYS_POLICY: RetentionPolicy = {
  name: "idempotency_keys",
  table: "idempotency_keys",
  // The interceptor already treats these as unused and deletes them for the user it serves; this
  // sweeps users who never come back (BE-09).
  where: `"created_at" < $1::timestamptz - interval '${Number(IDEMPOTENCY_KEY_TTL_HOURS)} hours'`,
  reason: "a stored create response is only replayable for its TTL; after that it is dead weight",
};
