import { SNAPSHOT_WRITE_SOURCES } from "@flump/api-contract";
import type { SnapshotWriteSource } from "@flump/api-contract";
import { calculateCheckInBalance } from "@flump/finance-engine";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { withChangeRefusal } from "../../changes/change-handler";
import { parseRows } from "../../common/parse-rows";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { syncBalancesToNewestRecord } from "./balance-rule";
import { isRealDate, londonDate, londonYearMonth, monthKey } from "./london-date";
import type { YearMonth } from "./london-date";
import { checkSnapshotMonth, defaultAsOfDate, isValidSnapshotValue, UUID } from "./snapshot-rules";
import { writeSnapshotRows } from "./snapshot-write";
import { storedBalance } from "./stored-balance";

/**
 * The month-end balance writes. SnapshotsService runs `checkMonthWrite` then `writeMonthIn` for
 * `PUT /snapshots/:month`, as it always ran that write; a change-set commit calls the `*In(em)`
 * forms (which run the same two steps) inside its one transaction, so a
 * balance saved from a change set obeys exactly the rules of the History page and the check-in.
 */

const VersionedRow = z.object({
  account_id: z.string(),
  value: z.string(),
  as_of_date: z.string(),
  source: z.string(),
  version: z.string(),
});
const BaseRow = z.object({
  account_id: z.string(),
  year: z.number(),
  month: z.number(),
  value: z.string(),
});
const SourcedValueRow = z.object({ account_id: z.string(), value: z.string(), source: z.string() });

const MAX_SNAPSHOT_VALUES = 200;

interface SnapshotValueInput {
  accountId: string;
  value: number;
  asOfDate?: string;
  /** manual (default), confirmed or calculated; anything else is rejected (R2-5). */
  source?: string;
}

export interface UpsertSnapshotInput {
  values: Array<SnapshotValueInput>;
  complete?: boolean;
  /** The save is a check-in answer: it starts the month's check-in (CH-3). */
  checkIn?: boolean;
}

export interface UpsertSnapshotResult {
  month: string;
  values: Array<{
    accountId: string;
    value: number;
    asOfDate: string;
    source: SnapshotWriteSource;
  }>;
  completed: boolean;
}

const MONTH_ERRORS = {
  bad_month: "month must be YYYY-MM",
  future_month: "month must not be in the future",
  too_early: "month is too far in the past",
} as const;

/**
 * `PUT /snapshots/:month`: batch upsert of account values for one Europe/London month. Partial
 * allowed, past months editable, future months rejected. Every account must belong to `userId`;
 * a foreign or unknown id fails the whole request with the same 404 as an unknown account, and
 * nothing is written.
 *
 * The latest write wins unless `options.expected` is given (the `If-Match` list, BE-16): then a
 * row this request would replace must have one of those versions, or already hold the same
 * figure, else the whole request is a 412 and nothing is written. `now` is the time of the
 * write and the version (`updated_at`) of every row it stores.
 */
async function upsertMonthIn(
  manager: EntityManager,
  userId: string,
  monthParam: string,
  input: UpsertSnapshotInput,
  now: Date = new Date(),
  options: { expected?: ReadonlyArray<Date> } = {},
): Promise<UpsertSnapshotResult> {
  return writeMonthIn(manager, userId, checkMonthWrite(monthParam, input, now), options);
}

/** A month's values checked against every rule that reads no row (see `checkMonthWrite`). */
export interface CheckedMonthWrite {
  input: UpsertSnapshotInput;
  now: Date;
  target: YearMonth;
  current: YearMonth;
  rows: Array<MonthWriteRow>;
}

interface MonthWriteRow {
  accountId: string;
  value: number;
  asOfDate: string;
  asOfDateGiven: boolean;
  source: SnapshotWriteSource;
}

/**
 * The rules of `PUT /snapshots/:month` that read no row: the month window, the values, the dates
 * and the sources. A 400 here opens no transaction.
 */
export function checkMonthWrite(
  monthParam: string,
  input: UpsertSnapshotInput,
  now: Date = new Date(),
): CheckedMonthWrite {
  const checked = checkSnapshotMonth(monthParam, now);
  if (!checked.ok) {
    throw new BadRequestException(MONTH_ERRORS[checked.code]);
  }
  const target = checked.target;
  const current = londonYearMonth(now);

  const values = input?.values;
  if (!Array.isArray(values)) {
    throw new BadRequestException("values must be an array");
  }
  if (values.length > MAX_SNAPSHOT_VALUES) {
    throw new BadRequestException(`at most ${MAX_SNAPSHOT_VALUES} values per request`);
  }
  const today = londonDate(now);
  const defaultDate = defaultAsOfDate(target, now);
  const seen = new Set<string>();
  const rows = values.map((entry) => {
    if (!entry || typeof entry.accountId !== "string" || entry.accountId.length === 0) {
      throw new BadRequestException("each value needs an accountId");
    }
    const accountId = entry.accountId.toLowerCase();
    if (seen.has(accountId)) {
      throw new BadRequestException("an account can appear only once per request");
    }
    seen.add(accountId);
    const value = entry.value;
    if (!isValidSnapshotValue(value)) {
      throw new BadRequestException("value must be a number with at most 2 decimal places");
    }
    let asOfDate = defaultDate;
    if (entry.asOfDate !== undefined) {
      if (typeof entry.asOfDate !== "string" || !isRealDate(entry.asOfDate)) {
        throw new BadRequestException("asOfDate must be a valid YYYY-MM-DD date");
      }
      if (entry.asOfDate.slice(0, 7) !== monthKey(target)) {
        throw new BadRequestException("asOfDate must fall inside the month");
      }
      if (entry.asOfDate > today) {
        throw new BadRequestException("asOfDate must not be in the future");
      }
      asOfDate = entry.asOfDate;
    }
    // The server decides which sources a client may send: onboarding, connected, backfill and
    // agent stay server-set (R2-5).
    const sent = entry.source ?? "manual";
    const source = SNAPSHOT_WRITE_SOURCES.find((s) => s === sent);
    if (source === undefined) {
      throw new BadRequestException("source must be manual, confirmed or calculated");
    }
    return {
      accountId,
      value,
      asOfDate,
      // False when the date is the default: a repeat of the same save on a later day must still
      // read as the same save (see checkVersions).
      asOfDateGiven: entry.asOfDate !== undefined,
      source,
    };
  });
  // Stable lock order for concurrent batches (the response keeps this order).
  rows.sort((x, y) => (x.accountId < y.accountId ? -1 : x.accountId > y.accountId ? 1 : 0));

  return { input, now, target, current, rows };
}

/** Writes checked values in the caller's transaction (see `upsertMonthIn`). */
export async function writeMonthIn(
  manager: EntityManager,
  userId: string,
  checked: CheckedMonthWrite,
  options: { expected?: ReadonlyArray<Date> } = {},
): Promise<UpsertSnapshotResult> {
  const { input, now, target, current, rows } = checked;
  // Authorisation inside the transaction (no gap in which an account can be deleted). Only
  // UUID-shaped ids can match; every id must be the caller's, else the same 404 as unknown.
  const types = new Map<string, string>();
  if (rows.length > 0) {
    const ids = rows.map((r) => r.accountId);
    const owned = ids.every((id) => UUID.test(id))
      ? await manager.find(Account, {
          where: { id: In(ids), userId },
          select: {
            id: true,
            type: true,
            balance: true,
            interestRate: true,
            monthlyContribution: true,
          },
        })
      : [];
    if (owned.length !== ids.length) {
      throw new NotFoundException("Account not found");
    }
    for (const a of owned) {
      types.set(a.id, a.type);
    }
    await checkCalculatedValues(manager, userId, rows, owned, monthKey(target));
    // Liabilities are stored negative, as connected sync does, whatever sign was typed.
    for (const r of rows) {
      r.value = storedBalance(types.get(r.accountId) ?? "", r.value);
    }
    if (options.expected) {
      await checkVersions(manager, userId, rows, target, options.expected);
    }
  }
  await writeSnapshotRows(
    manager,
    userId,
    rows.map((r) => ({ ...r, year: target.year, month: target.month })),
    { source: "manual", importBatchId: null, current, updatedAt: now },
  );
  if (input.complete === true) {
    // Finishes the month's check-in, whether or not a started row exists.
    await manager.query(
      `INSERT INTO "snapshot_checkins" ("user_id", "month", "completed_at") VALUES ($1, $2, now())
       ON CONFLICT ("user_id", "month") DO UPDATE SET "completed_at" = now()
       WHERE "snapshot_checkins"."completed_at" IS NULL`,
      [userId, monthKey(target)],
    );
  } else if (input.checkIn === true && rows.length > 0) {
    // A balance saved by the check-in starts the month's check-in (CH-3): the row says only
    // that, with no finish time. Other writes (account edits, History, sync) never send it.
    await manager.query(
      `INSERT INTO "snapshot_checkins" ("user_id", "month", "completed_at") VALUES ($1, $2, NULL)
       ON CONFLICT ("user_id", "month") DO NOTHING`,
      [userId, monthKey(target)],
    );
  }

  return {
    month: monthKey(target),
    values: rows.map((r) => ({
      accountId: r.accountId,
      value: r.value,
      asOfDate: r.asOfDate,
      source: r.source,
    })),
    completed: input.complete === true,
  };
}

/** A money value in whole pence, for comparing stored and sent values to the penny. */
const toPence = (v: number) => Math.round(v * 100);
/** As `toPence`, ignoring the sign. */
const absPence = (v: number) => Math.round(Math.abs(v) * 100);

/**
 * The `If-Match` check (BE-16). Locks the month's existing rows for the request's accounts, so
 * a concurrent write waits and is then checked against what this one stored. A row is stale
 * when its version (to the millisecond, as the ETag carries it) is not one the client read. A
 * stale row that already holds the same value, source and (when the request names one) date is let through: that is a
 * repeat of a save whose answer was lost, and writing it again changes nothing.
 */
async function checkVersions(
  manager: EntityManager,
  userId: string,
  rows: ReadonlyArray<{
    accountId: string;
    value: number;
    asOfDate: string;
    asOfDateGiven: boolean;
    source: SnapshotWriteSource;
  }>,
  target: { year: number; month: number },
  expected: ReadonlyArray<Date>,
): Promise<void> {
  // Lock order: accounts first, then their month rows, as connected sync does
  // (bank-connection-sync.ts). A current-month write updates the account balance afterwards, so
  // taking the month rows first could deadlock with a sync of the same account.
  await manager.query(
    `SELECT "id" FROM "accounts"
      WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])
      ORDER BY "id"
        FOR UPDATE`,
    [userId, rows.map((r) => r.accountId)],
  );
  const existing = parseRows(
    "snapshots.check-versions",
    VersionedRow,
    await manager.query(
      `SELECT "account_id", "value", to_char("as_of_date", 'YYYY-MM-DD') AS "as_of_date", "source",
            to_char(date_trunc('milliseconds', "updated_at") AT TIME ZONE 'UTC',
                    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "version"
       FROM "account_details"
      WHERE "user_id" = $1 AND "account_id" = ANY($2::uuid[]) AND "year" = $3 AND "month" = $4
      ORDER BY "account_id"
        FOR UPDATE`,
      [userId, rows.map((r) => r.accountId), target.year, target.month],
    ),
  );
  const versions = new Set(expected.map((d) => d.toISOString()));
  for (const stored of existing) {
    if (versions.has(stored.version)) {
      continue;
    }
    const row = rows.find((r) => r.accountId === stored.account_id);
    const same =
      row !== undefined &&
      toPence(Number(stored.value)) === toPence(row.value) &&
      (!row.asOfDateGiven || stored.as_of_date === row.asOfDate) &&
      stored.source === row.source;
    if (!same) {
      throw preconditionFailed();
    }
  }
}

/**
 * A `calculated` value must be the figure the engine works out from the account's rate, regular
 * payment and latest earlier recorded value, to the penny, so the label cannot be put on an
 * arbitrary number (R2-5). Anything else fails the whole request and nothing is written.
 */
async function checkCalculatedValues(
  manager: EntityManager,
  userId: string,
  rows: ReadonlyArray<{ accountId: string; value: number; source: SnapshotWriteSource }>,
  accounts: ReadonlyArray<
    Pick<Account, "id" | "type" | "balance" | "interestRate" | "monthlyContribution">
  >,
  month: string,
): Promise<void> {
  const calculated = rows.filter((r) => r.source === "calculated");
  if (calculated.length === 0) {
    return;
  }
  const [year = Number.NaN, monthNumber = Number.NaN] = month.split("-").map(Number);
  const bases = parseRows(
    "snapshots.calculated.bases",
    BaseRow,
    await manager.query(
      `SELECT DISTINCT ON ("account_id") "account_id", "year", "month", "value"
         FROM "account_details"
        WHERE "user_id" = $1 AND "account_id" = ANY($2::uuid[])
          AND ("year" * 12 + "month") < ($3::int * 12 + $4::int)
        ORDER BY "account_id", "year" DESC, "month" DESC`,
      [userId, calculated.map((r) => r.accountId), year, monthNumber],
    ),
  );
  // A retried save of the same calculated figure for this month (its first response lost) is
  // accepted as it is: the row already holds it, and the saved balance moved to it.
  const existing = parseRows(
    "snapshots.calculated.existing",
    SourcedValueRow,
    await manager.query(
      `SELECT "account_id", "value", "source" FROM "account_details"
        WHERE "user_id" = $1 AND "account_id" = ANY($2::uuid[]) AND "year" = $3 AND "month" = $4`,
      [userId, calculated.map((r) => r.accountId), year, monthNumber],
    ),
  );
  for (const r of calculated) {
    const same = existing.find(
      (e) =>
        e.account_id === r.accountId &&
        e.source === "calculated" &&
        absPence(Number(e.value)) === absPence(r.value),
    );
    if (same) {
      continue;
    }
    const account = accounts.find((a) => a.id === r.accountId);
    const base = bases.find((b) => b.account_id === r.accountId);
    const expected = calculateCheckInBalance({
      type: account?.type,
      interestRate: account?.interestRate,
      monthlyPayment: account?.monthlyContribution,
      // Ruling (b): a saved balance edited since the latest record means no calculated figure.
      savedBalance: account?.balance,
      base: base
        ? {
            value: Number(base.value),
            month: `${base.year}-${String(base.month).padStart(2, "0")}`,
          }
        : null,
      month,
    });
    if (!expected || Math.round(Math.abs(r.value) * 100) !== Math.round(expected.value * 100)) {
      throw new BadRequestException("a calculated value must match the calculated balance");
    }
  }
}

/** One month-end value as stored: what review shows and an undo puts back. */
export interface StoredBalance {
  id: number;
  accountId: string;
  year: number;
  month: number;
  value: number;
  asOfDate: string;
  source: AccountDetail["source"];
  importBatchId: string | null;
}

const toStored = (row: AccountDetail): StoredBalance => ({
  id: row.id,
  accountId: row.accountId,
  year: row.year,
  month: row.month,
  value: Number(row.value),
  asOfDate: row.asOfDate,
  source: row.source,
  importBatchId: row.importBatchId,
});

/** The month key ("YYYY-MM") of a stored value. */
const keyOf = (row: Pick<AccountDetail, "year" | "month">): string =>
  monthKey({ year: row.year, month: row.month });

const balanceNotFound = () => new NotFoundException("Balance not found");

/**
 * A month that already has a value: an add would replace it, which only an edit (at the version
 * read) may do. Marked so a change set says why (`month_recorded`).
 */
const monthRecorded = () =>
  withChangeRefusal(
    new ConflictException({ code: "conflict", message: "This month already has a balance." }),
    "month_recorded",
  );

/** Claims `expected` on the user's value: 404 when it is not theirs, 412 when it changed. */
async function claimBalance(
  em: EntityManager,
  userId: string,
  id: number,
  expected: Date,
): Promise<AccountDetail> {
  const repo = em.getRepository(AccountDetail);
  const claim = await claimVersion(repo, { id: String(id), user_id: userId }, expected);
  if (claim === "missing") {
    throw balanceNotFound();
  }
  if (claim === "stale") {
    throw preconditionFailed();
  }
  const row = await repo.findOne({ where: { id, userId } });
  if (!row) {
    throw balanceNotFound();
  }
  return row;
}

/** The user's value with this id, or null (another user's id is null too). */
export async function findBalance(
  em: EntityManager,
  userId: string,
  id: number,
): Promise<AccountDetail | null> {
  return em.getRepository(AccountDetail).findOne({ where: { id, userId } });
}

/** The user's value of an account for a month, or null. */
export async function findBalanceForMonth(
  em: EntityManager,
  userId: string,
  accountId: string,
  month: string,
): Promise<AccountDetail | null> {
  const [year = Number.NaN, monthNumber = Number.NaN] = month.split("-").map(Number);
  return em
    .getRepository(AccountDetail)
    .findOne({ where: { accountId, userId, year, month: monthNumber } });
}

/**
 * Adds one value for a month of one of the user's accounts that has none yet, through
 * `upsertMonthIn` (the History page's write: the month window, the value rules, the sign rule and
 * the account's balance following its newest month). A month with a value already is a 409.
 */
export async function addBalanceIn(
  em: EntityManager,
  userId: string,
  input: { accountId: string; month: string; value: number },
  now: Date = new Date(),
): Promise<AccountDetail> {
  const accountId = input.accountId.toLowerCase();
  // Lock order: the account first, then its month row, as every snapshot write does.
  const account = UUID.test(accountId)
    ? await em.getRepository(Account).findOne({
        where: { id: accountId, userId },
        select: { id: true },
        lock: { mode: "pessimistic_write" },
      })
    : null;
  if (!account) {
    throw new NotFoundException("Account not found");
  }
  if (await findBalanceForMonth(em, userId, accountId, input.month)) {
    throw monthRecorded();
  }
  await upsertMonthIn(
    em,
    userId,
    input.month,
    {
      values: [{ accountId, value: input.value }],
    },
    now,
  );
  const row = await findBalanceForMonth(em, userId, accountId, input.month);
  if (!row) {
    throw balanceNotFound();
  }
  return row;
}

/**
 * Changes one of the user's values at `expected` only (claimed before the row is read), through
 * `upsertMonthIn` with the row's own account, month and date, so it is stored as a typed value
 * (`manual`) by the same rules. On a bank-connected account that is the app's manual override,
 * which the sync then leaves alone for that month (E30 D7).
 */
export async function updateBalanceIn(
  em: EntityManager,
  userId: string,
  id: number,
  input: { value: number },
  expected: Date,
  now: Date = new Date(),
): Promise<AccountDetail> {
  const row = await claimBalance(em, userId, id, expected);
  await upsertMonthIn(
    em,
    userId,
    keyOf(row),
    { values: [{ accountId: row.accountId, value: input.value, asOfDate: row.asOfDate }] },
    now,
  );
  const saved = await findBalance(em, userId, id);
  if (!saved) {
    throw balanceNotFound();
  }
  return saved;
}

/** True when the account is connected to a bank (its balances come from the bank). */
export async function isBankConnectedAccount(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<boolean> {
  const account = await em.getRepository(Account).findOne({
    where: { id: accountId, userId },
    select: { id: true, connectionId: true },
  });
  return Boolean(account?.connectionId);
}

/**
 * Deletes one of the user's values at `expected` only (claimed before the row is read); the
 * account's balance then follows its newest remaining month (decision 8 option A). Returns the
 * value as it was.
 */
export async function deleteBalanceIn(
  em: EntityManager,
  userId: string,
  id: number,
  expected: Date,
): Promise<StoredBalance> {
  const row = await claimBalance(em, userId, id, expected);
  await em.getRepository(AccountDetail).delete({ id, userId });
  await syncBalancesToNewestRecord(em, userId, [row.accountId]);
  return toStored(row);
}

const BalanceText = z.object({ balance: z.string() });

/**
 * The account's balance as stored (numeric text, to the penny), or null when the account is not
 * the user's. An add of a month-end value keeps it for its undo (`removeAddedBalanceIn`).
 */
export async function storedAccountBalance(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<string | null> {
  if (!UUID.test(accountId)) {
    return null;
  }
  const [row] = parseRows(
    "snapshots.account-balance",
    BalanceText,
    await em.query(
      `SELECT "balance"::text AS "balance" FROM "accounts" WHERE "id" = $1 AND "user_id" = $2`,
      [accountId.toLowerCase(), userId],
    ),
  );
  return row?.balance ?? null;
}

/**
 * The undo of an add: deletes the value at `expected` only, as `deleteBalanceIn` does, and the
 * account's balance follows its newest remaining month. The add moved the balance from
 * `balanceBefore` to `balanceAfter`: while the balance still holds `balanceAfter` (nothing moved
 * it since), it goes back to `balanceBefore`, whatever month is left (a balance saved since the
 * newest record, ruling (b), is not that month's value). A balance the user saved since is
 * theirs, and stays. An undo entry with no `balanceAfter` (kept before it was recorded) goes back
 * only when no month is left and the balance still holds the added value. Returns the value as
 * it was.
 */
export async function removeAddedBalanceIn(
  em: EntityManager,
  userId: string,
  id: number,
  expected: Date,
  undo: { balanceBefore: string; balanceAfter?: string } | null,
): Promise<StoredBalance> {
  const balanceNow =
    undo?.balanceAfter === undefined
      ? null
      : await storedAccountBalance(
          em,
          userId,
          (await findBalance(em, userId, id))?.accountId ?? "",
        );
  const removed = await deleteBalanceIn(em, userId, id, expected);
  if (undo === null) {
    return removed;
  }
  const { balanceBefore, balanceAfter } = undo;
  if (balanceAfter !== undefined) {
    if (balanceNow !== null && Number(balanceNow) === Number(balanceAfter)) {
      await em.query(
        `UPDATE "accounts" SET "balance" = $3::numeric, "updated_at" = now()
          WHERE "id" = $1 AND "user_id" = $2 AND "balance" IS DISTINCT FROM $3::numeric`,
        [removed.accountId, userId, balanceBefore],
      );
    }
    return removed;
  }
  const left = await em
    .getRepository(AccountDetail)
    .exists({ where: { accountId: removed.accountId, userId } });
  if (!left) {
    await em.query(
      `UPDATE "accounts" SET "balance" = $3::numeric, "updated_at" = now()
        WHERE "id" = $1 AND "user_id" = $2 AND "balance" = $4::numeric
          AND "balance" IS DISTINCT FROM $3::numeric`,
      [removed.accountId, userId, balanceBefore, removed.value],
    );
  }
  return removed;
}

/**
 * Puts a value back exactly as it was stored (value, date, source and the import batch that wrote
 * it, while that batch still exists), for an undo, and moves the account's balance to its newest
 * month. With `expected`, it overwrites the user's row with this id at that version only (412
 * otherwise); without, it inserts the row with its id, and is `kept` when the id or the month is
 * taken again or the account is no longer the user's.
 */
export async function putBackBalanceIn(
  em: EntityManager,
  userId: string,
  stored: StoredBalance,
  expected?: Date,
): Promise<"restored" | "kept"> {
  const batch = `(SELECT b."id" FROM "import_batches" b WHERE b."id" = $6::uuid AND b."user_id" = $2::varchar)`;
  if (expected) {
    await claimBalance(em, userId, stored.id, expected);
    await em.query(
      `UPDATE "account_details" SET "value" = $3, "as_of_date" = $4, "source" = $5,
         "import_batch_id" = ${batch}, "updated_at" = now()
       WHERE "id" = $1 AND "user_id" = $2`,
      [stored.id, userId, stored.value, stored.asOfDate, stored.source, stored.importBatchId],
    );
  } else {
    const account = await em.getRepository(Account).findOne({
      where: { id: stored.accountId, userId },
      select: { id: true },
      lock: { mode: "pessimistic_write" },
    });
    const taken =
      (await em.getRepository(AccountDetail).exists({ where: { id: stored.id } })) ||
      (await findBalanceForMonth(em, userId, stored.accountId, keyOf(stored))) !== null;
    if (!account || taken) {
      return "kept";
    }
    await em.query(
      `INSERT INTO "account_details" ("id", "account_id", "user_id", "year", "month", "value",
         "as_of_date", "source", "import_batch_id", "updated_at")
       VALUES ($1, $7, $2, $8, $9, $3, $4, $5, ${batch}, now())`,
      [
        stored.id,
        userId,
        stored.value,
        stored.asOfDate,
        stored.source,
        stored.importBatchId,
        stored.accountId,
        stored.year,
        stored.month,
      ],
    );
  }
  await syncBalancesToNewestRecord(em, userId, [stored.accountId]);
  return "restored";
}
