import { MAX_ACCOUNT_CHANGE_MONTHS } from "@flump/api-contract";
import type {
  ChangeAction,
  ChangeConfirmation,
  ChangeKind,
  ChangeValidationCode,
  ImportHolds,
  ImportMatch,
  ImportMatchChoice,
  ImportMode,
  ImportPart,
  StageChangesRequest,
} from "@flump/api-contract";
import type {
  ImportBatch,
  ImportCounts,
  StagedAccount,
  StagedBalance,
} from "../../entities/import-batch.entity";

/** E17 re-plan section 7 caps. */

/** Public limits, input and view shapes of the import primitive (E17). */
export const MAX_IMPORT_ROWS = 5000;
/**
 * Account edits and deletes (kind "account", at most one per account) in one change set. They save
 * and undo one at a time, and each edited account stays locked to the end of the transaction, so
 * they get their own bound under MAX_IMPORT_ROWS, checked at staging and again at commit (a set
 * staged under an older bound can still be open). Set by the costly ones, measured on local
 * Postgres 16 only (CHANGE_SET_BENCH=1, imports-changes-scale.integration.spec.ts), with the rest
 * of the 5,000 as balance adds: on accounts with 120 months of history each, 100 type changes (each
 * re-signs every month) committed in 1.7 to 2.0 s and undid in 1.3 to 1.6 s, 100 deletes in 1.2
 * to 1.7 s and 0.9 to 1.2 s, and 150 type changes took up to 2.9 s. Longer histories take longer:
 * at 600 months 100 type changes took up to 4.6 s, near the 5 s lock_timeout, and at the 6,000 a
 * delete's undo keeps (ACCOUNT_UNDO_LIMITS) 23 to 32 s, so MAX_ACCOUNT_CHANGE_MONTHS bounds those.
 * Production is unmeasured.
 */
export const MAX_ACCOUNT_CHANGES = 100;
/** The refusal of more account changes, in the "At most N" form the MCP adapter maps to LIMIT_EXCEEDED. */
export const ACCOUNT_CHANGES_CAP = `At most ${MAX_ACCOUNT_CHANGES} account edits and deletes per import`;
/**
 * The months of balance history the account changes of one change set may carry, counted once an
 * account (owner, 16 Dec 2026). Only the changes whose work grows with the account's months count:
 * a delete (its undo keeps every month and puts each back) and an edit that changes the type (it
 * reads every month, re-signs them, and its undo puts each back). Other edits read no month.
 * Checked at staging, with MAX_ACCOUNT_CHANGES, before any row is checked (the checks dry-run each
 * type change, re-signing its history), and again at commit, before anything is written.
 * Set at the level MAX_ACCOUNT_CHANGES was measured at, 100 accounts of 120 months, so the cost no
 * longer grows with longer histories. Measured on local Postgres 16 only (CHANGE_SET_BENCH=1,
 * imports-changes-scale.integration.spec.ts, three runs, on a machine where the 100 x 120 case
 * of MAX_ACCOUNT_CHANGES ran 1.1 to 1.3 s), with the rest of the 5,000 as balance adds: at the
 * bound, 100 type changes of 120 months committed in 1.2 to 1.4 s, 20 of 600 in 0.8 to 0.9 s and
 * 2 of 6,000 in 0.7 s; deletes in 1.0 to 1.1 s, 0.6 s and 0.5 s. The undos were quicker. So the
 * worst case left is the most accounts, which MAX_ACCOUNT_CHANGES bounds. A staging call over the
 * bound, 100 type changes of 600 months, took 1.3 to 1.8 s before it was refused when the bound was
 * checked after the rows, and 14 to 15 ms in 7 queries now (three runs each). The figure lives in
 * the api contract, so the account handler (finance) reads the same one.
 */
export { MAX_ACCOUNT_CHANGE_MONTHS };
/** The refusal of account changes over MAX_ACCOUNT_CHANGE_MONTHS; the MCP adapter maps it to LIMIT_EXCEEDED. */
export const ACCOUNT_CHANGE_MONTHS_CAP =
  `These account type changes and deletes cover more than ${MAX_ACCOUNT_CHANGE_MONTHS.toLocaleString("en-GB")} ` +
  "months of balance history. Split them into smaller change sets";
/** The refusal of a part sent after the person discarded the set. */
export const IMPORT_DISCARDED = "The user discarded this import";
export const MAX_IMPORT_ACCOUNTS = 200;
export const MAX_OPEN_BATCHES = 3;
export const IMPORT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
export const STILL_ARRIVING_MS = 10 * 60 * 1000;
export const ARRIVAL_LIMIT_MS = 60 * 60 * 1000;
export const MAX_ERRORS_LISTED = 100;
/** A committed change set can be undone for 30 days from its commit (owner ruling, 10 Dec 2026). */
export const CHANGE_UNDO_MS = 30 * 24 * 60 * 60 * 1000;

export const ACCOUNT_TYPES = new Set([
  "Current",
  "Saving",
  "Mortgage",
  "Loan",
  "Credit Card",
  "Owed",
  "Investment",
  "Pension",
  "Property",
  "Student Loan",
]);

/**
 * Incoming types the import takes as another (owner, 10 December 2026): an overdraft is a current
 * account below zero, so an "Overdraft" row is staged as Current and its balances as minus the
 * amount overdrawn. Saved Overdraft accounts were made current accounts by
 * OverdraftToCurrent1796930000000, so no account has the Overdraft type.
 */
export const IMPORT_TYPE_ALIASES = new Map<string, string>([["Overdraft", "Current"]]);
/**
 * The existing account types a ref staged under an alias may be matched to: an overdraft's balances
 * are staged below zero, so only a current account can take them.
 */
export const IMPORT_ALIAS_MATCH_TYPES = new Map<string, ReadonlySet<string>>([
  ["Overdraft", new Set(["Current"])],
]);
export const REF = /^(?!__proto__$)[A-Za-z0-9_.-]{1,64}$/;
export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_.:-]{8,128}$/;

type ImportValidationCode =
  | "future_month"
  | "too_early"
  | "bad_month"
  | "bad_value"
  | "unknown_account_ref";

export interface ImportValidationError {
  ref: string;
  month?: string;
  code: ImportValidationCode;
}

export interface StageImportInput {
  batchId?: string;
  idempotencyKey: string;
  more?: boolean;
  accounts: Array<StagedAccount>;
  balances: Array<StagedBalance>;
}

/**
 * ImportsService.stageChanges input, from the MCP adapter (no REST route): `targetId` is the
 * record's UUID, already resolved from the agent's short id; `version` is the ETag it read.
 */
export type StageChangesInput = StageChangesRequest;

/** One refused staged change: ref, code and a schema key path only, never a value. */
export interface ChangeError {
  ref: string;
  code: ChangeValidationCode;
  field?: string;
}

export interface CommitImportInput {
  version?: number;
  parts?: Array<ImportPart>;
  matches?: Array<{ id: string; choice: ImportMatchChoice; version: string }>;
  accountMap?: Record<string, string | null>;
  overwriteManual?: Array<string>;
  leaveOutAccounts?: Array<string>;
  leaveOutRows?: Array<string>;
  accountNames?: Record<string, string>;
  /** Change sets: the ticked refs. */
  rows?: Array<string>;
  /**
   * Change sets: true only from the delete warning dialog. Typed wider than the contract's literal
   * so the service's own check holds whatever the contract mode lets through.
   */
  confirmDeletes?: boolean;
  /**
   * Change sets: true only from the business details warning dialog, typed wider than the
   * contract's literal for the same reason as confirmDeletes.
   */
  confirmBusinessDetails?: boolean;
  /** Change sets: true only from the invoice warning dialog, typed wider for the same reason. */
  confirmInvoiceStatus?: boolean;
  confirmInvoiceIncome?: boolean;
}

interface ChangeCountsView {
  add: number;
  edit: number;
  delete: number;
  saved: number | null;
  skipped: number | null;
  conflicts: number | null;
}

/** The one response shape of every import route: refs, row keys and counts, never names. */
export interface ImportBatchView {
  batchId: string;
  status: ImportBatch["status"];
  mode: ImportMode;
  parts: Array<ImportPart>;
  counts: Omit<ImportCounts, "rows" | "accounts" | "changes"> & {
    accounts: number | null;
    changes: ChangeCountsView;
  };
  rows: number;
  stillArriving: boolean;
  validationErrors: Array<ImportValidationError>;
  changeErrors: Array<ChangeError>;
  skippedManual: Array<string>;
  revert: { restored: number; removed: number; kept: number } | null;
  /** Invoices an undo would put back to draft: read by `get` and `commit` only. */
  backToDraft: Array<string>;
  createdAt: string;
  expiresAt: string;
  committedAt: string | null;
  revertedAt: string | null;
  /** Set when the person discarded the import. */
  discardedAt: string | null;
}

/** GET /imports, the session-only list: the batch and what it is about (never sent to MCP). */
export interface ListedImportView extends ImportBatchView {
  holds: ImportHolds | null;
  changeKinds: Array<{ kind: ChangeKind; count: number }>;
}

export interface PreviewImportInput {
  accountMap?: Record<string, string | null>;
  matches?: Record<string, ImportMatchChoice>;
}

/** POST /imports/:id/preview (session auth only): the review page's dry run of a commit. */
/** One staged change on the review page. */
export interface ChangePreview {
  ref: string;
  kind: ChangeKind;
  action: ChangeAction;
  status: "ready" | "conflict" | "blocked";
  code?: ChangeValidationCode;
  possibleDuplicate: boolean;
  /** Ready rows of the set whose staged values this row's review uses: saved only with them. */
  requires: Array<string>;
  accountRefs: Array<string>;
  /** Saving this row needs a warning the user confirms (see ChangeHandler.confirmFields). */
  confirm?: ChangeConfirmation;
  title: string;
  fields: Array<{
    name: string;
    before: string | number | boolean | null;
    after: string | number | boolean | null;
    format: "text" | "money" | "date" | "number" | "entries";
  }>;
}

export interface ImportPreviewView {
  batchId: string;
  status: "staged";
  expiresAt: string;
  version: number;
  stillArriving: boolean;
  mode: ImportMode;
  parts: Array<ImportPart>;
  matches: Array<ImportMatch>;
  netWorth: { now: number; after: number } | null;
  changes: Array<ChangePreview>;
  accounts: Array<{
    ref: string;
    name: string;
    type: string;
    mappedAccountId: string | null;
    suggestedAccountId: string | null;
    details: NonNullable<StagedAccount["details"]>;
  }>;
  rows: Array<{
    key: string;
    ref: string;
    month: string;
    /** Signed as stored (liabilities negative), as is `prior`. */
    value: number;
    prior: number | null;
    priorSource: string | null;
    status: "new" | "overwrite" | "unchanged";
    needsTick: boolean;
  }>;
  totals: { new: number; overwrite: number; unchanged: number; needsTick: number; errors: number };
}
