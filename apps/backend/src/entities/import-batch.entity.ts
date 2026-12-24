import type { ChangeAction, ChangeKind, ImportMode } from "@flump/api-contract";
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

/** Lifecycle of a staged import (E17 re-plan PR C). Only `staged` batches are open. */
const IMPORT_BATCH_STATUSES = ["staged", "committed", "reverted", "expired"] as const;
export type ImportBatchStatus = (typeof IMPORT_BATCH_STATUSES)[number];

/** One staged account. `ref` is the caller's own id for it, never a Flump id. */
export interface StagedAccount {
  ref: string;
  name: string;
  type: string;
  /**
   * The type it arrived as when the import took it as another (IMPORT_TYPE_ALIASES): "Overdraft",
   * staged as Current with its balances below zero. It may be matched only to a current account
   * (IMPORT_ALIAS_MATCH_TYPES). OverdraftToCurrent1796930000000 restaged batches that held
   * "Overdraft" as their type.
   */
  importedAs?: string;
  details?: {
    interestRate?: number;
    monthlyContribution?: number;
    termMonths?: number;
    fixedRateEndDate?: string;
    repaymentType?: "repayment" | "interest-only";
  };
}

/** One staged monthly value, keyed by account ref and "YYYY-MM". Sign as sent. */
export interface StagedBalance {
  accountRef: string;
  month: string;
  value: number;
}

/** A JSON value as JSONB holds it: staged fields, prior values and undo snapshots. */
export type JsonValue = string | number | boolean | null | Array<JsonValue> | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

/**
 * One staged change of a change set. Nothing live is touched until the user ticks it and saves.
 * `targetId` is the record's id (absent for an add; the user's own id for a singleton such as the
 * invoicing settings, set by the server, never by the agent); `baseEtag` and `prior` are what the
 * server read at staging, so review and commit can tell a record that changed since (a conflict).
 */
export interface StagedChange {
  /** The caller's own id for the change (REF). */
  ref: string;
  kind: ChangeKind;
  action: ChangeAction;
  targetId?: string;
  /** The id an add will be saved at, set by the server so a change of the same set can name it. */
  newId?: string;
  /** etagFor(updatedAt) of the target, read by the server at staging (edit, delete). */
  baseEtag?: string;
  /** The parsed output of the kind's strict schema (add, edit); never on a delete. */
  fields?: JsonObject;
  /** The handler's snapshot of the target at staging (edit, delete). */
  prior?: JsonObject;
}

export interface ImportPayload {
  accounts: Array<StagedAccount>;
  balances: Array<StagedBalance>;
  /** Idempotency keys of the chunks appended after the first (the first is `idempotency_key`). */
  chunkKeys: Array<string>;
  /** Set while the sender has said more parts follow: when the set stops waiting for them. */
  moreUntil?: string;
  /** Set when the person discarded the set; its status is then `expired`. */
  discardedAt?: string;
  /** Absent on rows written before change sets: those are all `import`. A batch is one mode. */
  mode?: ImportMode;
  changes?: Array<StagedChange>;
}

/**
 * What the change-set undo needs for one saved change. `writtenEtag` is the record's version
 * straight after the commit wrote it (null for a delete): undo touches a record only while it is
 * still at that version, so a record changed since is kept.
 */
export interface UndoEntry {
  ref: string;
  kind: ChangeKind;
  action: ChangeAction;
  targetId: string;
  writtenEtag: string | null;
  /** edit: the prior values of the edited fields; delete: the full row (and children); add: null. */
  snapshot: JsonValue;
}

/**
 * Stored counts. `rows` (accounts plus balances) and `staged` (balances) survive the payload being
 * cleared at commit. new, overwrite, unchanged and skipped are null until commit: before accounts
 * are mapped nothing can be compared with live data.
 */
export interface ImportCounts {
  rows: number;
  staged: number;
  /** Accounts a commit made. Absent until then, and on a batch saved before it was counted. */
  accounts?: number;
  new: number | null;
  overwrite: number | null;
  unchanged: number | null;
  /** Rows not written because they would overwrite a protected value (not ticked). */
  skipped: number | null;
  errors: number;
  /** Change sets only. saved, skipped and conflicts are null until commit. */
  changes?: {
    add: number;
    edit: number;
    delete: number;
    saved: number | null;
    skipped: number | null;
    conflicts: number | null;
  };
}

/** One refused staged row: ref, month and code only. */
export interface StageValidationError {
  ref: string;
  month?: string;
  code: string;
  /** Change sets: a key path of the kind's schema, never a value. */
  field?: string;
}

/** A row the commit wrote, with what was there before, so revert can put it back. */
export interface RevertRow {
  accountId: string;
  year: number;
  month: number;
  /** The value the commit stored (signed), the ownership check on revert. */
  written: number;
  prior: { value: number; asOfDate: string; source: string; importBatchId: string | null } | null;
}

export interface RevertData {
  rows: Array<RevertRow>;
  /** Accounts the commit created (ref null in the map). */
  createdAccountIds: Array<string>;
  /** Current-month balance moves: the balance before and the one the commit set. */
  balances: Array<{
    accountId: string;
    year: number;
    month: number;
    prior: number;
    written: number;
  }>;
  /** Row keys (`ref:YYYY-MM`) skipped because they would overwrite a non-agent value. */
  skippedManual: Array<string>;
  /** Change sets: one entry per saved change, in the order they were applied. */
  changes?: Array<UndoEntry>;
  /** Set by revert. */
  result?: { restored: number; removed: number; kept: number };
}

/**
 * The one SET fragment that drops a batch's staged names, values and changes (counts, chunk keys
 * and mode stay). Used by lazy expiry (`expireStale`), the retention job's staged-expiry policy
 * and the change-set commit, so all three clear exactly the same keys. `changes` is set only where
 * the key exists (create_missing false), so accounts and balances batches keep their shape.
 */
export const BLANK_STAGED_PAYLOAD_SQL = `"payload" = jsonb_set(jsonb_set(jsonb_set("payload", '{accounts}', '[]'), '{balances}', '[]'), '{changes}', '[]', false) - 'moreUntil'`;

/**
 * A staged spreadsheet import (E17 re-plan sections 6 and 7). Staging touches nothing live; a
 * commit under a web session writes `payload` into `account_details` in one transaction and keeps
 * the prior values in `revert_data` for the batch-level undo.
 */
@Entity("import_batches")
@Index("UQ_import_batches_user_idempotency_key", ["userId", "idempotencyKey"], { unique: true })
@Index("IDX_import_batches_user_status", ["userId", "status"])
@Check("CHK_import_batches_status", `"status" IN ('staged', 'committed', 'reverted', 'expired')`)
export class ImportBatch {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ type: "varchar", default: "staged" })
  status: ImportBatchStatus;

  @Column({ name: "idempotency_key" })
  idempotencyKey: string;

  @Column({ type: "jsonb" })
  payload: ImportPayload;

  @Column({ type: "jsonb" })
  counts: ImportCounts;

  /** Validation errors per stage call, keyed by its idempotency key, so a replay returns them. */
  @Column({ name: "validation_errors", type: "jsonb" })
  validationErrors: Record<string, Array<StageValidationError>>;

  @Column({ name: "revert_data", type: "jsonb", nullable: true })
  revertData: RevertData | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;

  @Column({ name: "committed_at", type: "timestamptz", nullable: true })
  committedAt: Date | null;

  @Column({ name: "reverted_at", type: "timestamptz", nullable: true })
  revertedAt: Date | null;

  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt: Date;
}
