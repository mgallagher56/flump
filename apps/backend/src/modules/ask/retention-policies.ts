import { ASK_PENDING_STALE_MINUTES, ASK_STALE_REASON } from "../../entities/ask-usage.entity";
import type { RetentionPolicy } from "../../jobs/retention-policy";

export const ASK_USAGE_POLICY: RetentionPolicy = {
  name: "ask_usage",
  table: "ask_usage",
  where: `"created_at" < $1::timestamptz - interval '13 months'`,
  reason: "the AI question usage log is kept 13 months, like AI connection activity (D4)",
};

export const ASK_USAGE_STALE_PENDING_POLICY: RetentionPolicy = {
  name: "ask_usage_stale_pending",
  table: "ask_usage",
  // The ask store settles a person's own stale rows at their next question (AskStore.reserve);
  // this settles them for people who do not ask again. The cost (the hold) is kept: the question
  // may have been billed. The earlier of the two clocks, as for the request counters (security/retention-policies.ts).
  where: `"outcome" = 'pending'
          AND "created_at" <= LEAST($1::timestamptz, now()) - interval '${ASK_PENDING_STALE_MINUTES} minutes'`,
  clear: `"outcome" = 'fallback', "reason" = '${ASK_STALE_REASON}'`,
  reason:
    "an AI question that never finished (a crash or deploy) is settled as a fallback, so it stops holding a place in the month",
};
