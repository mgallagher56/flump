import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * The company a person keeps costs for. One each. It never counts in their own money. Its records
 * belong to it, not to a person: whose they are is read from here.
 */
@Entity("businesses")
@Index("IDX_businesses_user", ["userId"], { unique: true })
@Check("CHK_businesses_balance", `("balance_amount" IS NULL) = ("balance_date" IS NULL)`)
export class Business {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  /** Its owner. */
  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "varchar", length: 120 })
  name: string;

  /** What it had in the bank at the end of `balanceDate`, as typed. Both are null until then. */
  @Column("decimal", {
    name: "balance_amount",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  balanceAmount: number | null;

  @Column({ name: "balance_date", type: "date", nullable: true })
  balanceDate: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
