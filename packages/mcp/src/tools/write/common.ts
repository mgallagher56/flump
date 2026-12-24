import { z } from "zod";
import { FlumpToolError } from "../../errors.js";
import {
  MCP_CHANGE_VALIDATION_CODES,
  MCP_IMPORT_STATUSES,
  MCP_IMPORT_VALIDATION_CODES,
} from "../../types.js";
import type { McpImportBatch, McpImportProvider, McpServerContext } from "../../types.js";

/** Caps mirrored from the import backend (E17 re-plan section 7); the backend enforces them. */
export const MAX_IMPORT_ROWS = 5000;
/** Account edits and deletes in one change set: they save one at a time, so they have their own cap. */
export const MAX_ACCOUNT_CHANGES = 100;
/**
 * The months of balance history the account type changes and deletes of one change set may cover
 * together, each account counted once (the backend's MAX_ACCOUNT_CHANGE_MONTHS): their work grows
 * with each account's months, so they have a second bound. Other account edits do not count.
 */
export const MAX_ACCOUNT_CHANGE_MONTHS = 12_000;
export const MAX_IMPORT_ACCOUNTS = 200;

/** The caller's own id for an account in the sheet. Never free text, so it is safe to echo. */
export const importRef = z
  .string()
  .regex(/^[A-Za-z0-9_.-]{1,64}$/, "must be 1-64 of A-Z a-z 0-9 _ . -");

export const importMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must be YYYY-MM");

export const batchIdSchema = z.uuid();

export const moreSchema = z
  .boolean()
  .optional()
  .describe(
    "Send true when more calls follow for this batch, and leave it out on the last one. The user cannot save the batch until the last call, or until 10 minutes after the latest call that sent true (an hour after the first call at most)",
  );

/**
 * The import backend's account types: the accounts API's ten, plus "Overdraft", still taken so an
 * older client keeps working. Flump stages it as a `Current` account below zero (there is no
 * Overdraft account type since 10 December 2026).
 */
export const IMPORT_ACCOUNT_TYPES = [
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
  "Overdraft",
] as const;

/**
 * What the staging tools return: refs, counts and codes only. No account name, value, staged
 * field or record title is ever part of this schema, so nothing from the user's free text can
 * come back to the model.
 */
export const importBatchResult = z.object({
  batchId: z.string(),
  status: z.enum(MCP_IMPORT_STATUSES),
  /** "import" (stage_import: accounts and balances) or "changes" (stage_changes: a change set). */
  mode: z.enum(["import", "changes"]),
  /** True only after the user committed the batch in Flump. Staging never sets it. */
  committed: z.boolean(),
  reviewUrl: z.string(),
  rows: z.number(),
  stillArriving: z.boolean(),
  discarded: z.boolean(),
  counts: z.object({
    staged: z.number(),
    new: z.number().nullable(),
    overwrite: z.number().nullable(),
    unchanged: z.number().nullable(),
    skipped: z.number().nullable(),
    errors: z.number(),
    changes: z.object({
      add: z.number(),
      edit: z.number(),
      delete: z.number(),
      saved: z.number().nullable(),
      skipped: z.number().nullable(),
      conflicts: z.number().nullable(),
    }),
  }),
  validationErrors: z.array(
    z.object({
      ref: importRef,
      month: importMonth.optional(),
      code: z.enum(MCP_IMPORT_VALIDATION_CODES),
    }),
  ),
  /** Refused proposed changes: the caller's ref, a fixed code and a field name, never a value. */
  changeErrors: z.array(
    z.object({
      ref: importRef,
      code: z.enum(MCP_CHANGE_VALIDATION_CODES),
      field: z
        .string()
        .regex(/^[A-Za-z0-9_.]{1,128}$/)
        .optional(),
    }),
  ),
  expiresAt: z.string(),
  committedAt: z.string().nullable(),
  revertedAt: z.string().nullable(),
  nextStep: z.string(),
  /** States that staging never saves, commits, undoes or deletes data. */
  note: z.string(),
});

export type ImportBatchResult = z.infer<typeof importBatchResult>;

const IMPORT_NEXT_STEP: Record<McpImportBatch["status"], string> = {
  staged:
    "Nothing has been saved to the user's Flump data. Ask the user to open reviewUrl in Flump, match each account to a new or existing one, review everything in the batch and save it there. Then check progress with get_import_status.",
  committed:
    "The user reviewed and committed this batch in Flump. The counts say what was written, left unchanged or skipped.",
  reverted: "The user committed this batch in Flump and then undid it there.",
  expired:
    "This batch expired before it was committed, so nothing from it was saved. Stage the rows again if the user still wants them.",
};

const CHANGES_NEXT_STEP: Record<McpImportBatch["status"], string> = {
  staged:
    "Nothing has been saved to the user's Flump data. Ask the user to open reviewUrl in Flump, tick the changes they want and save them there. Only the user can confirm a delete, in Flump. Then check progress with get_import_status.",
  committed:
    "The user reviewed this change set in Flump and saved the changes they ticked. The counts say how many were saved, skipped or in conflict.",
  reverted: "The user saved changes from this change set in Flump and then undid them there.",
  expired:
    "This change set expired before the user saved it, so nothing from it was saved. Stage the changes again if the user still wants them.",
};

const STILL_ARRIVING_NEXT_STEP =
  "Nothing has been saved to the user's Flump data. More is still to come: send the rest with this batchId, and leave out more on the last call. Only then ask the user to open reviewUrl in Flump.";

const DISCARDED_NEXT_STEP =
  "The user discarded this in Flump, so nothing from it was saved. Do not stage it again unless the user asks.";

/** Where a batch stands, and what the client should do about it. */
function nextStepOf(batch: McpImportBatch): string {
  if (batch.discarded) {
    return DISCARDED_NEXT_STEP;
  }
  if (batch.stillArriving) {
    return STILL_ARRIVING_NEXT_STEP;
  }
  return (batch.mode === "changes" ? CHANGES_NEXT_STEP : IMPORT_NEXT_STEP)[batch.status];
}

/** Maps a provider batch to the tool result. Only listed fields are copied (never spread). */
export function toBatchResult(batch: McpImportBatch): ImportBatchResult {
  return {
    batchId: batch.batchId,
    status: batch.status,
    mode: batch.mode,
    committed: batch.status === "committed",
    reviewUrl: batch.reviewUrl,
    rows: batch.rows,
    stillArriving: batch.stillArriving,
    discarded: batch.discarded,
    counts: {
      staged: batch.counts.staged,
      new: batch.counts.new,
      overwrite: batch.counts.overwrite,
      unchanged: batch.counts.unchanged,
      skipped: batch.counts.skipped,
      errors: batch.counts.errors,
      changes: {
        add: batch.counts.changes.add,
        edit: batch.counts.changes.edit,
        delete: batch.counts.changes.delete,
        saved: batch.counts.changes.saved,
        skipped: batch.counts.changes.skipped,
        conflicts: batch.counts.changes.conflicts,
      },
    },
    validationErrors: batch.validationErrors.map((e) => ({
      ref: e.ref,
      ...(e.month && { month: e.month }),
      code: e.code,
    })),
    changeErrors: batch.changeErrors.map((e) => ({
      ref: e.ref,
      code: e.code,
      ...(e.field && { field: e.field }),
    })),
    expiresAt: batch.expiresAt,
    committedAt: batch.committedAt,
    revertedAt: batch.revertedAt,
    nextStep: nextStepOf(batch),
    note: STAGING_NOTE,
  };
}

/** The staging provider, or UNAVAILABLE on a connection that cannot stage (stdio). */
export function requireImports(ctx: McpServerContext): McpImportProvider {
  if (!ctx.imports) {
    throw new FlumpToolError("UNAVAILABLE", "Staging is not available on this connection.", {
      hint: "Staging works only over the remote Flump connection (not the local stdio server). Ask the user to connect remotely with a token that allows staging.",
    });
  }
  return ctx.imports;
}

export const STAGING_NOTE =
  "Staged rows are held for review only. The user commits them in Flump; no tool can commit, undo, discard or delete data.";
