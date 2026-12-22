import { Check, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/** One person paying another back, as they recorded it. Flump never moves the money. */
@Entity("split_payments")
@Index("IDX_split_payments_group", ["groupId"])
@Index("IDX_split_payments_from", ["fromId"])
@Index("IDX_split_payments_to", ["toId"])
@Check("CHK_split_payments_bounds", `"amount" > 0 AND "from_id" <> "to_id"`)
export class SplitPayment {
  @PrimaryColumn("uuid")
  id: string;

  @Column({ name: "group_id", type: "uuid" })
  groupId: string;

  @Column({ name: "from_id", type: "uuid" })
  fromId: string;

  @Column({ name: "to_id", type: "uuid" })
  toId: string;

  @Column("decimal", { precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ name: "paid_on", type: "date" })
  paidOn: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
