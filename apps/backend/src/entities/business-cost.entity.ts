import type { SaveBusinessCostRequest } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * One thing a business pays for, as typed. Totals and next dates are worked out by the finance
 * engine when they are shown, never stored. The foreign key is declared in the migration, on the
 * business and its owner together, so a cost can never hang on somebody else's business.
 * The pair of id and owner is unique so that a payment's foreign key can cover both.
 */
@Entity("business_costs")
@Index("UQ_business_costs_id_user", ["id", "userId"], { unique: true })
@Index("IDX_business_costs_user", ["userId"])
@Index("IDX_business_costs_business", ["businessId", "userId"])
@Check("CHK_business_costs_frequency", `"frequency" IN ('monthly', 'yearly', 'once', 'as-you-go')`)
@Check("CHK_business_costs_status", `"status" IN ('active', 'planned', 'ended')`)
@Check(
  "CHK_business_costs_amount",
  `"amount" > 0 AND "amount" IS NOT NULL OR "amount" IS NULL AND "frequency" = 'as-you-go'`,
)
@Check(
  "CHK_business_costs_original",
  `("original_amount" IS NULL) = ("original_currency" IS NULL) AND ("original_amount" IS NULL OR "original_amount" > 0 AND "amount" IS NOT NULL) AND ("rate" IS NULL OR "rate" > 0 AND "original_amount" IS NOT NULL)`,
)
@Check("CHK_business_costs_share", `"share_percent" BETWEEN 1 AND 99`)
export class BusinessCost {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ name: "business_id", type: "uuid" })
  businessId: string;

  @Column({ type: "varchar", length: 120 })
  name: string;

  @Column({ name: "paid_to", type: "varchar", length: 120, nullable: true })
  paidTo: string | null;

  /** In the person's currency. Null only for a pay as you go cost. */
  @Column("decimal", { precision: 12, scale: 2, nullable: true, transformer: numericTransformer })
  amount: number | null;

  /** The price, when it is in another currency. */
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

  @Column({ type: "varchar", length: 10 })
  frequency: SaveBusinessCostRequest["frequency"];

  @Column({ type: "varchar", length: 10 })
  status: SaveBusinessCostRequest["status"];

  /** A day it is due. A monthly or yearly cost repeats from it. */
  @Column({ name: "due_date", type: "date", nullable: true })
  dueDate: string | null;

  /** How much of it is for the business, 1 to 99. Null when all of it is. */
  @Column({ name: "share_percent", type: "smallint", nullable: true })
  sharePercent: number | null;

  @Column({ type: "text", nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
