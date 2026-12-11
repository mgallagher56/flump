import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { ZodError } from "zod";
import type { StagedChange } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { workLogHandler } from "./work-log-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const OWNER = ["user", "wl"].join("-");

const validAdd = { date: "2026-12-01", description: "Logo design", hoursWorked: 2, hourlyRate: 40 };

describe("work log change schemas (the app's own strict request schemas)", () => {
  it.each(["userId", "invoiceId", "amount", "id"])("refuses %s on an add", (key) => {
    const parsed = workLogHandler.addSchema?.safeParse({ ...validAdd, [key]: uuid(1) });
    expect(parsed?.success).toBe(false);
    expect(parsed?.error?.issues[0]?.code).toBe("unrecognized_keys");
  });

  it.each(["userId", "invoiceId", "amount"])("refuses %s on an edit", (key) => {
    const parsed = workLogHandler.editSchema?.safeParse({ hoursWorked: 1, [key]: 5 });
    expect(parsed?.success).toBe(false);
    expect(parsed?.error?.issues[0]?.code).toBe("unrecognized_keys");
  });

  it("accepts a valid add and trims its description", () => {
    const parsed = workLogHandler.addSchema?.safeParse({ ...validAdd, description: "  Logo  " });
    expect(parsed?.success).toBe(true);
    expect(parsed?.data).toMatchObject({ description: "Logo" });
  });

  it("refuses a snapshot with an extra key", () => {
    const snapshot = {
      id: uuid(1),
      date: "2026-12-01",
      description: "Logo",
      hoursWorked: 2,
      hourlyRate: 40,
      amount: 80,
      clientName: null,
      incomeSource: "self-employed",
      invoiceId: null,
      notes: null,
      createdAt: "2026-12-01T09:00:00.000Z",
    };
    expect(workLogHandler.snapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(workLogHandler.snapshotSchema.safeParse({ ...snapshot, userId: "x" }).success).toBe(
      false,
    );
  });
});

describe("workLogHandler.project", () => {
  const live = {
    date: "2026-11-30",
    description: "Live title",
    hoursWorked: 3,
    hourlyRate: 50,
    amount: 150,
    clientName: "Acme",
    incomeSource: "self-employed",
    notes: null,
  };

  it("shows an add's fields with the amount the form would store", () => {
    const change: StagedChange = {
      ref: "a",
      kind: "work_log",
      action: "add",
      fields: { date: "2026-12-01", description: "Site visit", hoursWorked: 7.5, hourlyRate: 42.5 },
    };
    const out = workLogHandler.project(change, null);
    expect(out.title).toBe("Site visit");
    expect(out.fields).toEqual([
      { name: "date", before: null, after: "2026-12-01", format: "date" },
      { name: "description", before: null, after: "Site visit", format: "text" },
      { name: "hoursWorked", before: null, after: 7.5, format: "number" },
      { name: "hourlyRate", before: null, after: 42.5, format: "money" },
      // 7.5 h x £42.50 = £318.75 exactly.
      { name: "amount", before: null, after: 318.75, format: "money" },
    ]);
  });

  it("shows only an edit's changed fields, now and after, with the new amount", () => {
    const change: StagedChange = {
      ref: "e",
      kind: "work_log",
      action: "edit",
      targetId: uuid(1),
      fields: { hoursWorked: 2.25 },
      prior: { ...live, description: "Staged title" },
    };
    const out = workLogHandler.project(change, live);
    // Titles come from the live record when there is one.
    expect(out.title).toBe("Live title");
    expect(out.fields).toEqual([
      { name: "hoursWorked", before: 3, after: 2.25, format: "number" },
      // 2.25 h x £50.00 (the live rate) = £112.50.
      { name: "amount", before: 150, after: 112.5, format: "money" },
    ]);
  });

  it("adds no amount row to an edit that changes neither hours nor rate", () => {
    const change: StagedChange = {
      ref: "e",
      kind: "work_log",
      action: "edit",
      targetId: uuid(1),
      fields: { notes: "Paid late" },
    };
    expect(workLogHandler.project(change, live).fields).toEqual([
      { name: "notes", before: null, after: "Paid late", format: "text" },
    ]);
  });

  it("titles a delete from the live record and shows every field going", () => {
    const change: StagedChange = {
      ref: "d",
      kind: "work_log",
      action: "delete",
      targetId: uuid(1),
      prior: { ...live, description: "Staged title" },
    };
    const out = workLogHandler.project(change, live);
    expect(out.title).toBe("Live title");
    expect(out.fields.map((f) => [f.name, f.before, f.after])).toEqual([
      ["date", "2026-11-30", null],
      ["description", "Live title", null],
      ["hoursWorked", 3, null],
      ["hourlyRate", 50, null],
      ["clientName", "Acme", null],
      ["incomeSource", "self-employed", null],
      ["notes", null, null],
      ["amount", 150, null],
    ]);
  });

  it("falls back to the staged prior when the record is gone", () => {
    const change: StagedChange = {
      ref: "d",
      kind: "work_log",
      action: "delete",
      targetId: uuid(1),
      prior: { ...live, description: "Staged title" },
    };
    expect(workLogHandler.project(change, null).title).toBe("Staged title");
  });
});

describe("workLogHandler edit undo data", () => {
  const prior = {
    date: "2026-11-30",
    description: "Design work",
    hoursWorked: 3,
    hourlyRate: 50,
    // Stored before a rounding rule changed: not 3 x 50.
    amount: 149.99,
    clientName: null,
    incomeSource: "self-employed",
    notes: null,
  };

  it("keeps the edited fields' prior values and the stored amount, whatever was edited", () => {
    expect(workLogHandler.editSnapshot(prior, { description: "New" })).toEqual({
      description: "Design work",
      amount: 149.99,
    });
    expect(workLogHandler.editSnapshot(prior, { hoursWorked: 2, notes: "x" })).toEqual({
      hoursWorked: 3,
      notes: null,
      amount: 149.99,
    });
  });

  it("refuses an undo whose snapshot has no amount, before touching the database", async () => {
    const getRepository = vi.fn();
    const em: EntityManager = Object.assign(Object.create(null), { getRepository });
    await expect(
      workLogHandler.undoEdit(em, OWNER, uuid(1), { description: "Design work" }, new Date()),
    ).rejects.toThrow(ZodError);
    expect(getRepository).not.toHaveBeenCalled();
  });
});

interface InvoiceRow {
  id: string;
  userId: string;
  status: string;
}

/**
 * A manager whose work log repository answers `exists` as told and whose invoice repository holds
 * one invoice (or none) and matches `exists` against the where clause.
 */
function restoreManager(opts: { idInUse: boolean; invoice: InvoiceRow | null }) {
  const insert = vi.fn(async () => ({}));
  const workLogs = { exists: vi.fn(async () => opts.idInUse), insert };
  const invoices = {
    // As the database would: a where clause with no status matches an invoice of any status.
    exists: vi.fn(
      async ({ where }: { where: Partial<InvoiceRow> }) =>
        opts.invoice !== null &&
        where.id === opts.invoice.id &&
        where.userId === opts.invoice.userId &&
        (where.status === undefined || where.status === opts.invoice.status),
    ),
  };
  const em: EntityManager = Object.assign(Object.create(null), {
    getRepository: (target: unknown) => (target === WorkLogEntry ? workLogs : invoices),
  });
  return { em, insert, invoices };
}

describe("workLogHandler.restore", () => {
  const snapshot = {
    id: uuid(1),
    date: "2026-12-01",
    description: "Logo",
    hoursWorked: 2,
    hourlyRate: 40,
    amount: 80,
    clientName: null,
    incomeSource: "self-employed" as const,
    invoiceId: uuid(2),
    notes: null,
    createdAt: "2026-12-01T09:00:00.000Z",
  };

  const voidInvoice: InvoiceRow = { id: uuid(2), userId: OWNER, status: "void" };

  it("keeps a snapshot whose id is in use again, inserting nothing", async () => {
    const { em, insert } = restoreManager({ idInUse: true, invoice: voidInvoice });
    expect(await workLogHandler.restore(em, OWNER, snapshot)).toBe("kept");
    expect(insert).not.toHaveBeenCalled();
  });

  it("restores with the same id and creation time, and the link to the user's void invoice", async () => {
    const { em, insert, invoices } = restoreManager({ idInUse: false, invoice: voidInvoice });
    expect(await workLogHandler.restore(em, OWNER, snapshot)).toBe("restored");
    expect(invoices.exists).toHaveBeenCalledWith({
      where: { id: uuid(2), userId: OWNER, status: "void" },
    });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: uuid(1),
        userId: OWNER,
        invoiceId: uuid(2),
        amount: 80,
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
      }),
    );
  });

  it.each<[string, InvoiceRow | null]>([
    ["gone", null],
    ["another user's", { ...voidInvoice, userId: "someone-else" }],
    ["no longer void (draft)", { ...voidInvoice, status: "draft" }],
    ["no longer void (issued)", { ...voidInvoice, status: "issued" }],
  ])("drops the invoice link when the invoice is %s", async (_label, invoice) => {
    const { em, insert } = restoreManager({ idInUse: false, invoice });
    expect(await workLogHandler.restore(em, OWNER, snapshot)).toBe("restored");
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ invoiceId: null }));
  });

  it("refuses a snapshot that does not parse", async () => {
    const { em, insert } = restoreManager({ idInUse: false, invoice: voidInvoice });
    await expect(
      workLogHandler.restore(em, OWNER, { ...snapshot, hoursWorked: -1 }),
    ).rejects.toThrow();
    expect(insert).not.toHaveBeenCalled();
  });
});

/** A manager that holds one work log row and answers its invoice's status as told. */
function loadManager(row: { id: string }, invoiceStatus: string | null): EntityManager {
  const em: EntityManager = Object.assign(Object.create(null), {
    getRepository: (target: unknown) =>
      target === Invoice
        ? { findOne: async () => (invoiceStatus ? { status: invoiceStatus } : null) }
        : {
            findOne: async ({ where }: { where: { id: string } }) =>
              where.id === row.id ? row : null,
          },
  });
  return em;
}

describe("workLogHandler.loadForStage", () => {
  const row = {
    id: uuid(1),
    userId: OWNER,
    date: "2026-12-01",
    description: "Logo",
    hoursWorked: 2,
    hourlyRate: 40,
    amount: 80,
    clientName: null,
    incomeSource: "self-employed",
    invoiceId: uuid(2),
    notes: null,
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    updatedAt: new Date("2026-12-02T09:00:00.123Z"),
  };
  it("returns the version, the reviewable fields, and no block on a void invoice", async () => {
    expect(await workLogHandler.loadForStage(loadManager(row, "void"), OWNER, uuid(1))).toEqual({
      etag: '"2026-12-02T09:00:00.123Z"',
      prior: {
        date: "2026-12-01",
        description: "Logo",
        hoursWorked: 2,
        hourlyRate: 40,
        amount: 80,
        clientName: null,
        incomeSource: "self-employed",
        notes: null,
      },
    });
  });

  it("is blocked while the entry is on a live invoice", async () => {
    const load = await workLogHandler.loadForStage(loadManager(row, "issued"), OWNER, uuid(1));
    expect(load?.blocked).toBe("locked");
  });

  it("is null for an id the user does not have", async () => {
    expect(await workLogHandler.loadForStage(loadManager(row, null), OWNER, uuid(9))).toBeNull();
  });
});

const SETTLE_WRITTEN = new Date("2026-12-02T09:00:00.123Z");
const SETTLE_LATER = new Date("2026-12-02T09:00:01.456Z");

/** A work log undo entry the commit wrote at SETTLE_WRITTEN. */
const undoEntry = (action: "add" | "edit" | "delete") => ({
  ref: "wl",
  kind: "work_log" as const,
  action,
  targetId: uuid(1),
  writtenEtag: action === "delete" ? null : `"${SETTLE_WRITTEN.toISOString()}"`,
  snapshot: action === "edit" ? { hoursWorked: 2, amount: 80 } : null,
});

/** A manager whose work log entry 1 of OWNER is at `updatedAt` (gone when null). */
const managerAt = (updatedAt: Date | null) => {
  const findOne = vi.fn(async ({ where }: { where: { id: string; userId: string } }) =>
    updatedAt && where.id === uuid(1) && where.userId === OWNER ? { id: uuid(1), updatedAt } : null,
  );
  const em: EntityManager = Object.assign(Object.create(null), {
    getRepository: () => ({ findOne }),
  });
  return { em, findOne };
};

const settle = (em: EntityManager, undo: ReturnType<typeof undoEntry>) => {
  const fn = workLogHandler.settleUndo;
  if (!fn) {
    throw new Error("workLogHandler has no settleUndo");
  }
  return fn(em, OWNER, undo);
};

describe("workLogHandler.settleUndo", () => {
  it("takes the entry's version at the end of the commit when a later write of the commit moved it", async () => {
    const { em } = managerAt(SETTLE_LATER);
    expect(await settle(em, undoEntry("edit"))).toEqual({
      ...undoEntry("edit"),
      writtenEtag: '"2026-12-02T09:00:01.456Z"',
    });
  });

  it("keeps the entry as it is when the version is still the one written", async () => {
    const { em } = managerAt(SETTLE_WRITTEN);
    expect(await settle(em, undoEntry("edit"))).toEqual(undoEntry("edit"));
  });

  it("keeps a delete without reading anything, and an entry that is gone as it is", async () => {
    const reading = managerAt(SETTLE_LATER);
    expect(await settle(reading.em, undoEntry("delete"))).toEqual(undoEntry("delete"));
    expect(reading.findOne).not.toHaveBeenCalled();
    expect(await settle(managerAt(null).em, undoEntry("add"))).toEqual(undoEntry("add"));
  });
});
