import type { SaveBusinessPaymentRequest } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * One payment for a business, as typed. What the business owes its people is worked out by the
 * finance engine when it is shown, never stored. The migration declares the foreign keys: the
 * business it belongs to, and the cost it was for, which must be the same business's (ON DELETE SET
 * NULL, so a payment outlives its cost). It also has the trigger that queues a dropped receipt's object for
 * deletion, as `tax_records` has.
 */
@Entity("business_payments")
@Index("IDX_business_payments_business", ["businessId"])
@Index("IDX_business_payments_cost", ["costId", "businessId"])
@Index("IDX_business_payments_member", ["paidByMemberId", "businessId"])
@Check("CHK_business_payments_amount", `"amount" > 0`)
@Check(
  "CHK_business_payments_original",
  `("original_amount" IS NULL) = ("original_currency" IS NULL) AND ("original_amount" IS NULL OR "original_amount" > 0) AND ("rate" IS NULL OR "rate" > 0 AND "original_amount" IS NOT NULL)`,
)
@Check("CHK_business_payments_paid_by", `"paid_by" IN ('business', 'owner')`)
@Check("CHK_business_payments_share", `"share_percent" BETWEEN 1 AND 99`)
@Check("CHK_business_payments_member", `"paid_by_member_id" IS NULL OR "paid_by" = 'owner'`)
@Check("CHK_business_payments_repaid", `"repaid_on" IS NULL OR "paid_by" = 'owner'`)
@Check(
  "CHK_business_payments_receipt_key",
  `"receipt_key" IS NULL OR "receipt_key" ~ '^receipts/[0-9a-f]{32}$'`,
)
@Check(
  "CHK_business_payments_receipt",
  `("receipt_key" IS NULL) = ("receipt_size" IS NULL) AND ("receipt_size" IS NULL OR "receipt_size" > 0) AND ("receipt_key" IS NULL) = ("receipt_filename" IS NULL) AND ("receipt_key" IS NULL) = ("receipt_mime_type" IS NULL) AND ("receipt_key" IS NULL) = ("receipt_attached_at" IS NULL)`,
)
export class BusinessPayment {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "business_id", type: "uuid" })
  businessId: string;

  /** The cost it was for, always the same business's. Null when it was for none on the list. */
  @Column({ name: "cost_id", type: "uuid", nullable: true })
  costId: string | null;

  @Column({ type: "varchar", length: 120 })
  name: string;

  @Column({ name: "paid_to", type: "varchar", length: 120, nullable: true })
  paidTo: string | null;

  /** In the person's currency. */
  @Column("decimal", { precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  /** The price, when it was in another currency. */
  @Column("decimal", {
    name: "original_amount",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  originalAmount: number | null;

  @Column({ name: "original_currency", type: "varchar", length: 3, nullable: true })
  originalCurrency: string | null;

  /** How much of that currency one unit of the person's buys. Null when the amount was typed. */
  @Column("decimal", { precision: 16, scale: 6, nullable: true, transformer: numericTransformer })
  rate: number | null;

  @Column({ name: "paid_on", type: "date" })
  paidOn: string;

  /** `owner` when somebody paid with their own money, which the business then owes them. */
  @Column({ name: "paid_by", type: "varchar", length: 10 })
  paidBy: SaveBusinessPaymentRequest["paidBy"];

  /**
   * Which of the business's people that was, always the same business's. Null for the owner, so a
   * hand-over moves these.
   */
  @Column({ name: "paid_by_member_id", type: "uuid", nullable: true })
  paidByMemberId: string | null;

  /** How much of it was for the business, 1 to 99. Null when all of it was. */
  @Column({ name: "share_percent", type: "smallint", nullable: true })
  sharePercent: number | null;

  /** The day the business paid them back. */
  @Column({ name: "repaid_on", type: "date", nullable: true })
  repaidOn: string | null;

  @Column({ type: "text", nullable: true })
  notes: string | null;

  @Column({ name: "receipt_filename", type: "varchar", length: 255, nullable: true })
  receiptFilename: string | null;

  @Column({ name: "receipt_mime_type", type: "varchar", length: 100, nullable: true })
  receiptMimeType: string | null;

  /** The receipt's opaque key in object storage, encrypted there against this row's id. */
  @Column({ name: "receipt_key", type: "varchar", length: 64, nullable: true, select: false })
  receiptKey: string | null;

  /** The file's size in bytes (before encryption), for the per-person allowance. */
  @Column({ name: "receipt_size", type: "integer", nullable: true, select: false })
  receiptSize: number | null;

  /** When this payment first got a receipt (UTC), for the per-tax-year limit. */
  @Column({ name: "receipt_attached_at", type: "timestamptz", nullable: true, select: false })
  receiptAttachedAt: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
