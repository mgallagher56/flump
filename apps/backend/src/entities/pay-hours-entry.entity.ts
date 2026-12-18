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
 * The hours log for hourly pay: one row per stretch of work (a week or a month) with the hours
 * worked in it. The profile's `logged_hours_a_week` is worked out from the newest rows
 * (finance-engine `averageLoggedHoursAWeek`) whenever a row is added or removed.
 */
@Entity("pay_hours")
@Index("IDX_pay_hours_user_period", ["userId", "periodStart"], { unique: true })
@Check(
  "CHK_pay_hours_bounds",
  `"hours" >= 0 AND "period_end" >= "period_start" AND "period_end" - "period_start" <= 30 AND "hours" <= 24 * ("period_end" - "period_start" + 1)`,
)
export class PayHoursEntry {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ name: "period_start", type: "date" })
  periodStart: string;

  @Column({ name: "period_end", type: "date" })
  periodEnd: string;

  @Column("decimal", { precision: 6, scale: 2, transformer: numericTransformer })
  hours: number;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
