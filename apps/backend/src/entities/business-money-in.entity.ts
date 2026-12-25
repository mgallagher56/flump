import type { SaveBusinessMoneyInRequest } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * Money a business received, as typed. It never counts as its owner's income. It belongs to the
 * business, by the foreign key the migration declares.
 */
@Entity("business_money_in")
@Index("IDX_business_money_in_business", ["businessId"])
@Check("CHK_business_money_in_amount", `"amount" > 0`)
@Check("CHK_business_money_in_kind", `"kind" IN ('sales', 'owner', 'other')`)
export class BusinessMoneyIn {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "business_id", type: "uuid" })
  businessId: string;

  @Column({ type: "varchar", length: 120 })
  name: string;

  /** In the person's currency. */
  @Column("decimal", { precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ name: "received_on", type: "date" })
  receivedOn: string;

  /** `owner` is money its owner put in, which it did not earn. */
  @Column({ type: "varchar", length: 10 })
  kind: SaveBusinessMoneyInRequest["kind"];

  @Column({ type: "text", nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
