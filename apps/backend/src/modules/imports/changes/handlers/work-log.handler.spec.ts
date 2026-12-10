import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { StagedChange } from "../../../../entities/import-batch.entity";
import { Invoice } from "../../../../entities/invoice.entity";
import { WorkLogEntry } from "../../../../entities/work-log-entry.entity";
import { workLogHandler } from "./work-log.handler";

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

/** A manager whose work log and invoice repositories answer `exists` as told. */
function restoreManager(opts: { idInUse: boolean; invoiceIsUsers: boolean }) {
  const insert = vi.fn(async () => ({}));
  const workLogs = { exists: vi.fn(async () => opts.idInUse), insert };
  const invoices = { exists: vi.fn(async () => opts.invoiceIsUsers) };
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

  it("keeps a snapshot whose id is in use again, inserting nothing", async () => {
    const { em, insert } = restoreManager({ idInUse: true, invoiceIsUsers: true });
    expect(await workLogHandler.restore(em, OWNER, snapshot)).toBe("kept");
    expect(insert).not.toHaveBeenCalled();
  });

  it("restores with the same id and creation time, and the invoice link while it is the user's", async () => {
    const { em, insert, invoices } = restoreManager({ idInUse: false, invoiceIsUsers: true });
    expect(await workLogHandler.restore(em, OWNER, snapshot)).toBe("restored");
    expect(invoices.exists).toHaveBeenCalledWith({ where: { id: uuid(2), userId: OWNER } });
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

  it("drops the invoice link when the invoice is gone or another user's", async () => {
    const { em, insert } = restoreManager({ idInUse: false, invoiceIsUsers: false });
    await workLogHandler.restore(em, OWNER, snapshot);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ invoiceId: null }));
  });

  it("refuses a snapshot that does not parse", async () => {
    const { em, insert } = restoreManager({ idInUse: false, invoiceIsUsers: true });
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
