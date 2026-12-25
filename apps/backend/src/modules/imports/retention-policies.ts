import { BLANK_STAGED_PAYLOAD_SQL } from "../../entities/import-batch.entity";
import type { RetentionPolicy } from "../../jobs/retention-policy";

export const IMPORT_BATCHES_POLICY: RetentionPolicy = {
  name: "import_batches",
  table: "import_batches",
  // Staged batches expire after 7 days, so every batch this old is closed. Imported history keeps
  // its values: account_details.import_batch_id is ON DELETE SET NULL. Undo ends with the batch.
  where: `"updated_at" < $1::timestamptz - interval '30 days'`,
  reason: "import batches are kept 30 days after their last change (D4)",
};

export const IMPORT_BATCHES_STAGED_EXPIRED_POLICY: RetentionPolicy = {
  name: "import_batches_staged_expired",
  table: "import_batches",
  // The web app says imports not confirmed within 7 days are cleared. The imports service does
  // this lazily for the user it serves (`expireStale` in modules/imports/import-helpers.ts); this
  // does the same, with the same SQL, for users who never come back. The cleared batch then goes
  // 30 days after this change, by the policy above.
  where: `"status" = 'staged' AND "expires_at" <= $1::timestamptz`,
  clear: `"status" = 'expired', "updated_at" = $1::timestamptz, ${BLANK_STAGED_PAYLOAD_SQL}`,
  reason:
    "an import not confirmed within 7 days is cleared: its staged names, values and changes are dropped (D4, imports copy)",
};
