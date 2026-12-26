import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import type { EntityManager } from "typeorm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { withChangeRefusal } from "../../../changes/change-handler";
import type {
  MovedRecord,
  ChangeHandler,
  ChangeScope,
  FieldsRefusal,
  StageLoad,
} from "../../../changes/change-handler";
import type { ChangeHandlers } from "../../../changes/change-registry";
import type { JsonObject, StagedChange, UndoEntry } from "../../../entities/import-batch.entity";
import { caught } from "../../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../../testing/change-handlers";
import type { ChangeError } from "../imports.types";
import {
  applyChanges,
  orderForCommit,
  orderForUndo,
  parseStageChanges,
  previewChanges,
  revertChanges,
  validateChanges,
} from "./changes.service-helpers";

// The orchestration over one fake kind. The work log handler and the real database are pinned by
// work-log-change.handler.spec.ts and imports-changes.integration.spec.ts.

const T1 = new Date("2026-12-01T10:00:00.000Z");
const T2 = new Date("2026-12-02T10:00:00.000Z");
const ETAG_T1 = `"${T1.toISOString()}"`;
const ETAG_T2 = `"${T2.toISOString()}"`;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const OWNER = ["user", "cs"].join("-");

const AddSchema = z.strictObject({ label: z.string().min(1), hours: z.number().min(0) });
const EditSchema = z.strictObject({
  label: z.string().min(1).optional(),
  hours: z.number().min(0).optional(),
  note: z.string().nullable().optional(),
  // A record and a nested object, as later kinds may have: only schema keys are ever echoed.
  tags: z.record(z.string(), z.number()).optional(),
  when: z.strictObject({ day: z.number() }).nullable().optional(),
});

/** The fake kind's live records, by id. */
const live = new Map<string, StageLoad>();
const calls: Array<string> = [];
const fake = {
  kind: "work_log",
  shortIdKind: "wl",
  actions: ["add", "edit", "delete"],
  addSchema: AddSchema,
  editSchema: EditSchema,
  snapshotSchema: z.strictObject({ id: z.string() }),
  listIds: vi.fn(async () => []),
  loadForStage: vi.fn(async (_m: EntityManager, _u: string, id: string) => live.get(id) ?? null),
  findDuplicate: vi.fn(async () => false),
  applyAdd: vi.fn(async (): Promise<{ id: string; updatedAt: Date; undo?: JsonObject }> => {
    calls.push("add");
    return { id: uuid(99), updatedAt: T2 };
  }),
  applyEdit: vi.fn(
    async (
      _m: EntityManager,
      _u: string,
      id: string,
    ): Promise<{ updatedAt: Date; moved?: ReadonlyArray<MovedRecord>; undo?: JsonObject }> => {
      calls.push(`edit:${id}`);
      return { updatedAt: T2 };
    },
  ),
  applyDelete: vi.fn(
    async (
      _m: EntityManager,
      _u: string,
      id: string,
    ): Promise<{ snapshot: { id: string }; moved?: ReadonlyArray<MovedRecord> }> => {
      calls.push(`delete:${id}`);
      return { snapshot: { id } };
    },
  ),
  // The handler decides an edit's undo data: here the edited hours and a derived total.
  editSnapshot: vi.fn((prior: JsonObject) => ({ hours: prior.hours ?? null, total: 99 })),
  undoEdit: vi.fn(
    async (_m: EntityManager, _u: string, id: string, _snapshot: unknown, _expected: Date) => {
      calls.push(`undo-edit:${id}`);
      return { updatedAt: T2 };
    },
  ),
  restore: vi.fn(
    async (_m: EntityManager, _u: string, snapshot: unknown): Promise<"restored" | "kept"> => {
      const id =
        typeof snapshot === "object" && snapshot !== null && "id" in snapshot ? snapshot.id : null;
      calls.push(`restore:${String(id)}`);
      return "restored";
    },
  ),
  project: vi.fn((change: StagedChange) => ({ title: `t:${change.ref}`, fields: [] })),
  // A domain rule the schema cannot see: refuses nothing unless a test says so.
  checkFields: vi.fn(async (): Promise<FieldsRefusal | null> => null),
} satisfies ChangeHandler;

/** The handler map the helpers are given: the fake stands in for every kind (it is work_log). */
const handlers: ChangeHandlers = {
  work_log: fake,
  tax_record: fake,
  budget_entry: fake,
  invoice: fake,
  invoicing_settings: fake,
  account: fake,
  balance: fake,
  savings_goal: fake,
  retirement_plan: fake,
  profile_finance: fake,
  pay_hours_entry: fake,
  debt_payoff_goal: fake,
  business_cost: fake,
  business_payment: fake,
  check_in: fake,
};

/** A manager whose `transaction` runs the work on itself, as a savepoint would. */
const transaction = vi.fn(async <R>(work: (em: EntityManager) => Promise<R>): Promise<R> =>
  work(m),
);
const m: EntityManager = Object.assign(Object.create(null), { transaction });

type Row = Parameters<typeof validateChanges>[4][number];
const validate = (rows: Array<Row>, existing: Array<StagedChange> = []) =>
  validateChanges(handlers, m, OWNER, existing, rows);

beforeEach(() => {
  live.clear();
  calls.length = 0;
  vi.clearAllMocks();
  live.set(uuid(1), { etag: ETAG_T1, prior: { label: "Design work", hours: 3, note: null } });
});

describe("validateChanges", () => {
  it("accepts an add with the schema's parsed fields and no target", async () => {
    const out = await validate([
      { ref: "a1", kind: "work_log", action: "add", fields: { label: "Site visit", hours: 2 } },
    ]);
    expect(out.errors).toEqual([]);
    expect(out.accepted).toEqual([
      { ref: "a1", kind: "work_log", action: "add", fields: { label: "Site visit", hours: 2 } },
    ]);
  });

  it("keeps the target's version and prior values on an edit and a delete", async () => {
    live.set(uuid(2), { etag: ETAG_T2, prior: { label: "Other", hours: 1 } });
    const out = await validate([
      { ref: "e1", kind: "work_log", action: "edit", targetId: uuid(1), fields: { hours: 4 } },
      { ref: "d1", kind: "work_log", action: "delete", targetId: uuid(2).toUpperCase() },
    ]);
    expect(out.errors).toEqual([]);
    expect(out.accepted).toEqual([
      {
        ref: "e1",
        kind: "work_log",
        action: "edit",
        targetId: uuid(1),
        baseEtag: ETAG_T1,
        fields: { hours: 4 },
        prior: { label: "Design work", hours: 3, note: null },
      },
      // The id is stored lower-case, as the database returns it.
      {
        ref: "d1",
        kind: "work_log",
        action: "delete",
        targetId: uuid(2),
        baseEtag: ETAG_T2,
        prior: { label: "Other", hours: 1 },
      },
    ]);
  });

  it.each<[string, Row, Omit<ChangeError, "ref">]>([
    [
      "invalid_fields with the schema key path",
      { ref: "r", kind: "work_log", action: "add", fields: { label: "x", hours: -1 } },
      { code: "invalid_fields", field: "hours" },
    ],
    [
      "invalid_fields naming only the record's schema key, never the caller's nested key",
      {
        ref: "r",
        kind: "work_log",
        action: "edit",
        targetId: uuid(1),
        fields: { tags: { agentChosen: "x" } },
      },
      { code: "invalid_fields", field: "tags" },
    ],
    [
      "invalid_fields with a nested object's schema key path",
      {
        ref: "r",
        kind: "work_log",
        action: "edit",
        targetId: uuid(1),
        fields: { when: { day: "x" } },
      },
      { code: "invalid_fields", field: "when.day" },
    ],
    [
      "unknown_field without echoing the key",
      { ref: "r", kind: "work_log", action: "add", fields: { label: "x", hours: 1, userId: "u" } },
      { code: "unknown_field" },
    ],
    [
      "unknown_field for an add that names a target",
      {
        ref: "r",
        kind: "work_log",
        action: "add",
        targetId: uuid(1),
        fields: { label: "x", hours: 1 },
      },
      { code: "unknown_field" },
    ],
    [
      "missing_target for an edit with no id",
      { ref: "r", kind: "work_log", action: "edit", fields: { hours: 1 } },
      { code: "missing_target" },
    ],
    [
      "missing_target for a delete with no id",
      { ref: "r", kind: "work_log", action: "delete" },
      { code: "missing_target" },
    ],
    [
      "target_not_found for an id that is not a UUID",
      { ref: "r", kind: "work_log", action: "delete", targetId: "wl_abc" },
      { code: "target_not_found" },
    ],
    [
      "target_not_found for an id the user does not have",
      { ref: "r", kind: "work_log", action: "delete", targetId: uuid(7) },
      { code: "target_not_found" },
    ],
    [
      "stale_target for a version that is not current",
      { ref: "r", kind: "work_log", action: "delete", targetId: uuid(1), version: ETAG_T2 },
      { code: "stale_target" },
    ],
    [
      "stale_target for a version that is not an ETag",
      { ref: "r", kind: "work_log", action: "delete", targetId: uuid(1), version: "v1" },
      { code: "stale_target" },
    ],
    [
      "no_change for an edit with no fields",
      { ref: "r", kind: "work_log", action: "edit", targetId: uuid(1), fields: {} },
      { code: "no_change" },
    ],
    [
      "no_change for an edit to the values already held (text trimmed, empty as null)",
      {
        ref: "r",
        kind: "work_log",
        action: "edit",
        targetId: uuid(1),
        fields: { label: " Design work ", hours: 3, note: "" },
      },
      { code: "no_change" },
    ],
    [
      "kind_not_available for a kind with no handler",
      { ref: "r", kind: "transaction", action: "add", fields: {} },
      { code: "kind_not_available" },
    ],
    [
      "fields_on_delete",
      { ref: "r", kind: "work_log", action: "delete", targetId: uuid(1), fields: {} },
      { code: "fields_on_delete" },
    ],
  ])("refuses with %s", async (_name, row, error) => {
    const out = await validate([row]);
    expect(out.accepted).toEqual([]);
    expect(out.errors).toEqual([{ ref: "r", ...error }]);
  });

  it("accepts the current version and an edit that changes one of several fields", async () => {
    const out = await validate([
      {
        ref: "e",
        kind: "work_log",
        action: "edit",
        targetId: uuid(1),
        version: ETAG_T1,
        fields: { label: "Design work", hours: 3.5 },
      },
    ]);
    expect(out.errors).toEqual([]);
    expect(out.accepted.map((c) => c.ref)).toEqual(["e"]);
  });

  it("refuses an edit or delete of a record a domain rule locks", async () => {
    live.set(uuid(3), { etag: ETAG_T1, prior: {}, blocked: "locked" });
    const out = await validate([
      { ref: "x", kind: "work_log", action: "delete", targetId: uuid(3) },
      { ref: "y", kind: "work_log", action: "edit", targetId: uuid(3), fields: { hours: 9 } },
    ]);
    expect(out.errors).toEqual([
      { ref: "x", code: "locked" },
      { ref: "y", code: "locked" },
    ]);
  });

  it("refuses a delete the record refuses, and still accepts an edit of it", async () => {
    live.set(uuid(3), { etag: ETAG_T1, prior: { hours: 1 }, refusesDelete: "has_receipt" });
    const out = await validate([
      { ref: "x", kind: "work_log", action: "delete", targetId: uuid(3) },
      { ref: "y", kind: "work_log", action: "edit", targetId: uuid(3), fields: { hours: 9 } },
    ]);
    expect(out.errors).toEqual([{ ref: "x", code: "has_receipt" }]);
    expect(out.accepted.map((c) => c.ref)).toEqual(["y"]);
  });

  it("refuses an add or an edit a domain rule refuses, naming the field it gives", async () => {
    fake.checkFields
      .mockResolvedValueOnce({ field: "hours" })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce(null);
    const out = await validate([
      { ref: "a", kind: "work_log", action: "add", fields: { label: "x", hours: 1 } },
      { ref: "e", kind: "work_log", action: "edit", targetId: uuid(1), fields: { hours: 5 } },
      { ref: "b", kind: "work_log", action: "add", fields: { label: "y", hours: 2 } },
    ]);
    expect(out.errors).toEqual([
      { ref: "a", code: "invalid_fields", field: "hours" },
      { ref: "e", code: "invalid_fields" },
    ]);
    expect(out.accepted.map((c) => c.ref)).toEqual(["b"]);
    // An edit is checked at the version read at staging.
    expect(fake.checkFields).toHaveBeenNthCalledWith(
      2,
      m,
      OWNER,
      {
        action: "edit",
        targetId: uuid(1),
        fields: { hours: 5 },
        expected: T1,
        prior: { label: "Design work", hours: 3, note: null },
      },
      // The staging call's scope, whose reads the rows share (ChangeScope.call).
      expect.objectContaining({ changes: [], call: expect.any(Object) }),
    );
  });

  it("passes on the row code a domain refusal gives (a 412 or a 409 in the dry run)", async () => {
    fake.checkFields
      .mockResolvedValueOnce({ code: "stale_target" })
      .mockResolvedValueOnce({ code: "locked" });
    const out = await validate([
      { ref: "s", kind: "work_log", action: "add", fields: { label: "x", hours: 1 } },
      { ref: "l", kind: "work_log", action: "edit", targetId: uuid(1), fields: { hours: 5 } },
    ]);
    expect(out.errors).toEqual([
      { ref: "s", code: "stale_target" },
      { ref: "l", code: "locked" },
    ]);
  });

  it("refuses a ref or a target already staged, in this call or an earlier chunk", async () => {
    const earlier: StagedChange = {
      ref: "old",
      kind: "work_log",
      action: "delete",
      targetId: uuid(1),
      baseEtag: ETAG_T1,
      prior: {},
    };
    live.set(uuid(2), { etag: ETAG_T2, prior: { hours: 1 } });
    const out = await validate(
      [
        { ref: "old", kind: "work_log", action: "add", fields: { label: "x", hours: 1 } },
        { ref: "n1", kind: "work_log", action: "edit", targetId: uuid(1), fields: { hours: 5 } },
        { ref: "n2", kind: "work_log", action: "delete", targetId: uuid(2) },
        { ref: "n2", kind: "work_log", action: "add", fields: { label: "y", hours: 1 } },
        { ref: "n3", kind: "work_log", action: "edit", targetId: uuid(2), fields: { hours: 5 } },
      ],
      [earlier],
    );
    expect(out.accepted.map((c) => c.ref)).toEqual(["n2"]);
    expect(out.errors).toEqual([
      { ref: "old", code: "duplicate_ref" },
      { ref: "n1", code: "duplicate_target" },
      { ref: "n2", code: "duplicate_ref" },
      { ref: "n3", code: "duplicate_target" },
    ]);
  });
});

/** An account change for the cap test: edits and deletes in turn. */
const accountChange = (i: number) => ({
  ref: `a${i}`,
  kind: "account",
  action: i % 2 === 0 ? ("edit" as const) : ("delete" as const),
});

describe("parseStageChanges", () => {
  const change = { ref: "r", kind: "work_log", action: "add" as const };

  it("refuses more than 5,000 changes with the cap message, and allows 5,000", () => {
    const at = Array.from({ length: 5000 }, (_, i) => ({ ...change, ref: `r${i}` }));
    expect(parseStageChanges({ idempotencyKey: "key-12345", changes: at }).changes).toHaveLength(
      5000,
    );
    expect(() =>
      parseStageChanges({ idempotencyKey: "key-12345", changes: [...at, change] }),
    ).toThrow(new BadRequestException("At most 5000 rows per import"));
  });

  it("refuses more than 100 account changes with their cap message, and allows 100", () => {
    // 100 account changes and 4,900 others: the most a change set takes of each.
    const others = Array.from({ length: 4900 }, (_, i) => ({ ...change, ref: `r${i}` }));
    const at = [...Array.from({ length: 100 }, (_, i) => accountChange(i)), ...others];
    expect(parseStageChanges({ idempotencyKey: "key-12345", changes: at }).changes).toHaveLength(
      5000,
    );
    const over = [...Array.from({ length: 101 }, (_, i) => accountChange(i)), ...others.slice(1)];
    expect(() => parseStageChanges({ idempotencyKey: "key-12345", changes: over })).toThrow(
      new BadRequestException("At most 100 account edits and deletes per import"),
    );
  });

  it("answers a batch id that is not a UUID as a missing import", () => {
    expect(() =>
      parseStageChanges({ batchId: "nope", idempotencyKey: "key-12345", changes: [] }),
    ).toThrow(NotFoundException);
  });

  it("names the path of a shape problem, never the value", () => {
    expect(() =>
      parseStageChanges({
        idempotencyKey: "key-12345",
        changes: [{ ...change, ref: "secret text!" }],
      }),
    ).toThrow(new BadRequestException("Invalid change set input at changes.0.ref"));
  });

  it("lower-cases the batch id", () => {
    expect(
      parseStageChanges({
        batchId: uuid(5).toUpperCase(),
        idempotencyKey: "key-12345",
        changes: [],
      }).batchId,
    ).toBe(uuid(5));
  });
});

const staged = (
  over: Partial<StagedChange> & Pick<StagedChange, "ref" | "action">,
): StagedChange => ({ kind: "work_log", ...over });

describe("previewChanges", () => {
  it("marks ready, conflict (changed or gone) and blocked rows, and checks adds for duplicates", async () => {
    live.set(uuid(3), { etag: ETAG_T1, prior: {}, blocked: "locked" });
    fake.findDuplicate.mockResolvedValueOnce(true);
    const rows = await previewChanges(handlers, m, OWNER, [
      staged({ ref: "a", action: "add", fields: { label: "x", hours: 1 } }),
      staged({
        ref: "b",
        action: "edit",
        targetId: uuid(1),
        baseEtag: ETAG_T1,
        fields: { hours: 2 },
      }),
      staged({ ref: "c", action: "delete", targetId: uuid(1), baseEtag: ETAG_T2 }),
      staged({ ref: "d", action: "delete", targetId: uuid(8), baseEtag: ETAG_T1 }),
      staged({ ref: "e", action: "delete", targetId: uuid(3), baseEtag: ETAG_T1 }),
    ]);
    expect(
      rows.map((r) => [r.ref, r.status, r.code ?? null, r.possibleDuplicate, r.title]),
    ).toEqual([
      ["a", "ready", null, true, "t:a"],
      ["b", "ready", null, false, "t:b"],
      ["c", "conflict", "stale_target", false, "t:c"],
      ["d", "conflict", "target_not_found", false, "t:d"],
      ["e", "blocked", "locked", false, "t:e"],
    ]);
    expect(fake.findDuplicate).toHaveBeenCalledTimes(1);
    // A delete is projected over the live record, not the staged prior.
    expect(fake.project).toHaveBeenCalledWith(
      expect.objectContaining({ ref: "b" }),
      live.get(uuid(1))?.prior,
      null,
    );
  });

  it("blocks a delete the record now refuses, and keeps an edit of it ready", async () => {
    live.set(uuid(4), { etag: ETAG_T1, prior: {}, refusesDelete: "has_receipt" });
    const rows = await previewChanges(handlers, m, OWNER, [
      staged({ ref: "d", action: "delete", targetId: uuid(4), baseEtag: ETAG_T1 }),
      staged({ ref: "e", action: "edit", targetId: uuid(4), baseEtag: ETAG_T1, fields: {} }),
    ]);
    expect(rows.map((r) => [r.ref, r.status, r.code ?? null])).toEqual([
      ["d", "blocked", "has_receipt"],
      ["e", "ready", null],
    ]);
  });
});

describe("applyChanges", () => {
  const add = staged({ ref: "a", action: "add", fields: { label: "x", hours: 1 } });
  const edit = staged({
    ref: "e",
    action: "edit",
    targetId: uuid(1),
    baseEtag: ETAG_T1,
    fields: { hours: 4 },
    prior: { label: "Design work", hours: 3, note: null },
  });

  it("writes adds, then edits, then deletes, and returns the undo data", async () => {
    live.set(uuid(2), { etag: ETAG_T2, prior: {} });
    const del = staged({ ref: "d", action: "delete", targetId: uuid(2), baseEtag: ETAG_T2 });
    const undo = await applyChanges(handlers, m, OWNER, [del, edit, add]);
    expect(calls).toEqual(["add", `edit:${uuid(1)}`, `delete:${uuid(2)}`]);
    expect(fake.applyEdit).toHaveBeenCalledWith(m, OWNER, uuid(1), { hours: 4 }, T1);
    expect(fake.applyDelete).toHaveBeenCalledWith(m, OWNER, uuid(2), T2);
    expect(undo).toEqual<Array<UndoEntry>>([
      {
        ref: "a",
        kind: "work_log",
        action: "add",
        targetId: uuid(99),
        writtenEtag: ETAG_T2,
        snapshot: null,
      },
      // The undo data is the handler's edit snapshot of the staged prior.
      {
        ref: "e",
        kind: "work_log",
        action: "edit",
        targetId: uuid(1),
        writtenEtag: ETAG_T2,
        snapshot: { hours: 3, total: 99 },
      },
      {
        ref: "d",
        kind: "work_log",
        action: "delete",
        targetId: uuid(2),
        writtenEtag: null,
        snapshot: { id: uuid(2) },
      },
    ]);
  });

  it("refuses with every conflicting ref before writing anything", async () => {
    const stale = staged({ ref: "s", action: "delete", targetId: uuid(1), baseEtag: ETAG_T2 });
    const gone = staged({ ref: "g", action: "delete", targetId: uuid(9), baseEtag: ETAG_T1 });
    const error = await caught(
      applyChanges(handlers, m, OWNER, [add, stale, gone]),
      ConflictException,
    );
    expect(error.getResponse()).toEqual({
      code: "import_conflict",
      message: "Some changes can no longer be saved. Nothing was saved. Review the changes again.",
      conflicts: [
        { ref: "s", code: "stale_target" },
        { ref: "g", code: "target_not_found" },
      ],
    });
    expect(calls).toEqual([]);
  });

  it.each([
    ["stale_target", new PreconditionFailedException()],
    ["target_not_found", new NotFoundException()],
    ["locked", new ConflictException()],
    ["invalid_fields", new BadRequestException("Another line already uses this saved figure")],
    [
      "entry_linked",
      withChangeRefusal(new ConflictException({ code: "conflict" }), "entry_linked"),
    ],
    [
      "stale_target",
      new QueryFailedError("x", [], Object.assign(new Error("duplicate key"), { code: "23505" })),
    ],
  ])("turns a domain refusal at write time into an import_conflict (%s)", async (code, thrown) => {
    fake.applyEdit.mockRejectedValueOnce(thrown);
    const error = await caught(applyChanges(handlers, m, OWNER, [edit]), ConflictException);
    expect(error.getResponse()).toMatchObject({
      code: "import_conflict",
      conflicts: [{ ref: "e", code }],
    });
  });

  it("lets an unexpected error through unchanged", async () => {
    const boom = new Error("database down");
    fake.applyAdd.mockRejectedValueOnce(boom);
    await expect(applyChanges(handlers, m, OWNER, [add])).rejects.toBe(boom);
  });

  it("keeps what an add's or an edit's write gives for its undo", async () => {
    fake.applyAdd.mockResolvedValueOnce({
      id: uuid(99),
      updatedAt: T2,
      undo: { balanceBefore: "10.00" },
    });
    fake.applyEdit.mockResolvedValueOnce({ updatedAt: T2, undo: { plan: "kept" } });
    const undo = await applyChanges(handlers, m, OWNER, [add, edit]);
    expect(undo.map((u) => [u.ref, u.snapshot])).toEqual([
      ["a", { balanceBefore: "10.00" }],
      ["e", { hours: 3, total: 99 }],
    ]);
    expect(fake.editSnapshot).toHaveBeenCalledWith(
      { label: "Design work", hours: 3, note: null },
      { hours: 4 },
      { plan: "kept" },
    );
  });

  describe("records a write saved again", () => {
    const T3 = new Date("2026-12-03T10:00:00.000Z");
    const del = staged({ ref: "d", action: "delete", targetId: uuid(2), baseEtag: ETAG_T2 });

    beforeEach(() => {
      live.set(uuid(2), { etag: ETAG_T2, prior: {} });
    });

    it("claims a later change at the version an earlier write of the commit made", async () => {
      // The edit (applied first) saved record 2 again, from the version the delete was staged at.
      fake.applyEdit.mockResolvedValueOnce({
        updatedAt: T2,
        moved: [{ kind: "work_log", id: uuid(2), from: T2, to: T3 }],
      });
      await applyChanges(handlers, m, OWNER, [del, edit]);
      expect(fake.applyDelete).toHaveBeenCalledWith(m, OWNER, uuid(2), T3);
    });

    it("keeps the staged version when the move started from another, or was of another kind", async () => {
      fake.applyEdit.mockResolvedValueOnce({
        updatedAt: T2,
        moved: [
          { kind: "work_log", id: uuid(2), from: T1, to: T3 },
          { kind: "invoice", id: uuid(2), from: T2, to: T3 },
        ],
      });
      await applyChanges(handlers, m, OWNER, [del, edit]);
      expect(fake.applyDelete).toHaveBeenCalledWith(m, OWNER, uuid(2), T2);
    });
  });
});

const entry = (over: Partial<UndoEntry> & Pick<UndoEntry, "ref" | "action">): UndoEntry => ({
  kind: "work_log",
  targetId: uuid(1),
  writtenEtag: ETAG_T2,
  snapshot: null,
  ...over,
});

describe("revertChanges", () => {
  it("undoes last change first: removes adds, puts edits back, restores deletes", async () => {
    const result = await revertChanges(handlers, m, OWNER, [
      entry({ ref: "a", action: "add", targetId: uuid(4) }),
      entry({ ref: "e", action: "edit", targetId: uuid(5), snapshot: { hours: 3 } }),
      entry({ ref: "d", action: "delete", writtenEtag: null, snapshot: { id: uuid(6) } }),
    ]);
    expect(result).toEqual({ restored: 2, removed: 1, kept: 0 });
    expect(fake.restore).toHaveBeenCalledWith(m, OWNER, { id: uuid(6) });
    expect(calls).toEqual([`restore:${uuid(6)}`, `undo-edit:${uuid(5)}`, `delete:${uuid(4)}`]);
    // The edit's snapshot goes to the handler's undo as stored, at the version the commit wrote.
    expect(fake.undoEdit).toHaveBeenCalledWith(m, OWNER, uuid(5), { hours: 3 }, T2);
    expect(fake.applyEdit).not.toHaveBeenCalled();
    expect(fake.applyDelete).toHaveBeenCalledWith(m, OWNER, uuid(4), T2);
    // Each change in its own savepoint, so a refusal leaves no trace.
    expect(transaction).toHaveBeenCalledTimes(3);
  });

  it("keeps a record changed since, refused by the domain, or whose id is in use again", async () => {
    fake.applyDelete.mockRejectedValueOnce(new PreconditionFailedException());
    fake.undoEdit.mockRejectedValueOnce(new ConflictException());
    fake.restore.mockResolvedValueOnce("kept");
    const result = await revertChanges(handlers, m, OWNER, [
      entry({ ref: "a", action: "add" }),
      entry({ ref: "e", action: "edit", snapshot: { hours: 3 } }),
      entry({ ref: "d", action: "delete", writtenEtag: null, snapshot: { id: uuid(6) } }),
    ]);
    expect(result).toEqual({ restored: 0, removed: 0, kept: 3 });
  });

  it("keeps a delete whose snapshot no longer parses, without restoring it", async () => {
    const result = await revertChanges(handlers, m, OWNER, [
      entry({ ref: "d", action: "delete", writtenEtag: null, snapshot: { id: uuid(6), extra: 1 } }),
    ]);
    expect(result).toEqual({ restored: 0, removed: 0, kept: 1 });
    expect(fake.restore).not.toHaveBeenCalled();
  });

  it("keeps an entry whose undo hits a database integrity error, and undoes the rest", async () => {
    const fkViolation = new QueryFailedError(
      "INSERT",
      [],
      Object.assign(new Error("fk"), { code: "23503" }),
    );
    fake.restore.mockRejectedValueOnce(fkViolation);
    const result = await revertChanges(handlers, m, OWNER, [
      entry({ ref: "a", action: "add", targetId: uuid(4) }),
      entry({ ref: "d", action: "delete", writtenEtag: null, snapshot: { id: uuid(6) } }),
    ]);
    expect(result).toEqual({ restored: 0, removed: 1, kept: 1 });
    expect(calls).toEqual([`delete:${uuid(4)}`]);
  });

  describe("records an undo step saved again", () => {
    const T3 = new Date("2026-12-03T10:00:00.000Z");
    const T4 = new Date("2026-12-04T10:00:00.000Z");

    it("compares a later step with the version the undo wrote, when it moved the record from the one the commit left", async () => {
      // Removing the add (undone first) saved record 5 again, from T2 (as the commit left it) to T3.
      fake.applyDelete.mockResolvedValueOnce({
        snapshot: { id: uuid(4) },
        moved: [{ kind: "work_log", id: uuid(5), from: T2, to: T3 }],
      });
      const result = await revertChanges(handlers, m, OWNER, [
        entry({ ref: "e", action: "edit", targetId: uuid(5), snapshot: { hours: 3 } }),
        entry({ ref: "a", action: "add", targetId: uuid(4) }),
      ]);
      expect(result).toEqual({ restored: 1, removed: 1, kept: 0 });
      expect(fake.undoEdit).toHaveBeenCalledWith(m, OWNER, uuid(5), { hours: 3 }, T3);
    });

    it("follows a record moved twice by the undo back to the version the commit left", async () => {
      fake.applyDelete
        .mockResolvedValueOnce({
          snapshot: { id: uuid(4) },
          moved: [{ kind: "work_log", id: uuid(5), from: T2, to: T3 }],
        })
        .mockResolvedValueOnce({
          snapshot: { id: uuid(6) },
          moved: [{ kind: "work_log", id: uuid(5), from: T3, to: T4 }],
        });
      await revertChanges(handlers, m, OWNER, [
        entry({ ref: "e", action: "edit", targetId: uuid(5), snapshot: { hours: 3 } }),
        entry({ ref: "b", action: "add", targetId: uuid(6) }),
        entry({ ref: "a", action: "add", targetId: uuid(4) }),
      ]);
      expect(fake.undoEdit).toHaveBeenCalledWith(m, OWNER, uuid(5), { hours: 3 }, T4);
    });

    it("does not chain a second move that starts from a version the first did not leave", async () => {
      const T5 = new Date("2026-12-05T10:00:00.000Z");
      // The first step moved record 5 from T2 to T3; the second found it at T4 (changed outside
      // the undo in between), not T3, so the chain back to the commit's T2 is broken.
      fake.applyDelete
        .mockResolvedValueOnce({
          snapshot: { id: uuid(4) },
          moved: [{ kind: "work_log", id: uuid(5), from: T2, to: T3 }],
        })
        .mockResolvedValueOnce({
          snapshot: { id: uuid(6) },
          moved: [{ kind: "work_log", id: uuid(5), from: T4, to: T5 }],
        });
      await revertChanges(handlers, m, OWNER, [
        entry({ ref: "e", action: "edit", targetId: uuid(5), snapshot: { hours: 3 } }),
        entry({ ref: "b", action: "add", targetId: uuid(6) }),
        entry({ ref: "a", action: "add", targetId: uuid(4) }),
      ]);
      // The edit is compared with the version the commit wrote, so the outside change is kept.
      expect(fake.undoEdit).toHaveBeenCalledWith(m, OWNER, uuid(5), { hours: 3 }, T2);
    });

    it("keeps the commit's version when the record had another one before the step (a change outside the commit), and ignores other records and kinds", async () => {
      fake.applyDelete.mockResolvedValueOnce({
        snapshot: { id: uuid(4) },
        moved: [
          { kind: "work_log", id: uuid(5), from: T3, to: T4 },
          { kind: "work_log", id: uuid(7), from: T2, to: T4 },
          { kind: "invoice", id: uuid(8), from: T2, to: T4 },
        ],
      });
      await revertChanges(handlers, m, OWNER, [
        entry({ ref: "e", action: "edit", targetId: uuid(5), snapshot: { hours: 3 } }),
        entry({ ref: "f", kind: "invoice", action: "edit", targetId: uuid(7), snapshot: {} }),
        entry({ ref: "g", action: "edit", targetId: uuid(8), snapshot: {} }),
        entry({ ref: "a", action: "add", targetId: uuid(4) }),
      ]);
      expect(fake.undoEdit.mock.calls.map((call) => [call[2], call[4]])).toEqual([
        [uuid(8), T2],
        [uuid(7), T2],
        [uuid(5), T2],
      ]);
    });

    it("records nothing from a step that was kept", async () => {
      fake.applyDelete.mockRejectedValueOnce(new PreconditionFailedException());
      const result = await revertChanges(handlers, m, OWNER, [
        entry({ ref: "e", action: "edit", targetId: uuid(5), snapshot: { hours: 3 } }),
        entry({ ref: "a", action: "add", targetId: uuid(4) }),
      ]);
      expect(result).toEqual({ restored: 1, removed: 0, kept: 1 });
      expect(fake.undoEdit).toHaveBeenCalledWith(m, OWNER, uuid(5), { hours: 3 }, T2);
    });
  });

  it("undoes an add through the kind's own undoAdd, with what its write kept", async () => {
    const undoAdd = vi.fn(async () => ({}));
    const own: ChangeHandlers = { ...handlers, balance: { ...fake, kind: "balance", undoAdd } };
    const result = await revertChanges(own, m, OWNER, [
      entry({
        ref: "a",
        kind: "balance",
        action: "add",
        targetId: "7",
        snapshot: { balanceBefore: "10.00" },
      }),
    ]);
    expect(result).toEqual({ restored: 0, removed: 1, kept: 0 });
    expect(undoAdd).toHaveBeenCalledWith(m, OWNER, "7", { balanceBefore: "10.00" }, T2);
    expect(fake.applyDelete).not.toHaveBeenCalled();
  });

  it.each([
    ["an unexpected error", new Error("database down")],
    [
      "a database error outside the integrity class",
      new QueryFailedError("x", [], Object.assign(new Error("deadlock"), { code: "40P01" })),
    ],
  ])("lets %s through", async (_label, boom) => {
    fake.applyDelete.mockRejectedValueOnce(boom);
    await expect(
      revertChanges(handlers, m, OWNER, [entry({ ref: "a", action: "add" })]),
    ).rejects.toBe(boom);
  });
});

/** An invoice add (the PR F fake) that claims these work log ids. */
const claim = (ref: string, ids: Array<string>): Row => ({
  ref,
  kind: "invoice",
  action: "add",
  fields: { label: "x", ids },
});

describe("singletons, id fields and commit order (change-set spec PR F)", () => {
  const IdAddSchema = z.strictObject({ label: z.string().min(1), ids: z.array(z.uuid()).min(1) });
  const IdEditSchema = z.strictObject({ ids: z.array(z.uuid()).min(1).optional() });
  const singleton = {
    ...fake,
    kind: "invoicing_settings",
    shortIdKind: null,
    singleton: true,
    commitOrder: -1,
    actions: ["edit"],
  } satisfies ChangeHandler;
  const withIds = {
    ...fake,
    kind: "invoice",
    idFields: { ids: "work_log" },
    addSchema: IdAddSchema,
    editSchema: IdEditSchema,
    reviewContext: vi.fn(
      async (..._args: Parameters<NonNullable<ChangeHandler["reviewContext"]>>) => ({
        total: 12.5,
      }),
    ),
  } satisfies ChangeHandler;
  const mixed: ChangeHandlers = { ...handlers, invoicing_settings: singleton, invoice: withIds };
  const validateMixed = (rows: Array<Row>, existing: Array<StagedChange> = []) =>
    validateChanges(mixed, m, OWNER, existing, rows);

  it("targets a singleton at the user, and refuses an id the agent sends for one", async () => {
    live.set(OWNER, { etag: ETAG_T1, prior: { label: "Old" } });
    const out = await validateMixed([
      { ref: "s", kind: "invoicing_settings", action: "edit", fields: { label: "New" } },
      {
        ref: "x",
        kind: "invoicing_settings",
        action: "edit",
        targetId: uuid(1),
        fields: { label: "New" },
      },
    ]);
    expect(out.errors).toEqual([{ ref: "x", code: "unknown_field" }]);
    expect(out.accepted).toEqual([
      {
        ref: "s",
        kind: "invoicing_settings",
        action: "edit",
        targetId: OWNER,
        baseEtag: ETAG_T1,
        fields: { label: "New" },
        prior: { label: "Old" },
      },
    ]);
    expect(fake.loadForStage).toHaveBeenCalledWith(
      m,
      OWNER,
      OWNER,
      expect.objectContaining({ call: expect.any(Object) }),
    );
    // A second edit of the one record is a duplicate target, in this call or a later one.
    const again = await validateMixed(
      [{ ref: "t", kind: "invoicing_settings", action: "edit", fields: { label: "Other" } }],
      out.accepted,
    );
    expect(again.errors).toEqual([{ ref: "t", code: "duplicate_target" }]);
  });

  it("refuses an id field that names a work log add staged in the change set, by its ref", async () => {
    const out = await validateMixed(
      [
        { ref: "inv", kind: "invoice", action: "add", fields: { label: "x", ids: ["ref:wl-1"] } },
        { ref: "wl-1", kind: "work_log", action: "add", fields: { label: "y", hours: 1 } },
        { ref: "inv2", kind: "invoice", action: "add", fields: { label: "x", ids: ["ref:old"] } },
        // A ref of an invoice add is not a work log: the schema refuses it as any non-id.
        { ref: "inv3", kind: "invoice", action: "add", fields: { label: "x", ids: ["ref:inv"] } },
      ],
      [{ ref: "old", kind: "work_log", action: "add", fields: { label: "z", hours: 2 } }],
    );
    expect(out.errors).toEqual([
      { ref: "inv", code: "references_staged_add", field: "ids" },
      { ref: "inv2", code: "references_staged_add", field: "ids" },
      { ref: "inv3", code: "invalid_fields", field: "ids" },
    ]);
  });

  it("reads a list of ids in any order as the set it names (no_change)", async () => {
    live.set(uuid(7), { etag: ETAG_T1, prior: { ids: [uuid(1), uuid(2)] } });
    const out = await validateMixed([
      {
        ref: "same",
        kind: "invoice",
        action: "edit",
        targetId: uuid(7),
        fields: { ids: [uuid(2), uuid(1), uuid(2)] },
      },
    ]);
    expect(out.errors).toEqual([{ ref: "same", code: "no_change" }]);
    const changed = await validateMixed([
      { ref: "c", kind: "invoice", action: "edit", targetId: uuid(7), fields: { ids: [uuid(2)] } },
    ]);
    expect(changed.errors).toEqual([]);
  });

  it("passes the review context to project for every action, with one scope over all rows", async () => {
    live.set(uuid(7), { etag: ETAG_T1, prior: { ids: [uuid(1)] } });
    const rows: Array<StagedChange> = [
      { ref: "a", kind: "invoice", action: "add", fields: { label: "x", ids: [uuid(1)] } },
      { ref: "d", kind: "invoice", action: "delete", targetId: uuid(7), baseEtag: ETAG_T1 },
    ];
    await previewChanges(mixed, m, OWNER, rows);
    expect(withIds.reviewContext).toHaveBeenCalledTimes(2);
    const scopes = withIds.reviewContext.mock.calls.map((call) => call[4]);
    // One scope for the whole preview: reads the rows share are made once.
    expect(scopes[0]).toBe(scopes[1]);
    expect(scopes[0]?.changes).toEqual(rows);
    expect(fake.project).toHaveBeenNthCalledWith(1, expect.objectContaining({ ref: "a" }), null, {
      total: 12.5,
    });
    expect(fake.project).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ ref: "d" }),
      { ids: [uuid(1)] },
      { total: 12.5 },
    );
  });

  describe("an entry named twice, or named and deleted, in one change set", () => {
    it("refuses a second claim of an entry, in this call or after an earlier chunk", async () => {
      const out = await validateMixed([claim("one", [uuid(1)]), claim("two", [uuid(2), uuid(1)])]);
      expect(out.errors).toEqual([{ ref: "two", code: "entry_linked", field: "ids" }]);
      expect(out.accepted.map((c) => c.ref)).toEqual(["one"]);
      const later = await validateMixed([claim("three", [uuid(1)])], out.accepted);
      expect(later.errors).toEqual([{ ref: "three", code: "entry_linked", field: "ids" }]);
      // Another entry is free to claim.
      const other = await validateMixed([claim("four", [uuid(3)])], out.accepted);
      expect(other.errors).toEqual([]);
    });

    it("does not count a refused row's claim", async () => {
      // "bad" fails its schema (no label), so its entry is still free for "good".
      const out = await validateMixed([
        { ref: "bad", kind: "invoice", action: "add", fields: { ids: [uuid(1)] } },
        claim("good", [uuid(1)]),
      ]);
      expect(out.errors.map((e) => e.ref)).toEqual(["bad"]);
      expect(out.accepted.map((c) => c.ref)).toEqual(["good"]);
    });

    it("refuses a claim of an entry the set deletes, and the delete of an entry the set claims", async () => {
      live.set(uuid(2), { etag: ETAG_T1, prior: { label: "Other", hours: 1, note: null } });
      const out = await validateMixed([
        { ref: "del", kind: "work_log", action: "delete", targetId: uuid(1) },
        claim("inv", [uuid(1)]),
        claim("inv2", [uuid(2)]),
        { ref: "del2", kind: "work_log", action: "delete", targetId: uuid(2) },
      ]);
      expect(out.errors).toEqual([
        { ref: "inv", code: "invalid_fields", field: "ids" },
        { ref: "del2", code: "locked" },
      ]);
      expect(out.accepted.map((c) => c.ref)).toEqual(["del", "inv2"]);
    });

    it("lets a work log edit and a claim of the same entry through (the edit is saved first)", async () => {
      const out = await validateMixed([
        { ref: "ed", kind: "work_log", action: "edit", targetId: uuid(1), fields: { hours: 5 } },
        claim("inv", [uuid(1)]),
      ]);
      expect(out.errors).toEqual([]);
    });
  });

  describe("a rule rechecked at review and commit (ChangeHandler.recheck)", () => {
    const recheck = vi.fn(
      async (
        _m: EntityManager,
        _u: string,
        change: StagedChange,
        _scope: ChangeScope,
      ): Promise<FieldsRefusal | null> =>
        change.ref === "taken" ? { field: "ids", code: "entry_linked" } : null,
    );
    const rechecking: ChangeHandlers = { ...mixed, invoice: { ...withIds, recheck } };
    const taken: StagedChange = {
      ref: "taken",
      kind: "invoice",
      action: "add",
      fields: { label: "x", ids: [uuid(1)] },
    };
    const fine: StagedChange = { ...taken, ref: "fine" };

    it("flags at review an add whose entry another invoice took since staging", async () => {
      const out = await previewChanges(rechecking, m, OWNER, [fine, taken]);
      expect(out.map((r) => [r.ref, r.status, r.code])).toEqual([
        ["fine", "ready", undefined],
        ["taken", "conflict", "entry_linked"],
      ]);
      expect(recheck).toHaveBeenCalledTimes(2);
    });

    it("rechecks an edit only once its record is as staged, and never a delete", async () => {
      live.set(uuid(7), { etag: ETAG_T1, prior: { ids: [uuid(2)] } });
      const editRow: StagedChange = {
        ref: "taken",
        kind: "invoice",
        action: "edit",
        targetId: uuid(7),
        baseEtag: ETAG_T1,
        fields: { ids: [uuid(1)] },
      };
      const out = await previewChanges(rechecking, m, OWNER, [
        editRow,
        { ref: "gone", kind: "invoice", action: "delete", targetId: uuid(7), baseEtag: ETAG_T1 },
      ]);
      expect(out.map((r) => [r.ref, r.status, r.code])).toEqual([
        ["taken", "conflict", "entry_linked"],
        ["gone", "ready", undefined],
      ]);
      expect(recheck).toHaveBeenCalledTimes(1);
    });

    it("refuses the commit before writing anything", async () => {
      const error = await caught(
        applyChanges(rechecking, m, OWNER, [fine, taken]),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "taken", code: "entry_linked" }],
      });
      expect(calls).toEqual([]);
    });
  });

  it("settles each undo entry once the commit's last write is done", async () => {
    live.set(OWNER, { etag: ETAG_T1, prior: { label: "Old" } });
    const settleUndo = vi.fn(async (_m: EntityManager, _u: string, undo: UndoEntry) => {
      calls.push(`settle:${undo.ref}`);
      return { ...undo, writtenEtag: ETAG_T1 };
    });
    const settling: ChangeHandlers = { ...mixed, invoicing_settings: { ...singleton, settleUndo } };
    const undo = await applyChanges(settling, m, OWNER, [
      { ref: "a", kind: "invoice", action: "add", fields: { label: "x", ids: [uuid(1)] } },
      {
        ref: "s",
        kind: "invoicing_settings",
        action: "edit",
        targetId: OWNER,
        baseEtag: ETAG_T1,
        fields: { label: "New" },
        prior: { label: "Old" },
      },
    ]);
    // The settings edit goes first, but it is settled after the invoice add is written.
    expect(calls).toEqual([`edit:${OWNER}`, "add", "settle:s"]);
    expect(undo.map((u) => [u.ref, u.writtenEtag])).toEqual([
      ["s", ETAG_T1],
      ["a", ETAG_T2],
    ]);
  });

  it("applies a lower commit order first, then adds, edits and deletes", async () => {
    live.set(OWNER, { etag: ETAG_T1, prior: { label: "Old" } });
    await applyChanges(mixed, m, OWNER, [
      { ref: "a", kind: "invoice", action: "add", fields: { label: "x", ids: [uuid(1)] } },
      {
        ref: "s",
        kind: "invoicing_settings",
        action: "edit",
        targetId: OWNER,
        baseEtag: ETAG_T1,
        fields: { label: "New" },
        prior: { label: "Old" },
      },
    ]);
    expect(calls).toEqual([`edit:${OWNER}`, "add"]);
  });
});

/** A ticked change as orderForCommit reads it: its ref, kind and action. */
const row = (
  ref: string,
  kind: StagedChange["kind"],
  action: StagedChange["action"],
): StagedChange => ({
  ref,
  kind,
  action,
});

describe("orderForCommit", () => {
  it("saves a batch kind's changes of one order and action together, balances last", () => {
    // An agent alternating balance adds with work log adds, a goal add and edits among them.
    const ticked = [
      row("b1", "balance", "add"),
      row("w1", "work_log", "add"),
      row("be1", "balance", "edit"),
      row("b2", "balance", "add"),
      row("acc", "account", "edit"),
      row("w2", "work_log", "add"),
      row("g1", "savings_goal", "add"),
      row("b3", "balance", "add"),
      row("we1", "work_log", "edit"),
      row("be2", "balance", "edit"),
      row("bd1", "balance", "delete"),
      row("inv", "invoice", "add"),
    ];
    // The account edit first (order -1); at order 0 the adds, the work log adds together ahead of
    // the goal add, then the work log edit; the invoice (order 1); and last the balances, which
    // lock their accounts, in their own adds, edits and deletes, each as staged.
    expect(orderForCommit(CHANGE_HANDLERS_FOR_TESTS, ticked).map((c) => c.ref)).toEqual([
      "acc",
      "w1",
      "w2",
      "g1",
      "we1",
      "inv",
      "b1",
      "b2",
      "b3",
      "be1",
      "be2",
      "bd1",
    ]);
  });

  it("leaves a set with no batch kind in the order staged within each order and action", () => {
    const ticked = [
      row("g2", "savings_goal", "edit"),
      row("t1", "tax_record", "add"),
      row("g1", "savings_goal", "add"),
    ];
    expect(orderForCommit(CHANGE_HANDLERS_FOR_TESTS, ticked).map((c) => c.ref)).toEqual([
      "t1",
      "g1",
      "g2",
    ]);
  });

  it("moves balances and batched adds only past the kinds checked to share nothing with them", () => {
    // orderForCommit moves balance changes after every kind at commitOrder 0 or later, and work
    // log, Self Assessment and budget adds ahead of the other adds at order 0; orderForUndo moves
    // balance entries the same way. That is safe only while no write or undo of the kinds passed
    // reads or writes month-end values or an account's balance or version, or what the batched
    // adds write or read (see orderForCommit). A kind added at those orders, a lock on another
    // kind, or a batch hook on another kind, must be checked against that rule before these lists
    // grow.
    const handlers = Object.values(CHANGE_HANDLERS_FOR_TESTS);
    const locking = handlers.filter((h) => h.locksLate).map((h) => h.kind);
    expect(locking).toEqual(["balance"]);
    // The kinds whose writes lock accounts, locked together in id order (LocksForWrites): a kind
    // added here must name every account its writes and undos lock.
    const lockingAccounts = handlers.filter((h) => h.lockedAccounts).map((h) => h.kind);
    expect(lockingAccounts.sort()).toEqual(["account", "balance"]);
    const passed = handlers.filter((h) => (h.commitOrder ?? 0) >= 0).map((h) => h.kind);
    // pay_hours_entry (order 2, alone there) writes only the hours log and the profile's pay;
    // debt_payoff_goal writes only account goals and reads an account's id and type;
    // business_cost and business_payment write only the business's own costs and payments;
    // check_in writes only the month's check-in, and reads balances before anything is written.
    expect(passed.sort()).toEqual([
      "balance",
      "budget_entry",
      "business_cost",
      "business_payment",
      "check_in",
      "debt_payoff_goal",
      "invoice",
      "pay_hours_entry",
      "profile_finance",
      "retirement_plan",
      "savings_goal",
      "tax_record",
      "work_log",
    ]);
    const batching = handlers
      .filter((h) => h.applyAdds || h.applyEdits || h.applyDeletes || h.revertBatch)
      .map((h) => h.kind)
      .sort();
    expect(batching).toEqual([
      "balance",
      "budget_entry",
      "pay_hours_entry",
      "tax_record",
      "work_log",
    ]);
    // Work log, Self Assessment and budget changes batch their adds only (and undo only adds in a
    // batch): the moves checked are those of adds at order 0, which none of those kinds' adds
    // reads or writes (see orderForCommit).
    for (const kind of ["work_log", "tax_record", "budget_entry", "pay_hours_entry"] as const) {
      const handler = CHANGE_HANDLERS_FOR_TESTS[kind];
      expect([!!handler?.applyAdds, !!handler?.applyEdits, !!handler?.applyDeletes]).toEqual([
        true,
        false,
        false,
      ]);
      expect(handler?.revertsInBatch).toEqual(["add"]);
    }
  });
});

/** An undo entry as orderForUndo reads it: its ref, kind and action. */
const undoEntry = (
  ref: string,
  kind: UndoEntry["kind"],
  action: UndoEntry["action"],
): UndoEntry => ({ ref, kind, action, targetId: ref, writtenEtag: null, snapshot: null });

/** The refs of `entries` in the order the undo takes them. */
const refs = (entries: Array<UndoEntry>) =>
  orderForUndo(CHANGE_HANDLERS_FOR_TESTS, entries).map((e) => e.ref);

describe("orderForUndo", () => {
  it("undoes in reverse, the balances after every kind at their order or later", () => {
    // As this commit saves them (orderForCommit): balances last. The undo takes the invoice,
    // then order 0 in reverse, then the balances in reverse, and the account edit (order -1),
    // which a balance add on its account can need, after them.
    const committed = [
      undoEntry("acc", "account", "edit"),
      undoEntry("w1", "work_log", "add"),
      undoEntry("g1", "savings_goal", "add"),
      undoEntry("inv", "invoice", "add"),
      undoEntry("b1", "balance", "add"),
      undoEntry("bd1", "balance", "delete"),
    ];
    expect(refs(committed)).toEqual(["inv", "g1", "w1", "bd1", "b1", "acc"]);
  });

  it("puts the balances of a set committed in the earlier order at the same place", () => {
    // Before balances went last, a commit saved them first among their order and action.
    const committed = [
      undoEntry("acc", "account", "edit"),
      undoEntry("b1", "balance", "add"),
      undoEntry("w1", "work_log", "add"),
      undoEntry("be1", "balance", "edit"),
      undoEntry("we1", "work_log", "edit"),
      undoEntry("inv", "invoice", "add"),
    ];
    expect(refs(committed)).toEqual(["inv", "we1", "w1", "be1", "b1", "acc"]);
  });

  it("keeps the reverse of a set with no kind that locks", () => {
    const committed = [
      undoEntry("acc", "account", "edit"),
      undoEntry("w1", "work_log", "add"),
      undoEntry("g1", "savings_goal", "edit"),
    ];
    expect(refs(committed)).toEqual(["g1", "w1", "acc"]);
  });
});
