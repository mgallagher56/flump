import { randomUUID } from "node:crypto";
import { WRITE_STAGE_SCOPE } from "../auth/scopes.js";
import type { VerifiedToken } from "../auth/token-verifier.js";
import { FlumpToolError } from "../errors.js";
import {
  MAX_ACCOUNT_CHANGE_MONTHS,
  MAX_ACCOUNT_CHANGES,
  MAX_IMPORT_ROWS,
} from "../tools/write/common.js";
import type {
  McpImportBatch,
  McpImportProvider,
  McpStageChangesInput,
  McpStageImportInput,
  McpStagedChange,
} from "../types.js";

export const FAKE_MAX_OPEN_BATCHES = 3;
/** A committed batch every fake starts with, owned by `TEST_TOKEN`'s user. */
export const SEEDED_BATCH_ID = "6f1c2b8e-4a3d-4e5f-9a7b-1c2d3e4f5a6b";
const FAKE_STAGE_CALLS_PER_HOUR = 30;

interface FakeBatch {
  view: McpImportBatch;
  userId: string;
  keys: Set<string>;
  /** Accounts by ref, keeping the name the caller sent so tests can prove it arrived as data. */
  accounts: Map<string, string>;
  balances: Map<string, number>;
  /** Change sets: proposed changes by ref, with the fields the caller sent. */
  changes: Map<string, McpStagedChange>;
  changeKeys: Set<string>;
}

const NO_CHANGES: McpImportBatch["counts"]["changes"] = {
  add: 0,
  edit: 0,
  delete: 0,
  saved: null,
  skipped: null,
  conflicts: null,
};

export type FakeImports = McpImportProvider & {
  /** Every stage payload, as the tool sent it. */
  staged: Array<{ userId: string; input: McpStageImportInput }>;
  /** Every stage_changes payload, as the tool sent it. */
  stagedChanges: Array<{ userId: string; input: McpStageChangesInput }>;
  batches: Map<string, FakeBatch>;
  /** Test hook: mark a batch committed, as the web review would. */
  commit(batchId: string): void;
  /** Test hook: the months of balance history of an account, by the id a change names. */
  accountMonths: Map<string, number>;
};

/**
 * In-memory double of the backend import adapter: the same scope check, idempotency, row cap,
 * open-batch cap and stage rate limit, as `FlumpToolError`s. The real mapping from the backend's
 * HTTP exceptions is tested in apps/backend.
 */
export function createFakeImports(now: () => Date = () => new Date()): FakeImports {
  const batches = new Map<string, FakeBatch>();
  const byKey = new Map<string, string>();
  const calls = new Map<string, Array<number>>();
  const staged: FakeImports["staged"] = [];
  const stagedChanges: FakeImports["stagedChanges"] = [];
  const accountMonths: FakeImports["accountMonths"] = new Map();

  /**
   * The months the backend's bound counts: those of each account the set deletes or changes the
   * type of, once an account. The fake has no stored type, so any type sent counts.
   */
  const monthsCovered = (changes: Iterable<McpStagedChange>) => {
    const ids = new Set<string>();
    for (const c of changes) {
      if (
        c.kind === "account" &&
        c.id !== undefined &&
        (c.action === "delete" || (c.action === "edit" && c.fields?.type !== undefined))
      ) {
        ids.add(c.id);
      }
    }
    return [...ids].reduce((sum, id) => sum + (accountMonths.get(id) ?? 0), 0);
  };

  const requireScope = (token: VerifiedToken) => {
    if (!token.scopes.includes(WRITE_STAGE_SCOPE)) {
      throw new FlumpToolError("INSUFFICIENT_SCOPE", "This token does not allow staging.");
    }
  };

  const rows = (b: FakeBatch) => b.accounts.size + b.balances.size + b.changes.size;
  const refresh = (b: FakeBatch) => {
    b.view.rows = rows(b);
    b.view.counts.staged = b.balances.size;
    b.view.mode =
      b.changes.size > 0 && b.accounts.size + b.balances.size === 0 ? "changes" : "import";
    const all = [...b.changes.values()];
    b.view.counts.changes = {
      ...b.view.counts.changes,
      add: all.filter((c) => c.action === "add").length,
      edit: all.filter((c) => c.action === "edit").length,
      delete: all.filter((c) => c.action === "delete").length,
    };
  };

  /** One shared hourly budget for both staging tools, as the backend's `importStage` limit. */
  const charge = (token: VerifiedToken) => {
    const t = now().getTime();
    const recent = (calls.get(token.userId) ?? []).filter((c) => c > t - 3_600_000);
    if (recent.length >= FAKE_STAGE_CALLS_PER_HOUR) {
      throw new FlumpToolError("RATE_LIMITED", "Too many staging calls.", {
        retryAfterSeconds: 60,
      });
    }
    calls.set(token.userId, [...recent, t]);
  };

  /** The replayed batch for a known key, or undefined for a new key. */
  const replayOf = (
    token: VerifiedToken,
    input: { batchId?: string; idempotencyKey: string },
    tool: "stage_import" | "stage_changes",
  ): McpImportBatch | undefined => {
    const replay = byKey.get(`${token.userId}|${input.idempotencyKey}`);
    if (!replay) {
      return undefined;
    }
    if (input.batchId && input.batchId !== replay) {
      throw new FlumpToolError("CONFLICT", "idempotencyKey belongs to another import.");
    }
    const replayed = batches.get(replay);
    if (!replayed) {
      throw new Error(`no batch ${replay} for a known idempotency key`);
    }
    if (replayed.changeKeys.has(input.idempotencyKey) !== (tool === "stage_changes")) {
      throw new FlumpToolError("CONFLICT", "idempotencyKey belongs to another staging call.");
    }
    return structuredClone(replayed.view);
  };

  /** The open batch to append to, or a new one under the open-batch cap. */
  const openBatch = (token: VerifiedToken, batchId: string | undefined): FakeBatch => {
    if (batchId) {
      const found = batches.get(batchId);
      if (!found || found.userId !== token.userId) {
        throw new FlumpToolError("NOT_FOUND", "Import not found.");
      }
      if (found.view.status !== "staged") {
        throw new FlumpToolError("CONFLICT", "Import is not open.");
      }
      return found;
    }
    const open = [...batches.values()].filter(
      (b) => b.userId === token.userId && b.view.status === "staged",
    );
    if (open.length >= FAKE_MAX_OPEN_BATCHES) {
      throw new FlumpToolError("LIMIT_EXCEEDED", `At most ${FAKE_MAX_OPEN_BATCHES} open imports.`);
    }
    const id = randomUUID();
    return {
      userId: token.userId,
      keys: new Set(),
      accounts: new Map(),
      balances: new Map(),
      changes: new Map(),
      changeKeys: new Set(),
      view: {
        batchId: id,
        status: "staged",
        mode: "import",
        reviewUrl: `https://flump.test/app/imports/${id}`,
        rows: 0,
        stillArriving: false,
        discarded: false,
        counts: {
          staged: 0,
          new: null,
          overwrite: null,
          unchanged: null,
          skipped: null,
          errors: 0,
          changes: { ...NO_CHANGES },
        },
        validationErrors: [],
        changeErrors: [],
        createdAt: now().toISOString(),
        expiresAt: new Date(now().getTime() + 7 * 86_400_000).toISOString(),
        committedAt: null,
        revertedAt: null,
      },
    };
  };

  batches.set(SEEDED_BATCH_ID, {
    userId: "user_test",
    keys: new Set(["seeded-key-0001"]),
    accounts: new Map([["acc1", "Seeded account"]]),
    balances: new Map([["acc1:2026-01", 100]]),
    changes: new Map(),
    changeKeys: new Set(),
    view: {
      batchId: SEEDED_BATCH_ID,
      status: "committed",
      mode: "import",
      reviewUrl: `https://flump.test/app/imports/${SEEDED_BATCH_ID}`,
      rows: 2,
      stillArriving: false,
      discarded: false,
      counts: {
        staged: 1,
        new: 1,
        overwrite: 0,
        unchanged: 0,
        skipped: 0,
        errors: 0,
        changes: { ...NO_CHANGES },
      },
      validationErrors: [],
      changeErrors: [],
      createdAt: "2026-10-01T09:00:00.000Z",
      expiresAt: "2026-10-08T09:00:00.000Z",
      committedAt: "2026-10-01T10:00:00.000Z",
      revertedAt: null,
    },
  });

  return {
    staged,
    stagedChanges,
    batches,
    accountMonths,
    commit(batchId) {
      const b = batches.get(batchId);
      if (!b) {
        return;
      }
      b.view.status = "committed";
      b.view.committedAt = now().toISOString();
      b.view.counts = {
        ...b.view.counts,
        new: b.balances.size,
        overwrite: 0,
        unchanged: 0,
        skipped: 0,
      };
    },

    async stageImport(token, input) {
      requireScope(token);
      charge(token);
      staged.push({ userId: token.userId, input });
      const replayed = replayOf(token, input, "stage_import");
      if (replayed) {
        return replayed;
      }
      const batch = openBatch(token, input.batchId);

      const accounts = new Map(batch.accounts);
      const balances = new Map(batch.balances);
      for (const a of input.accounts) {
        accounts.set(a.ref, a.name);
      }
      const errors: McpImportBatch["validationErrors"] = [];
      for (const b of input.balances) {
        if (!accounts.has(b.accountRef)) {
          errors.push({ ref: b.accountRef, month: b.month, code: "unknown_account_ref" });
          continue;
        }
        balances.set(`${b.accountRef}:${b.month}`, b.value);
      }
      if (accounts.size + balances.size + batch.changes.size > MAX_IMPORT_ROWS) {
        throw new FlumpToolError("LIMIT_EXCEEDED", `At most ${MAX_IMPORT_ROWS} rows per import.`);
      }

      batch.accounts = accounts;
      batch.balances = balances;
      batch.keys.add(input.idempotencyKey);
      batch.view.stillArriving = input.more === true;
      batch.view.validationErrors = errors;
      batch.view.counts.errors += errors.length;
      refresh(batch);
      batches.set(batch.view.batchId, batch);
      byKey.set(`${token.userId}|${input.idempotencyKey}`, batch.view.batchId);
      return structuredClone(batch.view);
    },

    async stageChanges(token, input) {
      requireScope(token);
      charge(token);
      stagedChanges.push({ userId: token.userId, input });
      const replayed = replayOf(token, input, "stage_changes");
      if (replayed) {
        return replayed;
      }
      const batch = openBatch(token, input.batchId);
      const changes = new Map(batch.changes);
      const errors: McpImportBatch["changeErrors"] = [];
      for (const c of input.changes) {
        const code = changes.has(c.ref)
          ? "duplicate_ref"
          : c.action === "delete" && c.fields !== undefined
            ? "fields_on_delete"
            : c.action === "add" && c.id !== undefined
              ? "unknown_field"
              : c.action !== "add" &&
                  c.id === undefined &&
                  !["invoicing_settings", "retirement_plan", "profile_finance"].includes(c.kind)
                ? "missing_target"
                : null;
        if (code) {
          errors.push({ ref: c.ref, code });
          continue;
        }
        changes.set(c.ref, structuredClone(c));
      }
      if (batch.accounts.size + batch.balances.size + changes.size > MAX_IMPORT_ROWS) {
        throw new FlumpToolError("LIMIT_EXCEEDED", `At most ${MAX_IMPORT_ROWS} rows per import.`);
      }
      if ([...changes.values()].filter((c) => c.kind === "account").length > MAX_ACCOUNT_CHANGES) {
        throw new FlumpToolError(
          "LIMIT_EXCEEDED",
          `At most ${MAX_ACCOUNT_CHANGES} account edits and deletes per import.`,
        );
      }
      if (monthsCovered(changes.values()) > MAX_ACCOUNT_CHANGE_MONTHS) {
        throw new FlumpToolError(
          "LIMIT_EXCEEDED",
          `These account type changes and deletes cover more than ${MAX_ACCOUNT_CHANGE_MONTHS.toLocaleString("en-GB")} months of balance history. Split them into smaller change sets.`,
        );
      }
      batch.changes = changes;
      batch.keys.add(input.idempotencyKey);
      batch.changeKeys.add(input.idempotencyKey);
      batch.view.stillArriving = input.more === true;
      batch.view.changeErrors = errors;
      batch.view.counts.errors += errors.length;
      refresh(batch);
      batches.set(batch.view.batchId, batch);
      byKey.set(`${token.userId}|${input.idempotencyKey}`, batch.view.batchId);
      return structuredClone(batch.view);
    },

    async getImportStatus(token, batchId) {
      requireScope(token);
      const found = batches.get(batchId);
      if (!found || found.userId !== token.userId) {
        throw new FlumpToolError("NOT_FOUND", "Import not found.");
      }
      return { ...structuredClone(found.view), validationErrors: [], changeErrors: [] };
    },
  };
}
