import { ReceiptRead } from "../../entities/receipt-read.entity";
import { GIVEN_ONCE, table } from "../../user-data/user-data";

export const RECEIPT_READS = table({
  entity: ReceiptRead,
  key: "receiptReads",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "outcome", "costMicroUsd", "createdAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "a log of receipts read with AI (cost and outcome; never the file or what it says) that counts the daily limit; kept 13 months",
  },
  valueMap: {
    noUserFacts: "a log of receipts read with AI: cost and outcome, never the file or what it says",
    columns: ["id", "userId", "outcome", "costMicroUsd", "createdAt"],
  },
});
