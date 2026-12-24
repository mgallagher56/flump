import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";
import {
  CommitImportRequest,
  ImportBatchListResponse,
  ImportBatchResponse,
  ImportPreviewResponse,
  MAX_IMPORT_ROWS,
  PreviewImportRequest,
  StageChangesRequest,
  StageImportRequest,
} from "./domains/imports.js";
import { allRoutes } from "./manifest.js";
import { checkAgainst } from "./validate.js";

const BATCH = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c11";

const stage = {
  idempotencyKey: "sheet-2026-11-a",
  accounts: [{ ref: "acc_1", name: "Easy saver", type: "Saving" }],
  balances: [{ accountRef: "acc_1", month: "2026-01", value: 1200.5 }],
};

const view = {
  batchId: BATCH,
  status: "staged",
  counts: { staged: 1, new: null, overwrite: null, unchanged: null, skipped: null, errors: 0 },
  rows: 2,
  validationErrors: [{ ref: "acc_1", month: "2099-01", code: "future_month" }],
  skippedManual: [],
  revert: null,
  createdAt: "2026-11-14T10:00:00.000Z",
  expiresAt: "2026-11-21T10:00:00.000Z",
  committedAt: null,
  revertedAt: null,
  discardedAt: null,
};

describe("import contract (E17 PR C)", () => {
  it("registers seven session-auth routes with request and response schemas", () => {
    const ids = allRoutes.filter((r) => r.group === "imports").map((r) => r.id);
    expect(ids.sort()).toEqual([
      "imports.commit",
      "imports.discard",
      "imports.get",
      "imports.list",
      "imports.preview",
      "imports.revert",
      "imports.stage",
    ]);
    const expected: Record<string, z.ZodType> = {
      "imports.list": ImportBatchListResponse,
      "imports.preview": ImportPreviewResponse,
    };
    for (const r of allRoutes.filter((x) => x.group === "imports")) {
      expect(r.auth).toBe("user");
      expect(r.response).toBe(expected[r.id] ?? ImportBatchResponse);
    }
  });

  it("accepts a preview request and a preview response, and rejects unknown keys", () => {
    expect(checkAgainst(PreviewImportRequest, {}).ok).toBe(true);
    expect(checkAgainst(PreviewImportRequest, { accountMap: { acc_1: BATCH, b: null } }).ok).toBe(
      true,
    );
    expect(checkAgainst(PreviewImportRequest, { accountMap: { acc_1: "nope" } }).ok).toBe(false);
    const preview = {
      batchId: BATCH,
      status: "staged",
      expiresAt: "2026-11-21T10:00:00.000Z",
      accounts: [
        {
          ref: "acc_1",
          name: "Easy saver",
          type: "Saving",
          mappedAccountId: null,
          suggestedAccountId: BATCH,
        },
      ],
      rows: [
        {
          key: "acc_1:2026-01",
          ref: "acc_1",
          month: "2026-01",
          value: 1200.5,
          prior: 1100,
          priorSource: "manual",
          status: "overwrite",
          needsTick: true,
        },
      ],
      totals: { new: 0, overwrite: 1, unchanged: 0, needsTick: 1, errors: 0 },
    };
    expect(checkAgainst(ImportPreviewResponse, preview).ok).toBe(true);
    expect(checkAgainst(ImportPreviewResponse, { ...preview, extra: 1 }).ok).toBe(false);
    expect(checkAgainst(ImportBatchListResponse, [view]).ok).toBe(true);
  });

  it("accepts a stage chunk and rejects bad refs, keys, months, values and oversized arrays", () => {
    expect(checkAgainst(StageImportRequest, stage).ok).toBe(true);
    expect(checkAgainst(StageImportRequest, { ...stage, batchId: BATCH }).ok).toBe(true);
    expect(checkAgainst(StageImportRequest, { ...stage, idempotencyKey: "short" }).ok).toBe(false);
    const badRef = { ...stage, accounts: [{ ...stage.accounts[0], ref: "has space" }] };
    expect(checkAgainst(StageImportRequest, badRef).ok).toBe(false);
    const badMonth = { ...stage, balances: [{ ...stage.balances[0], month: "2026-13" }] };
    expect(checkAgainst(StageImportRequest, badMonth).ok).toBe(false);
    const badValue = { ...stage, balances: [{ ...stage.balances[0], value: 1.005 }] };
    expect(checkAgainst(StageImportRequest, badValue).ok).toBe(false);
    const accounts = Array.from({ length: 201 }, (_, i) => ({
      ...stage.accounts[0],
      ref: `a${i}`,
    }));
    expect(checkAgainst(StageImportRequest, { ...stage, accounts }).ok).toBe(false);
    const many = Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => stage.balances[0]);
    expect(checkAgainst(StageImportRequest, { ...stage, balances: many }).ok).toBe(false);
  });

  it("validates the commit options", () => {
    expect(checkAgainst(CommitImportRequest, {}).ok).toBe(true);
    expect(
      checkAgainst(CommitImportRequest, {
        accountMap: { acc_1: BATCH, acc_2: null },
        overwriteManual: ["acc_1:2026-01"],
      }).ok,
    ).toBe(true);
    expect(checkAgainst(CommitImportRequest, { accountMap: { acc_1: "nope" } }).ok).toBe(false);
    expect(checkAgainst(CommitImportRequest, { overwriteManual: ["acc_1"] }).ok).toBe(false);
  });

  it("describes the batch view and never allows names or values in it", () => {
    expect(checkAgainst(ImportBatchResponse, view).ok).toBe(true);
    expect(checkAgainst(ImportBatchResponse, { ...view, name: "Easy saver" }).ok).toBe(false);
    const withValue = { ...view, validationErrors: [{ ...view.validationErrors[0], value: 1 }] };
    expect(checkAgainst(ImportBatchResponse, withValue).ok).toBe(false);
    expect(checkAgainst(ImportBatchResponse, { ...view, status: "pending" }).ok).toBe(false);
    const committed = {
      ...view,
      counts: { ...view.counts, new: 1, overwrite: 0, unchanged: 0, skipped: 0 },
    };
    expect(checkAgainst(ImportBatchResponse, committed).ok).toBe(true);
  });

  it("lets only the list name accounts and months, three at most, and none from an older backend", () => {
    const holds = { accounts: ["Easy saver"], accountCount: 1, from: "2026-10", to: "2026-12" };
    expect(checkAgainst(ImportBatchResponse, { ...view, holds }).ok).toBe(false);
    expect(checkAgainst(ImportBatchListResponse, [{ ...view, holds }]).ok).toBe(true);
    const four = { ...holds, accounts: ["a", "b", "c", "d"] };
    expect(checkAgainst(ImportBatchListResponse, [{ ...view, holds: four }]).ok).toBe(false);
    expect(ImportBatchListResponse.parse([view])[0]?.holds).toBeNull();
  });
});

const refs = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`);

describe("change set contract (agent change sets PR A)", () => {
  const preview = {
    batchId: BATCH,
    status: "staged",
    expiresAt: "2026-11-21T10:00:00.000Z",
    accounts: [],
    rows: [],
    totals: { new: 0, overwrite: 0, unchanged: 0, needsTick: 0, errors: 0 },
  };

  it("reads a preview row whose code a newer backend added", () => {
    const row = {
      ref: "i1",
      kind: "invoice",
      action: "add",
      status: "conflict",
      code: "a_code_added_later",
      possibleDuplicate: false,
      title: "Acme Ltd",
      fields: [],
    };
    const read = ImportPreviewResponse.parse({ ...preview, mode: "changes", changes: [row] });
    expect(read.changes[0]?.code).toBe("a_code_added_later");
  });

  it("fills the new batch fields with the values that are true of an older backend", () => {
    const parsed = ImportBatchResponse.parse(view);
    expect(parsed.mode).toBe("import");
    expect(parsed.changeErrors).toEqual([]);
    expect(parsed.counts.changes).toEqual({
      add: 0,
      edit: 0,
      delete: 0,
      saved: null,
      skipped: null,
      conflicts: null,
    });
    const fromOld = ImportPreviewResponse.parse(preview);
    expect(fromOld.mode).toBe("import");
    expect(fromOld.changes).toEqual([]);
  });

  it("carries change errors by ref, code and schema key path only", () => {
    const changes = {
      ...view,
      mode: "changes",
      changeErrors: [{ ref: "r1", code: "invalid_fields", field: "hoursWorked" }],
    };
    expect(checkAgainst(ImportBatchResponse, changes).ok).toBe(true);
    const withValue = {
      ...changes,
      changeErrors: [{ ref: "r1", code: "invalid_fields", value: 3 }],
    };
    expect(checkAgainst(ImportBatchResponse, withValue).ok).toBe(false);
    const textField = {
      ...changes,
      changeErrors: [{ ref: "r1", code: "unknown_field", field: "a b" }],
    };
    expect(checkAgainst(ImportBatchResponse, textField).ok).toBe(false);
    const badCode = { ...changes, changeErrors: [{ ref: "r1", code: "made_up" }] };
    expect(checkAgainst(ImportBatchResponse, badCode).ok).toBe(false);
  });

  it("accepts a preview row of a change set and refuses an unknown status or format", () => {
    const row = {
      ref: "r1",
      kind: "work_log",
      action: "edit",
      status: "conflict",
      code: "stale_target",
      possibleDuplicate: false,
      title: "Logo design",
      fields: [{ name: "hoursWorked", before: 2, after: 3, format: "number" }],
    };
    const ok = { ...preview, mode: "changes", changes: [row] };
    expect(checkAgainst(ImportPreviewResponse, ok).ok).toBe(true);
    expect(
      checkAgainst(ImportPreviewResponse, { ...ok, changes: [{ ...row, status: "maybe" }] }).ok,
    ).toBe(false);
    const badFormat = { ...row, fields: [{ ...row.fields[0], format: "percent" }] };
    expect(checkAgainst(ImportPreviewResponse, { ...ok, changes: [badFormat] }).ok).toBe(false);
    const business = { ...row, confirm: "business_details" };
    expect(checkAgainst(ImportPreviewResponse, { ...ok, changes: [business] }).ok).toBe(true);
    // A confirmation a newer backend adds still parses, so the whole review never fails on it:
    // the client keeps that row unticked and the backend refuses it ticked without its flag.
    const newerConfirm = { ...row, confirm: "deletes" };
    expect(checkAgainst(ImportPreviewResponse, { ...ok, changes: [newerConfirm] }).ok).toBe(true);
    for (const confirm of [true, 1, "x".repeat(65)]) {
      const bad = { ...row, confirm };
      expect(checkAgainst(ImportPreviewResponse, { ...ok, changes: [bad] }).ok).toBe(false);
    }
  });

  it("takes confirmBusinessDetails only as the literal true", () => {
    expect(
      checkAgainst(CommitImportRequest, { rows: ["r1"], confirmBusinessDetails: true }).ok,
    ).toBe(true);
    expect(
      checkAgainst(CommitImportRequest, {
        rows: ["r1"],
        confirmDeletes: true,
        confirmBusinessDetails: true,
      }).ok,
    ).toBe(true);
    for (const value of [false, "true", 1]) {
      expect(
        checkAgainst(CommitImportRequest, { rows: ["r1"], confirmBusinessDetails: value }).ok,
      ).toBe(false);
    }
  });

  it("takes ticked refs and confirmDeletes only as the literal true", () => {
    expect(checkAgainst(CommitImportRequest, { rows: ["r1"], confirmDeletes: true }).ok).toBe(true);
    expect(checkAgainst(CommitImportRequest, { rows: ["r1"], confirmDeletes: false }).ok).toBe(
      false,
    );
    expect(checkAgainst(CommitImportRequest, { rows: ["r1"], confirmDeletes: "true" }).ok).toBe(
      false,
    );
    expect(checkAgainst(CommitImportRequest, { rows: ["not a ref"] }).ok).toBe(false);
    expect(checkAgainst(CommitImportRequest, { rows: refs(MAX_IMPORT_ROWS) }).ok).toBe(true);
    expect(checkAgainst(CommitImportRequest, { rows: refs(MAX_IMPORT_ROWS + 1) }).ok).toBe(false);
  });

  it("stages any snake_case kind, at most 5,000 changes, with strict rows", () => {
    const change = { ref: "r1", kind: "tax_record", action: "add", fields: { a: 1 } };
    const ok = { idempotencyKey: "chunk-0001", changes: [change] };
    expect(checkAgainst(StageChangesRequest, ok).ok).toBe(true);
    expect(
      checkAgainst(StageChangesRequest, { ...ok, changes: [{ ...change, kind: "Tax Record" }] }).ok,
    ).toBe(false);
    expect(
      checkAgainst(StageChangesRequest, { ...ok, changes: [{ ...change, action: "upsert" }] }).ok,
    ).toBe(false);
    expect(
      checkAgainst(StageChangesRequest, { ...ok, changes: [{ ...change, userId: "u" }] }).ok,
    ).toBe(false);
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...change, ref: `r${i}` }));
    expect(checkAgainst(StageChangesRequest, { ...ok, changes: many(MAX_IMPORT_ROWS) }).ok).toBe(
      true,
    );
    expect(
      checkAgainst(StageChangesRequest, { ...ok, changes: many(MAX_IMPORT_ROWS + 1) }).ok,
    ).toBe(false);
  });
});
