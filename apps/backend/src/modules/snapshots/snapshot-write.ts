import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { AccountDetail } from "../../entities/account-detail.entity";
import { syncBalancesToNewestRecord } from "./balance-rule";
import { monthKey } from "./london-date";
import type { YearMonth } from "./london-date";

export interface SnapshotRowWrite {
  accountId: string;
  year: number;
  month: number;
  /** Already signed by account type (see storedBalance). */
  value: number;
  asOfDate: string;
  /**
   * Check-in rows only (R2-5): `confirmed` ("No change") or `calculated`. Overrides
   * `opts.source` for this row; leave it out for a typed figure.
   */
  source?: "manual" | "confirmed" | "calculated";
}

export interface SnapshotWriteOptions {
  source: "manual" | "agent";
  importBatchId: string | null;
  current: YearMonth;
  /**
   * Import writes only (source `agent`): an existing row is replaced only when its source is
   * `agent` or its key is in this list (rows the user ticked). Decided by the database at write
   * time, so a manual or connected value inserted after the import read the table is never
   * overwritten. Rows held back this way are not returned.
   */
  forceOverwrite?: ReadonlyArray<{ accountId: string; year: number; month: number }>;
  /**
   * The `updated_at` of every row a `manual` write stores (the version its ETag names). Defaults
   * to the time of the write.
   */
  updatedAt?: Date;
  /** The caller holds every written account's row lock already (see syncBalancesToNewestRecord). */
  accountsLocked?: boolean;
  /**
   * `PUT /snapshots/:month` only: a £0 for a closed account, in the month it closed or later, is
   * what is stored already, so it is left out rather than refused. Phone apps from before accounts
   * could be closed still ask for it in the check-in, beside the open accounts.
   */
  skipClosedZeros?: boolean;
}

const CHUNK = 1000;

const byKey = (x: SnapshotRowWrite, y: SnapshotRowWrite) =>
  (x.accountId < y.accountId ? -1 : x.accountId > y.accountId ? 1 : 0) ||
  x.year - y.year ||
  x.month - y.month;

/**
 * The E30 upsert, shared by `PUT /snapshots/:month` (source `manual`) and the import commit
 * (source `agent`, stamped with the batch). Runs inside the caller's transaction: latest write
 * wins on (account_id, year, month), and each account's balance then follows its newest recorded
 * month (decision 8 option A, `syncBalancesToNewestRecord`).
 * Callers have already checked that every account belongs to `userId`. Returns the rows written.
 */
export async function writeSnapshotRows(
  manager: EntityManager,
  userId: string,
  rows: Array<SnapshotRowWrite>,
  opts: SnapshotWriteOptions,
): Promise<Array<SnapshotRowWrite>> {
  if (rows.length === 0) {
    return [];
  }
  const open = await rowsInOpenMonths(manager, userId, rows, opts);
  // Stable lock order for concurrent batches.
  const sorted = open.sort(byKey);
  const written =
    opts.source === "agent"
      ? await writeProtected(manager, userId, sorted, opts)
      : await writeAll(manager, userId, sorted, opts);
  // Today's balance is the newest recorded month: a current-month value moves it, and so does a
  // past month when nothing newer is recorded. A past month under a newer one leaves it alone.
  await syncBalancesToNewestRecord(
    manager,
    userId,
    written.map((r) => r.accountId),
    { locked: true },
  );
  return written;
}

const ClosedMonthRow = z.object({ id: z.string(), closed: z.string().nullable() });

/**
 * A closed account keeps every month before the one it closed in, and those can still be corrected.
 * From that month on it is £0, so a value there is refused (409) and nothing is written. The
 * accounts are locked first, in id order (unless the caller holds the locks), so none can be closed
 * between this read and the write. Returns the rows to write: all of them, or all but the £0 ones
 * `skipClosedZeros` leaves out.
 */
async function rowsInOpenMonths(
  manager: EntityManager,
  userId: string,
  rows: ReadonlyArray<SnapshotRowWrite>,
  opts: SnapshotWriteOptions,
): Promise<Array<SnapshotRowWrite>> {
  const closed = parseRows(
    "snapshots.closed-months",
    ClosedMonthRow,
    await manager.query(
      `SELECT "id", to_char("closed_on", 'YYYY-MM') AS "closed" FROM "accounts"
        WHERE "user_id" = $1 AND "id" = ANY($2::uuid[]) ORDER BY "id"${opts.accountsLocked === true ? "" : " FOR UPDATE"}`,
      [userId, [...new Set(rows.map((r) => r.accountId))]],
    ),
  );
  const closedMonths = new Map(closed.map((row) => [row.id, row.closed]));
  const inClosedMonth = (r: SnapshotRowWrite) => {
    const month = closedMonths.get(r.accountId);
    return month !== null && month !== undefined && monthKey(r) >= month;
  };
  if (rows.some((r) => inClosedMonth(r) && !(opts.skipClosedZeros === true && r.value === 0))) {
    throw new ConflictException({
      code: "conflict",
      message:
        "This account is closed, so only the months before it closed can change. Reopen it to change later ones.",
    });
  }
  return rows.filter((r) => !inClosedMonth(r));
}

async function writeAll(
  manager: EntityManager,
  userId: string,
  sorted: Array<SnapshotRowWrite>,
  opts: SnapshotWriteOptions,
): Promise<Array<SnapshotRowWrite>> {
  const updatedAt = opts.updatedAt ?? new Date();
  for (let i = 0; i < sorted.length; i += CHUNK) {
    await manager
      .createQueryBuilder()
      .insert()
      .into(AccountDetail)
      .values(
        sorted.slice(i, i + CHUNK).map((r) => ({
          accountId: r.accountId,
          userId,
          year: r.year,
          month: r.month,
          value: r.value,
          asOfDate: r.asOfDate,
          source: r.source ?? opts.source,
          importBatchId: opts.importBatchId,
          updatedAt,
        })),
      )
      .orUpdate(
        ["value", "as_of_date", "source", "import_batch_id", "updated_at"],
        ["account_id", "year", "month"],
      )
      .execute();
  }
  return sorted;
}

async function writeProtected(
  manager: EntityManager,
  userId: string,
  sorted: Array<SnapshotRowWrite>,
  opts: SnapshotWriteOptions,
): Promise<Array<SnapshotRowWrite>> {
  const force = opts.forceOverwrite ?? [];
  const done = new Set<string>();
  for (let i = 0; i < sorted.length; i += CHUNK) {
    const chunk = sorted.slice(i, i + CHUNK);
    const returned: Array<{ account_id: string; year: number; month: number }> =
      await manager.query(
        `INSERT INTO "account_details"
           ("account_id", "user_id", "year", "month", "value", "as_of_date", "source",
            "import_batch_id", "updated_at")
         SELECT t.a, $1, t.y, t.m, t.v, t.d, $2, $3, now()
         FROM unnest($4::uuid[], $5::int[], $6::int[], $7::numeric[], $8::date[])
           AS t(a, y, m, v, d)
         ON CONFLICT ("account_id", "year", "month") DO UPDATE
           SET "value" = EXCLUDED."value", "as_of_date" = EXCLUDED."as_of_date",
               "source" = EXCLUDED."source", "import_batch_id" = EXCLUDED."import_batch_id",
               "updated_at" = now()
           WHERE "account_details"."source" = 'agent'
              OR ("account_details"."account_id", "account_details"."year", "account_details"."month")
                 IN (SELECT * FROM unnest($9::uuid[], $10::int[], $11::int[]))
         RETURNING "account_id", "year", "month"`,
        [
          userId,
          opts.source,
          opts.importBatchId,
          chunk.map((r) => r.accountId),
          chunk.map((r) => r.year),
          chunk.map((r) => r.month),
          chunk.map((r) => r.value),
          chunk.map((r) => r.asOfDate),
          force.map((f) => f.accountId),
          force.map((f) => f.year),
          force.map((f) => f.month),
        ],
      );
    for (const r of returned) {
      done.add(`${r.account_id}|${r.year}|${r.month}`);
    }
  }
  return sorted.filter((r) => done.has(`${r.accountId}|${r.year}|${r.month}`));
}
