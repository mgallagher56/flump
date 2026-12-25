import type { AskQuestionId } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * How a question sent to the model ended. `pending` holds the place while the model answers, so
 * two questions at once cannot both pass the allowance.
 */
const ASK_USAGE_OUTCOMES = ["pending", "shown", "fallback", "refused", "check_failed"] as const;
export type AskUsageOutcome = (typeof ASK_USAGE_OUTCOMES)[number];

/**
 * A `pending` row older than this is a question that never finished (a crash, a deploy, a database
 * error while settling it). It stops holding a place in the month at once, and is settled as
 * `fallback`, reason `stale` (ASK_STALE_REASON), at the person's next question and by the daily
 * retention run. Far longer than a question can take: the model calls are bounded to 30 seconds
 * (ASK_MODEL_BUDGET_MS, modules/ask/ask-model.client.ts), and a unit test holds the two apart.
 */
export const ASK_PENDING_STALE_MINUTES = 5;
export const ASK_STALE_REASON = "stale";

/** SQL: a `pending` row past ASK_PENDING_STALE_MINUTES by the database clock. */
export const ASK_STALE_PENDING_SQL = `"outcome" = 'pending' AND "created_at" <= now() - interval '${ASK_PENDING_STALE_MINUTES} minutes'`;

/**
 * One row per AI question sent to the model (in-app AI questions): the tokens, the cost in
 * millionths of a US dollar and how it ended. No figures and no answer text. Kept 13 months, like
 * the AI connection activity log (modules/ask/retention-policies.ts), and kept by a financial reset.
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
