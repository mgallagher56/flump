import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * A receipt object in storage that must be deleted (the durable clean-up queue). It holds an
 * opaque object key only: no user id, record id or file name.
 *
 * Rows come from two places:
 * - the `tax_records` trigger (ReceiptObjectStorage1797100000000): when a row is deleted (a record
 *   delete, a financial data reset, account erasure, an ON DELETE CASCADE) or its `receipt_key`
 *   changes, the old key is queued, due at once, in the same transaction as the change;
 * - an upload, before it writes the object: the new key is queued, due an hour later, and the
 *   transaction that saves the key on the record removes it. An upload that never got that far
 *   leaves the row, so its object is deleted all the same.
 *
 * ReceiptCleanup deletes each due object, then its row. Deleting a missing object succeeds, so a
 * repeat is harmless.
 */
@Entity("receipt_object_deletions")
@Index("IDX_receipt_object_deletions_due_at", ["dueAt"])
export class ReceiptObjectDeletion {
  /** `receipts/<32 hex>`. */
  @PrimaryColumn({ name: "object_key", type: "varchar", length: 64 })
  objectKey: string;

  /** Not before this time. A clean-up run pushes it on while it works, as a lease. */
  @Column({ name: "due_at", type: "timestamptz" })
  dueAt: Date;

  /** Failed deletion tries, for the log only. */
  @Column({ name: "attempts", type: "integer", default: 0 })
  attempts: number;
}
