import { ACCOUNT_DETAIL_SOURCES, SNAPSHOT_WRITE_SOURCES } from "@flump/api-contract";
import type { SnapshotWriteSource } from "@flump/api-contract";
import { calculateCheckInBalance } from "@flump/finance-engine";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { withChangeRefusal } from "../../changes/change-handler";
import { parseRows } from "../../common/parse-rows";
import { preconditionFailed } from "../../contract/etag";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { syncBalancesToNewestRecord } from "./balance-rule";
import { bankMonthLockedError, firstBankMonths, isBankMonthLocked } from "./bank-months";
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
 * The latest write wins unless `options.expected` is given (the `If-Match` list, BE-16, empty when
 * the client has read no row): then a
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
  options: MonthWriteOptions = {},
): Promise<UpsertSnapshotResult> {
  return writeMonthIn(manager, userId, checkMonthWrite(monthParam, input, now), options);
}

/** An account a write reads: its type for the sign rule, and what a calculated value needs. */
export type MonthWriteAccount = Pick<
  Account,
  "id" | "type" | "balance" | "interestRate" | "monthlyContribution"
>;

interface MonthWriteOptions {
  /** The `If-Match` list (BE-16); empty for `If-None-Match: *`, when the client has read no row. */
  expected?: ReadonlyArray<Date>;
  /**
   * The caller locked these accounts (FOR UPDATE, the user's own) in this transaction and read
   * them: they are not read or locked again. Each row's account must be among them (else 404).
   */
  locked?: ReadonlyArray<MonthWriteAccount>;
  /** See SnapshotWriteOptions. */
  skipClosedZeros?: boolean;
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
  options: MonthWriteOptions = {},
): Promise<UpsertSnapshotResult> {
  const { input, now, target, current, rows } = checked;
  // Authorisation inside the transaction (no gap in which an account can be deleted). Only
  // UUID-shaped ids can match; every id must be the caller's, else the same 404 as unknown.
  const types = new Map<string, string>();
  if (rows.length > 0) {
    const ids = rows.map((r) => r.accountId);
    const owned = options.locked
      ? options.locked.filter((a) => ids.includes(a.id))
      : ids.every((id) => UUID.test(id))
        ? await manager.find(Account, {
            where: { id: In(ids), userId },
            select: {
              id: true,
              type: true,
              connectionId: true,
              balance: true,
              interestRate: true,
              monthlyContribution: true,
            },
            // Held to the end of the save, so a bank's first sync cannot land after the check.
            order: { id: "ASC" },
            lock: { mode: "pessimistic_write" },
          })
        : [];
    if (owned.length !== ids.length) {
      throw new NotFoundException("Account not found");
    }
    for (const a of owned) {
      types.set(a.id, a.type);
    }
    if (!options.locked) {
      await checkBankMonths(manager, userId, monthKey(target), owned, now);
    }
    // The versions come first: a figure changed elsewhere also changes what is worked out from it,
    // and the client must hear 412, not that its worked-out figure is wrong.
    if (options.expected) {
      await checkVersions(
        manager,
        userId,
        rows.map((r) => ({ ...r, value: storedBalance(types.get(r.accountId) ?? "", r.value) })),
        target,
        options.expected,
      );
    }
    await checkCalculatedValues(manager, userId, rows, owned, monthKey(target));
    // Liabilities are stored negative, as connected sync does, whatever sign was typed.
    for (const r of rows) {
      r.value = storedBalance(types.get(r.accountId) ?? "", r.value);
    }
  }
  await writeSnapshotRows(
    manager,
    userId,
    rows.map((r) => ({ ...r, year: target.year, month: target.month })),
    {
      source: "manual",
      importBatchId: null,
      current,
      updatedAt: now,
      accountsLocked: options.locked !== undefined,
      skipClosedZeros: options.skipClosedZeros,
    },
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

/**
 * A past month the bank recorded cannot be written over (see isBankMonthLocked): the whole request
 * is a 409 and nothing is written. A caller that locked the accounts has made this check already.
 */
async function checkBankMonths(
  manager: EntityManager,
  userId: string,
  month: string,
  accounts: ReadonlyArray<Pick<MonthWriteAccount, "id"> & { connectionId?: string | null }>,
  now: Date,
): Promise<void> {
  const firstMonths = await firstBankMonths(manager, userId, accounts);
  const locked = accounts.some((a) =>
    isBankMonthLocked(
      month,
      { connectionId: a.connectionId ?? null, firstBankMonth: firstMonths.get(a.id) ?? null },
      now,
    ),
  );
  if (locked) {
    throw bankMonthLockedError();
  }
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

/** A stored value as a claim of its version read it, with the version the claim wrote. */
interface ClaimedBalance extends StoredBalance {
  updatedAt: Date;
}

const ClaimedRow = z.object({
  id: z.number(),
  account_id: z.string(),
  year: z.number(),
  month: z.number(),
  value: z.string(),
  as_of_date: z.string(),
  source: z.enum(ACCOUNT_DETAIL_SOURCES),
  import_batch_id: z.string().nullable(),
  updated_at: z.date(),
});
const VersionRow = z.object({ updated_at: z.date() });
const TakenRow = z.object({ taken: z.boolean() });

const toStored = (row: StoredBalance): StoredBalance => ({
  id: row.id,
  accountId: row.accountId,
  year: row.year,
  month: row.month,
  value: row.value,
  asOfDate: row.asOfDate,
  source: row.source,
  importBatchId: row.importBatchId,
});

/** The month key ("YYYY-MM") of a stored value. */
const keyOf = (row: Pick<AccountDetail, "year" | "month">): string =>
  monthKey({ year: row.year, month: row.month });

export const balanceNotFound = () => new NotFoundException("Balance not found");

/**
 * A month that already has a value: an add would replace it, which only an edit (at the version
 * read) may do. Marked so a change set says why (`month_recorded`).
 */
export const monthRecorded = () =>
  withChangeRefusal(
    new ConflictException({ code: "conflict", message: "This month already has a balance." }),
    "month_recorded",
  );

/** The 404 or 412 for a claim of the user's value `id` that matched no row. */
async function claimMiss(em: EntityManager, userId: string, id: number): Promise<never> {
  const exists = await em.getRepository(AccountDetail).exists({ where: { id, userId } });
  throw exists ? preconditionFailed() : balanceNotFound();
}

/**
 * Claims `expected` on the user's value and reads it as stored, in one statement: 404 when it is
 * not theirs, 412 when it changed (the same answers as `claimVersion`).
 */
async function claimBalance(
  em: EntityManager,
  userId: string,
  id: number,
  expected: Date,
): Promise<ClaimedBalance> {
  const [row] = parseRows(
    "snapshots.claim-balance",
    ClaimedRow,
    await em.query(
      `UPDATE "account_details" SET "updated_at" = now()
        WHERE "id" = $1 AND "user_id" = $2
          AND date_trunc('milliseconds', "updated_at") = CAST($3 AS timestamptz)
        RETURNING "id", "account_id", "year", "month", "value"::text AS "value",
                  to_char("as_of_date", 'YYYY-MM-DD') AS "as_of_date", "source",
                  "import_batch_id", "updated_at"`,
      [id, userId, expected.toISOString()],
    ),
  );
  if (!row) {
    return claimMiss(em, userId, id);
  }
  return {
    id: row.id,
    accountId: row.account_id,
    year: row.year,
    month: row.month,
    value: Number(row.value),
    asOfDate: row.as_of_date,
    source: row.source,
    importBatchId: row.import_batch_id,
    updatedAt: row.updated_at,
  };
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
 * `locked`: the account as the caller locked and read it in this transaction (see
 * MonthWriteOptions); without it, the account is locked here.
 */
export async function addBalanceIn(
  em: EntityManager,
  userId: string,
  input: { accountId: string; month: string; value: number },
  now: Date = new Date(),
  locked?: MonthWriteAccount,
): Promise<AccountDetail> {
  const accountId = input.accountId.toLowerCase();
  // Lock order: the account first, then its month row, as every snapshot write does.
  const account =
    locked?.id === accountId
      ? locked
      : UUID.test(accountId)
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
    locked?.id === accountId ? { locked: [locked] } : {},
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
 * which the sync then leaves alone for that month (E30 D7). Returns the value as the claim found
 * it (before the write) and the version the write gave it. `locked`: as for `addBalanceIn`; the
 * caller locked the row's account.
 */
export async function updateBalanceIn(
  em: EntityManager,
  userId: string,
  id: number,
  input: { value: number },
  expected: Date,
  now: Date = new Date(),
  locked?: MonthWriteAccount,
): Promise<{ stored: StoredBalance; updatedAt: Date }> {
  const row = await claimBalance(em, userId, id, expected);
  await upsertMonthIn(
    em,
    userId,
    keyOf(row),
    { values: [{ accountId: row.accountId, value: input.value, asOfDate: row.asOfDate }] },
    now,
    locked ? { locked: [locked] } : {},
  );
  // The write stores `now` as the row's version (writeSnapshotRows' updatedAt).
  return { stored: toStored(row), updatedAt: now };
}

/**
 * Deletes one of the user's values at `expected` only (claimed before the row is read); the
 * account's balance then follows its newest remaining month (decision 8 option A). Returns the
 * value as it was. `options.locked`: the caller holds the value's account row lock.
 */
export async function deleteBalanceIn(
  em: EntityManager,
  userId: string,
  id: number,
  expected: Date,
  options: { locked?: boolean } = {},
): Promise<StoredBalance> {
  const row = await claimBalance(em, userId, id, expected);
  await em.getRepository(AccountDetail).delete({ id, userId });
  await syncBalancesToNewestRecord(em, userId, [row.accountId], options);
  return toStored(row);
}

/**
 * Puts back the account balance a change-set write replaced (a balance saved since the newest
 * record, ruling (b), is not that month's value, so following the newest month loses it). The
 * write moved the balance from `before` to `after`: while it still holds `after` (`locked`, the
 * account as the undo locked it before writing), nothing moved it since, and `before` goes back.
 * A balance moved since is not replaced by the before value (it is the user's), but the restored
 * month's own sync to the newest month still applies. The same goes for a `before` the account's
 * type now refuses (a positive balance on an account that has become a loan): the accounts CHECK
 * would fail the undo, and the balance follows the newest month instead. Call it after the undo's
 * own write, in the same transaction, with the account still locked.
 */
export async function restoreBalanceBefore(
  em: EntityManager,
  userId: string,
  locked: Pick<Account, "id" | "type"> & { balance: string },
  before: string,
  after: string,
): Promise<void> {
  const value = Number(before);
  if (Number(locked.balance) !== Number(after) || storedBalance(locked.type, value) !== value) {
    return;
  }
  await em.query(
    `UPDATE "accounts" SET "balance" = $3::numeric, "updated_at" = now()
      WHERE "id" = $1 AND "user_id" = $2 AND "closed_on" IS NULL
        AND "balance" IS DISTINCT FROM $3::numeric`,
    [locked.id, userId, before],
  );
}

/**
 * The undo of an add: deletes the value at `expected` only, as `deleteBalanceIn` does, and the
 * account's balance follows its newest remaining month, then goes back to `balanceBefore` by
 * `restoreBalanceBefore`. `locked`: the value's account, locked and read by the caller before
 * anything is written (null when the value is not the user's: the claim answers with the 404). An
 * undo entry with no `balanceAfter` (kept before it was recorded) goes back only when no month is
 * left and the balance still holds the added value, and the type takes it. Returns the value as
 * it was.
 */
export async function removeAddedBalanceIn(
  em: EntityManager,
  userId: string,
  id: number,
  expected: Date,
  undo: { balanceBefore: string; balanceAfter?: string } | null,
  locked: (Pick<Account, "id" | "type"> & { balance: string }) | null,
): Promise<StoredBalance> {
  const removed = await deleteBalanceIn(em, userId, id, expected, { locked: locked !== null });
  if (undo === null || locked === null) {
    return removed;
  }
  const { balanceBefore, balanceAfter } = undo;
  if (balanceAfter !== undefined) {
    await restoreBalanceBefore(em, userId, locked, balanceBefore, balanceAfter);
    return removed;
  }
  const before = Number(balanceBefore);
  if (storedBalance(locked.type, before) !== before) {
    return removed;
  }
  const left = await em
    .getRepository(AccountDetail)
    .exists({ where: { accountId: removed.accountId, userId } });
  if (!left) {
    await em.query(
      `UPDATE "accounts" SET "balance" = $3::numeric, "updated_at" = now()
        WHERE "id" = $1 AND "user_id" = $2 AND "closed_on" IS NULL AND "balance" = $4::numeric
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
 * otherwise, 404 when not theirs), claim and write in one statement; without, it inserts the row
 * with its id, and is `kept` when the id or the month is taken again or the account is no longer
 * the user's. `options.locked`: the caller locked the value's account (the user's) already.
 * Returns the version written.
 */
export async function putBackBalanceIn(
  em: EntityManager,
  userId: string,
  stored: StoredBalance,
  expected?: Date,
  options: { locked?: boolean } = {},
): Promise<{ outcome: "restored"; updatedAt: Date } | { outcome: "kept" }> {
  const batch = `(SELECT b."id" FROM "import_batches" b WHERE b."id" = $6::uuid AND b."user_id" = $2::varchar)`;
  let written: { updated_at: Date } | undefined;
  if (expected) {
    [written] = parseRows(
      "snapshots.put-back-balance",
      VersionRow,
      await em.query(
        `UPDATE "account_details" SET "value" = $3, "as_of_date" = $4, "source" = $5,
           "import_batch_id" = ${batch}, "updated_at" = now()
         WHERE "id" = $1 AND "user_id" = $2
           AND date_trunc('milliseconds', "updated_at") = CAST($7 AS timestamptz)
         RETURNING "updated_at"`,
        [
          stored.id,
          userId,
          stored.value,
          stored.asOfDate,
          stored.source,
          stored.importBatchId,
          expected.toISOString(),
        ],
      ),
    );
    if (!written) {
      return claimMiss(em, userId, stored.id);
    }
  } else {
    const account =
      options.locked === true ||
      (await em.getRepository(Account).findOne({
        where: { id: stored.accountId, userId },
        select: { id: true },
        lock: { mode: "pessimistic_write" },
      })) !== null;
    const [taken] = parseRows(
      "snapshots.put-back-taken",
      TakenRow,
      await em.query(
        `SELECT EXISTS (SELECT 1 FROM "account_details" WHERE "id" = $1)
             OR EXISTS (SELECT 1 FROM "account_details"
                         WHERE "account_id" = $2 AND "user_id" = $3 AND "year" = $4 AND "month" = $5)
             AS "taken"`,
        [stored.id, stored.accountId, userId, stored.year, stored.month],
      ),
    );
    if (!account || taken?.taken !== false) {
      return { outcome: "kept" };
    }
    [written] = parseRows(
      "snapshots.put-back-balance-insert",
      VersionRow,
      await em.query(
        `INSERT INTO "account_details" ("id", "account_id", "user_id", "year", "month", "value",
           "as_of_date", "source", "import_batch_id", "updated_at")
         VALUES ($1, $7, $2, $8, $9, $3, $4, $5, ${batch}, now())
         RETURNING "updated_at"`,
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
      ),
    );
  }
  if (!written) {
    // An INSERT ... RETURNING always returns its row.
    throw new Error("The put-back wrote no row");
  }
  await syncBalancesToNewestRecord(em, userId, [stored.accountId], options);
  return { outcome: "restored", updatedAt: written.updated_at };
}
