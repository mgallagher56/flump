import "reflect-metadata";
import { INVOICE_REFUSALS } from "@flump/finance-engine/invoicing";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { InvoicingController } from "./invoicing.controller";
import { INVOICE_RESTORE_REFUSALS, InvoicingService } from "./invoicing.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "invoicing", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const PAGE = { limit: 50 };
const MADE = new Date("2026-11-01T09:00:00.000Z");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MISSING = uuid(999);

const NOT_FOUND = { status: 404, response: { code: "not_found", message: "Invoice not found." } };
const STALE = {
  status: 412,
  response: {
    code: "precondition_failed",
    message: "This was changed somewhere else since you loaded it. Reload it and try again.",
  },
};
const conflict = (message: string) => ({
  status: 409,
  response: { code: "conflict", message },
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "invoicing lists and refusals (real Postgres)",
  () => {
    let ds: DataSource;
    let service: InvoicingService;

    const addEntry = (n: number, fields: Partial<WorkLogEntry> = {}) =>
      ds.getRepository(WorkLogEntry).save(
        ds.getRepository(WorkLogEntry).create({
          id: uuid(n),
          userId: PERSON,
          date: "2026-11-02",
          description: `Task ${n}`,
          hoursWorked: 2,
          hourlyRate: 50,
          amount: 100,
          clientName: null,
          incomeSource: "self-employed",
          invoiceId: null,
          notes: null,
          ...fields,
        }),
      );

    const addInvoice = (n: number, fields: Partial<Invoice> = {}) =>
      ds.getRepository(Invoice).save(
        ds.getRepository(Invoice).create({
          id: uuid(n),
          userId: PERSON,
          invoiceNumber: `INV-${n}`,
          status: "draft",
          clientName: `Client ${n}`,
          issueDate: "2026-11-10",
          dueDate: "2026-12-10",
          subtotal: 100,
          vatRatePct: null,
          vatAmount: 0,
          total: 100,
          ...fields,
        }),
      );

    const stored = (id: string) => ds.getRepository(Invoice).findOneByOrFail({ id });

    const workLogIds = async (query: unknown, page: { limit: number; cursor?: string } = PAGE) =>
      (await service.listWorkLogs(PERSON, query, page)).items.map((entry) => entry.id);

    const invoiceIds = async (query: unknown) =>
      (await service.listInvoices(PERSON, query, PAGE)).items.map((invoice) => invoice.id);

    const voided = async (vatRatePct: number | null) => {
      await addInvoice(41, { status: "issued", issuedAt: MADE, vatRatePct });
      await addEntry(1, { invoiceId: uuid(41) });
      await addEntry(2, { invoiceId: uuid(41), hoursWorked: 1, amount: 50 });
      await service.voidInvoice(PERSON, uuid(41));
    };

    const paid = async () => {
      await addInvoice(51, { status: "paid", paidDate: "2026-11-20", subtotal: 160 });
      await addEntry(1, { invoiceId: uuid(51) });
      const { invoice } = await service.syncInvoiceToTax(PERSON, uuid(51));
      return must(invoice.taxRecordId, "record");
    };

    const records = () => ds.getRepository(TaxRecord).find({ where: { userId: PERSON } });

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      service = new InvoicingService(
        ds.getRepository(InvoicingSettings),
        ds.getRepository(WorkLogEntry),
        ds.getRepository(Invoice),
        allowAllPlanService(),
      );
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "work_log_entries"`);
      await ds.query(`DELETE FROM "invoices"`);
      await ds.query(`DELETE FROM "tax_records"`);
      await ds.query(`DELETE FROM "invoicing_settings"`);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    describe("the work log", () => {
      beforeEach(async () => {
        await addInvoice(101);
        await addInvoice(102);
        await addEntry(1, { date: "2026-11-02" });
        await addEntry(2, { date: "2026-11-04", invoiceId: uuid(101) });
        await addEntry(3, { date: "2026-11-03", invoiceId: uuid(102) });
        await addEntry(4, { date: "2026-11-03" });
        await addEntry(5, { date: "2026-11-03", userId: OTHER });
      });

      it("lists only the person's entries, newest first, and by id within a day", async () => {
        const expected = [2, 4, 3, 1].map(uuid);
        expect(await workLogIds({})).toEqual(expected);
        expect(await workLogIds(undefined)).toEqual(expected);
      });

      it.each([
        ["from a date, that day included", { fromDate: "2026-11-03" }, [2, 4, 3]],
        ["to a date, that day included", { toDate: "2026-11-03" }, [4, 3, 1]],
        ["between two dates", { fromDate: "2026-11-03", toDate: "2026-11-03" }, [4, 3]],
        ["on an invoice", { billed: "true" }, [2, 3]],
        ["on no invoice", { billed: "false" }, [4, 1]],
        ["on one invoice", { invoiceId: uuid(102) }, [3]],
        ["from one kind of income", { incomeSource: "self-employed" }, [2, 4, 3, 1]],
        ["none, from a kind of income with no entries", { incomeSource: "rental" }, []],
      ])("lists entries %s", async (_name, query, expected) => {
        expect(await workLogIds(query)).toEqual(expected.map(uuid));
      });

      it("answers the web and phone apps with the filtered page and where the next one starts", async () => {
        const controller = new InvoicingController(service, ALL_AREAS_ON);
        const req = { user: { id: PERSON } };
        const page = await controller.listWorkLogs(req, { billed: "true", limit: "1" });
        expect(page.entries.map((entry) => entry.id)).toEqual([uuid(2)]);
        const next = await controller.listWorkLogs(req, {
          billed: "true",
          limit: "1",
          cursor: must(page.nextCursor, "cursor"),
        });
        expect(next.entries.map((entry) => entry.id)).toEqual([uuid(3)]);
        expect(next.nextCursor).toBeNull();
      });

      it("pages through entries that share a date without missing or repeating one", async () => {
        const first = await service.listWorkLogs(PERSON, {}, { limit: 2 });
        expect(first.items.map((entry) => entry.id)).toEqual([2, 4].map(uuid));
        const second = await service.listWorkLogs(
          PERSON,
          {},
          { limit: 2, cursor: must(first.nextCursor, "cursor") },
        );
        expect(second.items.map((entry) => entry.id)).toEqual([3, 1].map(uuid));
        expect(second.nextCursor).toBeNull();
      });
    });

    it("gives every field of a work log entry", async () => {
      await addInvoice(101);
      await addEntry(1, {
        hoursWorked: 1.5,
        hourlyRate: 40,
        amount: 60,
        clientName: "Acme",
        invoiceId: uuid(101),
        notes: "Two rounds",
        createdAt: MADE,
      });
      const { items } = await service.listWorkLogs(PERSON, {}, PAGE);
      const { updatedAt } = await ds.getRepository(WorkLogEntry).findOneByOrFail({ id: uuid(1) });
      expect(items).toEqual([
        {
          id: uuid(1),
          date: "2026-11-02",
          description: "Task 1",
          hoursWorked: 1.5,
          hourlyRate: 40,
          amount: 60,
          clientName: "Acme",
          incomeSource: "self-employed",
          invoiceId: uuid(101),
          notes: "Two rounds",
          createdAt: MADE.toISOString(),
          updatedAt: updatedAt.toISOString(),
        },
      ]);
    });

    describe("the invoices", () => {
      beforeEach(async () => {
        await addInvoice(11, { issueDate: "2026-11-10", status: "issued" });
        await addInvoice(12, { issueDate: "2026-11-12" });
        await addInvoice(13, { issueDate: "2026-11-11" });
        await addInvoice(14, { issueDate: "2026-11-11", status: "void" });
        await addInvoice(15, { userId: OTHER });
      });

      it.each([
        ["all of the person's, newest first and by id within a day", {}, [12, 14, 13, 11]],
        ["the same when no query is given", undefined, [12, 14, 13, 11]],
        ["from a date, that day included", { fromDate: "2026-11-11" }, [12, 14, 13]],
        ["to a date, that day included", { toDate: "2026-11-11" }, [14, 13, 11]],
        ["with one status", { status: "issued" }, [11]],
        ["none, when nothing matches", { status: "paid" }, []],
      ])("lists %s", async (_name, query, expected) => {
        expect(await invoiceIds(query)).toEqual(expected.map(uuid));
      });

      it("pages through invoices that share a date without missing or repeating one", async () => {
        const first = await service.listInvoices(PERSON, {}, { limit: 2 });
        expect(first.items.map((invoice) => invoice.id)).toEqual([12, 14].map(uuid));
        const second = await service.listInvoices(
          PERSON,
          {},
          { limit: 2, cursor: must(first.nextCursor, "cursor") },
        );
        expect(second.items.map((invoice) => invoice.id)).toEqual([13, 11].map(uuid));
        expect(second.nextCursor).toBeNull();
      });

      it("gives each invoice its own entries, in date then id order", async () => {
        await addEntry(3, { invoiceId: uuid(12), date: "2026-11-05" });
        await addEntry(1, { invoiceId: uuid(12), date: "2026-11-06" });
        await addEntry(2, { invoiceId: uuid(12), date: "2026-11-05" });
        await addEntry(4, { invoiceId: uuid(13) });
        await addEntry(5);
        const { items } = await service.listInvoices(PERSON, {}, PAGE);
        expect(items.map((invoice) => invoice.entries.map((entry) => entry.id))).toEqual([
          [2, 3, 1].map(uuid),
          [],
          [uuid(4)],
          [],
        ]);
      });
    });

    it("gives every field of an invoice, worked out from its entries", async () => {
      const record = await ds.getRepository(TaxRecord).save(
        ds.getRepository(TaxRecord).create({
          userId: PERSON,
          type: "income",
          source: "self-employed",
          category: "Sales",
          name: "Invoice",
          amount: 160,
          frequency: "one-off",
          date: "2027-04-06",
        }),
      );
      await addInvoice(21, {
        status: "paid",
        clientEmail: "accounts@example.com",
        clientAddress: "1 High Street",
        paidDate: "2027-04-06",
        subtotal: 1,
        vatRatePct: 20,
        vatAmount: 2,
        total: 3,
        notes: "Thank you",
        taxRecordId: record.id,
        createdAt: MADE,
      });
      await addEntry(1, { invoiceId: uuid(21), hoursWorked: 2, amount: 100 });
      await addEntry(2, { invoiceId: uuid(21), hoursWorked: 1.5, hourlyRate: 40, amount: 60 });
      const { invoice, updatedAt } = await service.getInvoice(PERSON, uuid(21));
      const { entries, ...rest } = invoice;
      // 2 h x £50 + 1.5 h x £40 = £160; VAT at 20% = £32; £160 + £32 = £192.
      expect(rest).toEqual({
        id: uuid(21),
        invoiceNumber: "INV-21",
        status: "paid",
        clientName: "Client 21",
        clientEmail: "accounts@example.com",
        clientAddress: "1 High Street",
        issueDate: "2026-11-10",
        dueDate: "2026-12-10",
        paidDate: "2027-04-06",
        taxYear: "2027/28",
        lineCount: 2,
        totalHours: 3.5,
        subtotal: 160,
        vatRatePct: 20,
        vatAmount: 32,
        total: 192,
        notes: "Thank you",
        taxRecordId: record.id,
        voidedLines: null,
        createdAt: MADE.toISOString(),
        updatedAt: updatedAt.toISOString(),
      });
      expect(entries.map((entry) => entry.id)).toEqual([1, 2].map(uuid));
    });

    describe("a change to an invoice", () => {
      type Change = (id: string, expected?: Date) => Promise<{ invoice: { id: string } }>;
      const changes: Array<[string, Change]> = [
        ["issue", (id, expected) => service.issueInvoice(PERSON, id, expected)],
        [
          "mark as paid",
          (id, expected) =>
            service.markInvoicePaid(PERSON, id, { paidDate: "2026-11-20" }, expected),
        ],
        ["mark as not paid", (id, expected) => service.markInvoiceUnpaid(PERSON, id, expected)],
        ["void", (id, expected) => service.voidInvoice(PERSON, id, expected)],
        ["restore", (id, expected) => service.restoreInvoiceToDraft(PERSON, id, expected)],
        ["add to tax", (id, expected) => service.syncInvoiceToTax(PERSON, id, expected)],
      ];

      it.each(changes)("%s refuses an invoice that is not there or not theirs", async (_n, run) => {
        await addInvoice(31, { userId: OTHER });
        await expect(run(MISSING)).rejects.toMatchObject(NOT_FOUND);
        await expect(run(MISSING, MADE)).rejects.toMatchObject(NOT_FOUND);
        await expect(run(uuid(31))).rejects.toMatchObject(NOT_FOUND);
        await expect(run(uuid(31), MADE)).rejects.toMatchObject(NOT_FOUND);
      });

      it.each(changes)("%s refuses an invoice changed since it was loaded", async (_n, run) => {
        await addInvoice(32);
        const before = await stored(uuid(32));
        await expect(run(uuid(32), MADE)).rejects.toMatchObject(STALE);
        expect(await stored(uuid(32))).toEqual(before);
      });

      it.each([
        ["issue", "issued", "Only draft invoices can be issued."],
        ["mark as paid", "draft", "Only issued invoices can be marked as paid."],
        ["mark as not paid", "issued", "Only paid invoices have a payment to change."],
        ["void", "paid", "Only draft or issued invoices can be voided."],
        ["restore", "draft", "Only issued or void invoices can be restored to draft."],
        ["add to tax", "issued", "Only paid invoices can be synced to Self Assessment."],
      ] as const)("%s refuses an invoice that is %s", async (name, status, message) => {
        await addInvoice(33, { status });
        await addEntry(1, { invoiceId: uuid(33) });
        const run = must(changes.find(([label]) => label === name)?.[1], name);
        const before = await stored(uuid(33));
        await expect(run(uuid(33))).rejects.toMatchObject(conflict(message));
        expect(await stored(uuid(33))).toEqual(before);
      });

      it("opening one that is not there or not theirs is a 404", async () => {
        await addInvoice(34, { userId: OTHER });
        await expect(service.getInvoice(PERSON, MISSING)).rejects.toMatchObject(NOT_FOUND);
        await expect(service.getInvoice(PERSON, uuid(34))).rejects.toMatchObject(NOT_FOUND);
      });

      it("issuing one with no entries is refused and it stays a draft", async () => {
        await addInvoice(35);
        await expect(service.issueInvoice(PERSON, uuid(35))).rejects.toMatchObject(
          conflict("Cannot issue an invoice with no work log entries."),
        );
        expect((await stored(uuid(35))).status).toBe("draft");
      });

      it("a paid date that is not a date is refused with its reason", async () => {
        await addInvoice(36, { status: "issued" });
        await expect(
          service.markInvoicePaid(PERSON, uuid(36), { paidDate: "2026-02-30" }),
        ).rejects.toMatchObject({ status: 400, response: { code: "validation_failed" } });
        expect(await stored(uuid(36))).toMatchObject({ status: "issued", paidDate: null });
      });
    });

    describe("restoring a void invoice", () => {
      it.each([
        // 2 h x £50 + 1 h x £50 = £150; 20% of £150 = £30.
        ["with VAT", 20, 30, 180],
        ["without VAT", null, 0, 150],
      ])("works its totals out again %s", async (_name, vatRatePct, vatAmount, total) => {
        await voided(vatRatePct);
        await service.restoreInvoiceToDraft(PERSON, uuid(41));
        const row = await stored(uuid(41));
        expect({
          status: row.status,
          issuedAt: row.issuedAt,
          subtotal: Number(row.subtotal),
          vatRatePct: row.vatRatePct === null ? null : Number(row.vatRatePct),
          vatAmount: Number(row.vatAmount),
          total: Number(row.total),
          voidedEntryIds: row.voidedEntryIds,
          voidedLines: row.voidedLines,
        }).toEqual({
          status: "draft",
          issuedAt: null,
          subtotal: 150,
          vatRatePct,
          vatAmount,
          total,
          voidedEntryIds: [],
          voidedLines: null,
        });
      });

      it("refuses when one entry is on another invoice, and links none back", async () => {
        await voided(null);
        await addInvoice(42);
        await ds.getRepository(WorkLogEntry).update({ id: uuid(2) }, { invoiceId: uuid(42) });
        await expect(service.restoreInvoiceToDraft(PERSON, uuid(41))).rejects.toMatchObject(
          conflict(INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice),
        );
        const rows = await ds
          .getRepository(WorkLogEntry)
          .find({ where: { userId: PERSON }, order: { id: "ASC" } });
        expect(rows.map((row) => row.invoiceId)).toEqual([null, uuid(42)]);
      });

      it("allows an entry already linked back to it", async () => {
        await voided(null);
        await ds.getRepository(WorkLogEntry).update({ id: uuid(2) }, { invoiceId: uuid(41) });
        const { invoice } = await service.restoreInvoiceToDraft(PERSON, uuid(41));
        expect(invoice.entries.map((entry) => entry.id)).toEqual([1, 2].map(uuid));
      });

      it("refuses one that kept no entries", async () => {
        await addInvoice(43, { status: "void", voidedEntryIds: [] });
        await expect(service.restoreInvoiceToDraft(PERSON, uuid(43))).rejects.toMatchObject(
          conflict(INVOICE_RESTORE_REFUSALS.nothingKept),
        );
      });
    });

    describe("Self Assessment", () => {
      it("adds the invoice once as one-off income on the paid date", async () => {
        const id = await paid();
        await addInvoice(52);
        await addEntry(9, { invoiceId: uuid(52) });
        const again = await service.syncInvoiceToTax(PERSON, uuid(51));
        expect(again.invoice.taxRecordId).toBe(id);
        expect(again.invoice.entries.map((entry) => entry.id)).toEqual([uuid(1)]);
        const rows = await records();
        expect(rows.map((row) => Number(row.amount))).toEqual([160]);
        expect(rows).toMatchObject([
          {
            id,
            type: "income",
            source: "self-employed",
            name: "Invoice INV-51 - Client 51",
            frequency: "one-off",
            date: "2026-11-20",
            endDate: null,
            notes: null,
            accountId: null,
          },
        ]);
      });

      it("adds it again when the record was deleted since", async () => {
        const id = await paid();
        await ds.query(`UPDATE "invoices" SET "tax_record_id" = NULL`);
        await ds.getRepository(TaxRecord).delete({ id });
        const { invoice } = await service.syncInvoiceToTax(PERSON, uuid(51));
        expect((await records()).map((row) => row.id)).toEqual([invoice.taxRecordId]);
        expect(invoice.taxRecordId).not.toBe(id);
      });

      it("refuses to change a payment whose record is no longer the invoice's income", async () => {
        const id = await paid();
        await ds.getRepository(TaxRecord).update({ id }, { type: "expense" });
        await expect(service.markInvoiceUnpaid(PERSON, uuid(51))).rejects.toMatchObject(
          conflict(INVOICE_REFUSALS.recordChanged),
        );
        await expect(
          service.changeInvoicePaidDate(PERSON, uuid(51), { paidDate: "2026-11-21" }),
        ).rejects.toMatchObject(conflict(INVOICE_REFUSALS.recordChanged));
        expect(await stored(uuid(51))).toMatchObject({
          status: "paid",
          paidDate: "2026-11-20",
          taxRecordId: id,
        });
      });
    });
  },
);
