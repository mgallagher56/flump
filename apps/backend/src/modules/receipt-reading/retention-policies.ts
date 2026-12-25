import { RECEIPT_READ_STALE_MINUTES } from "../../entities/receipt-read.entity";
import type { RetentionPolicy } from "../../jobs/retention-policy";

export const RECEIPT_READS_POLICY: RetentionPolicy = {
  name: "receipt_reads",
  table: "receipt_reads",
  where: `"created_at" < $1::timestamptz - interval '13 months'`,
  reason: "the log of receipts read with AI is kept 13 months, like the AI question log (D4)",
};

export const RECEIPT_READS_STALE_PENDING_POLICY: RetentionPolicy = {
  name: "receipt_reads_stale_pending",
  table: "receipt_reads",
  // The cost (the hold) is kept: the read may have been billed. The earlier of the two clocks.
  where: `"outcome" = 'pending'
          AND "created_at" <= LEAST($1::timestamptz, now()) - interval '${RECEIPT_READ_STALE_MINUTES} minutes'`,
  clear: `"outcome" = 'failed'`,
  reason: "a receipt read that never finished (a crash or deploy) is settled as failed",
};
