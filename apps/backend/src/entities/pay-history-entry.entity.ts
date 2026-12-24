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

/**
 * Pay history (owner, 24 Dec 2026): one row for each time pay changed, with the month it was paid
 * from. The newest row is the pay on the profile, which stays the one figure every page reads. Shown
 * to the person alone: never in a household view and never to an AI tool.
 */
@Entity("pay_history")
@Index("IDX_pay_history_user_month", ["userId", "startMonth"], {
  unique: true,
})
@Check("CHK_pay_history_kind", `"kind" IN ('salary', 'hourly', 'take_home')`)
@Check("CHK_pay_history_amount", `"amount" > 0`)
@Check("CHK_pay_history_month", `"start_month" IS NULL OR EXTRACT(DAY FROM "start_month") = 1`)
export class PayHistoryEntry {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  /** The first day of the month it was paid from. Null on the first row when nobody has said. */
  @Column({ name: "start_month", type: "date", nullable: true })
  startMonth: string | null;

  /** A yearly salary before tax, a rate for an hour before tax, or a month's take-home pay. */
  @Column()
  kind: string;

  @Column("decimal", { precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
