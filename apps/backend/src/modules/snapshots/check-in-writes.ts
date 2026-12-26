import { ConflictException, NotFoundException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

const StoredCheckIn = z.object({ completedAt: z.date().nullable() });
const AccountRow = z.object({ id: z.string() });

export interface FinishedCheckIn {
  finishedAt: Date;
  startedBefore: boolean;
}

export async function checkInFinishedAt(
  em: EntityManager,
  userId: string,
  month: string,
): Promise<Date | null | undefined> {
  const [row] = parseRows(
    "snapshots.check-in",
    StoredCheckIn,
    await em.query(
      `SELECT "completed_at" AS "completedAt" FROM "snapshot_checkins"
        WHERE "user_id" = $1 AND "month" = $2`,
      [userId, month],
    ),
  );
  return row?.completedAt;
}

export async function finishCheckInIn(
  em: EntityManager,
  userId: string,
  month: string,
  now: Date,
): Promise<FinishedCheckIn | null> {
  const before = await checkInFinishedAt(em, userId, month);
  const [row] = parseRows(
    "snapshots.finish-check-in",
    StoredCheckIn,
    await em.query(
      `INSERT INTO "snapshot_checkins" ("user_id", "month", "completed_at") VALUES ($1, $2, $3)
       ON CONFLICT ("user_id", "month") DO UPDATE SET "completed_at" = EXCLUDED."completed_at"
       WHERE "snapshot_checkins"."completed_at" IS NULL
       RETURNING "completed_at" AS "completedAt"`,
      [userId, month, now],
    ),
  );
  return row?.completedAt ? { finishedAt: row.completedAt, startedBefore: before === null } : null;
}

export async function unfinishCheckInIn(
  em: EntityManager,
  userId: string,
  month: string,
  { finishedAt, startedBefore }: FinishedCheckIn,
): Promise<void> {
  const current = await checkInFinishedAt(em, userId, month);
  if (!current) {
    throw new NotFoundException("Check-in not found");
  }
  if (current.getTime() !== finishedAt.getTime()) {
    throw new ConflictException("This check-in was finished again since");
  }
  await em.query(
    startedBefore
      ? `UPDATE "snapshot_checkins" SET "completed_at" = NULL WHERE "user_id" = $1 AND "month" = $2`
      : `DELETE FROM "snapshot_checkins" WHERE "user_id" = $1 AND "month" = $2`,
    [userId, month],
  );
}

export async function accountsWithoutBalance(
  em: EntityManager,
  userId: string,
  month: string,
  {
    deletedIds = [],
    reopened = [],
  }: { deletedIds?: ReadonlyArray<number>; reopened?: ReadonlyArray<string> } = {},
): Promise<Array<string>> {
  const [year, monthNumber] = month.split("-").map(Number);
  const rows = parseRows(
    "snapshots.accounts-without-balance",
    AccountRow,
    await em.query(
      `SELECT a."id" FROM "accounts" a
        WHERE a."user_id" = $1 AND (a."closed_on" IS NULL OR a."id" = ANY($5::uuid[]))
          AND a."connection_id" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "account_details" d
             WHERE d."account_id" = a."id" AND d."year" = $2 AND d."month" = $3
               AND d."id" <> ALL($4::int[]))`,
      [userId, year, monthNumber, deletedIds, reopened],
    ),
  );
  return rows.map((row) => row.id);
}
