import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { grantConsentOnce, withdrawAllConsents } from "../../audit/consents";
import { parseFirstRow } from "../../common/parse-rows";
import { RECEIPT_READ_STALE_MINUTES } from "../../entities/receipt-read.entity";
import type { ReceiptReadOutcome } from "../../entities/receipt-read.entity";

/** What the consent row records as agreed to: the first version of receipt reading. */
const RECEIPT_CONSENT_VERSION = "ai-receipts-2026-12-22";

/** The limits a receipt is checked against before it is sent. */
export interface ReceiptReadLimits {
  /** Receipts one person may have read since `dayStart`, whatever their outcome. */
  daily: number;
  /** Receipts one person may have being read at once: each holds its file in memory. */
  atOnce: number;
  /** Cost across everyone since `dayStart`, in millionths of a US dollar. */
  spendMicroUsd: number;
  /** What this receipt counts as until it finishes, in millionths of a US dollar. */
  holdMicroUsd: number;
}

export type ReceiptReservation =
  | { kind: "reserved"; id: string }
  | { kind: "daily_limit" }
  | { kind: "too_many_at_once" }
  | { kind: "spend_cap" };

/** The storage the service needs, behind an interface so its unit tests use a fake. */
export interface ReceiptReadStorage {
  isOptedIn(userId: string): Promise<boolean>;
  setOptedIn(userId: string, on: boolean): Promise<void>;
  reserve(userId: string, dayStart: Date, limits: ReceiptReadLimits): Promise<ReceiptReservation>;
  finish(
    id: string,
    outcome: Exclude<ReceiptReadOutcome, "pending">,
    costMicroUsd: number,
  ): Promise<void>;
}

export const RECEIPT_READ_STORAGE = Symbol("RECEIPT_READ_STORAGE");

const Counts = z.object({ n: z.number().int(), reading: z.number().int() });
const Sum = z.object({ total: z.number() });
const Id = z.object({ id: z.string() });

/**
 * One lock for everyone: the daily limit, the spend cap and the insert run under it, so receipts
 * sent at once each see the others' rows. Held for three short queries, never while a model reads.
 */
const RESERVE_LOCK = `SELECT pg_advisory_xact_lock(hashtext('receipt_reads'))`;

/** Postgres storage for reading receipts: the opt-in and the usage log. */
@Injectable()
export class ReceiptReadStore implements ReceiptReadStorage {
  constructor(private readonly dataSource: DataSource) {}

  async isOptedIn(userId: string): Promise<boolean> {
    const rows: unknown = await this.dataSource.query(
      `SELECT 1 FROM "consents"
       WHERE "user_id" = $1 AND "kind" = 'ai_receipts' AND "withdrawn_at" IS NULL LIMIT 1`,
      [userId],
    );
    return Array.isArray(rows) && rows.length > 0;
  }

  async setOptedIn(userId: string, on: boolean): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (on) {
        await grantConsentOnce(manager, {
          userId,
          kind: "ai_receipts",
          version: RECEIPT_CONSENT_VERSION,
        });
      } else {
        await withdrawAllConsents(manager, { userId, kind: "ai_receipts" });
      }
    });
  }

  async reserve(
    userId: string,
    dayStart: Date,
    limits: ReceiptReadLimits,
  ): Promise<ReceiptReservation> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(RESERVE_LOCK);
      const today = parseFirstRow(
        "receipt-reads.reserve-day",
        Counts,
        await manager.query(
          `SELECT COUNT(*)::int AS "n",
             COUNT(*) FILTER (
               WHERE "outcome" = 'pending' AND "created_at" > now() - make_interval(mins => $3)
             )::int AS "reading"
           FROM "receipt_reads" WHERE "user_id" = $1 AND "created_at" >= $2`,
          [userId, dayStart, RECEIPT_READ_STALE_MINUTES],
        ),
      );
      if (today.n >= limits.daily) {
        return { kind: "daily_limit" };
      }
      if (today.reading >= limits.atOnce) {
        return { kind: "too_many_at_once" };
      }
      // Pending rows count at their hold, stale ones too: a read that never finished may still
      // have been billed.
      const spend = parseFirstRow(
        "receipt-reads.reserve-spend",
        Sum,
        await manager.query(
          `SELECT COALESCE(SUM("cost_micro_usd"), 0)::float8 AS "total" FROM "receipt_reads"
           WHERE "created_at" >= $1`,
          [dayStart],
        ),
      );
      if (spend.total + limits.holdMicroUsd > limits.spendMicroUsd) {
        return { kind: "spend_cap" };
      }
      const row = parseFirstRow(
        "receipt-reads.reserve-insert",
        Id,
        await manager.query(
          `INSERT INTO "receipt_reads" ("user_id", "outcome", "cost_micro_usd")
           VALUES ($1, 'pending', $2) RETURNING "id"`,
          [userId, limits.holdMicroUsd],
        ),
      );
      return { kind: "reserved", id: row.id };
    });
  }

  async finish(
    id: string,
    outcome: Exclude<ReceiptReadOutcome, "pending">,
    costMicroUsd: number,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE "receipt_reads" SET "outcome" = $2, "cost_micro_usd" = $3 WHERE "id" = $1`,
      [id, outcome, costMicroUsd],
    );
  }
}
