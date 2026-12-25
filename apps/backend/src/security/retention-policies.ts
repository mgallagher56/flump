import type { RetentionPolicy } from "../jobs/retention-policy";

export const RATE_LIMIT_BUCKETS_EXPIRED_POLICY: RetentionPolicy = {
  name: "rate_limit_buckets_expired",
  table: "rate_limit_buckets",
  // The store also sweeps expired rows every SWEEP_EVERY hits per process, which on low traffic
  // may not come for a while. The schedule runs this policy on every check (retention.scheduler).
  // The store reads the database clock (now()); the run's `now` is the app's. The earlier of the
  // two is used, so a clock running ahead on either side can never remove a live window.
  where: `"expires_at" < LEAST($1::timestamptz, now())`,
  reason:
    "a request counter is worth nothing once its window (a day at most) has passed; the privacy notice says one day at most",
};
