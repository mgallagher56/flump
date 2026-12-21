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
 * The running work timer: at most one per person (the unique index; owner, 21 Dec 2026: one timer
 * at a time). Held on the server so it keeps running when the app closes and shows on every
 * device. Stopping it saves the time to the work log and deletes the row.
 */
@Entity("work_timers")
@Index("IDX_work_timers_user", ["userId"], { unique: true })
@Index("IDX_work_timers_work_log_entry", ["workLogEntryId"])
@Check("CHK_work_timers_bounds", `"hourly_rate" >= 0`)
export class WorkTimer {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ name: "started_at", type: "timestamptz" })
  startedAt: Date;

  @Column({ type: "text" })
  description: string;

  @Column({ name: "client_name", type: "varchar", nullable: true })
  clientName: string | null;

  @Column("decimal", {
    name: "hourly_rate",
    precision: 12,
    scale: 2,
    transformer: numericTransformer,
  })
  hourlyRate: number;

  /**
   * The unbilled entry the time is added to on stop, or null for a new entry. Foreign key to
   * `work_log_entries.id` (`ON DELETE SET NULL`) is declared in the SQL migration only, keeping
   * `relationsOf(WorkTimer)` empty for the user-data registry law.
   */
  @Column({ name: "work_log_entry_id", type: "uuid", nullable: true })
  workLogEntryId: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
