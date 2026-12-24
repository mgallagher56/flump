import {
  ChangeValidationCode,
  etagFor,
  MAX_LISTED_IMPORT_ACCOUNTS,
  MORTGAGE_REPAYMENT_TYPES,
} from "@flump/api-contract";
import type { ChangeKind, ImportHolds, ImportMode, ImportPart } from "@flump/api-contract";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { Account } from "../../entities/account.entity";
import {
  BLANK_STAGED_PAYLOAD_SQL,
  ImportBatch as ImportBatchEntity,
} from "../../entities/import-batch.entity";
import type {
  ImportBatch,
  StagedAccount,
  StagedBalance,
  StagedChange,
} from "../../entities/import-batch.entity";
import { takesCreditLimit, takesPromoDate } from "../finance/account-writes";
import { firstBankMonths, isBankMonthLocked } from "../snapshots/bank-months";
import { isRealDate, londonYearMonth, monthKey } from "../snapshots/london-date";
import {
  checkSnapshotMonth,
  defaultAsOfDate,
  isValidSnapshotValue,
  UUID,
} from "../snapshots/snapshot-rules";
import type { SnapshotRowWrite } from "../snapshots/snapshot-write";
import { storedBalance } from "../snapshots/stored-balance";

/** E17 re-plan section 7 caps. */
import {
  ACCOUNT_TYPES,
  ChangeError,
  CommitImportInput,
  IMPORT_ALIAS_MATCH_TYPES,
  IMPORT_TYPE_ALIASES,
  IDEMPOTENCY_KEY,
  ImportBatchView,
  ImportValidationError,
  MAX_IMPORT_ACCOUNTS,
  MAX_IMPORT_ROWS,
  REF,
  StageImportInput,
  STILL_ARRIVING_MS,
  ARRIVAL_LIMIT_MS,
  IMPORT_EXPIRY_MS,
} from "./imports.types";

/** Row shape of the existing-cells query, as `pg` returns it (int4 as number, text casts as string). */
const ExistingCellRow = z.object({
  account_id: z.string(),
  year: z.number(),
  month: z.number(),
  value: z.string(),
  as_of_date: z.string(),
  source: z.string(),
  import_batch_id: z.string().nullable(),
});

/** Parsing, classification and per-transaction queries behind ImportsService (E17). */
export const rowKey = (ref: string, month: string) => `${ref}:${month}`;
export const cellKey = (accountId: string, year: number, month: number) =>
  `${accountId}|${year}|${month}`;
export const NOT_FOUND = "Import not found";

export type ExistingCell = {
  value: number;
  asOfDate: string;
  source: string;
  importBatchId: string | null;
};
export type RefAccount = {
  id: string;
  type: string;
  connected: boolean;
  /** The first month the bank recorded on a connected account (see `isBankMonthLocked`). */
  firstBankMonth?: string | null;
  /** The day the account was closed; null or absent while it is open. */
  closedOn?: string | null;
};

/** A staged account as its rows are classified: the one it is matched to, or a new one. */
export const refAccountOf = (
  staged: Pick<StagedAccount, "ref" | "type">,
  owned: Account | undefined,
  bankMonths: ReadonlyMap<string, string>,
): RefAccount =>
  owned
    ? {
        id: owned.id,
        type: owned.type,
        connected: !!owned.connectionId,
        firstBankMonth: bankMonths.get(owned.id) ?? null,
        closedOn: owned.closedOn,
      }
    : { id: `new:${staged.ref}`, type: staged.type, connected: false };

/**
 * Refuses a ref staged under an alias matched to an existing account its balances do not fit: an
 * incoming Overdraft, staged below zero, matches only a current account.
 */
export function checkAliasMatches(
  staged: ReadonlyArray<StagedAccount>,
  accountMap: ReadonlyMap<string, string | null>,
  typeById: ReadonlyMap<string, string>,
): void {
  for (const account of staged) {
    const mapped = accountMap.get(account.ref);
    const allowed = account.importedAs
      ? IMPORT_ALIAS_MATCH_TYPES.get(account.importedAs)
      : undefined;
    if (mapped && allowed && !allowed.has(typeById.get(mapped) ?? "")) {
      throw new BadRequestException(
        `Imported account in row ${account.ref}: an overdraft can be matched only to a current account`,
      );
    }
  }
}

/**
 * Checks the account map against the batch and the caller's accounts (same 404 as an unknown id
 * for an account that is not theirs). Each existing account can be mapped from one ref only.
 */
export async function resolveAccountMap(
  m: EntityManager,
  userId: string,
  batch: ImportBatch,
  accountMap: Map<string, string | null>,
  lock = false,
): Promise<{
  mappedIds: Array<string>;
  ownedById: Map<string, Account>;
  bankMonths: Map<string, string>;
}> {
  const refs = new Set(batch.payload.accounts.map((a) => a.ref));
  for (const ref of accountMap.keys()) {
    if (!refs.has(ref)) {
      throw new BadRequestException("accountMap names a ref not in the import");
    }
  }
  const mappedValues = [...accountMap.values()].filter((v): v is string => !!v);
  const mappedIds = [...new Set(mappedValues)];
  if (mappedIds.length !== mappedValues.length) {
    throw new BadRequestException("an account can be mapped from one ref only");
  }
  const owned = mappedIds.length
    ? await m.find(Account, {
        where: { id: In(mappedIds), userId },
        select: { id: true, type: true, balance: true, connectionId: true, closedOn: true },
        order: { id: "ASC" },
        lock: lock ? { mode: "pessimistic_write" } : undefined,
      })
    : [];
  if (owned.length !== mappedIds.length) {
    throw new NotFoundException("Account not found");
  }
  checkAliasMatches(batch.payload.accounts, accountMap, new Map(owned.map((a) => [a.id, a.type])));
  return {
    mappedIds,
    ownedById: new Map(owned.map((a) => [a.id, a])),
    // Read after the accounts are locked, so a first bank sync cannot land in between.
    bankMonths: await firstBankMonths(m, userId, owned),
  };
}

/** Stored monthly values of the given (already ownership-checked) accounts, by cell key. */
export async function readExisting(
  m: EntityManager,
  accountIds: Array<string>,
  lock: boolean,
): Promise<Map<string, ExistingCell>> {
  const existing = new Map<string, ExistingCell>();
  if (accountIds.length === 0) {
    return existing;
  }
  const rows = parseRows(
    "imports.existing-cells",
    ExistingCellRow,
    await m.query(
      `SELECT "account_id", "year", "month", "value"::text AS "value",
              to_char("as_of_date", 'YYYY-MM-DD') AS "as_of_date", "source", "import_batch_id"
       FROM "account_details" WHERE "account_id" = ANY($1::uuid[])${lock ? " FOR UPDATE" : ""}`,
      [accountIds],
    ),
  );
  for (const r of rows) {
    existing.set(cellKey(r.account_id, r.year, r.month), {
      value: Number(r.value),
      asOfDate: r.as_of_date,
      source: r.source,
      importBatchId: r.import_batch_id,
    });
  }
  return existing;
}

export type ClassifiedRow =
  | { status: "error" }
  | {
      status: "new" | "overwrite" | "unchanged";
      key: string;
      ref: string;
      month: string;
      prior: ExistingCell | null;
      /** True when writing needs the user's tick: a non-import value, or a synced current month. */
      needsTick: boolean;
      write: SnapshotRowWrite;
    };

/**
 * What each staged row would do against the stored values. The one classification shared by
 * preview and commit, so the review page shows exactly what commit does.
 */
export function classifyRows(
  balances: Array<StagedBalance>,
  accountByRef: Map<string, RefAccount>,
  existing: Map<string, ExistingCell>,
  now: Date,
): Array<ClassifiedRow> {
  const current = londonYearMonth(now);
  return balances.map((b): ClassifiedRow => {
    const month = checkSnapshotMonth(b.month, now);
    const account = accountByRef.get(b.accountRef);
    if (!month.ok || !account) {
      return { status: "error" };
    }
    const { year, month: mm } = month.target;
    // A closed account takes only the months before the one it closed in, as every other write
    // (writeSnapshotRows): the row is left out, so the rest of the import can still be saved.
    if (account.closedOn && monthKey(month.target) >= account.closedOn.slice(0, 7)) {
      return { status: "error" };
    }
    const value = storedBalance(account.type, b.value);
    const prior = existing.get(cellKey(account.id, year, mm)) ?? null;
    // A bank-connected account's current month belongs to sync unless the user ticks it.
    const bank = {
      connectionId: account.connected ? account.id : null,
      firstBankMonth: account.firstBankMonth ?? null,
    };
    const connectedNow = account.connected && year === current.year && mm === current.month;
    const unchanged = !!prior && prior.value === value;
    // Left out like a closed account's months, so the rest of the import can still be saved.
    if (!unchanged && isBankMonthLocked(monthKey(month.target), bank, now)) {
      return { status: "error" };
    }
    return {
      status: unchanged ? "unchanged" : prior ? "overwrite" : "new",
      key: rowKey(b.accountRef, b.month),
      ref: b.accountRef,
      month: b.month,
      prior,
      needsTick: !unchanged && (connectedNow || (!!prior && prior.source !== "agent")),
      write: {
        accountId: account.id,
        year,
        month: mm,
        value,
        asOfDate: defaultAsOfDate(month.target, now),
      },
    };
  });
}

const normaliseName = (s: string) => s.trim().toLowerCase().replaceAll(/\s+/g, " ");

/** An existing account with the same name and type, when exactly one matches. */
export function suggestAccount(
  staged: StagedAccount,
  accounts: Array<Pick<Account, "id" | "name" | "type">>,
): string | null {
  const name = normaliseName(staged.name);
  const matches = accounts.filter(
    (a) => a.type === staged.type && normaliseName(a.name ?? "") === name,
  );
  const [only] = matches;
  return matches.length === 1 && only ? only.id : null;
}

/** Serialises every mutating import call of one user (stage, commit, revert). */
export async function lockUser(m: EntityManager, userId: string): Promise<void> {
  await m.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`imports:${userId}`]);
}

export function isExpired(batch: ImportBatch, now: Date): boolean {
  return batch.status === "staged" && batch.expiresAt.getTime() <= now.getTime();
}

/**
 * Lazy expiry (no scheduler in the app): staged batches past `expires_at` become `expired`, and
 * their staged names, values and changes are dropped (counts, chunk keys and mode stay).
 */
export async function expireStale(m: EntityManager, userId: string, now: Date): Promise<void> {
  await m.query(
    `UPDATE "import_batches"
     SET "status" = 'expired', "updated_at" = now(), ${BLANK_STAGED_PAYLOAD_SQL}
     WHERE "user_id" = $1 AND "status" = 'staged' AND "expires_at" <= $2`,
    [userId, now],
  );
}

export async function findOwned(
  m: EntityManager,
  userId: string,
  id: string,
  lock = false,
): Promise<ImportBatch | null> {
  if (typeof id !== "string" || !UUID.test(id)) {
    return null;
  }
  return m.findOne(ImportBatchEntity, {
    where: { id: id.toLowerCase(), userId },
    ...(lock && { lock: { mode: "pessimistic_write" as const } }),
  });
}

const NO_CHANGES = { add: 0, edit: 0, delete: 0, saved: null, skipped: null, conflicts: null };

/** A batch's mode: rows written before change sets have none and are all imports. */
export const modeOf = (batch: ImportBatch): ImportMode => batch.payload.mode ?? "import";

export function partsOf(batch: Pick<ImportBatch, "counts" | "payload">): Array<ImportPart> {
  const { changes, rows } = batch.counts;
  const changeRows = changes ? changes.add + changes.edit + changes.delete : 0;
  if (batch.payload.mode === "changes") {
    return ["changes"];
  }
  return changeRows > 0
    ? rows > changeRows
      ? ["accounts", "changes"]
      : ["changes"]
    : ["accounts"];
}

const heldParts = (batch: ImportBatch): Array<ImportPart> => {
  const parts = partsOf(batch);
  return batch.revertData?.changes && !parts.includes("changes") ? [...parts, "changes"] : parts;
};

export const changeKeysOf = (batch: ImportBatch): Array<string> =>
  batch.payload.changeKeys ??
  (modeOf(batch) === "changes" ? [batch.idempotencyKey, ...batch.payload.chunkKeys] : []);

export function assertKeyIsFor(batch: ImportBatch, key: string, part: ImportPart): void {
  if (changeKeysOf(batch).includes(key) !== (part === "changes")) {
    throw new ConflictException("idempotencyKey belongs to another staging call");
  }
}

export function assertPartsShown(
  parts: ReadonlyArray<ImportPart>,
  shown: ReadonlyArray<ImportPart> | undefined,
): void {
  if (parts.length > 1 && !parts.every((part) => shown?.includes(part))) {
    throw new ConflictException({
      code: "import_changed",
      message: "This import holds more than was shown. Open it again before saving it.",
    });
  }
}

export const versionOf = (batch: ImportBatch): number => batch.payload.chunkKeys.length + 1;

export const isStillArriving = (batch: ImportBatch, now: Date): boolean =>
  batch.status === "staged" &&
  batch.payload.moreUntil !== undefined &&
  now.getTime() < Date.parse(batch.payload.moreUntil);

export const moreUntil = (more: boolean | undefined, expiresAt: Date, now: Date) => {
  const limit = expiresAt.getTime() - IMPORT_EXPIRY_MS + ARRIVAL_LIMIT_MS;
  return more === true
    ? { moreUntil: new Date(Math.min(now.getTime() + STILL_ARRIVING_MS, limit)).toISOString() }
    : {};
};

export function assertSeenWhole(batch: ImportBatch, version: number | undefined, now: Date): void {
  if (isStillArriving(batch, now)) {
    throw new ConflictException({
      code: "import_still_arriving",
      message: "This import is still arriving. Wait for the rest before saving it.",
    });
  }
  if (version !== versionOf(batch)) {
    throw new ConflictException({
      code: "import_changed",
      message: "This import has changed since it was opened. Open it again before saving it.",
    });
  }
}

export function toView(
  batch: ImportBatch,
  now: Date,
  validationErrors: Array<ImportValidationError> = [],
  changeErrors: Array<ChangeError> = [],
): ImportBatchView {
  const c = batch.counts;
  return {
    batchId: batch.id,
    status: batch.status,
    mode: modeOf(batch),
    parts: heldParts(batch),
    counts: {
      staged: c.staged,
      accounts: c.accounts ?? null,
      new: c.new,
      overwrite: c.overwrite,
      unchanged: c.unchanged,
      skipped: c.skipped,
      errors: c.errors,
      changes: c.changes ?? NO_CHANGES,
    },
    rows: c.rows,
    stillArriving: isStillArriving(batch, now),
    validationErrors,
    changeErrors,
    skippedManual: batch.revertData?.skippedManual ?? [],
    revert: batch.revertData?.result ?? null,
    backToDraft: [],
    createdAt: batch.createdAt.toISOString(),
    expiresAt: batch.expiresAt.toISOString(),
    committedAt: batch.committedAt?.toISOString() ?? null,
    revertedAt: batch.revertedAt?.toISOString() ?? null,
    discardedAt: batch.payload.discardedAt ?? null,
  };
}

/** The account and month of each balance a saved import wrote; none once it is undone. */
export const savedMonths = (batch: Pick<ImportBatch, "status" | "revertData">) =>
  batch.status === "committed" ? (batch.revertData?.rows ?? []) : [];

/**
 * What an accounts and balances import is about: from the staged rows while it waits, and from what
 * it wrote once saved, with each account's name today (`names`, by id). Rows of an account since
 * deleted are left out, months included. Null when nothing is left to name.
 */
export function holdsOf(
  batch: Pick<ImportBatch, "status" | "payload" | "revertData">,
  names: ReadonlyMap<string, string>,
): ImportHolds | null {
  const staged = batch.status === "staged";
  const known = staged ? new Map(batch.payload.accounts.map((a) => [a.ref, a.name])) : names;
  const rows = (
    staged
      ? batch.payload.balances.map((b) => ({ account: b.accountRef, month: b.month }))
      : savedMonths(batch).map((r) => ({
          account: r.accountId,
          month: `${r.year}-${String(r.month).padStart(2, "0")}`,
        }))
  ).filter((r) => known.has(r.account));
  const months = rows.map((r) => r.month).sort();
  const from = months[0];
  const to = months.at(-1);
  if (from === undefined || to === undefined) {
    return null;
  }
  // Counted by account, as two may share a name.
  const accounts = [...new Set(rows.map((r) => r.account))];
  return {
    accounts: accounts.slice(0, MAX_LISTED_IMPORT_ACCOUNTS).flatMap((a) => known.get(a) ?? []),
    accountCount: accounts.length,
    from,
    to,
  };
}

const twoDecimals = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;

/** Account details, checked against the column ranges so a commit can never fail on them. */
function parseDetails(d: unknown): StagedAccount["details"] | undefined {
  if (d === undefined || d === null) {
    return undefined;
  }
  if (typeof d !== "object" || Array.isArray(d)) {
    throw new BadRequestException("account details must be an object");
  }
  const interestRate = "interestRate" in d ? d.interestRate : undefined;
  const monthlyContribution = "monthlyContribution" in d ? d.monthlyContribution : undefined;
  const termMonths = "termMonths" in d ? d.termMonths : undefined;
  const fixedRateEndDate = "fixedRateEndDate" in d ? d.fixedRateEndDate : undefined;
  const out: NonNullable<StagedAccount["details"]> = {};
  if (interestRate !== undefined) {
    const v = interestRate;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100 || !twoDecimals(v)) {
      throw new BadRequestException("interestRate must be 0 to 100 with at most 2 decimals");
    }
    out.interestRate = v;
  }
  if (monthlyContribution !== undefined) {
    const v = monthlyContribution;
    if (!isValidSnapshotValue(v) || v < 0) {
      throw new BadRequestException("monthlyContribution must be a non-negative amount");
    }
    out.monthlyContribution = v;
  }
  if (termMonths !== undefined) {
    const v = termMonths;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 600) {
      throw new BadRequestException("termMonths must be a whole number from 1 to 600");
    }
    out.termMonths = v;
  }
  if (fixedRateEndDate !== undefined) {
    const v = fixedRateEndDate;
    if (typeof v !== "string" || !isRealDate(v)) {
      throw new BadRequestException("fixedRateEndDate must be a valid YYYY-MM-DD date");
    }
    out.fixedRateEndDate = v;
  }
  const repaymentType = "repaymentType" in d ? d.repaymentType : undefined;
  if (repaymentType !== undefined) {
    const known = MORTGAGE_REPAYMENT_TYPES.find((t) => t === repaymentType);
    if (!known) {
      throw new BadRequestException(
        `repaymentType must be one of ${MORTGAGE_REPAYMENT_TYPES.join(", ")}`,
      );
    }
    out.repaymentType = known;
  }
  const creditLimit = "creditLimit" in d ? d.creditLimit : undefined;
  if (creditLimit !== undefined) {
    if (!isValidSnapshotValue(creditLimit) || creditLimit < 0) {
      throw new BadRequestException("creditLimit must be a non-negative amount");
    }
    out.creditLimit = creditLimit;
  }
  const promoZeroPercentUntil = "promoZeroPercentUntil" in d ? d.promoZeroPercentUntil : undefined;
  if (promoZeroPercentUntil !== undefined) {
    if (typeof promoZeroPercentUntil !== "string" || !isRealDate(promoZeroPercentUntil)) {
      throw new BadRequestException("promoZeroPercentUntil must be a valid YYYY-MM-DD date");
    }
    out.promoZeroPercentUntil = promoZeroPercentUntil;
  }
  const extra = Object.keys(d).filter(
    (k) =>
      ![
        "interestRate",
        "monthlyContribution",
        "termMonths",
        "fixedRateEndDate",
        "repaymentType",
        "creditLimit",
        "promoZeroPercentUntil",
      ].includes(k),
  );
  if (extra.length > 0) {
    throw new BadRequestException("account details has unknown fields");
  }
  return out;
}

export interface ParsedStageInput {
  key: string;
  accounts: Array<StagedAccount>;
  balances: Array<StagedBalance>;
}

/** An overdraft's amount as a current account's balance: minus its size, 0 never -0. */
export function overdrawnValue(value: number): number {
  return value === 0 ? value : -Math.abs(value);
}

/** Re-validates the request shape (the contract may run in shadow mode). */
export function parseStageInput(input: StageImportInput): ParsedStageInput {
  const key = input?.idempotencyKey;
  if (typeof key !== "string" || !IDEMPOTENCY_KEY.test(key)) {
    throw new BadRequestException("idempotencyKey must be 8-128 of A-Z a-z 0-9 _ . : -");
  }
  if (
    input.batchId !== undefined &&
    (typeof input.batchId !== "string" || !UUID.test(input.batchId))
  ) {
    throw new NotFoundException(NOT_FOUND);
  }
  if (!Array.isArray(input.accounts) || !Array.isArray(input.balances)) {
    throw new BadRequestException("accounts and balances must be arrays");
  }
  if (input.accounts.length > MAX_IMPORT_ACCOUNTS) {
    throw new BadRequestException(`At most ${MAX_IMPORT_ACCOUNTS} accounts per import`);
  }
  if (input.accounts.length + input.balances.length > MAX_IMPORT_ROWS) {
    throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows per import`);
  }
  // Refs staged under an alias (an "Overdraft" as Current): their balances are amounts overdrawn.
  const overdrawnRefs = new Set<string>();
  const seenRefs = new Set<string>();
  const accounts = input.accounts.map((a): StagedAccount => {
    if (!a || typeof a.ref !== "string" || !REF.test(a.ref)) {
      throw new BadRequestException("each account needs a valid ref");
    }
    if (seenRefs.has(a.ref)) {
      throw new BadRequestException(`account ref ${a.ref} is listed more than once`);
    }
    seenRefs.add(a.ref);
    const name = typeof a.name === "string" ? a.name.trim() : "";
    if (name.length < 1 || name.length > 120) {
      throw new BadRequestException("account name must be 1-120 characters");
    }
    const alias = IMPORT_TYPE_ALIASES.get(a.type);
    if (!alias && !ACCOUNT_TYPES.has(a.type)) {
      throw new BadRequestException("account type is not recognised");
    }
    if (alias) {
      overdrawnRefs.add(a.ref);
    }
    const details = parseDetails(a.details);
    if (details?.repaymentType !== undefined && a.type !== "Mortgage") {
      throw new BadRequestException("repaymentType applies to Mortgage accounts only");
    }
    if (details?.creditLimit !== undefined && !takesCreditLimit(alias ?? a.type)) {
      throw new BadRequestException("creditLimit applies to Credit Card and Current accounts only");
    }
    if (details?.promoZeroPercentUntil !== undefined && !takesPromoDate(alias ?? a.type)) {
      throw new BadRequestException("promoZeroPercentUntil applies to Credit Card accounts only");
    }
    return {
      ref: a.ref,
      name,
      type: alias ?? a.type,
      ...(alias && { importedAs: a.type }),
      ...(details && { details }),
    };
  });
  const balances = input.balances.map((b): StagedBalance => {
    if (!b || typeof b.accountRef !== "string" || !REF.test(b.accountRef)) {
      throw new BadRequestException("each balance needs a valid accountRef");
    }
    // An overdraft's balance, sent either sign, is a current account below zero: 300 is -300. A
    // value that is not a number (a numeric string too) is left as sent: stage refuses it as
    // bad_value, so it is never staged unsigned.
    const value =
      overdrawnRefs.has(b.accountRef) && typeof b.value === "number"
        ? overdrawnValue(b.value)
        : b.value;
    return { accountRef: b.accountRef, month: String(b.month), value };
  });
  return { key, accounts, balances };
}

export function parseAccountMap(raw: unknown): Map<string, string | null> {
  const map = new Map<string, string | null>();
  if (raw === undefined || raw === null) {
    return map;
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new BadRequestException("accountMap must be an object");
  }
  for (const [ref, value] of new Map<string, unknown>(Object.entries(raw))) {
    if (!REF.test(ref)) {
      throw new BadRequestException("accountMap has an invalid ref");
    }
    if (value === null) {
      map.set(ref, null);
    } else if (typeof value === "string" && UUID.test(value)) {
      map.set(ref, value.toLowerCase());
    } else {
      throw new BadRequestException("accountMap values must be an account id or null");
    }
  }
  return map;
}

/** The kinds an open change set holds, in staged order, with how many changes of each. */
export function changeKindsOf(batch: Pick<ImportBatch, "status" | "payload">) {
  const counts = new Map<ChangeKind, number>();
  for (const change of batch.status === "staged" ? (batch.payload.changes ?? []) : []) {
    counts.set(change.kind, (counts.get(change.kind) ?? 0) + 1);
  }
  return [...counts].map(([kind, count]) => ({ kind, count }));
}

/** What the person chose not to save, and the names they gave new accounts. */
export function parseChoices(
  batch: ImportBatch,
  input: Pick<CommitImportInput, "leaveOutAccounts" | "leaveOutRows" | "accountNames">,
  accountMap: ReadonlyMap<string, string | null>,
) {
  const refs = new Set(batch.payload.accounts.map((a) => a.ref));
  const leftOut = parseKeys(input.leaveOutAccounts, "leaveOutAccounts");
  const names = new Map(Object.entries(input.accountNames ?? {}));
  for (const ref of [...leftOut, ...names.keys()]) {
    if (!refs.has(ref)) {
      throw new BadRequestException("leaveOutAccounts or accountNames has a ref not in the import");
    }
  }
  for (const ref of names.keys()) {
    if (accountMap.get(ref)) {
      throw new BadRequestException("accountNames is for new accounts only");
    }
  }
  const leftOutRows = parseKeys(input.leaveOutRows, "leaveOutRows");
  const staged = new Set(batch.payload.balances.map((b) => rowKey(b.accountRef, b.month)));
  if ([...leftOutRows].some((key) => !staged.has(key))) {
    throw new BadRequestException("leaveOutRows has a row not in the import");
  }
  const accounts = batch.payload.accounts
    .filter((a) => !leftOut.has(a.ref))
    .map((a) => ({ ...a, name: names.get(a.ref) ?? a.name }));
  const isLeftOut = (b: StagedBalance) =>
    leftOut.has(b.accountRef) || leftOutRows.has(rowKey(b.accountRef, b.month));
  return {
    accounts,
    balances: batch.payload.balances.filter((b) => !isLeftOut(b)),
    leftOutBalances: batch.payload.balances.filter(isLeftOut),
  };
}

/** A list of refs or row keys from a commit body, as a set. */
export function parseKeys(raw: unknown, name: string): Set<string> {
  if (raw === undefined || raw === null) {
    return new Set();
  }
  const keys: Array<unknown> = Array.isArray(raw) ? raw : [];
  const rowKeys = keys.filter((k): k is string => typeof k === "string");
  if (!Array.isArray(raw) || rowKeys.length !== keys.length) {
    throw new BadRequestException(`${name} must be an array of keys`);
  }
  return new Set(rowKeys);
}

const StoredChangeErrors = z.array(
  z.object({ ref: z.string(), code: ChangeValidationCode, field: z.string().optional() }),
);

/** The change errors one stage call of a change set stored, for its replay. */
export function readChangeErrors(batch: ImportBatch, key: string): Array<ChangeError> {
  return StoredChangeErrors.parse(batch.validationErrors[key] ?? []);
}

export function parseTickedRefs(raw: unknown, mayBeEmpty = false): Set<string> {
  if (mayBeEmpty && (raw === undefined || (Array.isArray(raw) && raw.length === 0))) {
    return new Set();
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BadRequestException("Tick at least one change to save");
  }
  if (raw.length > MAX_IMPORT_ROWS) {
    throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows per import`);
  }
  const refs = raw.filter((r): r is string => typeof r === "string" && REF.test(r));
  if (refs.length !== raw.length) {
    throw new BadRequestException("rows must be an array of refs");
  }
  return new Set(refs);
}

export function assertInputIsFor(parts: ReadonlyArray<ImportPart>, input: CommitImportInput): void {
  if (!parts.includes("accounts")) {
    if (input.accountMap !== undefined || input.overwriteManual !== undefined) {
      throw new BadRequestException("accountMap and overwriteManual are for imports");
    }
    if (input.leaveOutAccounts ?? input.leaveOutRows ?? input.accountNames) {
      throw new BadRequestException("leaving out or naming accounts is for imports");
    }
  }
  if (!parts.includes("changes")) {
    if (input.rows !== undefined || (input.confirmDeletes !== undefined && !input.matches)) {
      throw new BadRequestException("rows and confirmDeletes are for change sets");
    }
    if (input.confirmBusinessDetails !== undefined) {
      throw new BadRequestException("confirmBusinessDetails is for change sets");
    }
    if (input.confirmInvoiceStatus !== undefined) {
      throw new BadRequestException("confirmInvoiceStatus is for change sets");
    }
  }
}

export const refsByNewId = (accounts: ReadonlyArray<StagedAccount>): Map<string, string> =>
  new Map(accounts.flatMap((a) => (a.newId ? [[a.newId, a.ref] as const] : [])));

export const matchedIds = (
  accounts: ReadonlyArray<StagedAccount>,
  accountByRef: ReadonlyMap<string, RefAccount>,
): Map<string, string> =>
  new Map(
    accounts.flatMap((a) => {
      const id = accountByRef.get(a.ref)?.id;
      return a.newId && id && id !== a.newId && UUID.test(id) ? [[a.newId, id] as const] : [];
    }),
  );

export const monthOf = (accountId: string, month: string) => `${accountId}:${month}`;

const AccountVersionRow = z.object({ id: z.string(), updated_at: z.date() });

export async function accountVersions(
  m: EntityManager,
  userId: string,
  ids: ReadonlyArray<string>,
): Promise<Map<string, string>> {
  const rows = ids.length
    ? parseRows(
        "imports.account-versions",
        AccountVersionRow,
        await m.query(
          `SELECT "id"::text AS "id", "updated_at" FROM "accounts"
           WHERE "id" = ANY($1::uuid[]) AND "user_id" = $2`,
          [ids, userId],
        ),
      )
    : [];
  return new Map(rows.map((row) => [row.id, etagFor(row.updated_at)]));
}

export function atSavedVersion(
  change: StagedChange,
  moved: ReadonlyMap<string, { from: string; to: string }>,
): StagedChange {
  const move = change.kind === "account" ? moved.get(change.targetId ?? "") : undefined;
  return move && move.from === change.baseEtag ? { ...change, baseEtag: move.to } : change;
}

export function accountClashes(
  changes: ReadonlyArray<StagedChange>,
  mappedIds: ReadonlySet<string>,
  written: ReadonlySet<string>,
): Map<string, "deleted_in_set" | "month_recorded"> {
  const clashes = new Map<string, "deleted_in_set" | "month_recorded">();
  for (const change of changes) {
    if (change.kind === "account" && change.action === "delete") {
      if (mappedIds.has(change.targetId ?? "")) {
        clashes.set(change.ref, "deleted_in_set");
      }
    } else if (change.kind === "balance") {
      const { accountId, month } = (change.action === "add" ? change.fields : change.prior) ?? {};
      if (written.has(monthOf(String(accountId).toLowerCase(), String(month)))) {
        clashes.set(change.ref, "month_recorded");
      }
    }
  }
  return clashes;
}
