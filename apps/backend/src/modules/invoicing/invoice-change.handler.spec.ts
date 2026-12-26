import { etagFor } from "@flump/api-contract";
import { PreconditionFailedException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  confirmationOf,
  namesUnreadField,
  newChangeScope,
  priorForEdit,
} from "../../changes/change-handler";
import { ABSENT_VERSION } from "../../changes/change-handler";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { invoiceHandler } from "./invoice-change.handler";
import { defaultDueDate } from "./invoice-writes";
import { invoicingSettingsHandler } from "./invoicing-settings-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const OWNER = ["user", "inv"].join("-");

const takes = (fields: JsonObject) => invoiceHandler.editSchema?.safeParse(fields).success;

const validAdd = {
  workLogEntryIds: [uuid(1)],
  clientName: "Acme Ltd",
  issueDate: "2026-02-01",
};

describe("draft invoice commit order", () => {
  it("saves drafts after work log changes (0) and after the invoicing settings", () => {
    expect(invoiceHandler.commitOrder).toBeGreaterThan(0);
    expect(invoicingSettingsHandler.commitOrder ?? 0).toBeLessThan(invoiceHandler.commitOrder ?? 0);
  });
});

describe("draft invoice change schemas (the app's own strict request schemas)", () => {
  it.each(["userId", "status", "paidDate", "taxRecordId", "total"])(
    "refuses %s on an add",
    (key) => {
      const parsed = invoiceHandler.addSchema?.safeParse({ ...validAdd, [key]: "x" });
      expect(parsed?.success).toBe(false);
      expect(parsed?.error?.issues[0]?.code).toBe("unrecognized_keys");
    },
  );

  it("takes issued, or paid with a date, on an edit, and never void or draft", () => {
    expect(takes({ status: "issued" })).toBe(true);
    expect(takes({ status: "paid", paidDate: "2026-02-10" })).toBe(true);
    expect(takes({ status: "paid" })).toBe(false);
    expect(takes({ status: "issued", paidDate: "2026-02-10" })).toBe(false);
    expect(takes({ paidDate: "2026-02-10" })).toBe(false);
    expect(takes({ status: "void" })).toBe(false);
    expect(takes({ status: "draft" })).toBe(false);
    expect(takes({ status: "issued", taxRecordId: uuid(1) })).toBe(false);
  });

  it("takes an invoice's income to Self Assessment only once it is paid", () => {
    const addToSelfAssessment = true;
    expect(takes({ addToSelfAssessment })).toBe(true);
    expect(takes({ status: "paid", paidDate: "2026-02-10", addToSelfAssessment })).toBe(true);
    expect(takes({ status: "issued", addToSelfAssessment })).toBe(false);
    expect(takes({ addToSelfAssessment: false })).toBe(false);
  });

  it("refuses a draft with no work log entries, as the form does", () => {
    expect(invoiceHandler.addSchema?.safeParse({ ...validAdd, workLogEntryIds: [] }).success).toBe(
      false,
    );
  });

  it("names the work log ids an agent sends as an id field of the work log kind", () => {
    expect(invoiceHandler.idFields).toEqual({ workLogEntryIds: "work_log" });
    expect(invoiceHandler.shortIdKind).toBe("inv");
  });
});

describe("defaultDueDate (calendar arithmetic, no clock)", () => {
  it.each([
    // [issue date, terms, due date], by hand on the calendar
    ["2026-02-01", 30, "2026-03-03"], // February 2026 has 28 days: 27 left + 3 into March
    ["2026-12-15", 30, "2027-01-14"], // 16 days to 31 Dec, 14 into January
    ["2028-02-28", 1, "2028-02-29"], // 2028 is a leap year
    ["2026-03-29", 0, "2026-03-29"], // no terms: the issue date (also the day the clocks change)
  ] as const)("%s plus %i days is %s", (issue, terms, due) => {
    expect(defaultDueDate(issue, terms)).toBe(due);
  });
});

describe("the invoice number an agent may set", () => {
  const fields = {
    workLogEntryIds: ["00000000-0000-4000-8000-000000000001"],
    clientName: "Acme Ltd",
    issueDate: "2026-02-01",
  };

  it("takes a number on a new draft and on an edit, by the form's own rule for one", () => {
    expect(invoiceHandler.addSchema?.safeParse(fields).success).toBe(true);
    expect(invoiceHandler.addSchema?.safeParse({ ...fields, invoiceNumber: "A-1" }).success).toBe(
      true,
    );
    expect(invoiceHandler.addSchema?.safeParse({ ...fields, invoiceNumber: " " }).success).toBe(
      false,
    );
    expect(invoiceHandler.editSchema?.safeParse({ clientName: "Acme" }).success).toBe(true);
    expect(invoiceHandler.editSchema?.safeParse({ invoiceNumber: "A-1" }).success).toBe(true);
    expect(invoiceHandler.editSchema?.safeParse({ invoiceNumber: "" }).success).toBe(false);
  });
});

describe("invoiceHandler.project", () => {
  const live = {
    invoiceNumber: "INV-0007",
    status: "draft",
    clientName: "Acme Ltd",
    clientEmail: null,
    clientAddress: null,
    issueDate: "2026-02-01",
    dueDate: "2026-03-03",
    vatRatePct: null,
    notes: null,
    workLogEntryIds: [uuid(1), uuid(2)],
    lineCount: 2,
    subtotal: 427.75,
    vatAmount: 0,
    total: 427.75,
  };

  it("titles an edit and a delete by number and client, and shows the new totals", () => {
    const change: StagedChange = {
      ref: "e",
      kind: "invoice",
      action: "edit",
      targetId: uuid(9),
      fields: { vatRatePct: 20 },
      prior: live,
    };
    // By hand: VAT 20% of £427.75 = £85.55; total £427.75 + £85.55 = £513.30.
    const out = invoiceHandler.project(change, live, {
      lineCount: 2,
      subtotal: 427.75,
      vatAmount: 85.55,
      total: 513.3,
    });
    expect(out.title).toBe("INV-0007: Acme Ltd");
    expect(out.fields).toEqual([
      { name: "vatRatePct", before: null, after: 20, format: "number" },
      { name: "subtotal", before: 427.75, after: 427.75, format: "money" },
      { name: "vatAmount", before: 0, after: 85.55, format: "money" },
      { name: "total", before: 427.75, after: 513.3, format: "money" },
    ]);
    const deleted = invoiceHandler.project(
      { ...change, action: "delete", fields: undefined },
      live,
    );
    expect(deleted.title).toBe("INV-0007: Acme Ltd");
    expect(deleted.fields.map((f) => [f.name, f.before, f.after])).toContainEqual([
      "total",
      427.75,
      null,
    ]);
  });

  it("shows the entries a draft holds before and after an edit that swaps one, at the same count", () => {
    const change: StagedChange = {
      ref: "e",
      kind: "invoice",
      action: "edit",
      targetId: uuid(9),
      fields: { workLogEntryIds: [uuid(1), uuid(3)] },
      prior: live,
    };
    const out = invoiceHandler.project(change, live, {
      entriesBefore: "2026-01-20 Design work\n2026-01-21 Logo sketches",
      entriesAfter: "2026-01-20 Design work\n2026-02-03 Build the API",
      lineCount: 2,
      subtotal: 427.75,
      vatAmount: 0,
      total: 427.75,
    });
    expect(out.fields.slice(0, 2)).toEqual([
      {
        name: "workLogEntries",
        before: "2026-01-20 Design work\n2026-01-21 Logo sketches",
        after: "2026-01-20 Design work\n2026-02-03 Build the API",
        format: "entries",
      },
      { name: "lineCount", before: 2, after: 2, format: "number" },
    ]);
    const deleted = invoiceHandler.project(
      { ...change, action: "delete", fields: undefined },
      live,
      {
        entriesBefore: "2026-01-20 Design work",
      },
    );
    expect(deleted.fields.find((f) => f.name === "workLogEntries")).toEqual({
      name: "workLogEntries",
      before: "2026-01-20 Design work",
      after: null,
      format: "entries",
    });
  });

  it("leaves totals out of an edit that changes neither entries nor VAT", () => {
    const change: StagedChange = {
      ref: "e",
      kind: "invoice",
      action: "edit",
      targetId: uuid(9),
      fields: { notes: "Pay by transfer" },
      prior: live,
    };
    expect(invoiceHandler.project(change, live, null).fields).toEqual([
      { name: "notes", before: null, after: "Pay by transfer", format: "text" },
    ]);
  });
});

const workLog = (n: number, hoursWorked: number, amount: number) =>
  Object.assign(new WorkLogEntry(), {
    id: uuid(n),
    invoiceId: null,
    hoursWorked,
    amount,
    date: "2026-01-20",
    description: `Entry ${n}`,
  });

const addOf = (ref: string, ids: Array<string>): StagedChange => ({
  ref,
  kind: "invoice",
  action: "add",
  fields: { workLogEntryIds: ids, clientName: "Acme Ltd", issueDate: "2026-02-01" },
});

describe("invoiceHandler.reviewContext (one scope per review)", () => {
  it("reads the entries of every invoice row in one query and the settings once", async () => {
    const rows = [workLog(1, 2, 80), workLog(2, 1.5, 60), workLog(3, 1, 40)];
    const find = vi.fn(async () => rows);
    const findOne = vi.fn(async () => settingsRow({ defaultPaymentTermsDays: 14 }));
    const getRepository = vi.fn((entity: unknown) =>
      entity === InvoicingSettings ? { findOne } : entity === WorkLogEntry ? { find } : {},
    );
    const manager: EntityManager = Object.assign(Object.create(null), { getRepository });
    const adds: Array<StagedChange> = [1, 2, 3].map((n) => ({
      ref: `a${n}`,
      kind: "invoice",
      action: "add",
      fields: { workLogEntryIds: [uuid(n)], clientName: "Acme Ltd", issueDate: "2026-02-01" },
    }));
    const scope = newChangeScope(adds);
    const contexts = [];
    for (const change of adds) {
      contexts.push(await invoiceHandler.reviewContext?.(manager, OWNER, change, null, scope));
    }
    expect(find).toHaveBeenCalledTimes(1);
    expect(findOne).toHaveBeenCalledTimes(1);
    // By hand: 1 Feb 2026 + 14 days of payment terms = 15 Feb 2026; each draft holds one entry.
    expect(contexts.map((c) => [c?.dueDate, c?.subtotal, c?.entriesAfter])).toEqual([
      ["2026-02-15", 80, "2026-01-20 Entry 1"],
      ["2026-02-15", 60, "2026-01-20 Entry 2"],
      ["2026-02-15", 40, "2026-01-20 Entry 3"],
    ]);
  });

  it("rechecks entries at review and commit: gone, on another invoice, or named by an earlier row", async () => {
    const free = workLog(1, 1, 10);
    const taken = Object.assign(workLog(2, 1, 10), { invoiceId: uuid(50) });
    const find = vi.fn(async () => [free, taken]);
    const getRepository = vi.fn(() => ({ find }));
    const manager: EntityManager = Object.assign(Object.create(null), { getRepository });
    const rows = [
      addOf("first", [uuid(1)]),
      addOf("second", [uuid(1)]),
      addOf("other", [uuid(2)]),
      addOf("gone", [uuid(3)]),
    ];
    const scope = newChangeScope(rows);
    const out = [];
    for (const row of rows) {
      out.push(await invoiceHandler.recheck?.(manager, OWNER, row, scope));
    }
    expect(out).toEqual([
      null,
      { field: "workLogEntryIds", code: "entry_linked" },
      { field: "workLogEntryIds", code: "entry_linked" },
      { field: "workLogEntryIds" },
    ]);
    // An edit of the draft that already holds the entry is fine.
    const own: StagedChange = {
      ref: "own",
      kind: "invoice",
      action: "edit",
      targetId: uuid(50),
      fields: { workLogEntryIds: [uuid(2)] },
    };
    expect(await invoiceHandler.recheck?.(manager, OWNER, own, newChangeScope([own]))).toBeNull();
  });

  it("cuts a long description and keeps each entry on one line", async () => {
    const long = Object.assign(workLog(1, 1, 10), {
      description: "Design\nwork for the new   website, phase two of three",
    });
    const find = vi.fn(async () => [long]);
    const getRepository = vi.fn(() => ({ find, findOne: vi.fn(async () => null) }));
    const manager: EntityManager = Object.assign(Object.create(null), { getRepository });
    const change: StagedChange = {
      ref: "a",
      kind: "invoice",
      action: "add",
      fields: { workLogEntryIds: [uuid(1)], clientName: "Acme Ltd", issueDate: "2026-02-01" },
    };
    const context = await invoiceHandler.reviewContext?.(
      manager,
      OWNER,
      change,
      null,
      newChangeScope([change]),
    );
    // Spaces collapse to one: "Design work for the new website, phase two of three" (51
    // characters). Its first 39 end "phase " (the trailing space dropped), then an ellipsis.
    expect(context?.entriesAfter).toBe("2026-01-20 Design work for the new website, phase…");
  });
});

const settingsRow = (over: Partial<InvoicingSettings> = {}) =>
  Object.assign(new InvoicingSettings(), {
    id: uuid(5),
    userId: OWNER,
    defaultHourlyRate: 45,
    businessName: "Studio",
    businessAddress: null,
    businessEmail: null,
    vatNumber: null,
    invoicePrefix: "INV-",
    nextInvoiceSequence: 3,
    defaultPaymentTermsDays: 30,
    createdAt: new Date("2026-01-01T09:00:00.000Z"),
    updatedAt: new Date("2026-01-02T09:00:00.000Z"),
    ...over,
  });

const em = (row: InvoicingSettings | null) => {
  const findOne = vi.fn(async () => row);
  const getRepository = vi.fn((entity: unknown) =>
    entity === InvoicingSettings ? { findOne } : { find: vi.fn(async () => []) },
  );
  const manager: EntityManager = Object.assign(Object.create(null), { getRepository });
  return { manager, findOne };
};

describe("invoicingSettingsHandler", () => {
  it("takes an agent's edit of the business details with the form's rules (owner, 11 Dec)", () => {
    expect(
      invoicingSettingsHandler.editSchema?.parse({
        businessName: "  Studio North Ltd ",
        businessEmail: "billing@studio.example",
        businessAddress: "1 Mill Lane, Leeds",
        vatNumber: null,
      }),
    ).toEqual({
      businessName: "Studio North Ltd",
      businessEmail: "billing@studio.example",
      businessAddress: "1 Mill Lane, Leeds",
      vatNumber: null,
    });
    const bad = invoicingSettingsHandler.editSchema?.safeParse({ businessEmail: "not an email" });
    expect(bad?.error?.issues[0]?.path).toEqual(["businessEmail"]);
  });

  it.each(["businessName", "businessEmail", "businessAddress", "vatNumber"])(
    "needs the business details confirmation for an edit of %s, even to clear it",
    (key) => {
      expect(invoicingSettingsHandler.confirmFields?.confirm).toBe("business_details");
      for (const value of ["Studio Ltd", null]) {
        expect(
          confirmationOf(invoicingSettingsHandler, {
            action: "edit",
            fields: { invoicePrefix: "A-", [key]: value },
          }),
        ).toBe("business_details");
      }
    },
  );

  it("needs no confirmation for an edit of the rate, numbering or terms alone", () => {
    expect(
      confirmationOf(invoicingSettingsHandler, {
        action: "edit",
        fields: {
          defaultHourlyRate: 50,
          invoicePrefix: "A-",
          nextInvoiceSequence: 9,
          defaultPaymentTermsDays: 14,
        },
      }),
    ).toBeNull();
    // Another kind with no confirm fields never needs one, whatever its fields are called.
    expect(
      confirmationOf(invoiceHandler, { action: "edit", fields: { businessName: "x" } }),
    ).toBeNull();
  });

  it("takes an agent's edit of the rate, numbering and payment terms", () => {
    const fields = {
      defaultHourlyRate: 50,
      invoicePrefix: "ACME-",
      nextInvoiceSequence: 9,
      defaultPaymentTermsDays: 14,
    };
    expect(invoicingSettingsHandler.editSchema?.parse(fields)).toEqual(fields);
  });

  it("marks the business details as fields an agent cannot read, and a draft's own number, client email, address and notes", () => {
    expect(invoicingSettingsHandler.unreadFields).toEqual([
      "businessName",
      "businessEmail",
      "businessAddress",
      "vatNumber",
    ]);
    expect(invoiceHandler.unreadFields).toEqual([
      "invoiceNumber",
      "clientEmail",
      "clientAddress",
      "notes",
    ]);
    expect(namesUnreadField(invoiceHandler, { clientName: "Acme", notes: "x" })).toBe(true);
    expect(namesUnreadField(invoiceHandler, { clientName: "Acme" })).toBe(false);
  });

  it("keeps an unread field in a staged edit's prior values only when the edit names it", () => {
    const prior = { businessName: "Studio", vatNumber: "GB123456789", invoicePrefix: "INV-" };
    expect(priorForEdit(invoicingSettingsHandler, prior, { invoicePrefix: "A-" })).toEqual({
      invoicePrefix: "INV-",
    });
    expect(priorForEdit(invoicingSettingsHandler, prior, { vatNumber: null })).toEqual({
      vatNumber: "GB123456789",
      invoicePrefix: "INV-",
    });
  });

  it("is a singleton, edit only, applied first in a commit", () => {
    expect(invoicingSettingsHandler.singleton).toBe(true);
    expect(invoicingSettingsHandler.actions).toEqual(["edit"]);
    expect(invoicingSettingsHandler.addSchema).toBeNull();
    expect(invoicingSettingsHandler.commitOrder).toBeLessThan(0);
  });

  it("loads only the user's own settings, keyed on the user, never on another id", async () => {
    const { manager, findOne } = em(settingsRow());
    expect(await invoicingSettingsHandler.loadForStage(manager, OWNER, uuid(5))).toBeNull();
    expect(findOne).not.toHaveBeenCalled();
    const load = await invoicingSettingsHandler.loadForStage(manager, OWNER, OWNER);
    expect(load?.etag).toBe(etagFor(new Date("2026-01-02T09:00:00.000Z")));
    expect(load?.prior).toMatchObject({ invoicePrefix: "INV-", nextInvoiceSequence: 3 });
    expect(findOne).toHaveBeenCalledWith({ where: { userId: OWNER } });
  });

  it("gives settings never saved the absent version and the form's defaults", async () => {
    const { manager } = em(null);
    const load = await invoicingSettingsHandler.loadForStage(manager, OWNER, OWNER);
    expect(load).toEqual({
      etag: etagFor(ABSENT_VERSION),
      prior: {
        defaultHourlyRate: null,
        businessName: null,
        businessEmail: null,
        businessAddress: null,
        vatNumber: null,
        invoicePrefix: "INV-",
        nextInvoiceSequence: 1,
        defaultPaymentTermsDays: 30,
      },
    });
  });

  it("reads every field of saved settings, the business details too (staging keeps only the edited ones)", async () => {
    const { manager } = em(
      settingsRow({ businessEmail: "studio@example.test", vatNumber: "GB123456789" }),
    );
    const load = await invoicingSettingsHandler.loadForStage(manager, OWNER, OWNER);
    expect(load?.prior).toEqual({
      defaultHourlyRate: 45,
      businessName: "Studio",
      businessEmail: "studio@example.test",
      businessAddress: null,
      vatNumber: "GB123456789",
      invoicePrefix: "INV-",
      nextInvoiceSequence: 3,
      defaultPaymentTermsDays: 30,
    });
  });

  describe("settleUndo", () => {
    const written = new Date("2026-01-02T09:00:00.000Z");
    const moved = new Date("2026-01-02T09:00:05.000Z");
    const undo = (snapshot: JsonObject) => ({
      ref: "set",
      kind: "invoicing_settings" as const,
      action: "edit" as const,
      targetId: OWNER,
      writtenEtag: etagFor(written),
      snapshot,
    });
    const settle = (manager: EntityManager, entry: ReturnType<typeof undo>) => {
      const fn = invoicingSettingsHandler.settleUndo;
      if (!fn) {
        throw new Error("no settleUndo");
      }
      return fn(manager, OWNER, entry);
    };

    it("takes the version at the end of the commit and the floor a draft of the commit left", async () => {
      // The edit wrote 10; a draft of the commit took INV-0010 and left 11.
      const { manager } = em(settingsRow({ updatedAt: moved, nextInvoiceSequence: 11 }));
      expect(await settle(manager, undo({ nextInvoiceSequence: 3, editedSequence: 10 }))).toEqual({
        ...undo({}),
        writtenEtag: etagFor(moved),
        snapshot: { nextInvoiceSequence: 3, sequenceFloor: 11, floorPrefix: "INV-" },
      });
    });

    it("sets the floor from the next number a draft left, though the version did not move", async () => {
      // now() is fixed within the commit, so the draft's save keeps the edit's version.
      const { manager } = em(settingsRow({ updatedAt: written, nextInvoiceSequence: 11 }));
      expect(await settle(manager, undo({ nextInvoiceSequence: 3, editedSequence: 10 }))).toEqual({
        ...undo({}),
        snapshot: { nextInvoiceSequence: 3, sequenceFloor: 11, floorPrefix: "INV-" },
      });
    });

    it("sets no floor when the next number is still the one the edit wrote", async () => {
      const { manager } = em(settingsRow({ updatedAt: written, nextInvoiceSequence: 10 }));
      expect(await settle(manager, undo({ nextInvoiceSequence: 3, editedSequence: 10 }))).toEqual({
        ...undo({}),
        snapshot: { nextInvoiceSequence: 3 },
      });
    });

    it("keeps the edited next number for settleUndo only when the edit sets one", () => {
      const prior = { invoicePrefix: "INV-", nextInvoiceSequence: 3, defaultPaymentTermsDays: 30 };
      expect(invoicingSettingsHandler.editSnapshot(prior, { nextInvoiceSequence: 10 })).toEqual({
        nextInvoiceSequence: 3,
        editedSequence: 10,
      });
      expect(invoicingSettingsHandler.editSnapshot(prior, { defaultPaymentTermsDays: 14 })).toEqual(
        { defaultPaymentTermsDays: 30 },
      );
    });

    it("moves the next number to compare with on to the one a draft of the commit left", async () => {
      const { manager } = em(settingsRow({ updatedAt: written, nextInvoiceSequence: 11 }));
      const entry = undo({
        nextInvoiceSequence: 3,
        editedSequence: 10,
        written: { nextInvoiceSequence: 10 },
      });
      expect(await settle(manager, entry)).toEqual({
        ...undo({}),
        snapshot: {
          nextInvoiceSequence: 3,
          written: { nextInvoiceSequence: 11 },
          sequenceFloor: 11,
          floorPrefix: "INV-",
        },
      });
    });

    it("keeps the values the edit wrote, for the undo to compare field by field", () => {
      const prior = { businessName: "Studio", invoicePrefix: "INV-" };
      const written = { businessName: "New Ltd" };
      expect(
        invoicingSettingsHandler.editSnapshot(prior, { businessName: "New Ltd" }, { written }),
      ).toEqual({ businessName: "Studio", written });
    });

    it("keeps the prior business details an edit changes, and only those", () => {
      const prior = {
        businessName: "Studio",
        businessEmail: null,
        businessAddress: "1 Mill Lane",
        vatNumber: "GB123456789",
        invoicePrefix: "INV-",
      };
      expect(
        invoicingSettingsHandler.editSnapshot(prior, {
          businessName: "New Ltd",
          businessEmail: "new@example.test",
        }),
      ).toEqual({ businessName: "Studio", businessEmail: null });
    });

    it.each([
      ["payment terms over 365 days", { defaultPaymentTermsDays: 400 }],
      ["a prefix over 20 characters", { invoicePrefix: "A".repeat(21) }],
    ])(
      "leaves an entry whose prior values the form refuses (%s) as it is, without throwing",
      async (_label, snapshot) => {
        const { manager } = em(settingsRow({ updatedAt: moved }));
        expect(await settle(manager, undo(snapshot))).toEqual(undo(snapshot));
      },
    );

    it("leaves an entry whose version did not move as it is", async () => {
      const { manager } = em(settingsRow({ updatedAt: written }));
      expect(await settle(manager, undo({ defaultPaymentTermsDays: 400 }))).toEqual(
        undo({ defaultPaymentTermsDays: 400 }),
      );
    });
  });

  it("refuses at commit an edit staged against no settings once settings exist (412)", async () => {
    const { manager } = em(settingsRow());
    await expect(
      invoicingSettingsHandler.applyEdit(
        manager,
        OWNER,
        OWNER,
        { defaultPaymentTermsDays: 14 },
        ABSENT_VERSION,
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedException);
  });
});
