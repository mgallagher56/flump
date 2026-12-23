import {
  ACCOUNT_DETAIL_SOURCES,
  CreateBalanceChangeRequest,
  etagFor,
  IsoDate,
  UpdateBalanceChangeRequest,
  Uuid,
} from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import { In, IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type {
  ChangeCall,
  ChangeHandler,
  ChangeScope,
  MovedRecord,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { withChangeRefusal } from "../../changes/change-handler";
import { checkInMemory } from "../../changes/dry-run";
import { memoOverSet } from "../../changes/set-memo";
import type { SetMemo } from "../../changes/set-memo";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import type {
  JsonObject,
  JsonValue,
  StagedChange,
  UndoEntry,
} from "../../entities/import-batch.entity";
import {
  addBalancesIn,
  deleteBalancesIn,
  findBalances,
  revertBalancesIn,
  updateBalancesIn,
} from "./balance-batch-writes";
import type { BalanceRevertStep } from "./balance-batch-writes";
import {
  addBalanceIn,
  checkMonthWrite,
  deleteBalanceIn,
  findBalance,
  findBalanceForMonth,
  putBackBalanceIn,
  removeAddedBalanceIn,
  restoreBalanceBefore,
  updateBalanceIn,
} from "./balance-writes";
import type { MonthWriteAccount, StoredBalance } from "./balance-writes";
import { londonYearMonth, monthKey } from "./london-date";
import { UUID } from "./snapshot-rules";
import { debtBecomesAsset, isStoredNegativeAccountType, storedBalance } from "./stored-balance";

/** account_details ids are int4: 1 to 2147483647, digits only. */
const MAX_INT4 = 2_147_483_647;
const isBalanceId = (id: string): boolean => /^[1-9][0-9]{0,9}$/.test(id) && Number(id) <= MAX_INT4;

const BalanceText = z.string().regex(/^-?\d{1,10}(\.\d{1,2})?$/);

/** A month-end value as stored, re-parsed before an undo puts it back. */
export const BalanceSnapshot = z.strictObject({
  id: z.number().int().positive().max(MAX_INT4),
  accountId: Uuid,
  year: z.number().int().min(2000).max(2200),
  month: z.number().int().min(1).max(12),
  value: z.number().finite(),
  asOfDate: IsoDate,
  source: z.enum(ACCOUNT_DETAIL_SOURCES),
  importBatchId: Uuid.nullable(),
  /**
   * The account's balance before the write and after it, as stored (numeric text), so its undo
   * can put back a balance saved since the newest record (see restoreBalanceBefore). Absent from
   * entries kept before they were recorded.
   */
  balanceBefore: BalanceText.optional(),
  balanceAfter: BalanceText.optional(),
});
export type BalanceSnapshot = z.infer<typeof BalanceSnapshot>;

/**
 * What an add's undo keeps: the account's balance before the add and after it, as stored (numeric
 * text). An undo entry from before `balanceAfter` was kept has only `balanceBefore`.
 */
const AddUndo = z.strictObject({
  balanceBefore: BalanceText,
  balanceAfter: BalanceText.optional(),
});

/**
 * The account of a staged balance change: an add's from its fields, an edit's or delete's from
 * its target as staged. Lower case, as staging keys an account's own changes: an id the agent sent
 * in capitals still names the same account.
 */
function accountOf(change: StagedChange): string | null {
  const source = change.action === "add" ? change.fields : change.prior;
  const accountId = source?.accountId;
  return typeof accountId === "string" ? accountId.toLowerCase() : null;
}

/** The account and month of a staged add, the account id in lower case, or null. */
function addKey(change: StagedChange): string | null {
  const { accountId, month } = change.fields ?? {};
  return typeof accountId === "string" && typeof month === "string"
    ? `${accountId.toLowerCase()}:${month}`
    : null;
}

/**
 * What an edit's undo keeps: the value as stored, without its id (the undo has it), and the
 * account's balance before and after the edit.
 */
const EditSnapshot = BalanceSnapshot.omit({ id: true });

type Add = z.infer<typeof CreateBalanceChangeRequest>;
type Edit = z.infer<typeof UpdateBalanceChangeRequest>;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** "March 2026" for "2026-03" (or "2026-03-01"): a calendar month, so no clock or time zone is read. */
export function monthLabel(key: string): string {
  const [year = Number.NaN, month = Number.NaN] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1] ?? ""} ${year}`;
}

/**
 * The one place the bank month rule lives (owner decision, 11 Dec 2026: connected accounts, this
 * month only). On a bank-connected account an agent may add or edit only the current
 * month's balance, the month the account page's Update balance writes (`upsertCurrentMonthHistory`
 * in `account-writes.ts`), on the London calendar. Past months come from the bank, as the check-in
 * and History show them read-only. To allow every month in the History window, return false here.
 * `now` is for tests: callers leave it out and read the clock.
 */
export function isBankMonthLocked(month: string, connected: boolean, now?: Date): boolean {
  return connected && month !== monthKey(londonYearMonth(now));
}

/** An account's type and bank connection, as a check reads them. */
interface AccountFacts {
  id: string;
  type: string;
  connectionId: string | null;
}

/** Account facts read once per staging, review or commit call (keyed on ChangeScope.call). */
const factsByCall = new WeakMap<ChangeCall, Map<string, Promise<AccountFacts | null>>>();

/**
 * The user's account's type and bank connection, or null when it is not theirs. With a scope, one
 * read per account for the whole call: the checks of every balance of an account share it. The
 * writes never use it: they lock the account and read it again (see lockAccount).
 */
function accountFacts(
  em: EntityManager,
  userId: string,
  accountId: string,
  scope?: ChangeScope,
): Promise<AccountFacts | null> {
  const id = accountId.toLowerCase();
  if (!UUID.test(id)) {
    return Promise.resolve(null);
  }
  const read = async (): Promise<AccountFacts | null> => {
    const row = await em.getRepository(Account).findOne({
      where: { id, userId },
      select: { id: true, type: true, connectionId: true },
    });
    return row ? { id: row.id, type: row.type, connectionId: row.connectionId ?? null } : null;
  };
  if (!scope) {
    return read();
  }
  let byAccount = factsByCall.get(scope.call);
  if (!byAccount) {
    byAccount = new Map();
    factsByCall.set(scope.call, byAccount);
  }
  let facts = byAccount.get(id);
  if (!facts) {
    facts = read();
    byAccount.set(id, facts);
  }
  return facts;
}

/** What preload read for a call: the targets of its edits and deletes, and its adds' months. */
interface Preloaded {
  /** The user's values by id; null for an id that is not one of theirs. */
  values: Map<number, AccountDetail | null>;
  /** Whether a month of an account has a value, by `accountId:YYYY-MM`. */
  taken: Map<string, boolean>;
}

const preloadedByCall = new WeakMap<ChangeCall, Preloaded>();

/** The user's value with this id, from the call's preload when it read it. */
async function loadBalance(
  em: EntityManager,
  userId: string,
  id: number,
  scope?: ChangeScope,
): Promise<AccountDetail | null> {
  const held = scope ? preloadedByCall.get(scope.call)?.values.get(id) : undefined;
  return held !== undefined ? held : findBalance(em, userId, id);
}

/** Whether the account has a value for the month, from the call's preload when it read it. */
async function monthTaken(
  em: EntityManager,
  userId: string,
  accountId: string,
  month: string,
  scope?: ChangeScope,
): Promise<boolean> {
  const held = scope
    ? preloadedByCall.get(scope.call)?.taken.get(`${accountId.toLowerCase()}:${month}`)
    : undefined;
  return held ?? Boolean(await findBalanceForMonth(em, userId, accountId, month));
}

const MONTH_KEY = /^(\d{4})-(\d{2})$/;
const TakenRow = z.object({ account_id: z.string(), year: z.number(), month: z.number() });

/**
 * Reads, in three queries, what the checks of every balance change of `changes` read one at a
 * time: the target values, their accounts' type and connection, and whether the adds' months are
 * taken (see ChangeHandler.preload).
 */
async function preloadBalances(
  em: EntityManager,
  userId: string,
  changes: ReadonlyArray<StagedChange>,
  scope: ChangeScope,
): Promise<void> {
  const rows = changes.filter((change) => change.kind === "balance");
  const ids = rows.flatMap((change) =>
    change.action !== "add" && change.targetId && isBalanceId(change.targetId)
      ? [Number(change.targetId)]
      : [],
  );
  const found = await findBalances(em, userId, ids);
  const values = new Map<number, AccountDetail | null>(
    ids.map((id) => [id, found.get(id) ?? null]),
  );
  const months = rows.flatMap((change) => {
    const { accountId, month } = change.fields ?? {};
    return change.action === "add" &&
      typeof accountId === "string" &&
      UUID.test(accountId.toLowerCase()) &&
      typeof month === "string" &&
      MONTH_KEY.test(month)
      ? [{ accountId: accountId.toLowerCase(), month }]
      : [];
  });
  const taken = new Map(months.map((m) => [`${m.accountId}:${m.month}`, false]));
  if (months.length > 0) {
    const recorded = z.array(TakenRow).parse(
      await em.query(
        `SELECT d."account_id", d."year", d."month"
           FROM "account_details" d
           JOIN unnest($2::uuid[], $3::int[], $4::int[]) AS t("account_id", "year", "month")
             ON d."account_id" = t."account_id" AND d."year" = t."year" AND d."month" = t."month"
          WHERE d."user_id" = $1`,
        [
          userId,
          months.map((m) => m.accountId),
          months.map((m) => Number(m.month.slice(0, 4))),
          months.map((m) => Number(m.month.slice(5, 7))),
        ],
      ),
    );
    for (const row of recorded) {
      taken.set(`${row.account_id}:${monthKey(row)}`, true);
    }
  }
  preloadedByCall.set(scope.call, { values, taken });
  // Every account the checks read: the targets', the adds', and the edits' staged ones.
  const accountIds = new Set<string>([
    ...[...found.values()].map((row) => row.accountId),
    ...months.map((m) => m.accountId),
    ...rows.flatMap((change) => {
      const target = change.action === "add" ? null : editTarget(change.prior);
      return target ? [target.accountId.toLowerCase()] : [];
    }),
  ]);
  await preloadAccountFacts(em, userId, [...accountIds], scope);
}

/** Reads the type and connection of every listed account in one query, for accountFacts. */
async function preloadAccountFacts(
  em: EntityManager,
  userId: string,
  accountIds: ReadonlyArray<string>,
  scope: ChangeScope,
): Promise<void> {
  let byAccount = factsByCall.get(scope.call);
  if (!byAccount) {
    byAccount = new Map();
    factsByCall.set(scope.call, byAccount);
  }
  const held = byAccount;
  const ids = accountIds.filter((id) => UUID.test(id) && !held.has(id));
  if (ids.length === 0) {
    return;
  }
  const rows = await em.getRepository(Account).find({
    where: { id: In(ids), userId },
    select: { id: true, type: true, connectionId: true },
  });
  const read = new Map(rows.map((row) => [row.id, row]));
  for (const id of ids) {
    const row = read.get(id);
    held.set(
      id,
      Promise.resolve(
        row ? { id: row.id, type: row.type, connectionId: row.connectionId ?? null } : null,
      ),
    );
  }
}

/** Whether the bank month rule refuses a write to this account's month now (see above). */
async function bankMonthRefused(
  em: EntityManager,
  userId: string,
  accountId: string,
  month: string,
  scope?: ChangeScope,
): Promise<boolean> {
  // The current month is open whatever the connection, so it reads no row.
  if (!isBankMonthLocked(month, true)) {
    return false;
  }
  return Boolean((await accountFacts(em, userId, accountId, scope))?.connectionId);
}

/** The bank month rule's refusal inside a write (see isBankMonthLocked). */
const bankMonthLockedError = () =>
  withChangeRefusal(
    new ConflictException({
      code: "conflict",
      message: "Past months on a bank-connected account come from the bank.",
    }),
    "bank_month_locked",
  );

/** A delete of a bank-connected account's value, refused inside the write. */
const bankConnectedError = () =>
  withChangeRefusal(
    new ConflictException({
      code: "conflict",
      message: "This account is connected to a bank, so its balances come from the bank.",
    }),
    "bank_connected",
  );

/** The month and account of a staged edit's target, from the prior staging read. */
function editTarget(prior: JsonObject | undefined): { accountId: string; month: string } | null {
  const parsed = PriorShape.safeParse(prior ?? {});
  return parsed.success ? { accountId: parsed.data.accountId, month: parsed.data.month } : null;
}

/** The value's reviewable facts. The account id stays for staging's checks; it is never shown. */
const toPrior = (row: AccountDetail): JsonObject => ({
  accountId: row.accountId,
  month: monthKey({ year: row.year, month: row.month }),
  value: Number(row.value),
  asOfDate: row.asOfDate,
  source: row.source,
  importBatchId: row.importBatchId,
});

const PriorShape = z.object({
  accountId: Uuid,
  month: z.string().regex(/^\d{4}-\d{2}$/),
  value: z.number(),
  asOfDate: IsoDate,
  source: z.enum(ACCOUNT_DETAIL_SOURCES),
  importBatchId: Uuid.nullable(),
});

/** The user's account as a write locked it: what the write needs, read once under the lock. */
interface LockedAccount {
  account: MonthWriteAccount;
  connectionId: string | null;
  /** The balance as stored, to the penny (numeric text). */
  balance: string;
  updatedAt: Date;
}

/** A money value of numeric(…, 2) as text to the penny. */
const moneyText = (value: number | string): string => Number(value).toFixed(2);

/**
 * Locks the user's account row (the lock order of every snapshot write and the bank sync: the
 * account first, then its months) and reads, in the same statement, everything a balance write
 * and its undo need from it: its type, connection, balance and version. Null when it is not the
 * user's.
 */
async function lockAccount(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<LockedAccount | null> {
  const id = accountId.toLowerCase();
  const row = UUID.test(id)
    ? await em.getRepository(Account).findOne({
        where: { id, userId },
        select: {
          id: true,
          type: true,
          connectionId: true,
          balance: true,
          interestRate: true,
          monthlyContribution: true,
          updatedAt: true,
        },
        lock: { mode: "pessimistic_write" },
      })
    : null;
  return row
    ? {
        account: {
          id: row.id,
          type: row.type,
          balance: row.balance,
          interestRate: row.interestRate,
          monthlyContribution: row.monthlyContribution,
        },
        connectionId: row.connectionId ?? null,
        balance: moneyText(row.balance),
        updatedAt: row.updatedAt,
      }
    : null;
}

/** The account's balance and version as a write left them (its row is locked by the write). */
async function accountState(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<{ balance: string; updatedAt: Date } | null> {
  const row = await em.getRepository(Account).findOne({
    where: { id: accountId, userId },
    select: { id: true, balance: true, updatedAt: true },
  });
  return row ? { balance: moneyText(row.balance), updatedAt: row.updatedAt } : null;
}

/** What restoreBalanceBefore reads of the locked account. */
const lockedBalance = (locked: LockedAccount) => ({
  id: locked.account.id,
  type: locked.account.type,
  balance: locked.balance,
});

/**
 * A balance write moves the account's balance to its newest month (decision 8 option A), and so
 * its version: reported, so an undo of an edit of the same account in the same change set does
 * not read the undo's own write as a change made since (see MovedRecord). The account row is
 * locked and read first (handed to `write`; null when it is not the user's), so no other write can
 * move it in between, and read again after: the balance and version the write left.
 */
async function withAccountMove<T>(
  em: EntityManager,
  userId: string,
  accountId: string,
  write: (locked: LockedAccount | null) => Promise<T>,
): Promise<{
  result: T;
  moved: Array<MovedRecord>;
  locked: LockedAccount | null;
  after: { balance: string; updatedAt: Date } | null;
}> {
  const locked = await lockAccount(em, userId, accountId);
  const result = await write(locked);
  const after = locked ? await accountState(em, userId, locked.account.id) : null;
  const moved =
    locked && after && locked.updatedAt.getTime() !== after.updatedAt.getTime()
      ? [
          {
            kind: "account" as const,
            id: locked.account.id,
            from: locked.updatedAt,
            to: after.updatedAt,
          },
        ]
      : [];
  return { result, moved, locked, after };
}

/** The balance before and after a write, for its undo (see restoreBalanceBefore). */
const balanceMove = (
  locked: LockedAccount | null,
  after: { balance: string } | null,
): { balanceBefore?: string; balanceAfter?: string } =>
  locked && after ? { balanceBefore: locked.balance, balanceAfter: after.balance } : {};

/**
 * An undo that would put a value back with a sign the account's type now refuses (a positive
 * month on an account that has become a loan since) keeps the month instead: the database checks
 * month signs only at commit (a deferred trigger), where the failure would undo the whole undo.
 */
const signRefused = (locked: LockedAccount | null, value: number): boolean =>
  locked !== null && storedBalance(locked.account.type, value) !== value;

/**
 * The value a month will hold once a type change of its account in the same set has re-signed
 * it (resignHistoryForType): positive months go negative on a debt, and negative months go
 * positive on a debt made an asset that cannot be overdrawn.
 */
function valueAfterRetype(value: number, from: string, to: string): number {
  if (isStoredNegativeAccountType(to)) {
    return storedBalance(to, value);
  }
  return debtBecomesAsset(from, to) && value < 0 ? -value : value;
}

/** What checkSet reads of the change set (see memoOverSet). */
interface BalanceSetMemo {
  /** The first add of each account and month (`addKey`), by place. */
  firstAdd: Map<string, number>;
  /** The type each account edit of the set gives its account, by account id in lower case. */
  retyped: Map<string, string>;
}

const setMemos = new WeakMap<ChangeCall, SetMemo<BalanceSetMemo>>();

const readBalanceSet = (scope: ChangeScope, change: StagedChange) =>
  memoOverSet<BalanceSetMemo>(
    setMemos,
    scope,
    change,
    () => ({ firstAdd: new Map(), retyped: new Map() }),
    (memo, row, at) => {
      if (row.kind === "balance" && row.action === "add") {
        const key = addKey(row);
        if (key !== null && !memo.firstAdd.has(key)) {
          memo.firstAdd.set(key, at);
        }
      }
      const type = row.fields?.type;
      if (row.kind === "account" && row.action === "edit" && typeof type === "string") {
        memo.retyped.set((row.targetId ?? "").toLowerCase(), type);
      }
    },
  );

/**
 * Every account a commit's balance changes or an undo's balance entries write, and so lock
 * (ChangeHandler.lockedAccounts): an add's account, an edit's or delete's target's account, an
 * undo snapshot's account, and the account of the value an add's undo removes (read in one
 * query). Data that does not parse names no account: its write locks nothing, or is kept.
 */
async function accountsWritten(
  em: EntityManager,
  userId: string,
  records: { changes: ReadonlyArray<StagedChange> } | { entries: ReadonlyArray<UndoEntry> },
): Promise<Array<string>> {
  const ids: Array<string> = [];
  const added: Array<number> = [];
  if ("changes" in records) {
    for (const change of records.changes) {
      const accountId = change.kind === "balance" ? accountOf(change) : null;
      if (accountId) {
        ids.push(accountId);
      }
    }
  } else {
    for (const entry of records.entries) {
      if (entry.kind !== "balance") {
        continue;
      }
      if (entry.action === "add") {
        if (isBalanceId(entry.targetId)) {
          added.push(Number(entry.targetId));
        }
        continue;
      }
      const snapshot = BalanceRef.safeParse(entry.snapshot);
      if (snapshot.success) {
        ids.push(snapshot.data.accountId.toLowerCase());
      }
    }
  }
  const values = await findBalances(em, userId, added);
  return [...ids, ...[...values.values()].map((row) => row.accountId)];
}

/** The account an edit's or delete's undo snapshot names. */
const BalanceRef = z.object({ accountId: Uuid });

/** Account names for the review page, read once per account per review (keyed on the call). */
const namesByCall = new WeakMap<ChangeCall, Map<string, Promise<string | null>>>();

function reviewValue(value: JsonValue | undefined): ReviewValue {
  return typeof value === "string" || typeof value === "number" || value === null ? value : null;
}

/**
 * The review's fields: the month, and the value. A value the bank sync recorded is named
 * `bankBalance`, so the page can say an edit replaces the figure from the bank (E30 D7).
 */
function projectFields(change: StagedChange, current: JsonObject | null): Array<ReviewField> {
  const before = current ?? change.prior ?? {};
  const fields = change.fields ?? {};
  const month = change.action === "add" ? fields.month : before.month;
  const label = typeof month === "string" ? monthLabel(month) : null;
  const valueName = before.source === "connected" ? "bankBalance" : "value";
  return [
    // An edit keeps the month: it is shown on both sides, so it never reads as newly set.
    {
      name: "month",
      before: change.action === "add" ? null : label,
      after: change.action === "delete" ? null : label,
      format: "text",
    },
    {
      name: valueName,
      before: change.action === "add" ? null : reviewValue(before.value ?? null),
      after: change.action === "delete" ? null : reviewValue(fields.value ?? null),
      format: "money",
    },
  ];
}

export const balanceHandler: ChangeHandler<Add, Edit, BalanceSnapshot> = {
  kind: "balance",
  shortIdKind: "bal",
  actions: ["add", "edit", "delete"],
  refFields: { accountId: "account" },
  addSchema: CreateBalanceChangeRequest,
  editSchema: UpdateBalanceChangeRequest,
  snapshotSchema: BalanceSnapshot,
  isTargetId: isBalanceId,
  // The accounts are locked as late as they can be: after every kind at order 0 or later.
  locksLate: true,

  parentOf(change) {
    const accountId = accountOf(change);
    return accountId === null ? null : { kind: "account", id: accountId };
  },

  async listIds(em, userId) {
    // Not the balances of closed accounts: an agent is not shown them.
    const open = await em
      .getRepository(Account)
      .find({ where: { userId, closedOn: IsNull() }, select: { id: true } });
    const openIds = new Set(open.map((row) => row.id));
    const rows = await em
      .getRepository(AccountDetail)
      .find({ where: { userId }, select: { id: true, accountId: true } });
    return rows.flatMap((row) => (openIds.has(row.accountId) ? [{ id: String(row.id) }] : []));
  },

  async loadForStage(em, userId, targetId, scope) {
    const row = isBalanceId(targetId)
      ? await loadBalance(em, userId, Number(targetId), scope)
      : null;
    if (!row) {
      return null;
    }
    // Owner, 10 Dec 2026: a bank-connected account's balances come from the bank. An agent may
    // propose an edit of the current month only (the app's own manual override, E30 D7; see
    // isBankMonthLocked) but never a delete.
    const connected = Boolean((await accountFacts(em, userId, row.accountId, scope))?.connectionId);
    return {
      etag: etagFor(row.updatedAt),
      prior: toPrior(row),
      ...(connected && { refusesDelete: "bank_connected" as const }),
    };
  },

  async checkFields(em, userId, change, scope) {
    if (change.action === "edit") {
      // The month, the account and the date stay as stored; the schema checked the value. An
      // edit the sign rule makes the same value is checkSet's (it reads the set's type changes).
      const target = editTarget(change.prior);
      return target && (await bankMonthRefused(em, userId, target.accountId, target.month, scope))
        ? { code: "bank_month_locked" }
        : null;
    }
    const sent = Object.keys(change.fields);
    const { accountId, month, value } = change.fields;
    // The History page's rules that read no row: the month window and the value.
    const rules = checkInMemory(sent, () => {
      checkMonthWrite(month, { values: [{ accountId, value }] });
    });
    if (rules) {
      return { field: "month", ...rules };
    }
    const account = await accountFacts(em, userId, accountId, scope);
    if (!account) {
      return { field: "accountId" };
    }
    if (await bankMonthRefused(em, userId, account.id, month, scope)) {
      return { code: "bank_month_locked", field: "month" };
    }
    if (await monthTaken(em, userId, account.id, month, scope)) {
      return { code: "month_recorded", field: "month" };
    }
    return null;
  },

  async recheck(em, userId, change, scope) {
    if (change.action === "edit") {
      // The account may have been connected to a bank since staging, or the month may have ended.
      const target = editTarget(change.prior);
      return target && (await bankMonthRefused(em, userId, target.accountId, target.month, scope))
        ? { code: "bank_month_locked" }
        : null;
    }
    if (change.action !== "add") {
      return null;
    }
    const parsed = CreateBalanceChangeRequest.safeParse(change.fields);
    if (!parsed.success) {
      return {};
    }
    const accountId = parsed.data.accountId.toLowerCase();
    if (!(await accountFacts(em, userId, accountId, scope))) {
      return { field: "accountId" };
    }
    if (await bankMonthRefused(em, userId, accountId, parsed.data.month, scope)) {
      return { code: "bank_month_locked", field: "month" };
    }
    // A value recorded for the month since staging (a check-in, a sync): the add would replace it.
    return (await monthTaken(em, userId, accountId, parsed.data.month, scope))
      ? { code: "month_recorded", field: "month" }
      : null;
  },

  async checkSet(em, userId, change, scope) {
    const { memo, at } = readBalanceSet(scope, change);
    if (change.action === "edit") {
      // A value the sign rule stores as the one already there (500 on a loan holding -500)
      // changes nothing, judged by the type the account has once the set's own account edits
      // (committed first) are saved, with the month as that type change re-signs it.
      const target = editTarget(change.prior);
      const prior = PriorShape.safeParse(change.prior);
      const value = change.fields?.value;
      if (!target || !prior.success || typeof value !== "number") {
        return null;
      }
      const stored = (await accountFacts(em, userId, target.accountId, scope))?.type;
      if (stored === undefined) {
        return null;
      }
      const type = memo.retyped.get(target.accountId.toLowerCase()) ?? stored;
      const current = valueAfterRetype(prior.data.value, stored, type);
      return storedBalance(type, value) === current ? { code: "no_change" } : null;
    }
    // Two adds for the same month of the same account: the commit would save the first, and the
    // second would find the month taken. The first stays; each later one is refused.
    if (change.action !== "add") {
      return null;
    }
    const key = addKey(change);
    const first = key === null ? undefined : memo.firstAdd.get(key);
    return first !== undefined && first < at ? { code: "month_recorded", field: "month" } : null;
  },

  async findDuplicate() {
    // An add for a month with a value is refused (month_recorded), so none can duplicate one.
    return false;
  },

  preload: preloadBalances,

  // The batch forms of applyAdd, applyEdit and applyDelete below: the same rules, checked under
  // the same account locks, in a few statements for a whole run (balance-batch-writes.ts).
  async applyAdds(em, userId, adds, { now }) {
    const added = await addBalancesIn(
      em,
      userId,
      adds.map(({ fields }) => fields),
      {
        now,
        // The commit's clock, the one the month window of the same write reads.
        refuse: (account, month, at) =>
          isBankMonthLocked(month, account.connectionId !== null, at)
            ? bankMonthLockedError()
            : null,
      },
    );
    return added.map(({ id, updatedAt, move }) => ({ id, updatedAt, undo: { ...move } }));
  },

  async applyEdits(em, userId, edits, { now }) {
    const edited = await updateBalancesIn(
      em,
      userId,
      edits.map(({ id, fields, expected }) => ({ id: Number(id), value: fields.value, expected })),
      {
        now,
        // Only an agent's edit comes here, so the bank month rule holds (see applyEdit).
        refuse: (account, row, at) =>
          isBankMonthLocked(monthKey(row), account.connectionId !== null, at)
            ? bankMonthLockedError()
            : null,
      },
    );
    return edited.map(({ stored, updatedAt, move }) => {
      const { id: _id, ...kept } = stored;
      return { updatedAt, undo: { ...kept, ...move } };
    });
  },

  async applyDeletes(em, userId, deletes) {
    const deleted = await deleteBalancesIn(
      em,
      userId,
      deletes.map(({ id, expected }) => ({ id: Number(id), expected })),
      { refuse: (account) => (account.connectionId ? bankConnectedError() : null) },
    );
    return deleted.map(({ stored, move, moved }) => ({ snapshot: { ...stored, ...move }, moved }));
  },

  lockedAccounts: accountsWritten,

  async revertBatch(em, userId, entries) {
    const steps = entries.map(({ entry, written }): BalanceRevertStep => {
      if (entry.action === "delete") {
        const parsed = BalanceSnapshot.safeParse(entry.snapshot);
        if (!parsed.success) {
          return { action: "kept" };
        }
        const { balanceBefore, balanceAfter, ...stored } = parsed.data;
        return { action: "restore", stored, move: { balanceBefore, balanceAfter } };
      }
      if (!written) {
        return { action: "kept" };
      }
      if (entry.action === "add") {
        const undo = entry.snapshot === null ? null : AddUndo.safeParse(entry.snapshot);
        if (undo !== null && !undo.success) {
          return { action: "kept" };
        }
        return { action: "add", id: Number(entry.targetId), written, undo: undo?.data ?? null };
      }
      const parsed = EditSnapshot.safeParse(entry.snapshot);
      if (!parsed.success) {
        return { action: "kept" };
      }
      const { balanceBefore, balanceAfter, ...snapshot } = parsed.data;
      return {
        action: "edit",
        stored: { ...snapshot, id: Number(entry.targetId) },
        written,
        move: { balanceBefore, balanceAfter },
      };
    });
    return revertBalancesIn(em, userId, steps);
  },

  async applyAdd(em, userId, fields) {
    // The account first, locked and read once: the bank month rule under the lock (a connection
    // made after the commit's check is seen here), and the balance the add may replace (it
    // follows the newest month), for the undo to put back.
    const {
      result: row,
      locked,
      after,
    } = await withAccountMove(em, userId, fields.accountId, async (account) => {
      if (account && isBankMonthLocked(fields.month, account.connectionId !== null)) {
        throw bankMonthLockedError();
      }
      return addBalanceIn(em, userId, fields, undefined, account?.account);
    });
    const undo = balanceMove(locked, after);
    return {
      id: String(row.id),
      updatedAt: row.updatedAt,
      ...(undo.balanceBefore !== undefined && { undo }),
    };
  },

  async undoAdd(em, userId, id, raw, expected) {
    const undo = raw === null ? null : AddUndo.parse(raw);
    const row = await findBalance(em, userId, Number(id));
    if (!row) {
      // Not the user's (or gone): the delete's own claim answers with the 404.
      await removeAddedBalanceIn(em, userId, Number(id), expected, undo, null);
      return {};
    }
    const { moved } = await withAccountMove(em, userId, row.accountId, (locked) =>
      removeAddedBalanceIn(em, userId, Number(id), expected, undo, locked && lockedBalance(locked)),
    );
    return { moved };
  },

  async applyEdit(em, userId, id, fields, expected) {
    // Only an agent's edit comes here (an undo writes through putBackBalanceIn), so the rule holds.
    const found = await findBalance(em, userId, Number(id));
    if (!found) {
      // Not the user's (or gone): the write's own claim answers with the 404.
      const written = await updateBalanceIn(em, userId, Number(id), fields, expected);
      return { updatedAt: written.updatedAt };
    }
    // The account row first, then the value as it is now (the claim reads it): the undo keeps
    // the value this write replaces, which an earlier change of the same commit may have
    // re-signed since staging (an account's type change), never the staged prior.
    const { result, locked, after } = await withAccountMove(
      em,
      userId,
      found.accountId,
      async (account) => {
        if (account && isBankMonthLocked(monthKey(found), account.connectionId !== null)) {
          throw bankMonthLockedError();
        }
        return updateBalanceIn(
          em,
          userId,
          Number(id),
          fields,
          expected,
          undefined,
          account?.account,
        );
      },
    );
    const { id: _id, ...stored } = result.stored;
    return { updatedAt: result.updatedAt, undo: { ...stored, ...balanceMove(locked, after) } };
  },

  editSnapshot(prior, _edited, applied) {
    // The value as the write found it; the staged prior only for a write that returned none.
    const written = EditSnapshot.safeParse(applied);
    if (written.success) {
      return written.data;
    }
    const stored = PriorShape.parse(prior);
    const [year = Number.NaN, month = Number.NaN] = stored.month.split("-").map(Number);
    return {
      accountId: stored.accountId,
      year,
      month,
      value: stored.value,
      asOfDate: stored.asOfDate,
      source: stored.source,
      importBatchId: stored.importBatchId,
    };
  },

  async undoEdit(em, userId, id, raw, expected) {
    const { balanceBefore, balanceAfter, ...snapshot } = EditSnapshot.parse(raw);
    const stored: StoredBalance = { ...snapshot, id: Number(id) };
    const { result, moved } = await withAccountMove(
      em,
      userId,
      stored.accountId,
      async (locked) => {
        if (signRefused(locked, stored.value)) {
          throw new ConflictException({
            code: "conflict",
            message: "The account's type has changed since, so this value cannot go back.",
          });
        }
        const put = await putBackBalanceIn(em, userId, stored, expected, {
          locked: locked !== null,
        });
        if (locked && balanceBefore !== undefined && balanceAfter !== undefined) {
          await restoreBalanceBefore(
            em,
            userId,
            lockedBalance(locked),
            balanceBefore,
            balanceAfter,
          );
        }
        return put;
      },
    );
    return { updatedAt: result.outcome === "restored" ? result.updatedAt : new Date(), moved };
  },

  async applyDelete(em, userId, id, expected) {
    const row = await findBalance(em, userId, Number(id));
    // Only an agent's delete comes here (the undo of an add goes through undoAdd). Staging,
    // review and the commit's check refuse a bank-connected account's value (refusesDelete);
    // the rule is checked again under the account's row lock, so a connection made since the
    // commit's check is seen.
    if (!row) {
      // Not the user's (or gone): the delete's own claim answers with the 404.
      return { snapshot: await deleteBalanceIn(em, userId, Number(id), expected) };
    }
    const { result, moved, locked, after } = await withAccountMove(
      em,
      userId,
      row.accountId,
      async (account) => {
        if (account?.connectionId) {
          throw bankConnectedError();
        }
        return deleteBalanceIn(em, userId, Number(id), expected, { locked: account !== null });
      },
    );
    return { snapshot: { ...result, ...balanceMove(locked, after) }, moved };
  },

  async restore(em, userId, raw) {
    const { balanceBefore, balanceAfter, ...snapshot } = BalanceSnapshot.parse(raw);
    const { result, moved } = await withAccountMove(
      em,
      userId,
      snapshot.accountId,
      async (locked) => {
        if (signRefused(locked, snapshot.value)) {
          // The account's type has changed since: the value stays deleted.
          return { outcome: "kept" as const };
        }
        const put = await putBackBalanceIn(em, userId, snapshot, undefined, {
          locked: locked !== null,
        });
        if (
          put.outcome === "restored" &&
          locked &&
          balanceBefore !== undefined &&
          balanceAfter !== undefined
        ) {
          await restoreBalanceBefore(
            em,
            userId,
            lockedBalance(locked),
            balanceBefore,
            balanceAfter,
          );
        }
        return put;
      },
    );
    return result.outcome === "restored" ? { outcome: "restored", moved } : "kept";
  },

  async reviewContext(em, userId, change, current, scope) {
    const source = change.action === "add" ? change.fields : (current ?? change.prior);
    const accountId = source?.accountId;
    if (typeof accountId !== "string" || !Uuid.safeParse(accountId).success) {
      return null;
    }
    // The live account name, read for the page only (an encrypted column, never staged), once
    // per account for the whole review.
    const id = accountId.toLowerCase();
    let names = namesByCall.get(scope.call);
    if (!names) {
      names = new Map();
      namesByCall.set(scope.call, names);
    }
    let name = names.get(id);
    if (!name) {
      name = em
        .getRepository(Account)
        .findOne({ where: { id, userId }, select: { id: true, name: true } })
        .then((row) => row?.name ?? null);
      names.set(id, name);
    }
    const read = await name;
    return read === null ? null : { name: read };
  },

  project(change, current, context) {
    const name = context?.name;
    return {
      title: typeof name === "string" ? name.trim() : "",
      fields: projectFields(change, current),
    };
  },
};
