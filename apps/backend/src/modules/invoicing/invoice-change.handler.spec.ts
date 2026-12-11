import { etagFor } from "@flump/api-contract";
import { PreconditionFailedException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { StagedChange } from "../../entities/import-batch.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { invoiceHandler } from "./invoice-change.handler";
import { numberWouldRepeat } from "./invoice-writes";
import { ABSENT_VERSION, invoicingSettingsHandler } from "./invoicing-settings-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const OWNER = ["user", "inv"].join("-");

const validAdd = {
  workLogEntryIds: [uuid(1)],
  clientName: "Acme Ltd",
  issueDate: "2026-02-01",
};

describe("draft invoice change schemas (the app's own strict request schemas)", () => {
  it.each(["userId", "status", "invoiceNumber", "paidDate", "taxRecordId", "total"])(
    "refuses %s on an add",
    (key) => {
      const parsed = invoiceHandler.addSchema?.safeParse({ ...validAdd, [key]: "x" });
      expect(parsed?.success).toBe(false);
      expect(parsed?.error?.issues[0]?.code).toBe("unrecognized_keys");
    },
  );

  it.each(["status", "paidDate", "invoiceNumber"])("refuses %s on an edit", (key) => {
    const parsed = invoiceHandler.editSchema?.safeParse({ notes: "x", [key]: "paid" });
    expect(parsed?.success).toBe(false);
    expect(parsed?.error?.issues[0]?.code).toBe("unrecognized_keys");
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

describe("numberWouldRepeat (the invoice number rule an agent's settings must keep)", () => {
  it.each([
    // [number, prefix, next, repeats]
    ["INV-0005", "INV-", 5, true], // next number is exactly this one
    ["INV-0005", "INV-", 6, false], // already behind the sequence
    ["INV-0005", "INV-", 4, true],
    ["INV-12345", "INV-", 9999, true], // past the padding
    ["INV-0005", "ACME-", 1, false], // another prefix
    ["INV-0005", "INV", 1, false], // "INV" then "-0005" is not a sequence
    ["INV-0005", "INV-0", 1, false], // INV-0 + 5 is written INV-00005
    ["INV-5", "INV-", 1, false], // formatInvoiceNumber writes INV-0005, never INV-5
    ["INV-0000", "INV-", 1, false], // sequence 0 is never handed out
  ] as const)("%s with prefix %s from %i: %s", (number, prefix, next, repeats) => {
    expect(numberWouldRepeat(number, prefix, next)).toBe(repeats);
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

  it("refuses at commit an edit staged against no settings once settings exist (412)", async () => {
    const { manager } = em(settingsRow());
    await expect(
      invoicingSettingsHandler.applyEdit(
        manager,
        OWNER,
        OWNER,
        { businessName: "New" },
        ABSENT_VERSION,
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedException);
  });
});
