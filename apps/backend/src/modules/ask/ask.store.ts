import { AskSavedAnswer } from "@flump/api-contract";
import type { AskQuestionId } from "@flump/api-contract";
import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { grantConsentOnce, withdrawAllConsents } from "../../audit/consents";
import { parseRows } from "../../common/parse-rows";
import {
  ASK_PENDING_STALE_MINUTES,
  ASK_STALE_PENDING_SQL,
  ASK_STALE_REASON,
} from "../../entities/ask-usage.entity";
import type { AskUsageOutcome } from "../../entities/ask-usage.entity";

/** What the consent row records as agreed to. Give it a new date when the opt-in words change. */
const ASK_CONSENT_VERSION = "ai-answers-2026-12-22";

/** The limits a reservation is checked against. */
export interface AskLimits {
  /** Questions answered this month, from the plan. */
  monthly: number;
  /** Questions sent to the model today (London), whatever their outcome. */
  daily: number;
  /** Today's cost across everyone, in millionths of a US dollar. */
  spendMicroUsd: number;
  /**
   * What the question is held at in today's spend while it is answered (the `pending` row's cost,
   * replaced by the real cost when it finishes), in millionths of a US dollar.
   */
  holdMicroUsd: number;
}

/** The London month and day a reservation counts in. */
export interface AskWindow {
  monthKey: string;
  dayStart: Date;
}

/**
 * `answered`: a saved answer for these figures is there now (another request saved it while this
 * one read the figures). `in_flight`: the same person is already asking the same question; wait
 * for it, then look for its saved answer.
 */
export type AskReservation =
  | { kind: "reserved"; id: string; used: number }
  | { kind: "answered" }
  | { kind: "in_flight" }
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
  monthUsed(userId: string, window: AskWindow): Promise<number>;
  reserve(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    window: AskWindow,
    limits: AskLimits,
  ): Promise<AskReservation>;
  /** Whether a question of this person's is still being answered (a fresh `pending` row). */
  inFlight(userId: string, questionId: AskQuestionId): Promise<boolean>;
  /** Settles the reservation, saving the answer with it when there is one, all at once. */
  finish(id: string, result: AskUsageResult, save: AskSave | null): Promise<void>;
}

/** An answer to keep with a finished question. */
export interface AskSave {
  userId: string;
  questionId: AskQuestionId;
  hash: string;
  answer: AskSavedAnswer;
}

export const ASK_STORAGE = Symbol("ASK_STORAGE");

/** A saved answer, none, or a row whose JSON no longer reads as an answer. */
export type StoredAnswer = AskSavedAnswer | "unreadable" | null;

const Count = z.object({ n: z.coerce.number().int() });
const Sum = z.object({ total: z.number() });
const Answer = z.object({ answer: z.unknown() });
const Id = z.object({ id: z.string() });

/** A `pending` row younger than ASK_PENDING_STALE_MINUTES: a question still being answered. */
const FRESH_PENDING = `"outcome" = 'pending'
  AND "created_at" > now() - interval '${ASK_PENDING_STALE_MINUTES} minutes'`;

/**
 * Rows that count against the monthly allowance: questions answered, and ones still being answered
 * (a fresh `pending` row holds the place; a stale one does not). Fallbacks, refusals and check
 * failures do not.
 */
const COUNTED = `("outcome" = 'shown' OR (${FRESH_PENDING}))`;

/**
 * Advisory lock keys: one per person for the allowance and caps, and one for everyone for the
 * spend breaker, always taken in that order. The prefixes differ, so no user id can share a key
 * with the spend lock.
 */
// an advisory lock query keyed by user id, not a credential
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
const USER_LOCK = `SELECT pg_advisory_xact_lock(hashtext('ask_usage:' || $1))`;
const SPEND_LOCK = `SELECT pg_advisory_xact_lock(hashtext('ask_spend'))`;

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

  /** Saves an answer as `finish` does, outside a question (tests and support). */
  async saveAnswer(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    answer: AskSavedAnswer,
  ): Promise<void> {
    await this.dataSource.transaction((manager) =>
      saveIn(manager, { userId, questionId, hash, answer }),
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
   * Checks the allowance, the daily cap and the spend breaker and holds a `pending` row. Under a
   * per-person lock, so two questions at once cannot both take the last place, and a second click
   * finds the first one's saved answer or waits for it (`answered`, `in_flight`). The spend check
   * and the insert run under one lock for everyone, so questions at once from many people each see
   * the others' holds. Settles the person's stale `pending` rows first.
   */
  async reserve(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    window: AskWindow,
    limits: AskLimits,
  ): Promise<AskReservation> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(USER_LOCK, [userId]);
      await manager.query(
        `UPDATE "ask_usage" SET "outcome" = 'fallback', "reason" = '${ASK_STALE_REASON}'
         WHERE "user_id" = $1 AND ${ASK_STALE_PENDING_SQL}`,
        [userId],
      );
      const saved: unknown = await manager.query(
        `SELECT 1 FROM "ask_answers"
         WHERE "user_id" = $1 AND "question" = $2 AND "figures_hash" = $3 LIMIT 1`,
        [userId, questionId, hash],
      );
      if (Array.isArray(saved) && saved.length > 0) {
        return { kind: "answered" };
      }
      if (await inFlightIn(manager, userId, questionId)) {
        return { kind: "in_flight" };
      }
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
      await manager.query(SPEND_LOCK);
      // Pending rows count at their hold, stale ones too: a question that never finished may
      // still have been billed.
      const [spend] = parseRows(
        "ask.reserve-spend",
        Sum,
        await manager.query(
          `SELECT COALESCE(SUM("cost_micro_usd"), 0)::float8 AS "total" FROM "ask_usage"
           WHERE "created_at" >= $1`,
          [window.dayStart],
        ),
      );
      if ((spend?.total ?? 0) + limits.holdMicroUsd > limits.spendMicroUsd) {
        return { kind: "spend_cap" };
      }
      const [row] = parseRows(
        "ask.reserve-insert",
        Id,
        await manager.query(
          `INSERT INTO "ask_usage" ("user_id", "question", "month", "outcome", "cost_micro_usd")
           VALUES ($1, $2, $3, 'pending', $4) RETURNING "id"`,
          [userId, questionId, window.monthKey, limits.holdMicroUsd],
        ),
      );
      if (!row) {
        throw new Error("ask_usage insert returned no row");
      }
      return { kind: "reserved", id: row.id, used };
    });
  }

  inFlight(userId: string, questionId: AskQuestionId): Promise<boolean> {
    return inFlightIn(this.dataSource.manager, userId, questionId);
  }

  /**
   * The usage row and the saved answer in one transaction: whoever waits on this question sees it
   * finished only once its answer is there.
   */
  async finish(id: string, result: AskUsageResult, save: AskSave | null): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (save) {
        await saveIn(manager, save);
      }
      await manager.query(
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
    });
  }
}

async function inFlightIn(
  manager: EntityManager,
  userId: string,
  questionId: AskQuestionId,
): Promise<boolean> {
  const rows: unknown = await manager.query(
    `SELECT 1 FROM "ask_usage"
     WHERE "user_id" = $1 AND "question" = $2 AND ${FRESH_PENDING} LIMIT 1`,
    [userId, questionId],
  );
  return Array.isArray(rows) && rows.length > 0;
}

/**
 * Saves an answer only while the person is still opted in, in one statement: turning answers off
 * while the model was answering leaves nothing behind. Then deletes the person's answers to the
 * same question for other figures, so each question keeps one saved answer, the latest.
 */
async function saveIn(manager: EntityManager, save: AskSave): Promise<void> {
  await manager.query(
    `INSERT INTO "ask_answers" ("user_id", "question", "figures_hash", "answer")
     SELECT $1::varchar, $2::varchar, $3::varchar, $4::jsonb WHERE EXISTS (${OPEN_CONSENT})
     ON CONFLICT ("user_id", "question", "figures_hash") DO NOTHING`,
    [save.userId, save.questionId, save.hash, JSON.stringify(save.answer)],
  );
  await manager.query(
    `DELETE FROM "ask_answers"
     WHERE "user_id" = $1 AND "question" = $2 AND "figures_hash" <> $3`,
    [save.userId, save.questionId, save.hash],
  );
}
