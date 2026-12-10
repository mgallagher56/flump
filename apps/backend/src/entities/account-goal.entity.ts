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
 * Optional user-set goal on an account (E35 Set 2), such as a holiday or a purchase, with no
 * defaults or suggestions: any non-negative amount, optional target date, and optional label. An
 * account can hold several (AllowSeveralAccountGoals1796920000000, owner 10 Dec 2026).
 */
@Entity("account_goals")
@Index("IDX_account_goals_user_account", ["userId", "accountId"])
// Leads with account_id for the accounts foreign key (an account's delete cascades through it).
@Index("IDX_account_goals_account_id", ["accountId"])
@Check("CHK_account_goals_target_amount", `"target_amount" IS NULL OR "target_amount" >= 0`)
export class AccountGoal {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ name: "account_id", type: "uuid" })
  accountId: string;

  @Column("decimal", {
    name: "target_amount",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  targetAmount: number | null;

  @Column({ name: "target_date", type: "date", nullable: true })
  targetDate: string | null;

  // E36 H4 (WidenAccountGoalLabel1795770000000): text, since the label is stored encrypted, which
  // is longer than the 120 characters the API contract still allows for the plaintext.
  @Column({ type: "text", nullable: true })
  label: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
