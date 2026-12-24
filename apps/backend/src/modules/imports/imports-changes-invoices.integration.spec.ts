import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  PreconditionFailedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { STAGED_REF_PREFIX } from "../../changes/change-handler";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import type { ImportBatch, JsonObject } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { InvoicingService } from "../invoicing/invoicing.service";
import { ImportsService } from "./imports.service";

// Agent change sets PR F: staging, review, commit and undo of draft invoice and invoicing
// settings changes against real Postgres, through the same invoicing writes as the form. This
// suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/imports/imports-changes-invoices.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-invoice-changes";
const OTHER_ID = "other-invoice-changes";

/** A draft invoice add over these work log ids. */
const add = (ref: string, workLogEntryIds: Array<string>) => ({
  ref,
  kind: "invoice",
  action: "add" as const,
  fields: { workLogEntryIds, clientName: "Acme Ltd", issueDate: "2026-02-01" },
});

/** A work log add, and the ref a draft in the same set names it by. */
const logged = (ref: string, hoursWorked: number, hourlyRate: number) => ({
  ref,
  kind: "work_log",
  action: "add" as const,
  fields: { date: "2026-02-02", description: `Logged ${ref}`, hoursWorked, hourlyRate },
});
const named = (ref: string) => `${STAGED_REF_PREFIX}${ref}`;

/** A draft add of one entry that carries the number it already went out with. */
const numbered = (ref: string, entryId: string, invoiceNumber: string) => {
  const change = add(ref, [entryId]);
  return { ...change, fields: { ...change.fields, invoiceNumber } };
};

/** A draft add for the client and date of the seeded INV-0001. */
const likelyDouble = (ref: string, entryId: string, invoiceNumber?: string) => ({
  ...add(ref, [entryId]),
  fields: {
    workLogEntryIds: [entryId],
    clientName: " kept ltd ",
    issueDate: "2026-01-31",
    ...(invoiceNumber !== undefined && { invoiceNumber }),
  },
});

/** An invoicing settings edit (no target: the user's own settings). */
const edit = (
  ref: string,
  fields: {
    nextInvoiceSequence?: number;
    invoicePrefix?: string;
    defaultPaymentTermsDays?: number;
  },
) => ({
  ref,
  kind: "invoicing_settings",
  action: "edit" as const,
  fields,
});

const subtotalOf = (preview: Awaited<ReturnType<ImportsService["preview"]>>) =>
  preview.changes[0]?.fields.find((field) => field.name === "subtotal")?.after;

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  status: string;
  clientName: string;
  dueDate: string;
  vatRatePct: number | null;
  subtotal: number;
  vatAmount: number;
  total: number;
  createdAt: Date;
  updatedAt: Date;
}

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over draft invoices and invoicing settings (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;
    let invoicing: InvoicingService;

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE_URL,
      });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
      invoicing = new InvoicingService(
        ds.getRepository(InvoicingSettings),
        ds.getRepository(WorkLogEntry),
        ds.getRepository(Invoice),
        allowAllPlanService(),
      );
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const invoice = async (id: string): Promise<InvoiceRow | undefined> => {
      const rows: Array<InvoiceRow> = await ds.query(
        `SELECT id, invoice_number AS "invoiceNumber", status, client_name AS "clientName",
                due_date::text AS "dueDate", vat_rate_pct::float AS "vatRatePct",
                subtotal::float AS subtotal, vat_amount::float AS "vatAmount", total::float AS total,
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM invoices WHERE id = $1`,
        [id],
      );
      return rows[0];
    };

    const linkOf = async (workLogId: string): Promise<string | null> => {
      const [row]: Array<{ invoice_id: string | null }> = await ds.query(
        `SELECT invoice_id FROM work_log_entries WHERE id = $1`,
        [workLogId],
      );
      return must(row, "work log entry").invoice_id;
    };

    const settings = async (userId = OWNER_ID) => {
      const [row]: Array<{ prefix: string; next: number; updatedAt: Date }> = await ds.query(
        `SELECT invoice_prefix AS prefix, next_invoice_sequence AS next, updated_at AS "updatedAt"
         FROM invoicing_settings WHERE user_id = $1`,
        [userId],
      );
      return row;
    };

    const numbersOf = async (userId = OWNER_ID): Promise<Array<string>> => {
      const rows: Array<{ n: string }> = await ds.query(
        `SELECT invoice_number AS n FROM invoices WHERE user_id = $1 ORDER BY invoice_number`,
        [userId],
      );
      return rows.map((r) => r.n);
    };

    const entryCount = async (): Promise<number> => {
      const [row]: Array<{ n: number }> = await ds.query(
        `SELECT count(*)::int AS n FROM work_log_entries WHERE user_id = $1`,
        [OWNER_ID],
      );
      return must(row).n;
    };

    const entry = async (userId: string, hoursWorked: number, hourlyRate: number) =>
      (
        await invoicing.createWorkLog(userId, {
          date: "2026-01-20",
          description: `Work ${hoursWorked}h`,
          hoursWorked,
          hourlyRate,
        })
      ).entry.id;

    const draft = async (userId: string, workLogEntryIds: Array<string>, clientName = "Client") =>
      (
        await invoicing.createInvoice(userId, {
          workLogEntryIds,
          clientName,
          issueDate: "2026-01-31",
        })
      ).invoice;

    /**
     * Four entries and two drafts: INV-0001 holds W3 (3h x £40 = £120.00), INV-0002 holds W4.
     * W1 (7.5h x £45 = £337.50) and W2 (2.5h x £36.10 = £90.25) are free. Next number: 3.
     */
    const seed = async () => {
      const w1 = await entry(OWNER_ID, 7.5, 45);
      const w2 = await entry(OWNER_ID, 2.5, 36.1);
      const w3 = await entry(OWNER_ID, 3, 40);
      const w4 = await entry(OWNER_ID, 1, 50);
      const kept = await draft(OWNER_ID, [w3], "Kept Ltd");
      const doomed = await draft(OWNER_ID, [w4], "Doomed Ltd");
      return { w1, w2, w3, w4, kept, doomed };
    };

    /** The business details as the settings read gives them. */
    const details = async () => {
      const { settings: read } = await invoicing.getSettings(OWNER_ID);
      return {
        businessName: read.businessName,
        businessEmail: read.businessEmail,
        businessAddress: read.businessAddress,
        vatNumber: read.vatNumber,
      };
    };
    /** The prior values the first staged change of a batch keeps. */
    const priorOf = async (batchId: string): Promise<JsonObject> => {
      const [row]: Array<{ payload: ImportBatch["payload"] }> = await ds.query(
        `SELECT payload FROM import_batches WHERE id = $1`,
        [batchId],
      );
      return must(row, "batch").payload.changes?.[0]?.prior ?? {};
    };
    const batchStatus = async (id: string) => {
      const [row]: Array<{ status: string }> = await ds.query(
        `SELECT status FROM import_batches WHERE id = $1`,
        [id],
      );
      return row?.status;
    };
    const stageDetails = async (key: string, now: Date) => {
      await seed();
      await invoicing.updateSettings(OWNER_ID, {
        businessName: "Studio Ltd",
        businessEmail: null,
        businessAddress: "1 Mill Lane, Leeds",
        vatNumber: "GB123456789",
      });
      const before = must(await settings());
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: key,
          changes: [
            {
              ref: "biz",
              kind: "invoicing_settings",
              action: "edit",
              version: etagFor(before.updatedAt),
              fields: {
                businessName: "  North Studio Ltd ",
                businessEmail: "billing@north.example",
                businessAddress: "2 Canal Street, Leeds",
                vatNumber: null,
              },
            },
          ],
        },
        now,
      );
      return { before, staged };
    };

    const stageMixed = async (now: Date) => {
      const seeded = await seed();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-mixed",
          changes: [
            {
              ref: "add-1",
              kind: "invoice",
              action: "add",
              fields: {
                workLogEntryIds: [seeded.w1, seeded.w2],
                clientName: "Acme Ltd",
                issueDate: "2026-02-01",
                vatRatePct: 20,
              },
            },
            {
              ref: "edit-1",
              kind: "invoice",
              action: "edit",
              targetId: seeded.kept.id,
              version: etagFor(seeded.kept.updatedAt),
              fields: { vatRatePct: 20 },
            },
            { ref: "del-1", kind: "invoice", action: "delete", targetId: seeded.doomed.id },
          ],
        },
        now,
      );
      return { ...seeded, staged };
    };

    const commitAll = (batchId: string, now: Date) =>
      svc.commit(
        OWNER_ID,
        batchId,
        { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
        now,
      );

    it("previews, then commits an add, an edit and a delete of drafts through the form's writes", async () => {
      const now = new Date();
      const { w1, w2, w4, kept, doomed, staged } = await stageMixed(now);
      expect(staged.changeErrors).toEqual([]);
      // Staging only reads: the next invoice number has not moved.
      expect((await settings())?.next).toBe(3);

      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes.map((c) => [c.ref, c.status, c.title])).toEqual([
        ["add-1", "ready", "Acme Ltd"],
        ["edit-1", "ready", "INV-0001: Kept Ltd"],
        ["del-1", "ready", "INV-0002: Doomed Ltd"],
      ]);
      // By hand: subtotal £337.50 + £90.25 = £427.75; VAT 20% of £427.75 = £85.55;
      // total £427.75 + £85.55 = £513.30. No due date was sent: 1 Feb 2026 + 30 days of payment
      // terms = 3 March 2026 (February 2026 has 28 days).
      expect(preview.changes[0]?.fields).toEqual([
        { name: "clientName", before: null, after: "Acme Ltd", format: "text" },
        { name: "issueDate", before: null, after: "2026-02-01", format: "date" },
        { name: "dueDate", before: null, after: "2026-03-03", format: "date" },
        { name: "vatRatePct", before: null, after: 20, format: "number" },
        // Which entries, by date and description, so a swap at the same count is seen.
        {
          name: "workLogEntries",
          before: null,
          after: "2026-01-20 Work 2.5h\n2026-01-20 Work 7.5h",
          format: "entries",
        },
        { name: "lineCount", before: null, after: 2, format: "number" },
        { name: "subtotal", before: null, after: 427.75, format: "money" },
        { name: "vatAmount", before: null, after: 85.55, format: "money" },
        { name: "total", before: null, after: 513.3, format: "money" },
      ]);
      // By hand: INV-0001 holds £120.00; VAT 20% = £24.00; total £144.00.
      expect(preview.changes[1]?.fields).toEqual([
        { name: "vatRatePct", before: null, after: 20, format: "number" },
        { name: "subtotal", before: 120, after: 120, format: "money" },
        { name: "vatAmount", before: 0, after: 24, format: "money" },
        { name: "total", before: 120, after: 144, format: "money" },
      ]);
      // Review only reads too.
      expect((await settings())?.next).toBe(3);

      const committed = await commitAll(staged.batchId, now);
      expect(committed.counts.changes).toMatchObject({ saved: 3, skipped: 0 });

      // The new draft takes the next number, as the form's draft does, and moves the sequence on.
      expect(await numbersOf()).toEqual(["INV-0001", "INV-0003"]);
      expect((await settings())?.next).toBe(4);
      const added = must(
        (await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0003" }))?.id,
      );
      expect(must(await invoice(added))).toMatchObject({
        status: "draft",
        clientName: "Acme Ltd",
        dueDate: "2026-03-03",
        subtotal: 427.75,
        vatAmount: 85.55,
        total: 513.3,
      });
      expect([await linkOf(w1), await linkOf(w2)]).toEqual([added, added]);
      expect(must(await invoice(kept.id))).toMatchObject({
        vatRatePct: 20,
        vatAmount: 24,
        total: 144,
      });
      expect(await invoice(doomed.id)).toBeUndefined();
      expect(await linkOf(w4)).toBeNull();
    });

    it("refuses at staging any change to an invoice that is not a draft", async () => {
      const now = new Date();
      const { kept, doomed } = await seed();
      await invoicing.issueInvoice(OWNER_ID, kept.id);
      await invoicing.voidInvoice(OWNER_ID, doomed.id);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-locked",
          changes: [
            {
              ref: "e",
              kind: "invoice",
              action: "edit",
              targetId: kept.id,
              fields: { notes: "x" },
            },
            { ref: "d", kind: "invoice", action: "delete", targetId: kept.id },
            { ref: "v", kind: "invoice", action: "delete", targetId: doomed.id },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([
        { ref: "e", code: "locked" },
        { ref: "d", code: "locked" },
        { ref: "v", code: "locked" },
      ]);
    });

    it("never answers no_change to a draft's client email, address or notes, which no tool returns", async () => {
      const now = new Date();
      const { kept } = await seed();
      await invoicing.updateInvoice(OWNER_ID, kept.id, {
        clientEmail: "ap@kept.example",
        clientAddress: "4 Wharf Street, Leeds",
        notes: "Thanks",
      });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-unread-guess",
          changes: [
            // The same values as saved: answering no_change would confirm the guesses.
            {
              ref: "guess",
              kind: "invoice",
              action: "edit",
              targetId: kept.id,
              fields: {
                clientEmail: "ap@kept.example",
                clientAddress: "4 Wharf Street, Leeds",
                notes: "Thanks",
              },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      // The client name, which list_invoices returns, still answers no_change.
      const named = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-read-same",
          changes: [
            {
              ref: "same",
              kind: "invoice",
              action: "edit",
              targetId: kept.id,
              fields: { clientName: "Kept Ltd" },
            },
          ],
        },
        now,
      );
      expect(named.changeErrors).toEqual([{ ref: "same", code: "no_change" }]);
    });

    it("blocks at review and refuses at commit a draft issued after staging, writing nothing", async () => {
      const now = new Date();
      const { kept, staged } = await stageMixed(now);
      // Issued at the same version, so only the draft rule can catch it.
      await ds.query(`UPDATE invoices SET status = 'issued', updated_at = $2 WHERE id = $1`, [
        kept.id,
        kept.updatedAt,
      ]);
      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes.find((c) => c.ref === "edit-1")).toMatchObject({
        status: "blocked",
        code: "locked",
      });
      const error = await caught(commitAll(staged.batchId, now), ConflictException);
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "edit-1", code: "locked" }],
      });
      expect(await numbersOf()).toEqual(["INV-0001", "INV-0002"]);
      expect((await settings())?.next).toBe(3);
    });

    it("writes nothing when a ticked draft changed after staging (409 import_conflict)", async () => {
      const now = new Date();
      const { doomed, staged } = await stageMixed(now);
      await invoicing.updateInvoice(OWNER_ID, doomed.id, { notes: "Edited in Flump" });
      const error = await caught(commitAll(staged.batchId, now), ConflictException);
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "del-1", code: "stale_target" }],
      });
      expect(await numbersOf()).toEqual(["INV-0001", "INV-0002"]);
      expect((await settings())?.next).toBe(3);
    });

    it("writes nothing when a ticked delete is not confirmed", async () => {
      const now = new Date();
      const { staged } = await stageMixed(now);
      const error = await caught(
        svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["add-1", "del-1"] }, now),
        BadRequestException,
      );
      expect(error.getResponse()).toMatchObject({ code: "delete_confirmation_required" });
      expect(await numbersOf()).toEqual(["INV-0001", "INV-0002"]);
      expect((await settings())?.next).toBe(3);
    });

    it("undoes each action: the new draft goes without giving its number back, the deleted one returns with its number and free entries", async () => {
      const now = new Date();
      const { w1, w4, kept, doomed, staged } = await stageMixed(now);
      await commitAll(staged.batchId, now);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 2, removed: 1, kept: 0 });
      // INV-0003 is gone and its number is not handed out again: the sequence stays at 4.
      expect(await numbersOf()).toEqual(["INV-0001", "INV-0002"]);
      expect((await settings())?.next).toBe(4);
      expect(await linkOf(w1)).toBeNull();
      expect(must(await invoice(kept.id))).toMatchObject({
        vatRatePct: null,
        vatAmount: 0,
        total: 120,
      });
      const restored = must(await invoice(doomed.id));
      expect(restored).toMatchObject({ invoiceNumber: "INV-0002", status: "draft", total: 50 });
      expect(restored.createdAt).toEqual(new Date(doomed.createdAt));
      expect(await linkOf(w4)).toBe(doomed.id);
      const next = await draft(OWNER_ID, [w1]);
      expect(next.invoiceNumber).toBe("INV-0004");
    });

    it("restores a deleted draft with only the entries still free, and totals from those", async () => {
      const now = new Date();
      const a = await entry(OWNER_ID, 2, 30);
      const b = await entry(OWNER_ID, 1.5, 20);
      const doomed = await draft(OWNER_ID, [a, b], "Two lines");
      await ds.query(`UPDATE invoices SET vat_rate_pct = 20 WHERE id = $1`, [doomed.id]);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-partial",
          changes: [{ ref: "d", kind: "invoice", action: "delete", targetId: doomed.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      // Entry a goes onto another draft before the undo; b is still free.
      const other = await draft(OWNER_ID, [a], "Other");
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(await linkOf(a)).toBe(other.id);
      expect(await linkOf(b)).toBe(doomed.id);
      // By hand: only b comes back, 1.5h x £20 = £30.00; VAT 20% = £6.00; total £36.00.
      expect(must(await invoice(doomed.id))).toMatchObject({
        subtotal: 30,
        vatRatePct: 20,
        vatAmount: 6,
        total: 36,
      });
    });

    it("keeps a deleted draft deleted when none of its entries is free any more (no empty draft)", async () => {
      const now = new Date();
      const { doomed, w4 } = await seed();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-no-entries",
          changes: [{ ref: "d", kind: "invoice", action: "delete", targetId: doomed.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      // Its one entry goes onto another draft (INV-0003) before the undo.
      const other = await draft(OWNER_ID, [w4], "Other");
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      expect(await invoice(doomed.id)).toBeUndefined();
      expect(await linkOf(w4)).toBe(other.id);
    });

    it("creates the settings row before restoring a deleted draft when it has gone, and later drafts step over the restored number", async () => {
      const now = new Date();
      const { doomed, w1, w2 } = await seed();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-no-settings",
          changes: [{ ref: "d", kind: "invoice", action: "delete", targetId: doomed.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await ds.query(`DELETE FROM invoicing_settings WHERE user_id = $1`, [OWNER_ID]);
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(await settings()).toMatchObject({ prefix: "INV-", next: 1 });
      expect(await invoice(doomed.id)).toMatchObject({ invoiceNumber: "INV-0002" });
      // Fresh settings start at INV-0001. The other draft has it and the restored one INV-0002.
      expect((await draft(OWNER_ID, [w1])).invoiceNumber).toBe("INV-0003");
      expect((await draft(OWNER_ID, [w2])).invoiceNumber).toBe("INV-0004");
    });

    it("keeps a deleted draft deleted when its number has been taken since, whatever its case", async () => {
      const now = new Date();
      const { doomed, w1, w4 } = await seed();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-number",
          changes: [{ ref: "d", kind: "invoice", action: "delete", targetId: doomed.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await invoicing.createInvoice(OWNER_ID, {
        workLogEntryIds: [w1],
        clientName: "Took the number",
        issueDate: "2026-02-01",
        invoiceNumber: "inv-0002",
      });
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      expect(await invoice(doomed.id)).toBeUndefined();
      expect(await linkOf(w4)).toBeNull();
    });

    it("keeps a new draft on undo once it has been issued", async () => {
      const now = new Date();
      const { staged } = await stageMixed(now);
      await commitAll(staged.batchId, now);
      const added = must(await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0003" }));
      await invoicing.issueInvoice(OWNER_ID, added.id);
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 1 });
      expect(must(await invoice(added.id)).status).toBe("issued");
    });

    it("refuses another user's invoice and work log ids, linked entries and refs of nothing staged", async () => {
      const now = new Date();
      const { w1, w3 } = await seed();
      const theirEntry = await entry(OTHER_ID, 1, 10);
      const theirs = await draft(OTHER_ID, [theirEntry]);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-changes-idor",
          changes: [
            {
              ref: "e",
              kind: "invoice",
              action: "edit",
              targetId: theirs.id,
              fields: { notes: "x" },
            },
            { ref: "d", kind: "invoice", action: "delete", targetId: theirs.id },
            add("theirs", [w1, theirEntry]),
            add("linked", [w3]),
            {
              ref: "wl-new",
              kind: "work_log",
              action: "add",
              fields: { date: "2026-02-02", description: "New", hoursWorked: 1, hourlyRate: 10 },
            },
            add("staged", [`${STAGED_REF_PREFIX}wl-new`]),
            add("nothing", [`${STAGED_REF_PREFIX}not-a-ref`]),
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([
        { ref: "e", code: "target_not_found" },
        { ref: "d", code: "target_not_found" },
        { ref: "theirs", code: "invalid_fields", field: "workLogEntryIds" },
        { ref: "linked", code: "entry_linked", field: "workLogEntryIds" },
        { ref: "nothing", code: "invalid_fields", field: "workLogEntryIds" },
      ]);
      expect(await linkOf(theirEntry)).toBe(theirs.id);
      expect(must(await invoice(theirs.id)).status).toBe("draft");
    });

    describe("a draft of work logged in the same review", () => {
      it("previews the totals, saves both together and undoes both, with the draft sent first", async () => {
        const now = new Date();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "same-review-one-call",
            changes: [
              add("inv", [named("wl-1"), named("wl-2")]),
              logged("wl-1", 2, 45),
              logged("wl-2", 1.5, 60),
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        const row = must(preview.changes.find((change) => change.ref === "inv"));
        expect(row.status).toBe("ready");
        expect([...(row.requires ?? [])].sort()).toEqual(["wl-1", "wl-2"]);
        // By hand: 2h x £45 = £90.00 and 1.5h x £60 = £90.00, so £180.00.
        expect(row.fields.find((field) => field.name === "total")?.after).toBe(180);
        expect(row.fields.find((field) => field.name === "workLogEntries")?.after).toBe(
          "2026-02-02 Logged wl-1\n2026-02-02 Logged wl-2",
        );

        const committed = await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["inv", "wl-1", "wl-2"] },
          now,
        );
        expect(committed.counts.changes).toMatchObject({ saved: 3, skipped: 0 });
        const saved = must(await ds.getRepository(Invoice).findOneBy({ userId: OWNER_ID }));
        expect(must(await invoice(saved.id))).toMatchObject({ total: 180, status: "draft" });
        const links: Array<{ id: string | null }> = await ds.query(
          `SELECT invoice_id AS id FROM work_log_entries WHERE user_id = $1`,
          [OWNER_ID],
        );
        expect(links).toEqual([{ id: saved.id }, { id: saved.id }]);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 3, kept: 0 });
        expect(await numbersOf()).toEqual([]);
        expect(await entryCount()).toBe(0);
      });

      it("takes a ref from an earlier call, and refuses the save without that entry", async () => {
        const now = new Date();
        const first = await svc.stageChanges(
          OWNER_ID,
          { idempotencyKey: "same-review-call-1", changes: [logged("wl-1", 2, 45)] },
          now,
        );
        const second = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "same-review-call-2",
            batchId: first.batchId,
            changes: [add("inv", [named("wl-1")]), add("again", [named("wl-1")])],
          },
          now,
        );
        // Two drafts cannot hold one entry, as with saved entries.
        expect(second.changeErrors).toEqual([
          { ref: "again", code: "entry_linked", field: "workLogEntryIds" },
        ]);
        await expect(
          svc.commit(OWNER_ID, first.batchId, { version: 2, rows: ["inv"] }, now),
        ).rejects.toMatchObject({
          status: 409,
          response: { conflicts: [{ ref: "inv", code: "requires_change" }] },
        });
        expect(await numbersOf()).toEqual([]);
        expect(await entryCount()).toBe(0);
        await svc.commit(OWNER_ID, first.batchId, { version: 2, rows: ["wl-1", "inv"] }, now);
        expect(await numbersOf()).toEqual(["INV-0001"]);
      });

      it("numbers drafts in the order sent, whichever of them names work logged in the review", async () => {
        const now = new Date();
        const { w1 } = await seed();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "same-review-order",
            changes: [logged("a", 1, 40), add("jan", [named("a")]), add("feb", [w1])],
          },
          now,
        );
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((change) => change.ref)).toEqual(["a", "jan", "feb"]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a", "jan", "feb"] }, now);
        expect(await linkOf(w1)).toBe(
          (await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0004" }))?.id,
        );
      });

      it("bills added work on a saved draft, and undo puts the draft back as it was", async () => {
        const now = new Date();
        const { w3, kept } = await seed();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "same-review-edit",
            changes: [
              logged("a", 2, 45),
              {
                ref: "past",
                kind: "invoice",
                action: "edit",
                targetId: kept.id,
                fields: { workLogEntryIds: [w3, named("a")], invoiceNumber: "OLD-9" },
              },
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a", "past"] }, now);
        // By hand: the £120.00 it held and 2h x £45 = £90.00, so £210.00.
        expect(must(await invoice(kept.id))).toMatchObject({ total: 210, invoiceNumber: "OLD-9" });
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 1, kept: 0 });
        expect(must(await invoice(kept.id))).toMatchObject({
          total: 120,
          invoiceNumber: "INV-0001",
        });
      });

      it("refuses a draft that names an entry the same call refused", async () => {
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "same-review-refused",
            changes: [logged("wl-1", -2, 45), logged("wl-2", 1, 45), add("inv", [named("wl-1")])],
          },
          new Date(),
        );
        expect(staged.changeErrors).toEqual([
          { ref: "wl-1", code: "invalid_fields", field: "hoursWorked" },
          { ref: "inv", code: "references_staged_add", field: "workLogEntryIds" },
        ]);
      });
    });

    describe("a draft with a number of its own", () => {
      it("keeps several prefixes in one review, and the sequence steps over a number of its own", async () => {
        const now = new Date();
        const { w1, w2, kept } = await seed();
        const w5 = await entry(OWNER_ID, 1, 30);
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "own-numbers",
            changes: [
              // Staged first, saved last: it takes the next number after the ones sent.
              add("next", [w1]),
              numbered("early", w2, "INV-0003"),
              numbered("other", w5, "STUDIO-17"),
              {
                ref: "past",
                kind: "invoice",
                action: "edit",
                targetId: kept.id,
                fields: { invoiceNumber: "OLD-1" },
              },
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((change) => [change.ref, change.status])).toEqual([
          ["next", "ready"],
          ["early", "ready"],
          ["other", "ready"],
          ["past", "ready"],
        ]);
        expect(preview.changes[2]?.title).toMatch(/^STUDIO-17: /);
        expect(preview.changes[3]?.fields[0]).toEqual({
          name: "invoiceNumber",
          before: "INV-0001",
          after: "OLD-1",
          format: "text",
        });
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["next", "early", "other", "past"] },
          now,
        );
        expect(await numbersOf()).toEqual([
          "INV-0002",
          "INV-0003",
          "INV-0004",
          "OLD-1",
          "STUDIO-17",
        ]);
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await numbersOf()).toEqual(["INV-0001", "INV-0002"]);
      });

      it("refuses a number in the sequence already used and one named twice, whatever its case", async () => {
        const { w1, w2, doomed, kept } = await seed();
        await invoicing.issueInvoice(OWNER_ID, doomed.id);
        await invoicing.voidInvoice(OWNER_ID, doomed.id);
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "own-numbers-taken",
            changes: [
              numbered("void", w1, "INV-0002"),
              numbered("first", w1, "STUDIO-17"),
              numbered("second", w2, "studio-17"),
              {
                ref: "past",
                kind: "invoice",
                action: "edit",
                targetId: kept.id,
                fields: { invoiceNumber: "Studio-17" },
              },
            ],
          },
          new Date(),
        );
        expect(staged.changeErrors).toEqual([
          { ref: "void", code: "number_taken", field: "invoiceNumber" },
          { ref: "second", code: "number_taken", field: "invoiceNumber" },
          { ref: "past", code: "number_taken", field: "invoiceNumber" },
        ]);
      });

      it("keeps the new number on undo when another invoice has taken the old one", async () => {
        const now = new Date();
        const { w1, kept } = await seed();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "own-number-retaken",
            changes: [
              {
                ref: "past",
                kind: "invoice",
                action: "edit",
                targetId: kept.id,
                fields: { invoiceNumber: "OLD-1" },
              },
            ],
          },
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["past"] }, now);
        await invoicing.createInvoice(OWNER_ID, {
          workLogEntryIds: [w1],
          clientName: "Retaken",
          issueDate: "2026-02-01",
          invoiceNumber: "inv-0001",
        });
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(must(await invoice(kept.id)).invoiceNumber).toBe("OLD-1");
      });

      it("flags a likely double of an issued invoice only for a draft with its own number", async () => {
        const now = new Date();
        const { w1, w2, kept } = await seed();
        await invoicing.issueInvoice(OWNER_ID, kept.id);
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "own-number-double",
            changes: [likelyDouble("own", w1, "OLD-1"), likelyDouble("next", w2)],
          },
          now,
        );
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((row) => [row.ref, row.status, row.possibleDuplicate])).toEqual([
          ["own", "ready", true],
          ["next", "ready", false],
        ]);
      });

      it.each([
        ["HARBOUR-1", "harbour-1"],
        ["inv-0009", "INV-0009"],
      ])(
        "says only in the review that the typed number %s is taken, and never saves it",
        async (typed, guess) => {
          const now = new Date();
          const { w1, w2 } = await seed();
          await invoicing.createInvoice(OWNER_ID, {
            workLogEntryIds: [w1],
            clientName: "Typed",
            issueDate: "2026-02-01",
            invoiceNumber: typed,
          });
          const staged = await svc.stageChanges(
            OWNER_ID,
            { idempotencyKey: "own-number-guess", changes: [numbered("guess", w2, guess)] },
            now,
          );
          // An app without personal details reads only "Own number", so staging confirms no guess.
          expect(staged.changeErrors).toEqual([]);
          const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
          expect(preview.changes[0]).toMatchObject({
            status: "conflict",
            code: "number_taken",
          });
          await expect(
            svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["guess"] }, now),
          ).rejects.toMatchObject({ status: 409 });
          expect(await linkOf(w2)).toBeNull();
        },
      );
    });

    describe("invoicing settings", () => {
      const ABSENT = etagFor(new Date(0));

      it("edits settings never saved before, with no target, and undoes back to the defaults", async () => {
        const now = new Date();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-absent",
            changes: [
              {
                ref: "s",
                kind: "invoicing_settings",
                action: "edit",
                version: ABSENT,
                fields: {
                  defaultHourlyRate: 52.5,
                  invoicePrefix: "ACME-",
                  defaultPaymentTermsDays: 14,
                },
              },
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        expect(await settings()).toBeUndefined();
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({
          status: "ready",
          title: "Invoicing settings",
          fields: [
            { name: "defaultHourlyRate", before: null, after: 52.5, format: "money" },
            { name: "invoicePrefix", before: "INV-", after: "ACME-", format: "text" },
            { name: "defaultPaymentTermsDays", before: 30, after: 14, format: "number" },
          ],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["s"] }, now);
        expect(await settings()).toMatchObject({ prefix: "ACME-", next: 1 });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await settings()).toMatchObject({ prefix: "INV-", next: 1 });
        const view = await invoicing.getSettings(OWNER_ID);
        expect(view.settings).toMatchObject({
          defaultHourlyRate: null,
          defaultPaymentTermsDays: 30,
        });
      });

      it("conflicts when settings are first saved after staging against none", async () => {
        const now = new Date();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-absent-race",
            changes: [
              {
                ref: "s",
                kind: "invoicing_settings",
                action: "edit",
                fields: { defaultPaymentTermsDays: 14 },
              },
            ],
          },
          now,
        );
        await invoicing.updateSettings(OWNER_ID, { businessName: "Typed in Flump" });
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["s"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          conflicts: [{ ref: "s", code: "stale_target" }],
        });
        expect((await invoicing.getSettings(OWNER_ID)).settings.businessName).toBe(
          "Typed in Flump",
        );
      });

      it("takes a next number an invoice already has, since a new draft steps over it", async () => {
        const now = new Date();
        await seed();
        const current = must(await settings());
        const first = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-numbering-1",
            changes: [
              edit("same", { nextInvoiceSequence: 3 }),
              edit("lower", { nextInvoiceSequence: 2 }),
            ],
          },
          now,
        );
        // INV-0002 exists and is stepped over when a draft is numbered. 3 is the current one.
        expect(first.changeErrors).toEqual([{ ref: "same", code: "no_change" }]);
        const second = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-numbering-2",
            changes: [
              edit("back", { invoicePrefix: "ACME-", nextInvoiceSequence: 1 }),
              {
                ref: "with-id",
                kind: "invoicing_settings",
                action: "edit",
                targetId: OWNER_ID,
                fields: { defaultPaymentTermsDays: 14 },
              },
            ],
          },
          now,
        );
        // A new prefix starts clean at 1; an id from the agent is never read for a singleton.
        expect(second.changeErrors).toEqual([{ ref: "with-id", code: "unknown_field" }]);
        const third = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-numbering-3",
            batchId: second.batchId,
            changes: [edit("again", { defaultPaymentTermsDays: 14 })],
          },
          now,
        );
        expect(third.changeErrors).toEqual([{ ref: "again", code: "duplicate_target" }]);
        expect((await settings())?.updatedAt).toEqual(current.updatedAt);
      });

      it("applies a settings edit before a new draft in the same commit, which takes the new number", async () => {
        const now = new Date();
        const { w1, w2 } = await seed();
        const before = must(await settings());
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-then-invoice",
            changes: [
              {
                ref: "inv",
                kind: "invoice",
                action: "add",
                fields: { workLogEntryIds: [w1], clientName: "Acme Ltd", issueDate: "2026-02-01" },
              },
              {
                ref: "set",
                kind: "invoicing_settings",
                action: "edit",
                version: etagFor(before.updatedAt),
                fields: { invoicePrefix: "ACME-", nextInvoiceSequence: 10 },
              },
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["inv", "set"] }, now);
        expect(await numbersOf()).toEqual(["ACME-0010", "INV-0001", "INV-0002"]);
        expect(await settings()).toMatchObject({ prefix: "ACME-", next: 11 });

        // Saving the new draft moved the settings on after the edit (it took ACME-0010); that is
        // the commit's own write, so the undo still puts the settings back. The draft was issued
        // since, so it stays. INV- numbers from 3 were never handed out, so INV-0003 is next.
        const issued = must(
          await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "ACME-0010" }),
        );
        await invoicing.issueInvoice(OWNER_ID, issued.id);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 1 });
        expect(await settings()).toMatchObject({ prefix: "INV-", next: 3 });
        expect((await draft(OWNER_ID, [w2])).invoiceNumber).toBe("INV-0003");
      });

      it("puts settings back on undo when an invoice has a number they would reach, and the next draft steps over it", async () => {
        const now = new Date();
        const { w1 } = await seed();
        const before = must(await settings());
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-undo-repeat",
            changes: [
              {
                ref: "set",
                kind: "invoicing_settings",
                action: "edit",
                version: etagFor(before.updatedAt),
                fields: { nextInvoiceSequence: 20 },
              },
            ],
          },
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["set"] }, now);
        expect(await settings()).toMatchObject({ next: 20 });
        // A number the settings did not hand out (an import, say), saved without moving them.
        await ds.query(
          `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date)
           VALUES ($1, 'INV-0003', 'Imported', '2026-01-31', '2026-03-02')`,
          [OWNER_ID],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await settings()).toMatchObject({ prefix: "INV-", next: 3 });
        expect((await draft(OWNER_ID, [w1])).invoiceNumber).toBe("INV-0004");
        expect(await settings()).toMatchObject({ next: 5 });
      });

      it("puts settings back on undo when no number would be handed out again", async () => {
        const now = new Date();
        await seed();
        const before = must(await settings());
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-undo-ok",
            changes: [
              {
                ref: "set",
                kind: "invoicing_settings",
                action: "edit",
                version: etagFor(before.updatedAt),
                fields: { nextInvoiceSequence: 20, defaultPaymentTermsDays: 14 },
              },
            ],
          },
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["set"] }, now);
        await ds.query(
          `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date)
           VALUES ($1, 'INV-0002-OLD', 'Imported', '2026-01-31', '2026-03-02')`,
          [OWNER_ID],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await settings()).toMatchObject({ prefix: "INV-", next: 3 });
        expect((await invoicing.getSettings(OWNER_ID)).settings.defaultPaymentTermsDays).toBe(30);
      });

      it("undoes a settings edit and a new draft of the same commit: the draft goes, the settings come back, no number is handed out twice", async () => {
        const now = new Date();
        const { w1, w2 } = await seed();
        const before = must(await settings());
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-and-draft-undo",
            changes: [
              edit("set", { nextInvoiceSequence: 10, defaultPaymentTermsDays: 14 }),
              add("inv", [w1]),
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["set", "inv"] }, now);
        // The draft took INV-0010 under the edited settings; 1 Feb 2026 + 14 days = 15 Feb 2026.
        const added = must(
          await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0010" }),
        );
        expect(added.dueDate).toBe("2026-02-15");
        expect(await settings()).toMatchObject({ next: 11 });
        expect(before.next).toBe(3);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 1, kept: 0 });
        expect(await invoice(added.id)).toBeUndefined();
        expect(await linkOf(w1)).toBeNull();
        expect((await invoicing.getSettings(OWNER_ID)).settings.defaultPaymentTermsDays).toBe(30);
        // The next number does not go back to 3: INV-0010 was handed out (and removed by the
        // undo), and a removed draft's number is never handed out again.
        expect(await settings()).toMatchObject({ prefix: "INV-", next: 11 });
        expect((await draft(OWNER_ID, [w2])).invoiceNumber).toBe("INV-0011");
        expect(await numbersOf()).toEqual(["INV-0001", "INV-0002", "INV-0011"]);
      });

      describe("the business details (owner decision, 11 December 2026)", () => {
        it("stages all four with the form's rules and marks the row as needing the warning", async () => {
          const now = new Date();
          const { staged } = await stageDetails("biz-stage", now);
          expect(staged.changeErrors).toEqual([]);
          const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
          expect(preview.changes).toHaveLength(1);
          expect(preview.changes[0]).toMatchObject({
            ref: "biz",
            status: "ready",
            confirm: "business_details",
          });
          // The review page shows the before and after values (text trimmed as the form does).
          expect(preview.changes[0]?.fields).toEqual([
            {
              name: "businessName",
              before: "Studio Ltd",
              after: "North Studio Ltd",
              format: "text",
            },
            {
              name: "businessEmail",
              before: null,
              after: "billing@north.example",
              format: "text",
            },
            {
              name: "businessAddress",
              before: "1 Mill Lane, Leeds",
              after: "2 Canal Street, Leeds",
              format: "text",
            },
            { name: "vatNumber", before: "GB123456789", after: null, format: "text" },
          ]);
        });

        it("refuses the commit with 400 before any write without the confirmation", async () => {
          const now = new Date();
          const { before, staged } = await stageDetails("biz-refuse", now);
          for (const input of [{ rows: ["biz"] }, { rows: ["biz"], confirmDeletes: true }]) {
            const error = await caught(
              svc.commit(OWNER_ID, staged.batchId, { version: 1, ...input }, now),
              BadRequestException,
            );
            expect(error.getStatus()).toBe(400);
            expect(error.getResponse()).toMatchObject({
              code: "business_details_confirmation_required",
            });
            // Staged text is never echoed in the refusal.
            expect(JSON.stringify(error.getResponse())).not.toMatch(/North|Canal|north\.example/);
          }
          expect(await details()).toEqual({
            businessName: "Studio Ltd",
            businessEmail: null,
            businessAddress: "1 Mill Lane, Leeds",
            vatNumber: "GB123456789",
          });
          expect((await settings())?.updatedAt).toEqual(before.updatedAt);
          expect(await batchStatus(staged.batchId)).toBe("staged");
        });

        it("saves with the confirmation, and the undo puts back exactly what was there", async () => {
          const now = new Date();
          const { staged } = await stageDetails("biz-commit", now);
          const done = await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["biz"], confirmBusinessDetails: true },
            now,
          );
          expect(done.status).toBe("committed");
          expect(await details()).toEqual({
            businessName: "North Studio Ltd",
            businessEmail: "billing@north.example",
            businessAddress: "2 Canal Street, Leeds",
            vatNumber: null,
          });

          const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
          expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
          // The empty email stays empty and the cleared VAT number comes back.
          expect(await details()).toEqual({
            businessName: "Studio Ltd",
            businessEmail: null,
            businessAddress: "1 Mill Lane, Leeds",
            vatNumber: "GB123456789",
          });
        });

        it("keeps a business detail the user changed after the commit, and puts back the others", async () => {
          const now = new Date();
          const { staged } = await stageDetails("biz-then-form", now);
          await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["biz"], confirmBusinessDetails: true },
            now,
          );
          const committed = await invoicing.getSettings(OWNER_ID);
          await invoicing.updateSettings(
            OWNER_ID,
            { businessName: "Typed in Flump" },
            must(committed.updatedAt),
          );

          // Undo by value (security review M1): the name the user typed since stays; the email,
          // address and VAT number still hold what the commit wrote, so they go back.
          const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
          expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
          expect(await details()).toEqual({
            businessName: "Typed in Flump",
            businessEmail: null,
            businessAddress: "1 Mill Lane, Leeds",
            vatNumber: "GB123456789",
          });
        });

        it("keeps the settings when the user has changed every detail the commit wrote", async () => {
          const now = new Date();
          const { staged } = await stageDetails("biz-all-retyped", now);
          await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["biz"], confirmBusinessDetails: true },
            now,
          );
          const retyped = {
            businessName: "Mine Ltd",
            businessEmail: "me@mine.example",
            businessAddress: "3 Dock Street, Leeds",
            vatNumber: "GB999999973",
          };
          await invoicing.updateSettings(OWNER_ID, retyped);
          const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
          expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
          expect(await details()).toEqual(retyped);
        });

        it("still puts the details back when a new invoice has saved the settings since", async () => {
          const now = new Date();
          const { staged } = await stageDetails("biz-then-invoice", now);
          await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["biz"], confirmBusinessDetails: true },
            now,
          );
          const committed = must(await settings());
          // A new draft takes INV-0003 and moves the settings on (a new version, next number 4).
          const w5 = await entry(OWNER_ID, 2, 30);
          expect((await draft(OWNER_ID, [w5])).invoiceNumber).toBe("INV-0003");
          const moved = must(await settings());
          expect(moved.updatedAt.getTime()).not.toBe(committed.updatedAt.getTime());

          const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
          expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
          expect(await details()).toEqual({
            businessName: "Studio Ltd",
            businessEmail: null,
            businessAddress: "1 Mill Lane, Leeds",
            vatNumber: "GB123456789",
          });
          // The numbering was never part of the edit: the invoice's number stays taken.
          expect(await settings()).toMatchObject({ prefix: "INV-", next: 4 });
        });

        it("undoes an entry saved before undo by value only at the version the commit left", async () => {
          const now = new Date();
          const { staged } = await stageDetails("biz-legacy-entry", now);
          await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["biz"], confirmBusinessDetails: true },
            now,
          );
          // As an entry from before this change: no values written to compare with.
          await ds.query(
            `UPDATE import_batches
             SET revert_data = jsonb_set(revert_data, '{changes,0,snapshot}',
                                         (revert_data #> '{changes,0,snapshot}') - 'written')
             WHERE id = $1`,
            [staged.batchId],
          );
          const w5 = await entry(OWNER_ID, 2, 30);
          await draft(OWNER_ID, [w5]);
          const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
          expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
          expect((await details()).businessName).toBe("North Studio Ltd");
        });

        it("puts back a stored detail exactly, even one outside today's form rules", async () => {
          const now = new Date();
          await seed();
          // A name saved before the form's 200 character limit, with spaces the form would trim.
          const legacy = ` ${"L".repeat(240)} `;
          await invoicing.updateSettings(OWNER_ID, { businessName: "Studio Ltd" });
          await ds.query(`UPDATE invoicing_settings SET business_name = $2 WHERE user_id = $1`, [
            OWNER_ID,
            legacy,
          ]);
          const staged = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-legacy",
              changes: [
                {
                  ref: "biz",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { businessName: "North Studio Ltd" },
                },
              ],
            },
            now,
          );
          expect(staged.changeErrors).toEqual([]);
          await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["biz"], confirmBusinessDetails: true },
            now,
          );
          const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
          expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
          expect((await details()).businessName).toBe(legacy);
        });

        it("refuses business details sent with another setting, by key, as separate_change", async () => {
          const now = new Date();
          await seed();
          const staged = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-mixed",
              changes: [
                {
                  ref: "mixed",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { defaultPaymentTermsDays: 14, vatNumber: "STAGED_TEXT" },
                },
              ],
            },
            now,
          );
          expect(staged.changeErrors).toEqual([
            { ref: "mixed", code: "separate_change", field: "vatNumber" },
          ]);
          expect(JSON.stringify(staged)).not.toContain("STAGED_TEXT");
        });

        it("refuses a business detail with a hidden character, by key, never its value", async () => {
          const now = new Date();
          await seed();
          const staged = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-hidden",
              changes: [
                {
                  ref: "hidden",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { businessName: "STAGED\u202ETEXT" },
                },
              ],
            },
            now,
          );
          expect(staged.changeErrors).toEqual([
            { ref: "hidden", code: "invalid_fields", field: "businessName" },
          ]);
          expect(JSON.stringify(staged)).not.toContain("STAGED");
        });

        it("keeps a business detail in the staged prior values only when the edit changes it", async () => {
          const now = new Date();
          await seed();
          await invoicing.updateSettings(OWNER_ID, {
            businessName: "Studio Ltd",
            businessAddress: "1 Mill Lane, Leeds",
          });
          const staged = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-prior",
              changes: [
                edit("terms", { defaultPaymentTermsDays: 14 }),
                {
                  ref: "name",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { businessName: "North Studio Ltd" },
                },
              ],
            },
            now,
          );
          // The second edit of the same settings is a duplicate target; stage it on its own.
          expect(staged.changeErrors).toEqual([{ ref: "name", code: "duplicate_target" }]);
          const named = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-prior-2",
              changes: [
                {
                  ref: "name",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { businessName: "North Studio Ltd" },
                },
              ],
            },
            now,
          );
          const terms = await priorOf(staged.batchId);
          expect(terms).toMatchObject({ defaultPaymentTermsDays: 30, invoicePrefix: "INV-" });
          for (const name of ["businessName", "businessEmail", "businessAddress", "vatNumber"]) {
            expect(Object.hasOwn(terms, name)).toBe(false);
          }
          const name = await priorOf(named.batchId);
          expect(name.businessName).toBe("Studio Ltd");
          expect(Object.hasOwn(name, "businessAddress")).toBe(false);
          expect(Object.hasOwn(name, "vatNumber")).toBe(false);
        });

        it("never answers no_change to a business detail, so a guess is not confirmed", async () => {
          const now = new Date();
          await seed();
          await invoicing.updateSettings(OWNER_ID, { businessName: "Studio Ltd" });
          const staged = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-guess",
              changes: [
                edit("same-prefix", { invoicePrefix: "INV-" }),
                {
                  ref: "same-name",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { businessName: "Studio Ltd" },
                },
              ],
            },
            now,
          );
          // The prefix the agent can read still answers no_change; the name it cannot read does not.
          expect(staged.changeErrors).toEqual([{ ref: "same-prefix", code: "no_change" }]);
        });

        it("refuses a business detail outside the form's rules by its key, never its value", async () => {
          const now = new Date();
          await seed();
          const staged = await svc.stageChanges(
            OWNER_ID,
            {
              idempotencyKey: "biz-invalid",
              changes: [
                {
                  ref: "bad",
                  kind: "invoicing_settings",
                  action: "edit",
                  fields: { businessEmail: "STAGED_TEXT not an email" },
                },
              ],
            },
            now,
          );
          expect(staged.changeErrors).toEqual([
            { ref: "bad", code: "invalid_fields", field: "businessEmail" },
          ]);
          expect(JSON.stringify(staged)).not.toContain("STAGED_TEXT");
        });
      });

      it("moves the version on a settings form save, so a second save with the same If-Match gets 412", async () => {
        await seed();
        const read = await invoicing.getSettings(OWNER_ID);
        const ifMatch = must(read.updatedAt);
        const first = await invoicing.updateSettings(
          OWNER_ID,
          { defaultPaymentTermsDays: 14 },
          ifMatch,
        );
        expect(must(first.updatedAt).getTime()).not.toBe(ifMatch.getTime());
        expect((await settings())?.updatedAt).toEqual(first.updatedAt);
        // A second tab still holding the first version.
        const second = await caught(
          invoicing.updateSettings(OWNER_ID, { defaultPaymentTermsDays: 60 }, ifMatch),
          PreconditionFailedException,
        );
        expect(second.getStatus()).toBe(412);
        expect((await invoicing.getSettings(OWNER_ID)).settings.defaultPaymentTermsDays).toBe(14);
      });

      it("keeps a form edit of the settings made after an agent's commit when the change set is undone", async () => {
        const now = new Date();
        await seed();
        const before = must(await settings());
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "settings-then-form",
            changes: [
              {
                ...edit("set", { defaultPaymentTermsDays: 14 }),
                version: etagFor(before.updatedAt),
              },
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["set"] }, now);
        const committed = await invoicing.getSettings(OWNER_ID);
        expect(committed.settings.defaultPaymentTermsDays).toBe(14);
        // The user's own save from the form, at the version the commit left.
        await invoicing.updateSettings(
          OWNER_ID,
          { defaultPaymentTermsDays: 21 },
          must(committed.updatedAt),
        );

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect((await invoicing.getSettings(OWNER_ID)).settings.defaultPaymentTermsDays).toBe(21);
      });
    });

    const hoursOf = async (id: string) =>
      Number(must(await ds.getRepository(WorkLogEntry).findOneBy({ id })).hoursWorked);

    /** Stages a new draft over W1 and W2 and a work log edit of W1 to 8 hours. */
    const stageDraftAndEdit = async (key: string) => {
      const now = new Date();
      const seeded = await seed();
      const w1Row = must(await ds.getRepository(WorkLogEntry).findOneBy({ id: seeded.w1 }));
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: key,
          changes: [
            add("inv", [seeded.w1, seeded.w2]),
            {
              ref: "wl",
              kind: "work_log",
              action: "edit",
              targetId: seeded.w1,
              version: etagFor(w1Row.updatedAt),
              fields: { hoursWorked: 8 },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      return { ...seeded, staged, now };
    };

    /** Stages and commits a work log edit of W1 (7.5h to 8h) and a new draft naming W1. */
    const commitEditAndDraft = async (key: string, withSettings: boolean) => {
      const now = new Date();
      const seeded = await seed();
      const w1Row = must(await ds.getRepository(WorkLogEntry).findOneBy({ id: seeded.w1 }));
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: key,
          changes: [
            add("inv", [seeded.w1]),
            {
              ref: "wl",
              kind: "work_log",
              action: "edit",
              targetId: seeded.w1,
              version: etagFor(w1Row.updatedAt),
              fields: { hoursWorked: 8 },
            },
            ...(withSettings ? [edit("set", { defaultPaymentTermsDays: 14 })] : []),
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      const rows = withSettings ? ["inv", "wl", "set"] : ["inv", "wl"];
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows }, now);
      const added = must(await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0003" }));
      // By hand: 8h x £45 = £360.00 saved on W1, and the draft's total from it.
      expect(must(await invoice(added.id)).total).toBe(360);
      return { ...seeded, staged, added, now };
    };

    describe("work log entries across rows of one change set", () => {
      it("saves a work log edit before the draft that takes the entry, with totals from the edited amount", async () => {
        const now = new Date();
        const { w1, w2 } = await seed();
        const w1Row = must(await ds.getRepository(WorkLogEntry).findOneBy({ id: w1 }));
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "work-log-edit-then-invoice",
            changes: [
              add("inv", [w1, w2]),
              {
                ref: "wl",
                kind: "work_log",
                action: "edit",
                targetId: w1,
                version: etagFor(w1Row.updatedAt),
                fields: { hoursWorked: 8, description: "Workshop" },
              },
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        // By hand: W1 after the edit is 8h x £45 = £360.00; W2 2.5h x £36.10 = £90.25;
        // subtotal £360.00 + £90.25 = £450.25 (before the edit it would be £427.75). No VAT.
        expect(preview.changes[0]?.fields).toEqual(
          expect.arrayContaining([
            {
              name: "workLogEntries",
              before: null,
              after: "2026-01-20 Work 2.5h\n2026-01-20 Workshop",
              format: "entries",
            },
            { name: "subtotal", before: null, after: 450.25, format: "money" },
            { name: "total", before: null, after: 450.25, format: "money" },
          ]),
        );
        const committed = await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["inv", "wl"] },
          now,
        );
        expect(committed.counts.changes).toMatchObject({ saved: 2 });
        const added = must(
          await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0003" }),
        );
        expect(must(await invoice(added.id))).toMatchObject({ subtotal: 450.25, total: 450.25 });
        expect([await linkOf(w1), await linkOf(w2)]).toEqual([added.id, added.id]);
      });

      it("refuses a draft saved without the ready work log edit its review totals used, writing nothing", async () => {
        const { w1, w2, staged, now } = await stageDraftAndEdit("draft-without-edit");
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        // The review names the edit the draft's totals use: 8h x £45 = £360.00 + £90.25 = £450.25.
        expect(preview.changes.map((c) => [c.ref, c.status, c.requires])).toEqual([
          ["inv", "ready", ["wl"]],
          ["wl", "ready", []],
        ]);
        expect(subtotalOf(preview)).toBe(450.25);
        const before = must(await settings());
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["inv"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          code: "import_conflict",
          conflicts: [{ ref: "inv", code: "requires_change" }],
        });
        expect(must(await settings()).next).toBe(before.next);
        expect([await linkOf(w1), await linkOf(w2)]).toEqual([null, null]);
        // The edit alone may still be saved.
        const committed = await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["wl"] },
          now,
        );
        expect(committed.counts.changes).toMatchObject({ saved: 1 });
        expect(await hoursOf(w1)).toBe(8);
      });

      it("shows and saves a draft's totals from the saved amounts when the work log edit it names cannot be saved", async () => {
        const { w1, staged, now } = await stageDraftAndEdit("draft-edit-stale");
        // W1 changed after staging (to 7h), so the staged edit is a conflict.
        const w1Row = must(await ds.getRepository(WorkLogEntry).findOneBy({ id: w1 }));
        await invoicing.updateWorkLog(OWNER_ID, w1, { hoursWorked: 7 }, w1Row.updatedAt);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((c) => [c.ref, c.status, c.code, c.requires])).toEqual([
          ["inv", "ready", undefined, []],
          ["wl", "conflict", "stale_target", []],
        ]);
        // By hand from what is saved: 7h x £45 = £315.00, plus W2 £90.25 = £405.25.
        expect(subtotalOf(preview)).toBe(405.25);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["inv"] }, now);
        const added = must(
          await ds.getRepository(Invoice).findOneBy({ invoiceNumber: "INV-0003" }),
        );
        expect(must(await invoice(added.id)).subtotal).toBe(405.25);
      });

      it("undoes a work log edit and a new draft naming its entry: the draft goes and the hours come back", async () => {
        const { w1, staged, added, now } = await commitEditAndDraft("undo-edit-and-draft", false);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 1, kept: 0 });
        expect(await invoice(added.id)).toBeUndefined();
        expect(await linkOf(w1)).toBeNull();
        // Back to 7.5h x £45 = £337.50, as before the commit.
        expect(await hoursOf(w1)).toBe(7.5);
        expect(
          Number(must(await ds.getRepository(WorkLogEntry).findOneBy({ id: w1 })).amount),
        ).toBe(337.5);
      });

      it("undoes a work log edit, a new draft naming its entry and a settings edit of one commit", async () => {
        const { w1, staged, added, now } = await commitEditAndDraft("undo-edit-draft-set", true);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 1, kept: 0 });
        expect(await invoice(added.id)).toBeUndefined();
        expect(await linkOf(w1)).toBeNull();
        expect(await hoursOf(w1)).toBe(7.5);
        expect((await invoicing.getSettings(OWNER_ID)).settings.defaultPaymentTermsDays).toBe(30);
      });

      it("keeps a work log edit on undo when the entry was changed outside the commit after the save", async () => {
        const { w1, staged, added, now } = await commitEditAndDraft("undo-edit-outside", false);
        // Another write to W1 after the save (the entry is on the draft, so the form refuses it;
        // this stands for any write the commit did not make).
        await ds.query(
          `UPDATE work_log_entries SET notes = 'Changed elsewhere', updated_at = now() + interval '1 second' WHERE id = $1`,
          [w1],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        // The draft goes (it is as the commit left it); the work log edit is kept, since W1 changed.
        expect(reverted.revert).toEqual({ restored: 0, removed: 1, kept: 1 });
        expect(await invoice(added.id)).toBeUndefined();
        expect(await linkOf(w1)).toBeNull();
        expect(await hoursOf(w1)).toBe(8);
        expect(must(await ds.getRepository(WorkLogEntry).findOneBy({ id: w1 })).notes).toBe(
          "Changed elsewhere",
        );
      });

      it("keeps a work log edit on undo when the user took the entry off the draft and edited it", async () => {
        const { w1, w2, staged, added, now } = await commitEditAndDraft("undo-edit-form", false);
        const current = must(await ds.getRepository(Invoice).findOneBy({ id: added.id }));
        await invoicing.updateInvoice(
          OWNER_ID,
          added.id,
          { workLogEntryIds: [w2] },
          current.updatedAt,
        );
        const w1Row = must(await ds.getRepository(WorkLogEntry).findOneBy({ id: w1 }));
        await invoicing.updateWorkLog(OWNER_ID, w1, { hoursWorked: 9 }, w1Row.updatedAt);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 2 });
        expect(await hoursOf(w1)).toBe(9);
      });

      it("refuses two drafts that name one entry, and a draft naming an entry the set deletes", async () => {
        const now = new Date();
        const { w1, w2 } = await seed();
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "entry-claimed-twice",
            changes: [
              add("one", [w1]),
              add("two", [w2, w1]),
              { ref: "del", kind: "work_log", action: "delete", targetId: w2 },
              add("three", [w2]),
            ],
          },
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "two", code: "entry_linked", field: "workLogEntryIds" },
          { ref: "three", code: "invalid_fields", field: "workLogEntryIds" },
        ]);
        // A later chunk cannot claim w1 either.
        const later = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: "entry-claimed-twice-2",
            batchId: staged.batchId,
            changes: [add("four", [w1])],
          },
          now,
        );
        expect(later.changeErrors).toEqual([
          { ref: "four", code: "entry_linked", field: "workLogEntryIds" },
        ]);
        const committed = await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 2, rows: ["one", "del"], confirmDeletes: true },
          now,
        );
        expect(committed.counts.changes).toMatchObject({ saved: 2 });
      });

      it("flags at review, and refuses at commit up front, a draft whose entry went on another draft after staging", async () => {
        const now = new Date();
        const { w1, w2 } = await seed();
        const staged = await svc.stageChanges(
          OWNER_ID,
          { idempotencyKey: "entry-taken-later", changes: [add("inv", [w1]), add("ok", [w2])] },
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const other = await draft(OWNER_ID, [w1], "Typed in Flump");
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((c) => [c.ref, c.status, c.code])).toEqual([
          ["inv", "conflict", "entry_linked"],
          ["ok", "ready", undefined],
        ]);
        const before = must(await settings());
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["inv", "ok"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          code: "import_conflict",
          conflicts: [{ ref: "inv", code: "entry_linked" }],
        });
        // Nothing was written: no number taken, w2 still free, w1 still on the other draft.
        expect(must(await settings()).next).toBe(before.next);
        expect(await linkOf(w2)).toBeNull();
        expect(await linkOf(w1)).toBe(other.id);
      });
    });
  },
);
