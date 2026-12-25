import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * How a receipt sent to the model ended. `pending` holds the place while the model reads, so two
 * receipts at once cannot both pass the daily limit.
 */
const RECEIPT_READ_OUTCOMES = ["pending", "read", "not_receipt", "failed"] as const;
export type ReceiptReadOutcome = (typeof RECEIPT_READ_OUTCOMES)[number];

/**
 * A `pending` row older than this never finished (a crash or a deploy): the daily retention run
 * settles it as `failed`. Far longer than a read, which the model client's timeouts bound.
 */
export const RECEIPT_READ_STALE_MINUTES = 5;

/**
 * One row per receipt sent to the model: the cost in millionths of a US dollar and how it ended.
 * Never the file, its name or anything read from it. Kept 13 months, like the AI question usage
 * log (modules/receipt-reading/retention-policies.ts), and kept by a financial reset.
 */
@Entity("receipt_reads")
@Index("IDX_receipt_reads_user_created", ["userId", "createdAt"])
@Index("IDX_receipt_reads_created", ["createdAt"])
@Check("CHK_receipt_reads_outcome", `"outcome" IN ('pending', 'read', 'not_receipt', 'failed')`)
export class ReceiptRead {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ type: "varchar", length: 16 })
  outcome: ReceiptReadOutcome;

  @Column({ name: "cost_micro_usd", type: "integer", default: 0 })
  costMicroUsd: number;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
