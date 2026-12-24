import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { DataSource, EntityManager } from "typeorm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ImportBatch, StagedChange } from "../../entities/import-batch.entity";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { ALL_AREAS_ON, FakeFeatureStates } from "../../testing/feature-states";
import { applyChanges, revertChanges, validateChanges } from "./changes/changes.service-helpers";
import { ImportsService } from "./imports.service";
import type { CommitImportInput } from "./imports.types";

// The change-set paths of ImportsService over a stand-in manager: orchestration, ordering of the
// checks, counts and audit. The writes themselves are pinned by
// changes.service-helpers.spec.ts and imports-changes.integration.spec.ts.

const recordAuditEvent = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../../audit/audit-events", () => ({ recordAuditEvent }));

const batchRef = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("./import-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./import-helpers")>();
  return {
    ...actual,
    lockUser: vi.fn(async () => undefined),
    expireStale: vi.fn(async () => undefined),
    findOwned: vi.fn(async () => batchRef.current),
  };
});

vi.mock("./changes/changes.service-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./changes/changes.service-helpers")>();
  return {
    ...actual,
    // Every incoming change accepted as staged, unless a test says otherwise.
    validateChanges: vi.fn(
      async (_h: unknown, _m: unknown, _u: unknown, _e: unknown, rows: Array<StagedChange>) => ({
        accepted: rows.map((r) => ({ ref: r.ref, kind: "work_log", action: r.action })),
        errors: [],
      }),
    ),
    applyChanges: vi.fn(async () => []),
    revertChanges: vi.fn(async () => ({ restored: 1, removed: 2, kept: 3 })),
    previewChanges: vi.fn(async () => []),
  };
});

const OWNER_ID = ["user", "cs"].join("-");
const BATCH_ID = "0b6f1c1e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const OTHER_ID = "0b6f1c1e-2a3b-4c5d-8e9f-0a1b2c3d4e60";
const NOW = new Date("2026-12-10T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

const change = (ref: string, action: StagedChange["action"]): StagedChange => ({
  ref,
  kind: "work_log",
  action,
});

const changeBatch = (overrides: Partial<ImportBatch> = {}): ImportBatch => ({
  id: BATCH_ID,
  userId: OWNER_ID,
  status: "staged",
  idempotencyKey: "first-key",
  expiresAt: new Date(NOW.getTime() + DAY),
  counts: {
    rows: 2,
    staged: 0,
    new: null,
    overwrite: null,
    unchanged: null,
    skipped: null,
    errors: 1,
    changes: { add: 1, edit: 0, delete: 1, saved: null, skipped: null, conflicts: null },
  },
  payload: {
    accounts: [],
    balances: [],
    chunkKeys: [],
    mode: "changes",
    changes: [change("a", "add"), change("d", "delete")],
  },
  validationErrors: { "first-key": [{ ref: "bad", code: "no_change" }] },
  revertData: null,
  createdAt: NOW,
  updatedAt: NOW,
  committedAt: null,
  revertedAt: null,
  ...overrides,
});

const importBatch = (): ImportBatch =>
  changeBatch({
    payload: { accounts: [], balances: [], chunkKeys: [] },
    counts: {
      rows: 0,
      staged: 0,
      new: null,
      overwrite: null,
      unchanged: null,
      skipped: null,
      errors: 0,
    },
  });

/** A manager that records saves and answers queries by SQL. */
const managerWith = (opts: { replayId?: string; open?: number } = {}) => {
  const saved: Array<ImportBatch> = [];
  const queries: Array<string> = [];
  const m = {
    create: (_entity: unknown, plain: Partial<ImportBatch>) => ({ ...plain }),
    save: vi.fn(async (entity: Partial<ImportBatch>) => {
      // A new batch gets its id and creation time from the database.
      const row = changeBatch({
        ...entity,
        id: entity.id ?? BATCH_ID,
        createdAt: entity.createdAt ?? NOW,
      });
      saved.push(row);
      return row;
    }),
    // The profile lock, taken before any account.
    getRepository: () => ({ findOne: async () => ({ currency: "GBP" }) }),
    query: vi.fn(async (sql: string) => {
      queries.push(sql);
      return sql.includes('SELECT "id" FROM "import_batches"') && opts.replayId
        ? [{ id: opts.replayId }]
        : [];
    }),
    count: vi.fn(async () => opts.open ?? 0),
    find: vi.fn(async (): Promise<Array<unknown>> => []),
    findOneByOrFail: vi.fn(async () => saved.at(-1) ?? batchRef.current),
  };
  const em: EntityManager = Object.assign(Object.create(null), m);
  const ds: DataSource = Object.assign(Object.create(null), {
    transaction: async <R>(work: (manager: EntityManager) => Promise<R>): Promise<R> => work(em),
    manager: em,
  });
  return { m, ds, saved, queries };
};

const stageInput = (changes: Array<{ ref: string; action: "add" | "edit" | "delete" }>) => ({
  idempotencyKey: "second-key",
  changes: changes.map((c) => ({ ...c, kind: "work_log" })),
});

/** An invoicing settings edit with these fields. */
const settingsEdit = (ref: string, fields: StagedChange["fields"]): StagedChange => ({
  ref,
  kind: "invoicing_settings",
  action: "edit",
  targetId: OWNER_ID,
  baseEtag: '"1"',
  fields,
});

/** The change batch with two invoicing settings edits: business details, then numbering. */
const withSettings = () =>
  changeBatch({
    payload: {
      accounts: [],
      balances: [],
      chunkKeys: [],
      mode: "changes",
      changes: [
        change("a", "add"),
        change("d", "delete"),
        settingsEdit("biz", { businessAddress: "1 Mill Lane" }),
        settingsEdit("num", { invoicePrefix: "A-" }),
      ],
    },
  });

const many = (n: number) => Array.from({ length: n }, (_, i) => change(`c${i}`, "add"));

const commit = (input: CommitImportInput, batch = changeBatch()) => {
  batchRef.current = batch;
  const ctx = managerWith();
  return {
    ...ctx,
    run: new ImportsService(
      ctx.ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).commit(OWNER_ID, BATCH_ID, { version: 1, ...input }, NOW),
  };
};

const committed = (committedAt: Date) =>
  changeBatch({
    status: "committed",
    committedAt,
    revertData: {
      rows: [],
      createdAccountIds: [],
      balances: [],
      skippedManual: [],
      changes: [
        {
          ref: "a",
          kind: "work_log",
          action: "add",
          targetId: OTHER_ID,
          writtenEtag: '"x"',
          snapshot: null,
        },
      ],
    },
  });

beforeEach(() => {
  vi.clearAllMocks();
  batchRef.current = undefined;
});

describe("ImportsService.stageChanges", () => {
  it("opens a change set with its counts, mode and errors, touching nothing live", async () => {
    vi.mocked(validateChanges).mockResolvedValueOnce({
      accepted: [
        change("a", "add"),
        change("e", "edit"),
        change("d", "delete"),
        change("f", "add"),
      ],
      errors: [{ ref: "x", code: "invalid_fields", field: "hoursWorked" }],
    });
    const { ds, saved } = managerWith();
    const view = await new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).stageChanges(OWNER_ID, stageInput([{ ref: "a", action: "add" }]), NOW);
    const batch = saved[0];
    expect(batch?.payload.mode).toBe("changes");
    expect(batch?.payload.chunkKeys).toEqual([]);
    expect(batch?.idempotencyKey).toBe("second-key");
    expect(batch?.expiresAt).toEqual(new Date("2026-12-17T12:00:00.000Z"));
    expect(view.mode).toBe("changes");
    expect(view.rows).toBe(4);
    expect(view.counts.staged).toBe(0);
    expect(view.counts.errors).toBe(1);
    expect(view.counts.changes).toEqual({
      add: 2,
      edit: 1,
      delete: 1,
      saved: null,
      skipped: null,
      conflicts: null,
    });
    expect(view.changeErrors).toEqual([{ ref: "x", code: "invalid_fields", field: "hoursWorked" }]);
    expect(view.validationErrors).toEqual([]);
  });

  it("appends a chunk to an open change set, after the changes already staged", async () => {
    batchRef.current = changeBatch();
    const { ds, saved } = managerWith();
    const view = await new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).stageChanges(
      OWNER_ID,
      { ...stageInput([{ ref: "e", action: "edit" }]), batchId: BATCH_ID },
      NOW,
    );
    expect(vi.mocked(validateChanges).mock.calls[0]?.[3]).toEqual([
      change("a", "add"),
      change("d", "delete"),
    ]);
    expect(saved[0]?.payload.chunkKeys).toEqual(["second-key"]);
    expect(saved[0]?.payload.changes?.map((c) => c.ref)).toEqual(["a", "d", "e"]);
    expect(view.counts.changes).toMatchObject({ add: 1, edit: 1, delete: 1 });
    // Errors add up across chunks.
    expect(view.counts.errors).toBe(1);
  });

  it("replays a key already staged: the batch and that call's errors, staging nothing", async () => {
    batchRef.current = changeBatch();
    const { ds, saved, m } = managerWith({ replayId: BATCH_ID });
    m.findOneByOrFail.mockResolvedValueOnce(changeBatch());
    const view = await new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).stageChanges(OWNER_ID, { idempotencyKey: "first-key", changes: [] }, NOW);
    expect(view.changeErrors).toEqual([{ ref: "bad", code: "no_change" }]);
    expect(saved).toHaveLength(0);
    expect(validateChanges).not.toHaveBeenCalled();
  });

  it("refuses a replayed key sent with another batch id", async () => {
    const { ds } = managerWith({ replayId: BATCH_ID });
    await expect(
      new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stageChanges(
        OWNER_ID,
        { idempotencyKey: "first-key", batchId: OTHER_ID, changes: [] },
        NOW,
      ),
    ).rejects.toThrow(new ConflictException("idempotencyKey belongs to another import"));
  });

  it("refuses a key that names an accounts and balances import (409)", async () => {
    const { ds, m } = managerWith({ replayId: BATCH_ID });
    m.findOneByOrFail.mockResolvedValueOnce(importBatch());
    await expect(
      new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stageChanges(OWNER_ID, { idempotencyKey: "first-key", changes: [] }, NOW),
    ).rejects.toThrow(new ConflictException("idempotencyKey belongs to another staging call"));
  });

  it("puts changes in with accounts and balances, as one import of two parts", async () => {
    const saver = { ref: "isa", name: "Rainy day", type: "Saving" };
    const open = importBatch();
    open.payload = { accounts: [saver], balances: [], chunkKeys: [] };
    batchRef.current = open;
    const { ds, saved } = managerWith();
    const view = await new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).stageChanges(
      OWNER_ID,
      { ...stageInput([{ ref: "a", action: "add" }]), batchId: BATCH_ID },
      NOW,
    );
    expect(view).toMatchObject({ mode: "import", parts: ["accounts", "changes"] });
    expect(saved[0]?.payload).toMatchObject({ accounts: [saver], changes: [change("a", "add")] });
  });

  it("puts accounts in with a change set, which is then no longer changes alone", async () => {
    batchRef.current = changeBatch();
    const { ds } = managerWith();
    const view = await new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).stage(
      OWNER_ID,
      {
        idempotencyKey: "third-key",
        batchId: BATCH_ID,
        accounts: [{ ref: "isa", name: "Rainy day", type: "Saving" }],
        balances: [],
      },
      NOW,
    );
    expect(view).toMatchObject({ mode: "import", parts: ["accounts", "changes"] });
  });

  it("refuses a missing or closed batch", async () => {
    const { ds } = managerWith();
    const svc = new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    );
    await expect(
      svc.stageChanges(OWNER_ID, { ...stageInput([]), batchId: BATCH_ID }, NOW),
    ).rejects.toThrow(NotFoundException);
    batchRef.current = changeBatch({ status: "committed" });
    await expect(
      svc.stageChanges(OWNER_ID, { ...stageInput([]), batchId: BATCH_ID }, NOW),
    ).rejects.toThrow(new ConflictException("Import is not open"));
  });

  it("refuses to stage a change for an area that is off, before touching the database", async () => {
    const ctx = managerWith({ open: 0 });
    const svc = new ImportsService(
      ctx.ds,
      CHANGE_HANDLERS_FOR_TESTS,
      new FakeFeatureStates(new Set(["workLog"])),
      allowAllPlanService(),
    );
    const failure = await caught(
      svc.stageChanges(OWNER_ID, stageInput([{ ref: "a", action: "add" }]), NOW),
      NotFoundException,
    );
    expect(failure.getResponse()).toMatchObject({ code: "feature_disabled" });
    // An empty change set reaches no area, so it is not refused.
    await expect(
      new ImportsService(
        managerWith({ open: 0 }).ds,
        CHANGE_HANDLERS_FOR_TESTS,
        new FakeFeatureStates(new Set(["workLog"])),
        allowAllPlanService(),
      ).stageChanges(OWNER_ID, stageInput([]), NOW),
    ).resolves.toMatchObject({ mode: "changes" });
  });

  it("refuses to commit a ticked change for an area switched off since it was staged", async () => {
    batchRef.current = changeBatch();
    const ctx = managerWith();
    const run = new ImportsService(
      ctx.ds,
      CHANGE_HANDLERS_FOR_TESTS,
      new FakeFeatureStates(new Set(["workLog"])),
      allowAllPlanService(),
    ).commit(OWNER_ID, BATCH_ID, { version: 1, rows: ["a"] }, NOW);
    const failure = await caught(run, NotFoundException);
    expect(failure.getResponse()).toMatchObject({ code: "feature_disabled" });
  });

  it("allows a third open batch and refuses a fourth", async () => {
    await expect(
      new ImportsService(
        managerWith({ open: 2 }).ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stageChanges(OWNER_ID, stageInput([]), NOW),
    ).resolves.toMatchObject({ mode: "changes" });
    await expect(
      new ImportsService(
        managerWith({ open: 3 }).ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stageChanges(OWNER_ID, stageInput([]), NOW),
    ).rejects.toThrow(new ConflictException("At most 3 open imports"));
  });

  it("allows 5,000 changes across chunks and refuses 5,001", async () => {
    batchRef.current = changeBatch({
      payload: { accounts: [], balances: [], chunkKeys: [], mode: "changes", changes: many(4998) },
    });
    const { ds, saved } = managerWith();
    await expect(
      new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stageChanges(
        OWNER_ID,
        {
          ...stageInput([
            { ref: "n1", action: "add" },
            { ref: "n2", action: "add" },
          ]),
          batchId: BATCH_ID,
        },
        NOW,
      ),
    ).resolves.toMatchObject({ rows: 5000 });
    batchRef.current = changeBatch({
      payload: { accounts: [], balances: [], chunkKeys: [], mode: "changes", changes: many(4999) },
    });
    await expect(
      new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stageChanges(
        OWNER_ID,
        {
          ...stageInput([
            { ref: "n1", action: "add" },
            { ref: "n2", action: "add" },
          ]),
          batchId: BATCH_ID,
        },
        NOW,
      ),
    ).rejects.toThrow(new BadRequestException("At most 5000 rows per import"));
    expect(saved).toHaveLength(1);
  });
});

describe("ImportsService.commit (change sets)", () => {
  it.each([
    ["no rows", {}, "Tick at least one change to save"],
    ["empty rows", { rows: [] }, "Tick at least one change to save"],
    ["an unknown ref", { rows: ["a", "zz"] }, "rows names a ref not in the import"],
    [
      "an accountMap",
      { rows: ["a"], accountMap: {} },
      "accountMap and overwriteManual are for imports",
    ],
    [
      "overwriteManual",
      { rows: ["a"], overwriteManual: [] },
      "accountMap and overwriteManual are for imports",
    ],
  ])("refuses %s with 400, writing nothing", async (_name, input, message) => {
    const { run, saved } = commit(input);
    await expect(run).rejects.toThrow(new BadRequestException(message));
    expect(applyChanges).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });

  it.each([
    ["absent", {}],
    ["false", { confirmDeletes: false }],
  ])("refuses a ticked delete with confirmDeletes %s before any write", async (_name, extra) => {
    const { run, saved } = commit({ rows: ["a", "d"], ...extra });
    const error = await caught(run, BadRequestException);
    expect(error.getResponse()).toMatchObject({
      code: "delete_confirmation_required",
    });
    expect(applyChanges).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
    expect(recordAuditEvent).not.toHaveBeenCalled();
  });

  describe("business details confirmation (owner, 11 Dec)", () => {
    it.each([
      ["absent", {}],
      ["false", { confirmBusinessDetails: false }],
    ])(
      "refuses a ticked business details edit with confirmBusinessDetails %s before any write",
      async (_name, extra) => {
        const { run, saved } = commit({ rows: ["a", "biz"], ...extra }, withSettings());
        const error = await caught(run, BadRequestException);
        expect(error.getResponse()).toMatchObject({
          code: "business_details_confirmation_required",
        });
        // The refusal never echoes the staged text.
        expect(JSON.stringify(error.getResponse())).not.toContain("Mill Lane");
        expect(applyChanges).not.toHaveBeenCalled();
        expect(saved).toHaveLength(0);
        expect(recordAuditEvent).not.toHaveBeenCalled();
      },
    );

    it("does not take the delete confirmation in its place", async () => {
      const { run } = commit({ rows: ["biz", "d"], confirmDeletes: true }, withSettings());
      const error = await caught(run, BadRequestException);
      expect(error.getResponse()).toMatchObject({
        code: "business_details_confirmation_required",
      });
      expect(applyChanges).not.toHaveBeenCalled();
    });

    it("saves a ticked business details edit with the confirmation", async () => {
      const { run } = commit({ rows: ["biz"], confirmBusinessDetails: true }, withSettings());
      await run;
      expect(vi.mocked(applyChanges).mock.calls[0]?.[3]).toEqual([
        settingsEdit("biz", { businessAddress: "1 Mill Lane" }),
      ]);
    });

    it("refuses a confirmation it has no commit flag for, whatever flags are sent", async () => {
      // A confirmation added to the contract without its flag: the commit fails closed.
      const confirmFields = { fields: ["businessAddress"], confirm: "business_details" as const };
      // Set at run time, as a value the type does not know yet.
      Reflect.set(confirmFields, "confirm", "something_newer");
      const handlers = {
        ...CHANGE_HANDLERS_FOR_TESTS,
        invoicing_settings: { ...CHANGE_HANDLERS_FOR_TESTS.invoicing_settings, confirmFields },
      };
      batchRef.current = withSettings();
      const ctx = managerWith();
      const run = new ImportsService(ctx.ds, handlers, ALL_AREAS_ON, allowAllPlanService()).commit(
        OWNER_ID,
        BATCH_ID,
        { version: 1, rows: ["biz"], confirmBusinessDetails: true, confirmDeletes: true },
        NOW,
      );
      const error = await caught(run, BadRequestException);
      expect(error.getResponse()).toMatchObject({ code: "validation_failed" });
      expect(applyChanges).not.toHaveBeenCalled();
      expect(ctx.saved).toHaveLength(0);
    });

    it("needs no confirmation for a settings edit of the numbering alone, or one left unticked", async () => {
      const { run } = commit({ rows: ["a", "num"] }, withSettings());
      await run;
      expect(vi.mocked(applyChanges).mock.calls[0]?.[3]).toEqual([
        change("a", "add"),
        settingsEdit("num", { invoicePrefix: "A-" }),
      ]);
    });
  });

  it("needs no confirmation when no ticked change is a delete", async () => {
    const { run } = commit({ rows: ["a"] });
    await run;
    expect(vi.mocked(applyChanges).mock.calls[0]?.[3]).toEqual([change("a", "add")]);
  });

  it("saves the ticked changes, blanks the staged text, keeps the undo data and audits", async () => {
    const undo = [
      {
        ref: "a",
        kind: "work_log" as const,
        action: "add" as const,
        targetId: OTHER_ID,
        writtenEtag: '"x"',
        snapshot: null,
      },
    ];
    vi.mocked(applyChanges).mockResolvedValueOnce(undo);
    const { run, saved, queries } = commit({ rows: ["a", "d"], confirmDeletes: true });
    const view = await run;
    expect(vi.mocked(applyChanges).mock.calls[0]?.[3]).toEqual([
      change("a", "add"),
      change("d", "delete"),
    ]);
    expect(saved[0]?.status).toBe("committed");
    expect(saved[0]?.committedAt).toEqual(NOW);
    expect(saved[0]?.revertData?.changes).toEqual(undo);
    expect(view.counts.changes).toEqual({
      add: 1,
      edit: 0,
      delete: 1,
      saved: 1,
      skipped: 0,
      conflicts: 0,
    });
    expect(
      queries.some((q) => q.includes('UPDATE "import_batches" SET "payload" = jsonb_set')),
    ).toBe(true);
    expect(recordAuditEvent).toHaveBeenCalledWith(expect.anything(), {
      userId: OWNER_ID,
      action: "change_set.committed",
      targetId: BATCH_ID,
    });
  });

  it("counts unticked changes as skipped", async () => {
    const { run } = commit({ rows: ["a"] });
    expect((await run).counts.changes).toMatchObject({ saved: 0, skipped: 1 });
  });

  it("lets a conflict through without saving or auditing", async () => {
    const conflict = new ConflictException({ code: "import_conflict", conflicts: [] });
    vi.mocked(applyChanges).mockRejectedValueOnce(conflict);
    const { run, saved } = commit({ rows: ["a"] });
    await expect(run).rejects.toBe(conflict);
    expect(saved).toHaveLength(0);
    expect(recordAuditEvent).not.toHaveBeenCalled();
  });

  it("refuses rows or confirmDeletes on an accounts and balances import", async () => {
    const { run } = commit({ rows: ["a"] }, importBatch());
    await expect(run).rejects.toThrow(
      new BadRequestException("rows and confirmDeletes are for change sets"),
    );
  });

  it("refuses confirmBusinessDetails on an accounts and balances import", async () => {
    const { run, saved } = commit({ confirmBusinessDetails: true }, importBatch());
    await expect(run).rejects.toThrow(
      new BadRequestException("confirmBusinessDetails is for change sets"),
    );
    expect(saved).toHaveLength(0);
  });
});

describe("ImportsService.revert (change sets)", () => {
  it("undoes up to the last millisecond of day 30 and drops the undo data", async () => {
    batchRef.current = committed(new Date(NOW.getTime() - 30 * DAY + 1));
    const { ds, saved } = managerWith();
    const view = await new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    ).revert(OWNER_ID, BATCH_ID, NOW);
    expect(revertChanges).toHaveBeenCalledTimes(1);
    expect(view.status).toBe("reverted");
    expect(view.revert).toEqual({ restored: 1, removed: 2, kept: 3 });
    expect(saved[0]?.revertedAt).toEqual(NOW);
    expect(saved[0]?.revertData?.changes).toEqual([]);
    expect(recordAuditEvent).toHaveBeenCalledWith(expect.anything(), {
      userId: OWNER_ID,
      action: "change_set.reverted",
      targetId: BATCH_ID,
    });
  });

  it("refuses from exactly 30 days after the commit, changing nothing", async () => {
    batchRef.current = committed(new Date(NOW.getTime() - 30 * DAY));
    const { ds, saved } = managerWith();
    await expect(
      new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService()).revert(
        OWNER_ID,
        BATCH_ID,
        NOW,
      ),
    ).rejects.toThrow(
      new ConflictException("Changes can be undone for 30 days after they are saved"),
    );
    expect(revertChanges).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });
});

describe("ImportsService.preview (change sets)", () => {
  it("returns the change rows and refuses an accountMap", async () => {
    batchRef.current = changeBatch();
    const { ds } = managerWith();
    const svc = new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    );
    const view = await svc.preview(OWNER_ID, BATCH_ID, {}, NOW);
    expect(view).toMatchObject({ mode: "changes", changes: [], accounts: [], rows: [] });
    await expect(svc.preview(OWNER_ID, BATCH_ID, { accountMap: {} }, NOW)).rejects.toThrow(
      new BadRequestException("accountMap is for accounts and balances imports"),
    );
  });
});
