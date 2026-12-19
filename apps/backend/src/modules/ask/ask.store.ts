import { AskSavedAnswer } from "@flump/api-contract";
import type { AskQuestionId } from "@flump/api-contract";
import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { grantConsentOnce, withdrawAllConsents } from "../../audit/consents";
import { parseRows } from "../../common/parse-rows";
import type { AskUsageOutcome } from "../../entities/ask-usage.entity";

/** What the consent row records as agreed to: the first version of in-app AI answers. */
const ASK_CONSENT_VERSION = "ai-answers-2026-12-19";

/** The limits a reservation is checked against. */
export interface AskLimits {
  /** Questions answered this month, from the plan. */
  monthly: number;
  /** Questions sent to the model today (London), whatever their outcome. */
  daily: number;
  /** Today's cost across everyone, in millionths of a US dollar. */
  spendMicroUsd: number;
}

/** The London month and day a reservation counts in. */
export interface AskWindow {
  monthKey: string;
  dayStart: Date;
}

export type AskReservation =
  | { kind: "reserved"; id: string; used: number }
  | { kind: "monthly_limit" }
  | { kind: "daily_cap" }
  | { kind: "spend_cap" };

export interface AskUsageResult {
  outcome: Exclude<AskUsageOutcome, "pending">;
  reason: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costMicroUsd: number;
}

/** The storage the ask service needs, behind an interface so its unit tests use a fake. */
export interface AskStorage {
  isOptedIn(userId: string): Promise<boolean>;
  setOptedIn(userId: string, on: boolean): Promise<void>;
  /** The saved answer, `"unreadable"` when the stored row no longer has the answer's shape. */
  findAnswer(userId: string, questionId: AskQuestionId, hash: string): Promise<StoredAnswer>;
  deleteAnswer(userId: string, questionId: AskQuestionId, hash: string): Promise<void>;
  saveAnswer(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    answer: AskSavedAnswer,
  ): Promise<void>;
  monthUsed(userId: string, window: AskWindow): Promise<number>;
  reserve(
    userId: string,
    questionId: AskQuestionId,
    window: AskWindow,
    limits: AskLimits,
  ): Promise<AskReservation>;
  finish(id: string, result: AskUsageResult): Promise<void>;
}

export const ASK_STORAGE = Symbol("ASK_STORAGE");

/** A saved answer, none, or a row whose JSON no longer reads as an answer. */
export type StoredAnswer = AskSavedAnswer | "unreadable" | null;

const Count = z.object({ n: z.coerce.number().int() });
const Sum = z.object({ total: z.number() });
const Answer = z.object({ answer: z.unknown() });
const Id = z.object({ id: z.string() });

/**
 * Rows that count against the monthly allowance: questions answered, and ones still being answered
 * (a `pending` row holds the place). Fallbacks, refusals and check failures do not.
 */
const COUNTED = `"outcome" IN ('shown', 'pending')`;

const OPEN_CONSENT = `SELECT 1 FROM "consents"
  WHERE "user_id" = $1::varchar AND "kind" = 'ai_answers' AND "withdrawn_at" IS NULL`;

/** Postgres storage for in-app AI questions: the opt-in, saved answers and the usage log. */
@Injectable()
export class AskStore implements AskStorage {
  constructor(private readonly dataSource: DataSource) {}

  async isOptedIn(userId: string): Promise<boolean> {
    const rows: unknown = await this.dataSource.query(`${OPEN_CONSENT} LIMIT 1`, [userId]);
    return Array.isArray(rows) && rows.length > 0;
  }

  /** On: one open consent row. Off: the consent withdrawn and every saved answer deleted, at once. */
  async setOptedIn(userId: string, on: boolean): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (on) {
        await grantConsentOnce(manager, {
          userId,
          kind: "ai_answers",
          version: ASK_CONSENT_VERSION,
        });
        return;
      }
      await withdrawAllConsents(manager, { userId, kind: "ai_answers" });
      await manager.query(`DELETE FROM "ask_answers" WHERE "user_id" = $1`, [userId]);
    });
  }

  async findAnswer(userId: string, questionId: AskQuestionId, hash: string): Promise<StoredAnswer> {
    const [row] = parseRows(
      "ask.find-answer",
      Answer,
      await this.dataSource.query(
        `SELECT "answer" FROM "ask_answers"
         WHERE "user_id" = $1 AND "question" = $2 AND "figures_hash" = $3`,
        [userId, questionId, hash],
      ),
    );
    if (!row) {
      return null;
    }
    const parsed = AskSavedAnswer.safeParse(row.answer);
    return parsed.success ? parsed.data : "unreadable";
  }

  async deleteAnswer(userId: string, questionId: AskQuestionId, hash: string): Promise<void> {
    await this.dataSource.query(
      `DELETE FROM "ask_answers" WHERE "user_id" = $1 AND "question" = $2 AND "figures_hash" = $3`,
      [userId, questionId, hash],
    );
  }

  /**
   * Saves an answer only while the person is still opted in, in one statement: turning answers off
   * while the model was answering leaves nothing behind.
   */
  async saveAnswer(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    answer: AskSavedAnswer,
  ): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO "ask_answers" ("user_id", "question", "figures_hash", "answer")
       SELECT $1::varchar, $2::varchar, $3::varchar, $4::jsonb WHERE EXISTS (${OPEN_CONSENT})
       ON CONFLICT ("user_id", "question", "figures_hash") DO NOTHING`,
      [userId, questionId, hash, JSON.stringify(answer)],
    );
  }

  async monthUsed(userId: string, window: AskWindow): Promise<number> {
    const [row] = parseRows(
      "ask.month-used",
      Count,
      await this.dataSource.query(
        `SELECT COUNT(*)::int AS "n" FROM "ask_usage"
         WHERE "user_id" = $1 AND "month" = $2 AND ${COUNTED}`,
        [userId, window.monthKey],
      ),
    );
    return row?.n ?? 0;
  }

  /**
   * Checks the allowance, the daily cap and the spend breaker and holds a `pending` row, under a
   * per-person lock, so two questions at once cannot both take the last place.
   */
  async reserve(
    userId: string,
    questionId: AskQuestionId,
    window: AskWindow,
    limits: AskLimits,
  ): Promise<AskReservation> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('ask_usage:' || $1))`, [userId]);
      const [month] = parseRows(
        "ask.reserve-month",
        Count,
        await manager.query(
          `SELECT COUNT(*)::int AS "n" FROM "ask_usage"
           WHERE "user_id" = $1 AND "month" = $2 AND ${COUNTED}`,
          [userId, window.monthKey],
        ),
      );
      const used = month?.n ?? 0;
      if (used >= limits.monthly) {
        return { kind: "monthly_limit" };
      }
      const [today] = parseRows(
        "ask.reserve-day",
        Count,
        await manager.query(
          `SELECT COUNT(*)::int AS "n" FROM "ask_usage" WHERE "user_id" = $1 AND "created_at" >= $2`,
          [userId, window.dayStart],
        ),
      );
      if ((today?.n ?? 0) >= limits.daily) {
        return { kind: "daily_cap" };
      }
      const [spend] = parseRows(
        "ask.reserve-spend",
        Sum,
        await manager.query(
          `SELECT COALESCE(SUM("cost_micro_usd"), 0)::float8 AS "total" FROM "ask_usage"
           WHERE "created_at" >= $1`,
          [window.dayStart],
        ),
      );
      if ((spend?.total ?? 0) >= limits.spendMicroUsd) {
        return { kind: "spend_cap" };
      }
      const [row] = parseRows(
        "ask.reserve-insert",
        Id,
        await manager.query(
          `INSERT INTO "ask_usage" ("user_id", "question", "month", "outcome")
           VALUES ($1, $2, $3, 'pending') RETURNING "id"`,
          [userId, questionId, window.monthKey],
        ),
      );
      if (!row) {
        throw new Error("ask_usage insert returned no row");
      }
      return { kind: "reserved", id: row.id, used };
    });
  }

  async finish(id: string, result: AskUsageResult): Promise<void> {
    await this.dataSource.query(
      `UPDATE "ask_usage"
       SET "outcome" = $2, "reason" = $3, "input_tokens" = $4, "output_tokens" = $5,
           "cache_read_tokens" = $6, "cost_micro_usd" = $7
       WHERE "id" = $1`,
      [
        id,
        result.outcome,
        result.reason,
        result.inputTokens,
        result.outputTokens,
        result.cacheReadTokens,
        result.costMicroUsd,
      ],
    );
  }
}
