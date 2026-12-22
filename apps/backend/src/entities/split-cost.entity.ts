import { Check, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * One cost in a group, in the group's currency. Each person's part is a `split_cost_parts` row,
 * worked out by the finance engine from this row's id. A deleted cost keeps its row, so it can be
 * put back. Foreign keys are declared in the migration.
 */
@Entity("split_costs")
@Index("IDX_split_costs_group", ["groupId"])
@Index("IDX_split_costs_paid_by", ["paidById"])
@Index("IDX_split_costs_added_by", ["addedById"])
@Check("CHK_split_costs_amount", `"amount" > 0`)
@Check(
  "CHK_split_costs_original",
  `("original_amount" IS NULL) = ("original_currency" IS NULL) AND ("rate" IS NULL OR "original_amount" IS NOT NULL)`,
)
export class SplitCost {
  @PrimaryColumn("uuid")
  id: string;

  @Column({ name: "group_id", type: "uuid" })
  groupId: string;

  /** What it was for. Encrypted when stored (NAME_COLUMNS). */
  @Column({ type: "text" })
  what: string;

  @Column("decimal", { precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ name: "paid_by_id", type: "uuid" })
  paidById: string;

  @Column({ name: "spent_on", type: "date" })
  spentOn: string;

  @Column({ type: "varchar", length: 10 })
  method: "equal" | "shares" | "exact";

  /** What was really paid, when it was in another currency. */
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

  /** How much of that currency one unit of the group's buys. Null when the amount was typed. */
  @Column("decimal", { precision: 16, scale: 6, nullable: true, transformer: numericTransformer })
  rate: number | null;

  @Column({ name: "added_by_id", type: "uuid", nullable: true })
  addedById: string | null;

  @Column({ name: "deleted_at", type: "timestamptz", nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version of the cost and its parts, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
