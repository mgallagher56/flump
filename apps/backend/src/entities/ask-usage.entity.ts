import type { AskQuestionId } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * How a question sent to the model ended. `pending` holds the place while the model answers, so
 * two questions at once cannot both pass the allowance.
 */
const ASK_USAGE_OUTCOMES = ["pending", "shown", "fallback", "refused", "check_failed"] as const;
export type AskUsageOutcome = (typeof ASK_USAGE_OUTCOMES)[number];

/**
 * One row per AI question sent to the model (in-app AI questions): the tokens, the cost in
 * millionths of a US dollar and how it ended. No figures and no answer text. Kept 13 months, like
 * the AI connection activity log (jobs/retention.ts), and kept by a financial reset.
 */
@Entity("ask_usage")
@Index("IDX_ask_usage_user_created", ["userId", "createdAt"])
@Index("IDX_ask_usage_created", ["createdAt"])
@Check(
  "CHK_ask_usage_outcome",
  `"outcome" IN ('pending', 'shown', 'fallback', 'refused', 'check_failed')`,
)
export class AskUsage {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  /** A preset question id (ASK_QUESTION_IDS), not a key into another table. */
  @Column({ name: "question", type: "varchar", length: 32 })
  questionId: AskQuestionId;

  /** The Europe/London month the question was asked in, `YYYY-MM`. */
  @Column({ type: "char", length: 7 })
  month: string;

  @Column({ name: "input_tokens", type: "integer", default: 0 })
  inputTokens: number;

  @Column({ name: "output_tokens", type: "integer", default: 0 })
  outputTokens: number;

  @Column({ name: "cache_read_tokens", type: "integer", default: 0 })
  cacheReadTokens: number;

  @Column({ name: "cost_micro_usd", type: "integer", default: 0 })
  costMicroUsd: number;

  @Column({ type: "varchar", length: 16 })
  outcome: AskUsageOutcome;

  /** A code only: a fallback reason or why the checks refused the answer. */
  @Column({ type: "varchar", length: 32, nullable: true })
  reason: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
