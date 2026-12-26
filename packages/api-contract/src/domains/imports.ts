import { z } from "zod";
import {
  IsoDate,
  IsoDateTime,
  Money,
  MoneyNonNegative,
  EncryptedStoreName,
  Percent,
  Uuid,
} from "../primitives.js";
import {
  ACCOUNT_TYPES,
  AccountDetailSource,
  AccountOwnership,
  AccountSubtype,
  MortgageRepaymentType,
  RatePeriods,
  SharePercent,
  StoredAccountType,
  StudentLoanPlan,
  TermMonths,
} from "./accounts.js";
import { SnapshotMonth } from "./snapshots.js";

/**
 * Rows (accounts plus balances) one import batch may hold across all its chunks, and changes one
 * change set may hold, of any kind. Balance changes and work log adds commit and undo in batches,
 * a few statements a run whatever its size (balance-batch-writes.ts, work-log-writes.ts), and a
 * commit or undo locks every account it writes together, in id order, just before its first
 * account change or balance write (LocksForWrites): in a set without account edits or deletes
 * that is the first balance write, after every other kind's writes it can go after
 * (orderForCommit, orderForUndo); in a set with them the accounts are held from the first account
 * change to the end of the commit. Measured on local Postgres 16
 * only, not production (imports-changes-scale.integration.spec.ts, CHANGE_SET_BENCH=1, two or
 * three runs): 5,000 balance changes with 41 account and goal changes committed in 0.8 to 1.0 s
 * and undid in 0.3 to 0.4 s, in about 300 and 280 queries, the same at 100 balances; one balance
 * add with 4,999 work log adds, the balance staged first or last, committed in 0.4 to 0.5 s with
 * its account locked for 26 to 64 ms, and undid in under 0.1 s with it locked for under 5 ms.
 * The worst case left is account changes, which still save one at a time: one balance add with
 * 4,999 account edits took 22 to 28 s to commit and 16 s to undo. Its balance's account was
 * locked for under 0.1 s of the commit but for the whole undo, since account changes undo after
 * balances, and each edited account stays locked from its own write to the end either way. That
 * is past the 5 s the user's other writes and the bank sync wait for an account's lock
 * (lock_timeout), so they fail on those accounts while such a set commits or undoes. So account
 * edits and deletes have a lower bound of their own, 100 a change set (MAX_ACCOUNT_CHANGES in
 * apps/backend/src/modules/imports/imports.types.ts), refused at staging and again at commit.
 * The costly ones set it: a type change re-signs every month of the account's history, and a
 * delete keeps all of it for the undo. With ten years of months on each account (120) and the
 * rest of the 5,000 as balance adds, 100 type changes committed in 1.7 to 2.0 s and undid in 1.3
 * to 1.6 s, and 100 deletes in 1.2 to 1.7 s and 0.9 to 1.2 s; 150 type changes took 2.0 to 2.9 s
 * to commit. Filled instead with one balance add and 4,899 Self Assessment record adds, which
 * still save one at a time, 100 type changes committed in 2.7 to 3.1 s with the accounts locked
 * for 2.5 to 3.0 s, and undid in 6.6 to 6.9 s with them locked for 1.0 to 1.2 s (four runs; the
 * records undo first). 100 cheap edits (an interest rate) committed in 0.8 to 1.1 s. Heavier histories pass
 * that: with 50 years of months (600), 100 type changes took 3.3 to 4.6 s to commit and 3.4 to
 * 4.4 s to undo; at the most a delete's undo keeps (6,000 months an account, ACCOUNT_UNDO_LIMITS),
 * 100 type changes took 23 to 26 s to commit and 29 to 32 s to undo, and 100 deletes 7 to 8 s
 * and 22 to 30 s, every account locked throughout. So the type changes and deletes of one
 * change set have a second bound (owner, 16 Dec 2026): together they may cover at most 12,000
 * months of history, each account counted once (MAX_ACCOUNT_CHANGE_MONTHS below),
 * refused at staging and again at commit. Other account edits no longer read any month, so they
 * do not count. At the bound, on a faster machine than the figures above (three runs), 100 type
 * changes of 120 months committed in 1.2 to 1.4 s, 20 of 600 months in 0.8 to 0.9 s and 2 of
 * 6,000 in 0.7 s, and the deletes in 1.0 to 1.1 s, 0.6 s and 0.5 s. Production has not been
 * measured.
 */
export const MAX_IMPORT_ROWS = 5000;
/**
 * The months of balance history the account type changes and deletes of one change set may cover
 * together, each account counted once (see above; checked in apps/backend imports.service.ts).
 */
export const MAX_ACCOUNT_CHANGE_MONTHS = 12_000;
/** Accounts one import batch may hold across all its chunks. */
export const MAX_IMPORT_ACCOUNTS = 200;

/**
 * The caller's own id for an account in the sheet, never a Flump id. Letters, digits, `_`, `.`
 * and `-` only, so a row key `ref:YYYY-MM` is unambiguous and never carries free text.
 */
export const ImportRef = z
  .string()
  .regex(/^[A-Za-z0-9_.-]{1,64}$/, "must be 1-64 of A-Z a-z 0-9 _ . -")
  // The one ref a plain object cannot hold as a key, as `accountMap` must.
  .refine((ref) => ref !== "__proto__", "is not allowed");

/** `ref:YYYY-MM`, one staged monthly value. */
export const ImportRowKey = z
  .string()
  .regex(/^[A-Za-z0-9_.-]{1,64}:\d{4}-(0[1-9]|1[0-2])$/, "must be ref:YYYY-MM");

/**
 * The type an import row may send: the ten account types, and "Overdraft", which the import still
 * takes (an older client or AI tool) and stages as a current account below zero.
 */
const ImportAccountType = z.enum([...ACCOUNT_TYPES, "Overdraft"]);

/** What a new account is saved with besides its name, type and balances. */
export const ImportAccountDetails = z.strictObject({
  accountSubtype: AccountSubtype.optional(),
  childMoney: z.boolean().optional(),
  heldBefore: z.boolean().optional(),
  ownership: AccountOwnership.optional(),
  sharePercent: SharePercent.optional(),
  studentLoanPlan: StudentLoanPlan.optional(),
  interestRate: Percent.optional(),
  monthlyContribution: MoneyNonNegative.optional(),
  termMonths: TermMonths.optional(),
  fixedRateEndDate: IsoDate.optional(),
  /** Mortgages only. */
  repaymentType: MortgageRepaymentType.optional(),
  ratePeriods: RatePeriods.optional(),
  propertyRef: ImportRef.optional(),
  creditLimit: MoneyNonNegative.optional(),
  promoZeroPercentUntil: IsoDate.optional(),
});

export type ImportAccountDetails = z.infer<typeof ImportAccountDetails>;

export const ImportAccount = z.strictObject({
  ref: ImportRef,
  name: EncryptedStoreName,
  type: ImportAccountType,
  details: ImportAccountDetails.optional(),
});

export const ImportBalance = z.strictObject({
  accountRef: ImportRef,
  month: SnapshotMonth,
  /** Signed as in the sheet; liabilities are stored negative by account type, as snapshots are. */
  value: Money,
});

/**
 * POST /imports. Stages rows without touching live data. Same `idempotencyKey` replays the same
 * batch (409 if sent with a different `batchId`); `batchId` appends a chunk to an open (staged)
 * batch of the caller's.
 */
export const StageImportRequest = z.strictObject({
  batchId: Uuid.optional(),
  idempotencyKey: z
    .string()
    .regex(/^[A-Za-z0-9_.:-]{8,128}$/, "must be 8-128 of A-Z a-z 0-9 _ . : -"),
  /** True when more parts follow this one; leaving it out says this is the last. */
  more: z.boolean().optional(),
  accounts: z.array(ImportAccount).max(MAX_IMPORT_ACCOUNTS),
  balances: z.array(ImportBalance).max(MAX_IMPORT_ROWS),
});

/** Goes up with every part added to a set, so a save covers only the rows the person was shown. */
const ImportVersion = z.number().int().min(1);

const IMPORT_PARTS = ["accounts", "changes"] as const;
const ImportPart = z.enum(IMPORT_PARTS);
/** What an import holds: accounts with their balances, and changes to other records. */
export type ImportPart = z.infer<typeof ImportPart>;

const ImportMatchId = z.string().regex(/^[a-z][a-z_]{0,39}$/, "must be a match id");
const ImportMatchChoice = z.enum(["file", "saved", "both"]);
/** Which figures to keep where set-up and the file both have them. */
export type ImportMatchChoice = z.infer<typeof ImportMatchChoice>;
const MAX_IMPORT_MATCHES = 20;

export const ImportIdParams = z.strictObject({ id: Uuid });

/**
 * POST /imports/:id/commit. `accountMap[ref]` is an existing account id of the caller's, or null
 * (or absent) to create a new account. Rows that would overwrite a value the commit did not write
 * from an import (`source` other than `agent`) are skipped unless their key is in
 * `overwriteManual`.
 */
export const CommitImportRequest = z.strictObject({
  /**
   * The `version` of the preview the person was shown. A set that has changed since, or a commit
   * without it, is refused with 409 `import_changed` before anything is written.
   */
  version: ImportVersion.optional(),
  accountMap: z.record(ImportRef, Uuid.nullable()).optional(),
  overwriteManual: z.array(ImportRowKey).max(MAX_IMPORT_ROWS).optional(),
  /** Staged accounts the person unticked: none of their balances is saved and no account is made. */
  leaveOutAccounts: z.array(ImportRef).max(MAX_IMPORT_ACCOUNTS).optional(),
  /** Staged balances the person unticked. */
  leaveOutRows: z.array(ImportRowKey).max(MAX_IMPORT_ROWS).optional(),
  /** The name to give a new account in place of the staged one. Refused for a matched account. */
  accountNames: z.record(ImportRef, EncryptedStoreName).optional(),
  parts: z.array(ImportPart).max(IMPORT_PARTS.length).optional(),
  matches: z
    .array(
      z.strictObject({
        id: ImportMatchId,
        choice: ImportMatchChoice,
        version: z.string().max(64),
      }),
    )
    .max(MAX_IMPORT_MATCHES)
    .optional(),
  rows: z.array(ImportRef).max(MAX_IMPORT_ROWS).optional(),
  /**
   * Change sets only: sent by the delete warning dialog alone. A commit that ticks any delete
   * without it is refused with 400 `delete_confirmation_required` before anything is written.
   */
  confirmDeletes: z.literal(true).optional(),
  /**
   * Change sets only: sent by the business details warning dialog alone. A commit that ticks a
   * change to the business name, email, address or VAT number in the invoicing settings without
   * it is refused with 400 `business_details_confirmation_required` before anything is written.
   */
  confirmBusinessDetails: z.literal(true).optional(),
  /**
   * Change sets only: sent by the invoice warning dialog alone. A commit that ticks an invoice to
   * be issued or marked as paid without it is refused with 400
   * `invoice_status_confirmation_required` before anything is written.
   */
  confirmInvoiceStatus: z.literal(true).optional(),
  confirmInvoiceIncome: z.literal(true).optional(),
});

/**
 * Why a staged change needs the user to confirm a warning before it is saved, on top of ticking
 * it: `business_details` is an edit of the invoicing settings' business name, email, address or
 * VAT number, which every invoice prints; `invoice_status` issues an invoice or marks it as paid;
 * `invoice_income` adds an invoice's income to Self Assessment, on its own or with either.
 * Such a row starts unticked on the review page.
 */
export const CHANGE_CONFIRMATIONS = [
  "business_details",
  "invoice_status",
  "invoice_income",
] as const;
export const ChangeConfirmation = z.enum(CHANGE_CONFIRMATIONS);
export type ChangeConfirmation = z.infer<typeof ChangeConfirmation>;

/** What a change set can change. Each kind gets its handler in its own release. */
export const CHANGE_KINDS = [
  "work_log",
  "tax_record",
  "budget_entry",
  "invoice",
  "invoicing_settings",
  "account",
  "balance",
  "savings_goal",
  "retirement_plan",
  "profile_finance",
  "pay_hours_entry",
  "debt_payoff_goal",
  "business_cost",
  "business_payment",
  "check_in",
] as const;
export const ChangeKind = z.enum(CHANGE_KINDS);
export type ChangeKind = z.infer<typeof ChangeKind>;

/** The kinds a proposed change writes: an invoice added to Self Assessment writes a tax record too. */
export const kindsWritten = <K extends string>(change: {
  kind: K;
  fields?: { addToSelfAssessment?: unknown };
}): ReadonlyArray<K | "tax_record"> =>
  change.kind === "invoice" && change.fields?.addToSelfAssessment !== undefined
    ? [change.kind, "tax_record"]
    : [change.kind];

export const CHANGE_ACTIONS = ["add", "edit", "delete"] as const;
export const ChangeAction = z.enum(CHANGE_ACTIONS);
export type ChangeAction = z.infer<typeof ChangeAction>;

/**
 * Why a staged change was refused at staging, or cannot be saved at review. `field` on an error
 * is a key path of the kind's schema, never a value.
 */
export const CHANGE_VALIDATION_CODES = [
  "invalid_fields",
  "unknown_field",
  "missing_target",
  "target_not_found",
  "stale_target",
  "duplicate_ref",
  "duplicate_target",
  "locked",
  "no_change",
  "kind_not_available",
  "fields_on_delete",
  /** A Self Assessment record with a receipt attached: an agent may not delete it (owner, 10 Dec). */
  "has_receipt",
  /**
   * A field names a record staged as an add in the same change set that cannot be named: its add
   * was refused, or the field takes saved records only (a balance's account).
   */
  "references_staged_add",
  /**
   * A work log entry the invoice names is on another invoice now, or another invoice in the same
   * change set names it too: an entry is on one invoice at most.
   */
  "entry_linked",
  /** An invoice's own number that another invoice, or another draft in the set, already has. */
  "number_taken",
  /**
   * An account connected to a bank, or a month-end balance of one: an agent may not delete it
   * (owner, 10 Dec). Its balances come from the bank.
   */
  "bank_connected",
  /** A property with a mortgage linked to it: the mortgage is deleted first, as the home form asks. */
  "has_mortgage",
  /** A property or mortgage keeps its type: the home form has no type to change. */
  "home_pair_type",
  /** A balance add for a month that already has a value: an edit changes it. */
  "month_recorded",
  /** A change to an account another change in the same change set deletes, or the reverse. */
  "deleted_in_set",
  /**
   * A balance add or edit for a past month of a bank-connected account, from the first month the
   * bank recorded on. The months before it and the current month are open.
   */
  "bank_month_locked",
  /**
   * A savings goal add on an account another change in the same change set makes a type that
   * takes no savings goals.
   */
  "retyped_in_set",
  /**
   * An account delete whose undo could not put everything back: the account has more history,
   * goals or links than an undo keeps. The delete is refused rather than made permanent.
   */
  "too_large_to_undo",
  /**
   * A retirement plan edit leaves out an account the plan details form does not list (a current
   * account, property, a debt, a mortgage or a student loan): such an account never counts
   * towards retirement, so there is nothing to leave out.
   */
  "account_not_countable",
  /**
   * An edit of the invoicing settings that changes the business details together with another
   * setting: the business details go in an edit of their own, which starts unticked at review,
   * so the other settings are not held back with them.
   */
  "separate_change",
  "balances_missing",
] as const;
export const ChangeValidationCode = z.enum(CHANGE_VALIDATION_CODES);
export type ChangeValidationCode = z.infer<typeof ChangeValidationCode>;

/** A key path of a kind's schema (`hoursWorked`, `lines.0.amount`), never a submitted value. */
const SchemaKeyPath = z.string().regex(/^[A-Za-z0-9_.]{1,128}$/);

/**
 * The staging input of a change set, as the MCP adapter hands it to the imports service (there is
 * no REST route). `kind` is any snake_case name, so a kind this server has no handler for is a
 * row error (`kind_not_available`), not a failed call. `targetId` is the record's id, resolved by
 * the adapter from the agent's short id; `version` is the ETag the agent read with it.
 */
export const StageChangesRequest = z.strictObject({
  batchId: Uuid.optional(),
  idempotencyKey: z
    .string()
    .regex(/^[A-Za-z0-9_.:-]{8,128}$/, "must be 8-128 of A-Z a-z 0-9 _ . : -"),
  /** As StageImportRequest's `more`. */
  more: z.boolean().optional(),
  changes: z
    .array(
      z.strictObject({
        ref: ImportRef,
        kind: z.string().regex(/^[a-z][a-z_]{0,39}$/, "must be a change kind"),
        action: ChangeAction,
        targetId: z.string().max(64).optional(),
        version: z.string().max(64).optional(),
        fields: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .max(MAX_IMPORT_ROWS),
});
export type StageChangesRequest = z.infer<typeof StageChangesRequest>;

/**
 * POST /imports/:id/preview. A dry run of a commit with this account map, for the review page.
 * Writes nothing. Takes the same `accountMap` as commit; ticks are applied by the page.
 */
export const PreviewImportRequest = z.strictObject({
  accountMap: z.record(ImportRef, Uuid.nullable()).optional(),
  /** The choices to work the preview out with. Send only for matches an earlier preview listed. */
  matches: z.record(ImportMatchId, ImportMatchChoice).optional(),
});

/** POST /imports/:id/revert takes no options. */
export const RevertImportRequest = z.strictObject({});

/** POST /imports/:id/discard takes no options. */
export const DiscardImportRequest = z.strictObject({});

export const IMPORT_BATCH_STATUSES = ["staged", "committed", "reverted", "expired"] as const;
export const ImportBatchStatus = z.enum(IMPORT_BATCH_STATUSES);

export const IMPORT_VALIDATION_CODES = [
  "future_month",
  "too_early",
  "bad_month",
  "bad_value",
  "unknown_account_ref",
] as const;

const Count = z.number().int().min(0);

/** `changes` holds changes alone; `import` holds accounts, and changes too when `parts` says so. */
export const IMPORT_MODES = ["import", "changes"] as const;
export const ImportMode = z.enum(IMPORT_MODES);
export type ImportMode = z.infer<typeof ImportMode>;

/** The change counts of a change set; all zero and null on an accounts and balances import. */
const ChangeCounts = z.strictObject({
  add: Count,
  edit: Count,
  delete: Count,
  /** null until commit, then the changes written, left unticked, and refused. */
  saved: Count.nullable(),
  skipped: Count.nullable(),
  conflicts: Count.nullable(),
});
const NO_CHANGE_COUNTS = {
  add: 0,
  edit: 0,
  delete: 0,
  saved: null,
  skipped: null,
  conflicts: null,
};

// --- Responses (E21) ---
// Refs, row keys and counts only: never account names or values, but for the list's `holds` and the
// review's preview, which only the signed-in person reads.

/** Every import route returns the batch in this shape. */
export const ImportBatchResponse = z.strictObject({
  batchId: Uuid,
  status: ImportBatchStatus,
  /** Defaults to `import`: an older backend has only accounts and balances imports. */
  mode: ImportMode.default("import"),
  /** What it holds. Empty from an older backend, whose `mode` says it: one or the other. */
  parts: z.array(ImportPart).default([]),
  /**
   * `staged`: monthly values held by the batch. new, overwrite, unchanged and skipped are null
   * until commit (nothing can be compared with live data before accounts are mapped), then say
   * what the commit wrote, left alone because equal, or skipped as protected.
   */
  counts: z.strictObject({
    staged: Count,
    /** Accounts the commit made: null until then, and from an older backend. */
    accounts: Count.nullable().default(null),
    new: Count.nullable(),
    overwrite: Count.nullable(),
    unchanged: Count.nullable(),
    skipped: Count.nullable(),
    errors: Count,
    /** Defaults to zeros: an older backend has no change sets. */
    changes: ChangeCounts.default(NO_CHANGE_COUNTS),
  }),
  /** Rows in the batch (accounts plus balances, or changes, across chunks). */
  rows: Count,
  /**
   * An open set whose sender said more parts follow, until its last part or 10 minutes after the
   * latest one. It cannot be saved meanwhile (409 `import_still_arriving`). An older backend has no
   * such signal.
   */
  stillArriving: z.boolean().default(false),
  /**
   * Rows refused by this stage call, also on a replay of the same idempotency key (empty on the
   * other routes). At most 100 listed.
   */
  validationErrors: z.array(
    z.strictObject({
      ref: ImportRef,
      month: SnapshotMonth.optional(),
      code: z.enum(IMPORT_VALIDATION_CODES),
    }),
  ),
  /**
   * Changes refused by this stage call of a change set, also on a replay (empty on the other
   * routes and on imports). Ref, code and a schema key path only. At most 100 listed.
   */
  changeErrors: z
    .array(
      z.strictObject({
        ref: ImportRef,
        code: ChangeValidationCode,
        field: SchemaKeyPath.optional(),
      }),
    )
    .default([]),
  /**
   * Row keys the commit skipped as protected: an existing non-import value, or the current month
   * of a bank-connected account, not ticked in `overwriteManual`.
   */
  skippedManual: z.array(ImportRowKey),
  /** Set once reverted: rows restored, rows removed, rows left alone (changed since commit). */
  revert: z.strictObject({ restored: Count, removed: Count, kept: Count }).nullable(),
  /**
   * The numbers of the invoices an undo of this saved change set would put back to draft. Only
   * GET /imports/:id and the commit send them; empty elsewhere, and never sent to an AI app.
   */
  backToDraft: z.array(z.string()).default([]),
  createdAt: IsoDateTime,
  expiresAt: IsoDateTime,
  committedAt: IsoDateTime.nullable(),
  revertedAt: IsoDateTime.nullable(),
  /**
   * When the person discarded an open import. Its status is then `expired`, which an older app
   * already reads as cleared without saving. An older backend has no discard.
   */
  discardedAt: IsoDateTime.nullable().default(null),
});
export type ImportBatchResponse = z.infer<typeof ImportBatchResponse>;

/** Account names a batch in the list carries; `accountCount` says how many there are in all. */
export const MAX_LISTED_IMPORT_ACCOUNTS = 3;

/**
 * What an accounts and balances import is about, so two in the list can be told apart. Null once
 * its names are cleared (expired or undone), when a commit wrote nothing, and on a change set.
 */
export const ImportHolds = z.strictObject({
  accounts: z.array(z.string()).max(MAX_LISTED_IMPORT_ACCOUNTS),
  accountCount: Count,
  /** The first and last month with a balance; the same month twice when there is one. */
  from: SnapshotMonth,
  to: SnapshotMonth,
});
export type ImportHolds = z.infer<typeof ImportHolds>;

/** How many changes of each kind an open change set holds, in staged order. */
const ImportChangeKinds = z.array(z.strictObject({ kind: ChangeKind, count: Count }));

/**
 * GET /imports: the caller's batches, newest first, at most 50. Session auth only: the MCP server
 * reads a batch without `holds`.
 */
export const ImportBatchListResponse = z.array(
  // Defaults: an older backend sends neither.
  ImportBatchResponse.extend({
    holds: ImportHolds.nullable().default(null),
    /** Empty once the set is no longer open, and on an accounts and balances import. */
    changeKinds: ImportChangeKinds.default([]),
  }),
);
export type ImportBatchListResponse = z.infer<typeof ImportBatchListResponse>;

const ImportMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** A value shown on the review page: plain text, a number, a flag or nothing. */
const ReviewValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/**
 * One staged change as the review page shows it. `ready` can be ticked; `conflict` means the
 * record changed or went since staging; `blocked` means a domain rule refuses it (for example a
 * work log entry on a live invoice). Titles and values are the user's own data, shown as text.
 */
const ChangePreviewRow = z.strictObject({
  ref: ImportRef,
  kind: ChangeKind,
  action: ChangeAction,
  status: z.enum(["ready", "conflict", "blocked"]),
  /** Any other text is read too, so a code a newer backend adds never fails the whole review. */
  code: z.union([ChangeValidationCode, z.string().max(64)]).optional(),
  /** An add that matches a record the user already has (same date, hours, rate and text). */
  possibleDuplicate: z.boolean(),
  /**
   * The refs of other ready rows of the set whose staged values this row's figures use (a draft
   * invoice's totals from a work log add or edit it names). The commit refuses this row
   * ticked without them (`requires_change` in `import_conflict`). An older backend sends none.
   */
  requires: z.array(ImportRef).default([]),
  accountRefs: z.array(ImportRef).default([]),
  /**
   * Present when saving this row needs a warning the user confirms (see CHANGE_CONFIRMATIONS):
   * the row starts unticked, and the commit needs the matching confirm flag. Any other text is
   * read too, so a confirmation a newer backend adds never fails the whole review: a client
   * keeps such a row unticked, and the backend refuses it ticked without its flag.
   */
  confirm: z.union([ChangeConfirmation, z.string().max(64)]).optional(),
  title: z.string(),
  fields: z.array(
    z.strictObject({
      name: z.string(),
      before: ReviewValue,
      after: ReviewValue,
      /**
       * `entries`: a draft invoice's work log entries, one per line, each a YYYY-MM-DD date, a
       * space and the start of the entry's description.
       */
      format: z.enum(["text", "money", "date", "number", "entries"]),
    }),
  ),
});

const ImportMatch = z.strictObject({
  id: ImportMatchId,
  area: z.enum(["accounts", "budget"]),
  name: z.string(),
  value: z.number(),
  rows: z.array(
    z.strictObject({ part: ImportPart, ref: ImportRef, name: z.string(), value: z.number() }),
  ),
  choices: z.array(ImportMatchChoice),
  suggested: ImportMatchChoice,
  /** The choice this preview was worked out with: `both` when none was sent. */
  choice: ImportMatchChoice,
  /** The kind of record that choosing the file deletes, for the delete warning. */
  deletes: z.enum(["account", "balance", "budget_entry"]).nullable().default(null),
  version: z.string(),
});
/** A figure set-up saved and the rows of the file that cover it. */
export type ImportMatch = z.infer<typeof ImportMatch>;

/**
 * POST /imports/:id/preview. Session auth only (never an MCP token), so unlike the other import
 * responses it carries the user's own staged account names and values for the review page.
 */
export const ImportPreviewResponse = z.strictObject({
  batchId: Uuid,
  status: z.literal("staged"),
  expiresAt: IsoDateTime,
  /** Sent back with the commit. Null from an older backend, whose commit takes none. */
  version: ImportVersion.nullable().default(null),
  /** As ImportBatchResponse's. */
  stillArriving: z.boolean().default(false),
  /** Defaults to `import`: an older backend has only accounts and balances imports. */
  mode: ImportMode.default("import"),
  /** As ImportBatchResponse's. */
  parts: z.array(ImportPart).default([]),
  /** What set-up saved that the file covers too. An older backend finds none. */
  matches: z.array(ImportMatch).default([]),
  netWorth: z.strictObject({ now: z.number(), after: z.number() }).nullable().default(null),
  /** The staged changes, in staged order (empty with none, and from older backends). */
  changes: z.array(ChangePreviewRow).default([]),
  accounts: z.array(
    z.strictObject({
      ref: ImportRef,
      name: z.string(),
      type: StoredAccountType,
      /** The existing account this ref is mapped to in the request, or null for a new account. */
      mappedAccountId: Uuid.nullable(),
      /** An existing account with the same name and type, when exactly one matches. */
      suggestedAccountId: Uuid.nullable(),
      /** Saved with the account when it is new; not used when the row is matched. */
      details: ImportAccountDetails.default({}),
    }),
  ),
  /** One per valid staged value, by month then ref. Values are signed as stored. */
  rows: z.array(
    z.strictObject({
      key: ImportRowKey,
      ref: ImportRef,
      month: ImportMonth,
      value: z.number(),
      prior: z.number().nullable(),
      priorSource: AccountDetailSource.nullable(),
      status: z.enum(["new", "overwrite", "unchanged"]),
      /**
       * Commit skips this row unless its key is in `overwriteManual`: it would replace a value not
       * written by an import, or the current month of a bank-connected account.
       */
      needsTick: z.boolean(),
    }),
  ),
  totals: z.strictObject({
    new: Count,
    overwrite: Count,
    unchanged: Count,
    needsTick: Count,
    errors: Count,
  }),
});
export type ImportPreviewResponse = z.infer<typeof ImportPreviewResponse>;

// Parsed request types (z.output: what a handler receives in enforce mode).
export type StageImportRequest = z.infer<typeof StageImportRequest>;
export type CommitImportRequest = z.infer<typeof CommitImportRequest>;
export type PreviewImportRequest = z.infer<typeof PreviewImportRequest>;
export type RevertImportRequest = z.infer<typeof RevertImportRequest>;
export type ImportIdParams = z.infer<typeof ImportIdParams>;
