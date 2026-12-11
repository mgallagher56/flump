import {
  ACCOUNT_DETAIL_SOURCES,
  CreateBalanceChangeRequest,
  etagFor,
  IsoDate,
  UpdateBalanceChangeRequest,
  Uuid,
} from "@flump/api-contract";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type {
  ChangeHandler,
  MovedRecord,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { checkInMemory } from "../../changes/dry-run";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import {
  addBalanceIn,
  checkMonthWrite,
  deleteBalanceIn,
  findBalance,
  findBalanceForMonth,
  isBankConnectedAccount,
  putBackBalanceIn,
  removeAddedBalanceIn,
  storedAccountBalance,
  updateBalanceIn,
} from "./balance-writes";
import type { StoredBalance } from "./balance-writes";
import { monthKey } from "./london-date";

/** account_details ids are int4: 1 to 2147483647, digits only. */
const MAX_INT4 = 2_147_483_647;
const isBalanceId = (id: string): boolean => /^[1-9][0-9]{0,9}$/.test(id) && Number(id) <= MAX_INT4;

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
});
export type BalanceSnapshot = z.infer<typeof BalanceSnapshot>;

/** What an add's undo keeps: the account's balance before the add, as stored (numeric text). */
const AddUndo = z.strictObject({ balanceBefore: z.string().regex(/^-?\d{1,10}(\.\d{1,2})?$/) });

/** What an edit's undo keeps: the value as stored, without its id (the undo has it). */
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

/** "March 2026" for "2026-03": a calendar month, so no clock or time zone is read. */
function monthLabel(key: string): string {
  const [year = Number.NaN, month = Number.NaN] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1] ?? ""} ${year}`;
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

/** The account's version now, to report the move a balance write makes to it. */
async function accountVersion(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<Date | null> {
  const row = await em.getRepository(Account).findOne({
    where: { id: accountId, userId },
    select: { id: true, updatedAt: true },
  });
  return row?.updatedAt ?? null;
}

/**
 * A balance write moves the account's balance to its newest month (decision 8 option A), and so
 * its version: reported, so an undo of an edit of the same account in the same change set does
 * not read the undo's own write as a change made since (see MovedRecord).
 */
async function withAccountMove<T>(
  em: EntityManager,
  userId: string,
  accountId: string,
  write: () => Promise<T>,
): Promise<{ result: T; moved: Array<MovedRecord> }> {
  const from = await accountVersion(em, userId, accountId);
  const result = await write();
  const to = await accountVersion(em, userId, accountId);
  const moved =
    from && to && from.getTime() !== to.getTime()
      ? [{ kind: "account" as const, id: accountId, from, to }]
      : [];
  return { result, moved };
}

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

  parentOf(change) {
    const source = change.action === "add" ? change.fields : change.prior;
    const accountId = source?.accountId;
    return typeof accountId === "string" ? { kind: "account", id: accountId } : null;
  },

  async listIds(em, userId) {
    const rows = await em
      .getRepository(AccountDetail)
      .find({ where: { userId }, select: { id: true } });
    return rows.map((row) => ({ id: String(row.id) }));
  },

  async loadForStage(em, userId, targetId) {
    const row = isBalanceId(targetId) ? await findBalance(em, userId, Number(targetId)) : null;
    if (!row) {
      return null;
    }
    // Owner, 10 Dec 2026: a bank-connected account's balances come from the bank. An agent may
    // propose an edit (the app's own manual override, E30 D7) but never a delete.
    const connected = await isBankConnectedAccount(em, userId, row.accountId);
    return {
      etag: etagFor(row.updatedAt),
      prior: toPrior(row),
      ...(connected && { refusesDelete: "bank_connected" as const }),
    };
  },

  async checkFields(em, userId, change) {
    if (change.action === "edit") {
      // The month, the account and the date stay as stored; the schema checked the value.
      return null;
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
    const account = await em.getRepository(Account).findOne({
      where: { id: accountId.toLowerCase(), userId },
      select: { id: true },
    });
    if (!account) {
      return { field: "accountId" };
    }
    if (await findBalanceForMonth(em, userId, account.id, month)) {
      return { code: "month_recorded", field: "month" };
    }
    return null;
  },

  async recheck(em, userId, change) {
    if (change.action !== "add") {
      return null;
    }
    const parsed = CreateBalanceChangeRequest.safeParse(change.fields);
    if (!parsed.success) {
      return {};
    }
    const accountId = parsed.data.accountId.toLowerCase();
    const account = await em.getRepository(Account).exists({ where: { id: accountId, userId } });
    if (!account) {
      return { field: "accountId" };
    }
    // A value recorded for the month since staging (a check-in, a sync): the add would replace it.
    return (await findBalanceForMonth(em, userId, accountId, parsed.data.month))
      ? { code: "month_recorded", field: "month" }
      : null;
  },

  async findDuplicate() {
    // An add for a month with a value is refused (month_recorded), so none can duplicate one.
    return false;
  },

  async applyAdd(em, userId, fields) {
    // The balance the add may replace (it follows the newest month), for the undo to put back.
    const balanceBefore = await storedAccountBalance(em, userId, fields.accountId);
    const row = await addBalanceIn(em, userId, fields);
    return {
      id: String(row.id),
      updatedAt: row.updatedAt,
      ...(balanceBefore !== null && { undo: { balanceBefore } }),
    };
  },

  async undoAdd(em, userId, id, raw, expected) {
    const balanceBefore = raw === null ? null : AddUndo.parse(raw).balanceBefore;
    const row = await findBalance(em, userId, Number(id));
    const run = () => removeAddedBalanceIn(em, userId, Number(id), expected, balanceBefore);
    if (!row) {
      // Not the user's (or gone): the delete's own claim answers with the 404.
      await run();
      return {};
    }
    const { moved } = await withAccountMove(em, userId, row.accountId, run);
    return { moved };
  },

  async applyEdit(em, userId, id, fields, expected) {
    const row = await updateBalanceIn(em, userId, Number(id), fields, expected);
    return { updatedAt: row.updatedAt };
  },

  editSnapshot(prior) {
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
    const snapshot = EditSnapshot.parse(raw);
    const stored: StoredBalance = { ...snapshot, id: Number(id) };
    const { moved } = await withAccountMove(em, userId, stored.accountId, () =>
      putBackBalanceIn(em, userId, stored, expected),
    );
    const row = await findBalance(em, userId, stored.id);
    return { updatedAt: row?.updatedAt ?? new Date(), moved };
  },

  async applyDelete(em, userId, id, expected) {
    const row = await findBalance(em, userId, Number(id));
    // No agent rule here: staging, review and the commit's check refuse a delete of a
    // bank-connected account's value (refusesDelete) before any write, and the undo of a balance
    // add (a user's own undo) deletes through this too.
    const run = () => deleteBalanceIn(em, userId, Number(id), expected);
    if (!row) {
      // Not the user's (or gone): the delete's own claim answers with the 404.
      return { snapshot: await run() };
    }
    const { result, moved } = await withAccountMove(em, userId, row.accountId, run);
    return { snapshot: result, moved };
  },

  async restore(em, userId, raw) {
    const snapshot = BalanceSnapshot.parse(raw);
    const { result, moved } = await withAccountMove(em, userId, snapshot.accountId, () =>
      putBackBalanceIn(em, userId, snapshot),
    );
    return result === "restored" ? { outcome: "restored", moved } : "kept";
  },

  async reviewContext(em, userId, change, current) {
    const source = change.action === "add" ? change.fields : (current ?? change.prior);
    const accountId = source?.accountId;
    if (typeof accountId !== "string" || !Uuid.safeParse(accountId).success) {
      return null;
    }
    // The live account name, read for the page only (an encrypted column, never staged).
    const account = await em.getRepository(Account).findOne({
      where: { id: accountId.toLowerCase(), userId },
      select: { id: true, name: true },
    });
    return account ? { name: account.name } : null;
  },

  project(change, current, context) {
    const name = context?.name;
    return {
      title: typeof name === "string" ? name.trim() : "",
      fields: projectFields(change, current),
    };
  },
};
