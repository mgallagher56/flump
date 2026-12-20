import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { numericTransformer } from "./numeric.transformer";

// A user's tax records by date, newest first (scanned backwards). (AddUserIdIndexes1794358100000)
@Index("IDX_tax_records_user_date", ["userId", "date"])
// System audit slice 7 (TaxRecordAccountLink1795550000000): the (account_id, user_id) foreign key's
// own index. It serves a user's records for one account too, and deleting an account finds its
// records without a scan. A (user_id, account_id) index would duplicate it and draw the planner
// away from IDX_tax_records_user_date for the list of a user's records.
@Index("IDX_tax_records_account_user", ["accountId", "userId"])
// The (id, user_id) key invoices.tax_record_id references, so an invoice can only name its own
// user's tax record (InvoiceOwnerKeys1795635000000).
@Index("UQ_tax_records_id_user_id", ["id", "userId"], { unique: true })
// Free-plan receipt count per UK tax year (TaxRecordReceiptAttachedAt1797400100000). Partial (rows
// with a receipt only), so it cannot draw the planner away from IDX_tax_records_user_date for the
// list of a user's records.
@Index("IDX_tax_records_user_receipt_attached_at", ["userId", "receiptAttachedAt"], {
  where: `"receipt_attached_at" IS NOT NULL`,
})
// A Drive link only on a row that holds a receipt file, and only a Drive id's own characters, since
// the web app puts it into a drive.google.com link (TaxRecordReceiptDriveFileId1797800100000).
@Check(
  "CHK_tax_records_receipt_drive_file_id",
  `"receipt_drive_file_id" IS NULL OR ("receipt_drive_file_id" ~ '^[A-Za-z0-9_-]{10,128}$' AND "receipt_key" IS NOT NULL)`,
)
@Entity("tax_records")
export class TaxRecord {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ type: "varchar" })
  type: "income" | "expense";

  @Column({ type: "varchar" })
  source: "paye" | "self-employed" | "rental" | "savings";

  @Column({ type: "varchar" })
  category: string;

  @Column()
  name: string;

  @Column({ type: "decimal", precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ type: "varchar", default: "one-off" })
  frequency: "one-off" | "monthly" | "annual";

  @Column({ type: "date" })
  date: string;

  @Column({ type: "date", name: "end_date", nullable: true })
  endDate: string | null;

  @Column({ type: "text", nullable: true })
  notes: string | null;

  @Column({ name: "receipt_filename", type: "varchar", nullable: true })
  receiptFilename: string | null;

  @Column({ name: "receipt_mime_type", type: "varchar", nullable: true })
  receiptMimeType: string | null;

  /**
   * LEGACY: versioned AES-256-GCM ciphertext (`v<n>:iv:tag:ct`, bound to `id` via AAD, SEC-D / L4)
   * of the receipt base64 data URL, from before receipts moved to object storage. Nothing writes
   * a receipt here any more: `bun run receipts:to-object-storage` moves each one to the bucket and
   * clears it. `select: false` keeps it out of every default read (E20-N15).
   */
  @Column({ name: "receipt_data", type: "text", nullable: true, select: false })
  receiptData: string | null;

  /**
   * The receipt's object key in receipt storage (`receipts/<32 hex>`, random, never a user id or
   * file name). The object holds encryptReceiptBytes of the file, bound to `id`. Changing or
   * clearing it (or deleting the row) queues the old object for deletion through a trigger
   * (ReceiptObjectStorage1797100000000). `select: false`: storage bookkeeping, read explicitly.
   */
  @Column({ name: "receipt_key", type: "varchar", length: 64, nullable: true, select: false })
  receiptKey: string | null;

  /** The receipt file's size in bytes (before encryption), for the per-person allowance. */
  @Column({ name: "receipt_size", type: "integer", nullable: true, select: false })
  receiptSize: number | null;

  /**
   * The Google Drive file id the receipt was copied from, when the person picked it in Drive
   * (`X-Receipt-Drive-File-Id` on the upload): only a link back to the original, which may later
   * move or go. Set and cleared with the receipt, so it never outlives the file Flump keeps.
   */
  @Column({ name: "receipt_drive_file_id", type: "varchar", length: 128, nullable: true })
  receiptDriveFileId: string | null;

  /** When the first receipt was attached to this record (UTC), for the per-tax-year limit. */
  @Column({ name: "receipt_attached_at", type: "timestamptz", nullable: true, select: false })
  receiptAttachedAt: Date | null;

  /**
   * The account the record describes (system audit slice 7): a rental Property or its mortgage
   * for a rental record, a savings or investment account for a savings record. Always one of the
   * same user's accounts (the service checks it; a composite foreign key enforces it). The
   * (account_id, user_id) foreign key to accounts (id, user_id), ON DELETE SET NULL (account_id),
   * lives in the migration only, as budget_entries.link_account_id's does.
   */
  @Column({ name: "account_id", type: "uuid", nullable: true })
  accountId: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
