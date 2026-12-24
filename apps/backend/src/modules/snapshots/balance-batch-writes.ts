import { ACCOUNT_DETAIL_SOURCES } from "@flump/api-contract";
import { NotFoundException } from "@nestjs/common";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { ChangeBatchFallback, ChangeBatchRefusal } from "../../changes/change-handler";
import type { MovedRecord } from "../../changes/change-handler";
import { parseRows } from "../../common/parse-rows";
import { preconditionFailed } from "../../contract/etag";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BalanceTrail, syncBalancesToNewestRecord } from "./balance-rule";
import { balanceNotFound, checkMonthWrite, monthRecorded } from "./balance-writes";
import type { MonthWriteAccount, StoredBalance } from "./balance-writes";
import { firstBankMonths } from "./bank-months";
import type { BankMonthAccount } from "./bank-months";
import { londonYearMonth, monthKey } from "./london-date";
import { UUID } from "./snapshot-rules";
import { writeSnapshotRows } from "./snapshot-write";
import type { SnapshotRowWrite } from "./snapshot-write";
import { storedBalance } from "./stored-balance";

/**
 * The month-end balance writes of balance-writes.ts for many values at once: a change-set commit
 * of thousands of balances, and its undo, in a few statements instead of about seven a value.
 * Each does exactly what the one-value write does for each value in turn (`addBalanceIn`,
 * `updateBalanceIn`, `deleteBalanceIn` and the undo writes), by the same rules, in the same
 * transaction:
 *
 * - The accounts are locked first, in id order, as every snapshot write and the bank sync lock
 *   them, and read once (type, connection, balance, version).
 * - Edits and deletes claim every value's version in one statement before it is read (412 for a
 *   value changed since, 404 for one that is not the user's), as `claimBalance` does for one.
 * - Each account's balance follows its newest month (`syncBalancesToNewestRecord`), worked out
 *   value by value in memory (BalanceTrail), so each value's undo keeps the balance before and
 *   after it exactly as the one-value write would have read them.
 * - A value the one-value write would refuse is refused with ChangeBatchRefusal: the first in
 *   order, with the same error, before anything is written. The caller's transaction rolls back.
 */

/** An account as a batch locked it: what the writes and their undo read of it. */
export interface LockedBalanceAccount extends BankMonthAccount {
  account: MonthWriteAccount;
  /** The day the account was closed, or null while it is open. */
  closedOn: string | null;
  /** The balance as stored, to the penny (numeric text). */
  balance: string;
  updatedAt: Date;
}

/** A money value of numeric(…, 2) as text to the penny. */
const moneyText = (value: number | string): string => Number(value).toFixed(2);

/**
 * Locks the user's accounts with these ids (FOR UPDATE, in id order) and reads them. An id that
 * is not a UUID or not the user's is left out. A commit or undo locks every account its balance
 * writes touch once, in id order with every other account it locks, before its first balance batch
 * or account change (ChangeHandler.lockedAccounts), so each batch here takes again only locks the
 * transaction already holds.
 */
async function lockBalanceAccountsIn(
  em: EntityManager,
  userId: string,
  accountIds: Iterable<string>,
): Promise<Map<string, LockedBalanceAccount>> {
  const ids = [...new Set([...accountIds].map((id) => id.toLowerCase()))].filter((id) =>
    UUID.test(id),
  );
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await em.getRepository(Account).find({
    where: { id: In(ids), userId },
    select: {
      id: true,
      type: true,
      connectionId: true,
      closedOn: true,
      balance: true,
      interestRate: true,
      monthlyContribution: true,
      updatedAt: true,
    },
    order: { id: "ASC" },
    lock: { mode: "pessimistic_write" },
  });
  const firstMonths = await firstBankMonths(em, userId, rows);
  return new Map(
    rows.map((row) => [
      row.id,
      {
        account: {
          id: row.id,
          type: row.type,
          balance: row.balance,
          interestRate: row.interestRate,
          monthlyContribution: row.monthlyContribution,
        },
        connectionId: row.connectionId ?? null,
        firstBankMonth: firstMonths.get(row.id) ?? null,
        closedOn: row.closedOn ?? null,
        balance: moneyText(row.balance),
        updatedAt: row.updatedAt,
      },
    ]),
  );
}

/** The user's values with these ids, by id (another user's id is left out). */
export async function findBalances(
  em: EntityManager,
  userId: string,
  ids: ReadonlyArray<number>,
): Promise<Map<number, AccountDetail>> {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await em
    .getRepository(AccountDetail)
    .find({ where: { id: In([...new Set(ids)]), userId } });
  return new Map(rows.map((row) => [row.id, row]));
}

const HistoryRow = z.object({
  id: z.number(),
  account_id: z.string(),
  year: z.number(),
  month: z.number(),
  value: z.string(),
  version_ms: z.string(),
});

interface HistoryValue {
  id: number;
  accountId: string;
  year: number;
  month: number;
  value: string;
  /** The version to the millisecond, as a claim compares it. */
  versionMs: number;
}

/** Every recorded month of the user's accounts with these ids (locked by the caller). */
async function readHistories(
  em: EntityManager,
  userId: string,
  accountIds: ReadonlyArray<string>,
): Promise<Array<HistoryValue>> {
  if (accountIds.length === 0) {
    return [];
  }
  const rows = parseRows(
    "snapshots.batch-histories",
    HistoryRow,
    await em.query(
      `SELECT "id", "account_id", "year", "month", "value"::text AS "value",
              (extract(epoch FROM date_trunc('milliseconds', "updated_at")) * 1000)::bigint::text
                AS "version_ms"
         FROM "account_details"
        WHERE "user_id" = $1 AND "account_id" = ANY($2::uuid[])`,
      [userId, accountIds],
    ),
  );
  return rows.map((row) => ({
    id: row.id,
    accountId: row.account_id,
    year: row.year,
    month: row.month,
    value: row.value,
    versionMs: Number(row.version_ms),
  }));
}

/** Each locked account's BalanceTrail, from its balance and recorded months. */
function trailsOf(
  locked: ReadonlyMap<string, LockedBalanceAccount>,
  history: ReadonlyArray<HistoryValue>,
): Map<string, BalanceTrail> {
  const byAccount = new Map<string, Array<HistoryValue>>();
  for (const row of history) {
    const rows = byAccount.get(row.accountId) ?? [];
    rows.push(row);
    byAccount.set(row.accountId, rows);
  }
  return new Map(
    [...locked].map(([id, account]) => [
      id,
      new BalanceTrail(account.balance, byAccount.get(id) ?? [], account.closedOn !== null),
    ]),
  );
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
});

/**
 * Claims each value's `expected` version and reads it as stored, in one statement (see
 * `claimBalance`). Returns the values claimed, by id; a value missing was not the user's or had
 * another version.
 */
async function claimBalancesIn(
  em: EntityManager,
  userId: string,
  claims: ReadonlyArray<{ id: number; expected: Date }>,
): Promise<Map<number, StoredBalance>> {
  if (claims.length === 0) {
    return new Map();
  }
  const rows = parseRows(
    "snapshots.batch-claim",
    ClaimedRow,
    await em.query(
      `UPDATE "account_details" d SET "updated_at" = now()
         FROM unnest($2::int[], $3::timestamptz[]) AS t("id", "expected")
        WHERE d."id" = t."id" AND d."user_id" = $1
          AND date_trunc('milliseconds', d."updated_at") = t."expected"
        RETURNING d."id", d."account_id", d."year", d."month", d."value"::text AS "value",
                  to_char(d."as_of_date", 'YYYY-MM-DD') AS "as_of_date", d."source",
                  d."import_batch_id"`,
      [userId, claims.map((c) => c.id), claims.map((c) => c.expected.toISOString())],
    ),
  );
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        accountId: row.account_id,
        year: row.year,
        month: row.month,
        value: Number(row.value),
        asOfDate: row.as_of_date,
        source: row.source,
        importBatchId: row.import_batch_id,
      },
    ]),
  );
}

/** Runs a value's checks in order; the first error refuses the batch at its place. */
function refuseAt(at: number, check: () => void): void {
  try {
    check();
  } catch (error) {
    throw new ChangeBatchRefusal(at, error);
  }
}

/** The balance before and after one value's write, for its undo (see restoreBalanceBefore). */
export interface BalanceMove {
  balanceBefore: string;
  balanceAfter: string;
}

/** Writes checked month values and moves each account's balance to its newest month. */
async function writeMonths(
  em: EntityManager,
  userId: string,
  rows: Array<SnapshotRowWrite>,
  now: Date,
): Promise<void> {
  await writeSnapshotRows(em, userId, rows, {
    source: "manual",
    importBatchId: null,
    current: londonYearMonth(now),
    updatedAt: now,
    accountsLocked: true,
  });
}

/**
 * `addBalanceIn` for many values, in order: each a month of one of the user's accounts with no
 * value yet (nor one added before it here), through the History page's rules. `refuse`: a rule
 * of the caller checked under the account lock before the add (the bank month rule). Returns each
 * value's id and version, and the balance before and after it.
 */
export async function addBalancesIn(
  em: EntityManager,
  userId: string,
  adds: ReadonlyArray<{ accountId: string; month: string; value: number }>,
  options: {
    now?: Date;
    refuse?: (account: LockedBalanceAccount, month: string, now: Date) => Error | null;
  } = {},
): Promise<Array<{ id: string; updatedAt: Date; move: BalanceMove }>> {
  const now = options.now ?? new Date();
  const locked = await lockBalanceAccountsIn(
    em,
    userId,
    adds.map((add) => add.accountId),
  );
  const trails = trailsOf(locked, await readHistories(em, userId, [...locked.keys()]));
  const rows: Array<SnapshotRowWrite> = [];
  const moves: Array<BalanceMove> = [];
  adds.forEach((add, at) => {
    const accountId = add.accountId.toLowerCase();
    const account = locked.get(accountId);
    const trail = trails.get(accountId);
    refuseAt(at, () => {
      const refused = account ? options.refuse?.(account, add.month, now) : null;
      if (refused) {
        throw refused;
      }
      if (!account || !trail) {
        throw new NotFoundException("Account not found");
      }
      // The month as findBalanceForMonth reads it, before the month window is checked.
      const [year = Number.NaN, month = Number.NaN] = add.month.split("-").map(Number);
      if (trail.has(year, month)) {
        throw monthRecorded();
      }
      const checked = checkMonthWrite(
        add.month,
        { values: [{ accountId, value: add.value }] },
        now,
      );
      const [row] = checked.rows;
      if (!row) {
        throw new Error("A checked month write holds its value");
      }
      // Liabilities are stored negative, as the History page stores them.
      const value = storedBalance(account.account.type, row.value);
      const balanceBefore = trail.balance;
      trail.set(checked.target.year, checked.target.month, value);
      trail.follow();
      moves.push({ balanceBefore, balanceAfter: trail.balance });
      rows.push({
        accountId,
        year: checked.target.year,
        month: checked.target.month,
        value,
        asOfDate: row.asOfDate,
      });
    });
  });
  await writeMonths(em, userId, rows, now);
  await stampMovedAccounts(em, userId, trails);
  const ids = await addedIds(em, userId, rows);
  return rows.map((row, at) => {
    const id = ids.get(`${row.accountId}:${monthKey(row)}`);
    const move = moves[at];
    if (id === undefined || !move) {
      throw new Error("An added value was not written");
    }
    return { id: String(id), updatedAt: now, move };
  });
}

const AddedRow = z.object({
  id: z.number(),
  account_id: z.string(),
  year: z.number(),
  month: z.number(),
});

/** The ids of the values just written, by `accountId:YYYY-MM`. */
async function addedIds(
  em: EntityManager,
  userId: string,
  rows: ReadonlyArray<SnapshotRowWrite>,
): Promise<Map<string, number>> {
  if (rows.length === 0) {
    return new Map();
  }
  const found = parseRows(
    "snapshots.batch-added",
    AddedRow,
    await em.query(
      `SELECT d."id", d."account_id", d."year", d."month"
         FROM "account_details" d
         JOIN unnest($2::uuid[], $3::int[], $4::int[]) AS t("account_id", "year", "month")
           ON d."account_id" = t."account_id" AND d."year" = t."year" AND d."month" = t."month"
        WHERE d."user_id" = $1`,
      [userId, rows.map((r) => r.accountId), rows.map((r) => r.year), rows.map((r) => r.month)],
    ),
  );
  return new Map(found.map((row) => [`${row.account_id}:${monthKey(row)}`, row.id]));
}

/**
 * `updateBalanceIn` for many values, in order: each at its `expected` version only (claimed
 * before it is read), stored as a typed value with its own month and date. `refuse`: a rule of the
 * caller checked under the account lock before the claim's answer (the bank month rule). Returns
 * each value as the claim found it, the version written, and the balance before and after it.
 */
export async function updateBalancesIn(
  em: EntityManager,
  userId: string,
  edits: ReadonlyArray<{ id: number; value: number; expected: Date }>,
  options: {
    now?: Date;
    refuse?: (account: LockedBalanceAccount, row: AccountDetail, now: Date) => Error | null;
  } = {},
): Promise<Array<{ stored: StoredBalance; updatedAt: Date; move: BalanceMove }>> {
  const now = options.now ?? new Date();
  const found = await findBalances(
    em,
    userId,
    edits.map((edit) => edit.id),
  );
  const locked = await lockBalanceAccountsIn(
    em,
    userId,
    [...found.values()].map((row) => row.accountId),
  );
  const claimed = await claimBalancesIn(em, userId, edits);
  const trails = trailsOf(locked, await readHistories(em, userId, [...locked.keys()]));
  const rows: Array<SnapshotRowWrite> = [];
  const out: Array<{ stored: StoredBalance; updatedAt: Date; move: BalanceMove }> = [];
  edits.forEach((edit, at) => {
    refuseAt(at, () => {
      const row = found.get(edit.id);
      if (!row) {
        throw balanceNotFound();
      }
      const account = locked.get(row.accountId);
      const refused = account ? options.refuse?.(account, row, now) : null;
      if (refused) {
        throw refused;
      }
      const stored = claimed.get(edit.id);
      if (!stored) {
        throw preconditionFailed();
      }
      const checked = checkMonthWrite(
        monthKey(stored),
        { values: [{ accountId: stored.accountId, value: edit.value, asOfDate: stored.asOfDate }] },
        now,
      );
      const trail = trails.get(stored.accountId);
      const [write] = checked.rows;
      if (!account || !trail) {
        throw new NotFoundException("Account not found");
      }
      if (!write) {
        throw new Error("A checked month write holds its value");
      }
      const value = storedBalance(account.account.type, write.value);
      const balanceBefore = trail.balance;
      trail.set(stored.year, stored.month, value);
      trail.follow();
      out.push({ stored, updatedAt: now, move: { balanceBefore, balanceAfter: trail.balance } });
      rows.push({
        accountId: stored.accountId,
        year: stored.year,
        month: stored.month,
        value,
        asOfDate: write.asOfDate,
      });
    });
  });
  await writeMonths(em, userId, rows, now);
  await stampMovedAccounts(em, userId, trails);
  return out;
}

/**
 * Moves the version of every account whose balance a step moved. The one-value writes each move
 * it when they move the balance; a batch writes the balance once, at the value the steps end at,
 * which the balance sync skips when it is the value the account started with (600 to 500 and back
 * to 600). The same `now()` as the sync's, so an account it moved keeps its version.
 */
async function stampMovedAccounts(
  em: EntityManager,
  userId: string,
  trails: ReadonlyMap<string, BalanceTrail>,
): Promise<void> {
  const moved = [...trails].flatMap(([id, trail]) => (trail.moved ? [id] : []));
  if (moved.length === 0) {
    return;
  }
  await em.query(
    `UPDATE "accounts" SET "updated_at" = now() WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])`,
    [userId, moved],
  );
}

/** The accounts' versions now, by id. */
async function accountVersions(
  em: EntityManager,
  userId: string,
  ids: ReadonlyArray<string>,
): Promise<Map<string, Date>> {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await em.getRepository(Account).find({
    where: { id: In(ids), userId },
    select: { id: true, updatedAt: true },
  });
  return new Map(rows.map((row) => [row.id, row.updatedAt]));
}

/**
 * The account moves of a run of writes, one a value as the one-value writes report them (see
 * withAccountMove): the value that first moved an account's balance moved its version, from the
 * one locked to the one at the end (every later write in the same transaction stamps the same
 * `now()`); no other value moved it again.
 */
function accountMoves(
  firstMoves: ReadonlyArray<string | null>,
  locked: ReadonlyMap<string, LockedBalanceAccount>,
  after: ReadonlyMap<string, Date>,
): Array<Array<MovedRecord>> {
  return firstMoves.map((accountId) => {
    const from = accountId === null ? undefined : locked.get(accountId)?.updatedAt;
    const to = accountId === null ? undefined : after.get(accountId);
    return accountId !== null && from && to && from.getTime() !== to.getTime()
      ? [{ kind: "account" as const, id: accountId, from, to }]
      : [];
  });
}

/**
 * `deleteBalanceIn` for many values, in order: each at its `expected` version only (claimed
 * before it is read); each account's balance then follows its newest remaining month. `refuse`:
 * a rule of the caller checked under the account lock (a bank-connected account). Returns each
 * value as it was, the balance before and after it, and the account move it made.
 */
export async function deleteBalancesIn(
  em: EntityManager,
  userId: string,
  deletes: ReadonlyArray<{ id: number; expected: Date }>,
  options: { refuse?: (account: LockedBalanceAccount) => Error | null } = {},
): Promise<Array<{ stored: StoredBalance; move: BalanceMove; moved: Array<MovedRecord> }>> {
  const found = await findBalances(
    em,
    userId,
    deletes.map((one) => one.id),
  );
  const locked = await lockBalanceAccountsIn(
    em,
    userId,
    [...found.values()].map((row) => row.accountId),
  );
  const claimed = await claimBalancesIn(em, userId, deletes);
  const trails = trailsOf(locked, await readHistories(em, userId, [...locked.keys()]));
  const out: Array<{ stored: StoredBalance; move: BalanceMove }> = [];
  const firstMoves: Array<string | null> = [];
  deletes.forEach((one, at) => {
    refuseAt(at, () => {
      const row = found.get(one.id);
      if (!row) {
        throw balanceNotFound();
      }
      const account = locked.get(row.accountId);
      const refused = account ? options.refuse?.(account) : null;
      if (refused) {
        throw refused;
      }
      const stored = claimed.get(one.id);
      const trail = trails.get(row.accountId);
      if (!stored) {
        throw preconditionFailed();
      }
      if (!trail) {
        throw new NotFoundException("Account not found");
      }
      const balanceBefore = trail.balance;
      const movedBefore = trail.moved;
      trail.remove(stored.year, stored.month);
      trail.follow();
      firstMoves.push(!movedBefore && trail.moved ? stored.accountId : null);
      out.push({ stored, move: { balanceBefore, balanceAfter: trail.balance } });
    });
  });
  if (deletes.length > 0) {
    await em.query(`DELETE FROM "account_details" WHERE "user_id" = $1 AND "id" = ANY($2::int[])`, [
      userId,
      deletes.map((one) => one.id),
    ]);
  }
  await syncBalancesToNewestRecord(em, userId, [...locked.keys()], { locked: true });
  await stampMovedAccounts(em, userId, trails);
  const after = await accountVersions(em, userId, [...locked.keys()]);
  const moved = accountMoves(firstMoves, locked, after);
  return out.map((one, at) => ({ ...one, moved: moved[at] ?? [] }));
}

/** One undo step of a run of balance undo entries (see revertBalancesIn). */
export type BalanceRevertStep =
  /** An edit's undo: the value as it was stored, put back at `written` only. */
  | { action: "edit"; stored: StoredBalance; written: Date; move: Partial<BalanceMove> }
  /** An add's undo: the value removed at `written` only, and the balance it replaced. */
  | {
      action: "add";
      id: number;
      written: Date;
      undo: { balanceBefore: string; balanceAfter?: string } | null;
    }
  /** A delete's undo: the value inserted again with its id, while its id and month are free. */
  | { action: "restore"; stored: StoredBalance; move: Partial<BalanceMove> }
  /** An entry the undo keeps without reading anything (its data does not parse). */
  | { action: "kept" };

const IdRow = z.object({ id: z.number() });
const VersionedAccountRow = z.object({ id: z.string(), updated_at: z.date() });

/**
 * `restoreBalanceBefore` in memory: the balance goes back to `before` while the step found it at
 * `after` (`found`, the balance the step locked) and the account's type takes `before`.
 */
function restoreBefore(
  trail: BalanceTrail,
  type: string,
  found: string,
  move: Partial<BalanceMove>,
): void {
  if (move.balanceBefore === undefined || move.balanceAfter === undefined) {
    return;
  }
  const value = Number(move.balanceBefore);
  if (Number(found) !== Number(move.balanceAfter) || storedBalance(type, value) !== value) {
    return;
  }
  trail.setBalance(move.balanceBefore);
}

/**
 * The undo writes of balance-writes.ts (`putBackBalanceIn`, `removeAddedBalanceIn`,
 * `restoreBalanceBefore`) for a run of undo entries, in undo order: each undone exactly as the
 * one-value undo would undo it after the ones before it, or kept for the same reasons (a value
 * changed since, its id or month taken again, a sign the account's type now refuses, an account
 * no longer the user's). The accounts are locked first; the values are then deleted, put back and
 * inserted in three statements, and each moved balance written once, at the value the steps leave.
 * Throws on anything the one-value undo would decide by a failed statement: the caller then rolls
 * back and undoes the run one value at a time.
 */
export async function revertBalancesIn(
  em: EntityManager,
  userId: string,
  steps: ReadonlyArray<BalanceRevertStep>,
): Promise<Array<{ outcome: "restored" | "removed" | "kept"; moved: Array<MovedRecord> }>> {
  const added = await findBalances(
    em,
    userId,
    steps.flatMap((step) => (step.action === "add" ? [step.id] : [])),
  );
  const locked = await lockBalanceAccountsIn(em, userId, [
    ...steps.flatMap((step) =>
      step.action === "edit" || step.action === "restore" ? [step.stored.accountId] : [],
    ),
    ...[...added.values()].map((row) => row.accountId),
  ]);
  const history = await readHistories(em, userId, [...locked.keys()]);
  const trails = trailsOf(locked, history);
  const values = new Map(history.map((row) => [row.id, row]));
  const restoreIds = steps.flatMap((step) => (step.action === "restore" ? [step.stored.id] : []));
  // An id is taken by any user's value: a restore puts a value back only under a free id.
  const taken = new Set<number>(
    restoreIds.length === 0
      ? []
      : parseRows(
          "snapshots.batch-taken-ids",
          IdRow,
          await em.query(`SELECT "id" FROM "account_details" WHERE "id" = ANY($1::int[])`, [
            restoreIds,
          ]),
        ).map((row) => row.id),
  );
  for (const row of history) {
    taken.add(row.id);
  }

  const removals: Array<{ id: number; expected: Date }> = [];
  const putBacks: Array<{ stored: StoredBalance; expected: Date }> = [];
  const inserts: Array<StoredBalance> = [];
  const outcomes: Array<{ outcome: "restored" | "removed" | "kept"; first: string | null }> = [];
  const kept = { outcome: "kept" as const, first: null };
  for (const step of steps) {
    if (step.action === "kept") {
      outcomes.push(kept);
      continue;
    }
    const accountId =
      step.action === "add" ? (added.get(step.id)?.accountId ?? null) : step.stored.accountId;
    const account = accountId === null ? undefined : locked.get(accountId);
    const trail = accountId === null ? undefined : trails.get(accountId);
    if (step.action === "add") {
      const row = values.get(step.id);
      if (!row || row.versionMs !== step.written.getTime()) {
        // Not the user's, gone, or changed since: the claim would answer 404 or 412.
        outcomes.push(kept);
        continue;
      }
      if (!account || !trail) {
        throw new Error("A value's account is not locked");
      }
      const found = trail.balance;
      const movedBefore = trail.moved;
      trail.remove(row.year, row.month);
      values.delete(row.id);
      taken.delete(row.id);
      trail.follow();
      const undo = step.undo;
      if (undo?.balanceAfter !== undefined) {
        restoreBefore(trail, account.account.type, found, {
          balanceBefore: undo.balanceBefore,
          balanceAfter: undo.balanceAfter,
        });
      } else if (undo) {
        // An entry kept before balanceAfter was recorded (see removeAddedBalanceIn).
        const before = Number(undo.balanceBefore);
        if (
          storedBalance(account.account.type, before) === before &&
          !trail.hasMonths &&
          Number(trail.balance) === Number(row.value)
        ) {
          trail.setBalance(undo.balanceBefore);
        }
      }
      removals.push({ id: row.id, expected: step.written });
      outcomes.push({
        outcome: "removed",
        first: !movedBefore && trail.moved ? row.accountId : null,
      });
      continue;
    }
    const { stored } = step;
    if (!account || !trail || storedBalance(account.account.type, stored.value) !== stored.value) {
      // Not the user's account, or a sign its type now refuses: the value stays as it is.
      outcomes.push(kept);
      continue;
    }
    const found = trail.balance;
    const movedBefore = trail.moved;
    if (step.action === "edit") {
      const row = values.get(stored.id);
      if (!row || row.versionMs !== step.written.getTime()) {
        outcomes.push(kept);
        continue;
      }
      if (
        row.accountId !== stored.accountId ||
        row.year !== stored.year ||
        row.month !== stored.month
      ) {
        // Decided by the one-value undo, which claims the value by its id and version only.
        throw new ChangeBatchFallback("An undo snapshot names another month than its value");
      }
      // Written once: a later step never claims it again.
      row.versionMs = Number.NaN;
      trail.set(stored.year, stored.month, stored.value);
      putBacks.push({ stored, expected: step.written });
    } else {
      if (taken.has(stored.id) || trail.has(stored.year, stored.month)) {
        outcomes.push(kept);
        continue;
      }
      taken.add(stored.id);
      trail.set(stored.year, stored.month, stored.value);
      inserts.push(stored);
    }
    trail.follow();
    restoreBefore(trail, account.account.type, found, step.move);
    outcomes.push({ outcome: "restored", first: !movedBefore && trail.moved ? accountId : null });
  }

  await removeValues(em, userId, removals);
  await putBackValues(em, userId, putBacks);
  await insertValues(em, userId, inserts);
  const after = await writeBalances(em, userId, trails);
  const moved = accountMoves(
    outcomes.map((one) => one.first),
    locked,
    after,
  );
  return outcomes.map((one, at) => ({ outcome: one.outcome, moved: moved[at] ?? [] }));
}

/** Throws unless a statement wrote exactly the values planned. */
function expectWritten(what: string, planned: number, written: ReadonlyArray<unknown>): void {
  if (written.length !== planned) {
    // A value changed between the read and the statement: the one-value undo decides each.
    throw new ChangeBatchFallback(
      `The batch undo ${what} ${written.length} values, not ${planned}`,
    );
  }
}

/** Deletes the added values, each at its version only. */
async function removeValues(
  em: EntityManager,
  userId: string,
  removals: ReadonlyArray<{ id: number; expected: Date }>,
): Promise<void> {
  if (removals.length === 0) {
    return;
  }
  const rows = parseRows(
    "snapshots.batch-remove",
    IdRow,
    await em.query(
      `DELETE FROM "account_details" d
        USING unnest($2::int[], $3::timestamptz[]) AS t("id", "expected")
        WHERE d."id" = t."id" AND d."user_id" = $1
          AND date_trunc('milliseconds', d."updated_at") = t."expected"
        RETURNING d."id"`,
      [userId, removals.map((r) => r.id), removals.map((r) => r.expected.toISOString())],
    ),
  );
  expectWritten("removed", removals.length, rows);
}

/** The import batch that wrote a value, while it is still the user's (see putBackBalanceIn). */
const BATCH_STILL_HELD = `(SELECT b."id" FROM "import_batches" b
                             WHERE b."id" = t."batch" AND b."user_id" = $1::varchar)`;

/** Puts the edited values back as they were stored, each at its version only. */
async function putBackValues(
  em: EntityManager,
  userId: string,
  putBacks: ReadonlyArray<{ stored: StoredBalance; expected: Date }>,
): Promise<void> {
  if (putBacks.length === 0) {
    return;
  }
  const rows = parseRows(
    "snapshots.batch-put-back",
    IdRow,
    await em.query(
      `UPDATE "account_details" d
          SET "value" = t."value", "as_of_date" = t."as_of_date", "source" = t."source",
              "import_batch_id" = ${BATCH_STILL_HELD}, "updated_at" = now()
         FROM unnest($2::int[], $3::numeric[], $4::date[], $5::varchar[], $6::uuid[],
                     $7::timestamptz[]) AS t("id", "value", "as_of_date", "source", "batch", "expected")
        WHERE d."id" = t."id" AND d."user_id" = $1
          AND date_trunc('milliseconds', d."updated_at") = t."expected"
        RETURNING d."id"`,
      [
        userId,
        putBacks.map((p) => p.stored.id),
        putBacks.map((p) => p.stored.value),
        putBacks.map((p) => p.stored.asOfDate),
        putBacks.map((p) => p.stored.source),
        putBacks.map((p) => p.stored.importBatchId),
        putBacks.map((p) => p.expected.toISOString()),
      ],
    ),
  );
  expectWritten("put back", putBacks.length, rows);
}

/** Inserts the deleted values again with their ids. */
async function insertValues(
  em: EntityManager,
  userId: string,
  inserts: ReadonlyArray<StoredBalance>,
): Promise<void> {
  if (inserts.length === 0) {
    return;
  }
  const rows = parseRows(
    "snapshots.batch-insert",
    IdRow,
    await em.query(
      `INSERT INTO "account_details" ("id", "account_id", "user_id", "year", "month", "value",
         "as_of_date", "source", "import_batch_id", "updated_at")
       SELECT t."id", t."account_id", $1, t."year", t."month", t."value", t."as_of_date",
              t."source", ${BATCH_STILL_HELD}, now()
         FROM unnest($2::int[], $3::uuid[], $4::int[], $5::int[], $6::numeric[], $7::date[],
                     $8::varchar[], $9::uuid[])
           AS t("id", "account_id", "year", "month", "value", "as_of_date", "source", "batch")
       RETURNING "id"`,
      [
        userId,
        inserts.map((s) => s.id),
        inserts.map((s) => s.accountId),
        inserts.map((s) => s.year),
        inserts.map((s) => s.month),
        inserts.map((s) => s.value),
        inserts.map((s) => s.asOfDate),
        inserts.map((s) => s.source),
        inserts.map((s) => s.importBatchId),
      ],
    ),
  );
  expectWritten("inserted", inserts.length, rows);
}

/**
 * Writes the balance each moved account ends at, with a new version (the one-value undo writes
 * moved it at least once). Returns every locked account's version after.
 */
async function writeBalances(
  em: EntityManager,
  userId: string,
  trails: ReadonlyMap<string, BalanceTrail>,
): Promise<Map<string, Date>> {
  const moved = [...trails].filter(([, trail]) => trail.moved);
  if (moved.length === 0) {
    return new Map();
  }
  const rows = parseRows(
    "snapshots.batch-balances",
    VersionedAccountRow,
    await em.query(
      `UPDATE "accounts" a SET "balance" = t."balance", "updated_at" = now()
         FROM unnest($2::uuid[], $3::numeric[]) AS t("id", "balance")
        WHERE a."id" = t."id" AND a."user_id" = $1
        RETURNING a."id", a."updated_at"`,
      [userId, moved.map(([id]) => id), moved.map(([, trail]) => trail.balance)],
    ),
  );
  expectWritten("moved the balance of", moved.length, rows);
  return new Map(rows.map((row) => [row.id, row.updated_at]));
}
