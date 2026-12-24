import "reflect-metadata";
import { INVOICE_REFUSALS } from "@flump/finance-engine/invoicing";
import { ConflictException } from "@nestjs/common";
import { DataSource, FindOperator, Repository } from "typeorm";
import type { DataSourceOptions, QueryRunner } from "typeorm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import type { MigrationClass } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { InvoicingService } from "./invoicing.service";

// Invoicing races (audit follow-up, 22 November 2026). Real Postgres only: row locks and
// deadlocks cannot be modelled in memory. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:56330/flump_races_test \
//     bunx vitest run src/modules/invoicing/invoicing-races.integration.spec.ts
//
// Each test lines two requests up behind a third connection that holds the contested rows
// locked, waits until both requests are blocked, then lets go, so the interleaving is the same
// on every run instead of depending on timing.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "races", String(Date.now())].join("_");

/** The class name of a rejection reason; throws when the reason is not an Error. */
const errorName = (reason: unknown): string => {
  if (!(reason instanceof Error)) {
    throw new Error("expected the rejection reason to be an Error");
  }
  return reason.constructor.name;
};

/** One request won and the other was refused with a 409, not a 500. */
const oneWonOneRefused = <T>(results: Array<PromiseSettledResult<T>>): T => {
  const won = results.filter((r): r is PromiseFulfilledResult<T> => r.status === "fulfilled");
  const lost = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  expect(lost.map((r) => errorName(r.reason))).toEqual(["ConflictException"]);
  expect(lost[0]?.reason).toBeInstanceOf(ConflictException);
  expect(won).toHaveLength(1);
  return must(won[0], "the fulfilled result").value;
};

const release = async (runner: QueryRunner): Promise<void> => {
  await runner.commitTransaction();
  await runner.release();
};

const ignore = () => undefined;

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "invoicing races (real Postgres)",
  () => {
    let ds: DataSource;
    // Every SQL statement the app sends, so a test can check the lock order Postgres is asked for.
    const queries: Array<string> = [];
    let service: InvoicingService;
    let migrations: Array<MigrationClass> = [];

    beforeAll(async () => {
      migrations = await discoverMigrations();
    });

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE_URL,
      }) as DataSourceOptions;
      queries.length = 0;
      const record = (query: string) => {
        queries.push(query);
      };
      ds = new DataSource({
        ...options,
        migrations,
        synchronize: false,
        migrationsRun: false,
        logging: ["query"],
        logger: {
          logQuery: record,
          logQueryError: ignore,
          logQuerySlow: ignore,
          logSchemaBuild: ignore,
          logMigration: ignore,
          log: ignore,
        },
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

    afterEach(async () => {
      vi.restoreAllMocks();
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const workLog = async (description: string): Promise<string> => {
      const { entry } = await service.createWorkLog(PERSON, {
        date: "2026-11-02",
        description,
        hoursWorked: 2,
        hourlyRate: 50,
      });
      return entry.id;
    };

    const invoiceFor = async (entryIds: Array<string>, clientName = "Client"): Promise<string> => {
      const { invoice } = await service.createInvoice(PERSON, {
        clientName,
        issueDate: "2026-11-03",
        workLogEntryIds: entryIds,
      });
      return invoice.id;
    };

    /** Opens a transaction on its own connection that holds these work-log rows locked. */
    const holdRows = async (ids: Array<string>): Promise<QueryRunner> => {
      const runner = ds.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      await runner.query(`SELECT id FROM work_log_entries WHERE id = ANY($1) FOR UPDATE`, [ids]);
      return runner;
    };

    /** Waits (up to 5s) until `count` other sessions are blocked on a lock. */
    const waitForBlocked = async (count: number): Promise<void> => {
      const deadline = Date.now() + 5000;
      for (;;) {
        const [row]: Array<{ n: number }> = await ds.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if ((row?.n ?? 0) >= count) {
          return;
        }
        if (Date.now() > deadline) {
          throw new Error(`only ${row?.n ?? 0} of ${count} requests blocked`);
        }
        await new Promise((resolve) => {
          setTimeout(resolve, 20);
        });
      }
    };

    const linkedTo = async (ids: Array<string>): Promise<Array<string | null>> => {
      const rows: Array<{ invoice_id: string | null }> = await ds.query(
        `SELECT invoice_id FROM work_log_entries WHERE id = ANY($1) ORDER BY id`,
        [ids],
      );
      return rows.map((r) => r.invoice_id);
    };

    it("two draft invoices taking the same free entries in opposite row orders: one wins, the other gets a 409, no deadlock", async () => {
      const [ownA, ownB, e1, e2] = [
        await workLog("A's own"),
        await workLog("B's own"),
        await workLog("free one"),
        await workLog("free two"),
      ];
      const invoiceA = await invoiceFor([ownA], "Client A");
      const invoiceB = await invoiceFor([ownB], "Client B");

      // Postgres promises no row order without ORDER BY. Return the second unordered read of the
      // requested entries reversed, as another plan could, so the two requests meet the rows in
      // opposite orders.
      const find = Repository.prototype.find;
      let unorderedReads = 0;
      vi.spyOn(Repository.prototype, "find").mockImplementation(async function (
        this: Repository<WorkLogEntry>,
        options,
      ) {
        const rows: Array<WorkLogEntry> = await find.call(this, options);
        const where = Array.isArray(options?.where) ? undefined : options?.where;
        const unordered = where?.id instanceof FindOperator && !options?.lock && !options?.order;
        if (this.metadata.target === WorkLogEntry && unordered && ++unorderedReads === 2) {
          return [...rows].reverse();
        }
        return rows;
      });

      const holder = await holdRows([e1, e2]);
      const requests = [
        service.updateInvoice(PERSON, invoiceA, { workLogEntryIds: [ownA, e1, e2] }),
        service.updateInvoice(PERSON, invoiceB, { workLogEntryIds: [ownB, e1, e2] }),
      ];
      await waitForBlocked(2);
      await release(holder);
      const winner = oneWonOneRefused(await Promise.allSettled(requests));

      const winnerId = winner.invoice.id;
      const loserId = winnerId === invoiceA ? invoiceB : invoiceA;
      const loserOwn = winnerId === invoiceA ? ownB : ownA;
      expect(await linkedTo([e1, e2])).toEqual([winnerId, winnerId]);
      // The guard itself: Postgres takes a statement's row locks in its output order, so every
      // locking read of work-log rows must sort by id before FOR UPDATE. Without the sort, two
      // requests can lock the same rows in different orders whatever the JavaScript order is.
      const lockingReads = queries.filter(
        (q) => /FROM "work_log_entries"/.test(q) && /FOR UPDATE/.test(q),
      );
      expect(lockingReads.length).toBeGreaterThanOrEqual(2);
      for (const q of lockingReads) {
        expect(q).toMatch(/ORDER BY "\w+"\."id" ASC\s+FOR UPDATE$/);
      }
      expect(winner.invoice.entries.map((e) => e.id).sort()).toEqual(
        [winnerId === invoiceA ? ownA : ownB, e1, e2].sort(),
      );
      // The refused invoice is unchanged: its own entry only, and its total is that entry's.
      const loser = await service.getInvoice(PERSON, loserId);
      expect(loser.invoice.entries.map((e) => e.id)).toEqual([loserOwn]);
      // 2 hours at £50 an hour = £100.
      expect(loser.invoice.total).toBe(100);
    });

    it("two createInvoice calls for the same entry, before any settings row exists: one invoice, the other gets a 409", async () => {
      const e1 = await workLog("contested");
      const holder = await holdRows([e1]);
      const requests = [invoiceFor([e1], "First"), invoiceFor([e1], "Second")];
      await waitForBlocked(2);
      await release(holder);
      const winnerId = oneWonOneRefused(await Promise.allSettled(requests));

      expect(await linkedTo([e1])).toEqual([winnerId]);
      const invoices: Array<{ id: string; invoice_number: string }> = await ds.query(
        "SELECT id, invoice_number FROM invoices",
      );
      expect(invoices).toEqual([{ id: winnerId, invoice_number: "INV-0001" }]);
      const settings: Array<{ next_invoice_sequence: number }> = await ds.query(
        "SELECT next_invoice_sequence FROM invoicing_settings WHERE user_id = $1",
        [PERSON],
      );
      expect(settings).toEqual([{ next_invoice_sequence: 2 }]);
    });

    it("createInvoice and a draft's update claiming the same entry: one claim, the other gets a 409", async () => {
      const ownB = await workLog("B's own");
      const invoiceB = await invoiceFor([ownB], "Client B");
      const e1 = await workLog("contested");

      const holder = await holdRows([e1]);
      const requests: Array<Promise<string>> = [
        invoiceFor([e1], "New"),
        service
          .updateInvoice(PERSON, invoiceB, { workLogEntryIds: [ownB, e1] })
          .then((view) => view.invoice.id),
      ];
      await waitForBlocked(2);
      await release(holder);
      const winnerId = oneWonOneRefused(await Promise.allSettled(requests));

      expect(await linkedTo([e1])).toEqual([winnerId]);
      // Every stored invoice's subtotal is the sum of the entries linked to it, so no invoice
      // bills an entry another invoice holds. Each entry is 2 hours at £50 = £100.
      const totals: Array<{ subtotal: string; linked: string }> = await ds.query(
        `SELECT i.subtotal::text AS subtotal, coalesce(sum(w.amount), 0)::text AS linked
         FROM invoices i LEFT JOIN work_log_entries w ON w.invoice_id = i.id
        GROUP BY i.id ORDER BY i.invoice_number`,
      );
      expect(totals.map((t) => Number(t.subtotal))).toEqual(totals.map((t) => Number(t.linked)));
      expect(totals.map((t) => Number(t.subtotal)).sort()).toEqual(
        winnerId === invoiceB ? [200] : [100, 100],
      );
    });

    it("restoring a void invoice and a new invoice claiming its entry: one claim, the other gets a 409", async () => {
      const e1 = await workLog("voided then contested");
      const voided = await invoiceFor([e1], "Voided");
      await service.voidInvoice(PERSON, voided);
      // The void kept its entry in the uuid[] column, in real Postgres.
      const kept: Array<{ voided_entry_ids: Array<string> }> = await ds.query(
        "SELECT voided_entry_ids FROM invoices WHERE id = $1",
        [voided],
      );
      expect(kept).toEqual([{ voided_entry_ids: [e1] }]);

      const holder = await holdRows([e1]);
      const requests: Array<Promise<string>> = [
        invoiceFor([e1], "New"),
        service.restoreInvoiceToDraft(PERSON, voided).then((view) => view.invoice.id),
      ];
      await waitForBlocked(2);
      await release(holder);
      const winnerId = oneWonOneRefused(await Promise.allSettled(requests));
      expect(await linkedTo([e1])).toEqual([winnerId]);
    });

    /** An invoice for £100 (2 hours at £50) paid on its issue date and added to Self Assessment. */
    const paidInvoice = async (): Promise<{ id: string; recordId: string }> => {
      const id = await invoiceFor([await workLog("paid work")]);
      await service.issueInvoice(PERSON, id);
      const { invoice } = await service.markInvoicePaid(PERSON, id, {
        paidDate: "2026-11-03",
        addToSelfAssessment: true,
      });
      return { id, recordId: must(invoice.taxRecordId, "the linked record") };
    };

    it("marks an invoice as not paid while its record is being deleted: they queue, with no deadlock", async () => {
      const { id, recordId } = await paidInvoice();
      const { invoice } = await service.getInvoice(PERSON, id);
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      await holder.query("SELECT id FROM tax_records WHERE id = $1 FOR UPDATE", [recordId]);
      const unpaid = service.markInvoiceUnpaid(PERSON, id, new Date(invoice.updatedAt));
      const settled = Promise.allSettled([unpaid]);
      await waitForBlocked(1);
      // The delete clears the invoice's link, so it needs the invoice row the request must not hold.
      await holder.query("DELETE FROM tax_records WHERE id = $1", [recordId]);
      await release(holder);

      const [result] = await settled;
      expect(result?.status).toBe("fulfilled");
      const [row] = await ds.query(
        `SELECT status, paid_date, tax_record_id FROM invoices WHERE id = $1`,
        [id],
      );
      expect(row).toEqual({ status: "issued", paid_date: null, tax_record_id: null });
      expect(await ds.getRepository(TaxRecord).count()).toBe(0);
    });

    it("two payment changes at once: the second meets the first's result, and the record follows the invoice", async () => {
      const { id, recordId } = await paidInvoice();
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      await holder.query("SELECT id FROM tax_records WHERE id = $1 FOR UPDATE", [recordId]);
      const requests = [
        service.markInvoiceUnpaid(PERSON, id),
        service.changeInvoicePaidDate(PERSON, id, { paidDate: "2026-11-04" }),
      ];
      const settled = Promise.allSettled(requests);
      await waitForBlocked(2);
      await release(holder);
      const results = await settled;

      expect(results[0]?.status).toBe("fulfilled");
      const [row]: Array<{ status: string; tax_record_id: string | null }> = await ds.query(
        `SELECT status, tax_record_id FROM invoices WHERE id = $1`,
        [id],
      );
      expect(row).toEqual({ status: "issued", tax_record_id: null });
      expect(await ds.getRepository(TaxRecord).count()).toBe(0);
    });

    it("changes the paid date and the record's date together in one version", async () => {
      const { id, recordId } = await paidInvoice();
      await service.changeInvoicePaidDate(PERSON, id, { paidDate: "2026-11-05" });
      const [row] = await ds.query(
        `SELECT i.paid_date::text AS paid, t.date::text AS counted, t.amount::text AS amount
           FROM invoices i JOIN tax_records t ON t.id = i.tax_record_id WHERE i.id = $1`,
        [id],
      );
      expect(row).toEqual({ paid: "2026-11-05", counted: "2026-11-05", amount: "100.00" });
      expect(recordId).toBe((await service.getInvoice(PERSON, id)).invoice.taxRecordId);
    });

    it("refuses to mark as not paid while the record has a receipt, and changes nothing", async () => {
      const { id, recordId } = await paidInvoice();
      await ds.query(
        `UPDATE tax_records SET receipt_filename = 'receipt.pdf', receipt_mime_type = 'application/pdf',
                receipt_data = 'v1:x:y:z' WHERE id = $1`,
        [recordId],
      );
      await expect(service.markInvoiceUnpaid(PERSON, id)).rejects.toThrow(
        INVOICE_REFUSALS.recordHasReceipt,
      );
      expect((await service.getInvoice(PERSON, id)).invoice).toMatchObject({
        status: "paid",
        taxRecordId: recordId,
      });
    });

    it("two drafts given the same number at once: one takes it, the other gets a 409", async () => {
      const entries = [await workLog("one"), await workLog("two")];
      await invoiceFor([await workLog("first, so the settings row exists")]);
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      await holder.query("SELECT id FROM invoicing_settings WHERE user_id = $1 FOR UPDATE", [
        PERSON,
      ]);
      const requests = entries.map((entryId, index) =>
        service.createInvoice(PERSON, {
          clientName: "Client",
          issueDate: "2026-11-03",
          workLogEntryIds: [entryId],
          invoiceNumber: index === 0 ? "OLD-1" : "old-1",
        }),
      );
      const settled = Promise.allSettled(requests);
      await waitForBlocked(2);
      await release(holder);
      oneWonOneRefused(await settled);
      expect(await ds.getRepository(Invoice).count()).toBe(2);
    });

    it("stores a void's lines, and reads them back once an entry is on another invoice", async () => {
      const entry = await workLog("voided work");
      const voided = await invoiceFor([entry]);
      await service.voidInvoice(PERSON, voided);
      await service.updateWorkLog(PERSON, entry, { hoursWorked: 9 });
      await invoiceFor([entry], "Another client");
      expect((await service.getInvoice(PERSON, voided)).invoice).toMatchObject({
        lineCount: 1,
        totalHours: 2,
        subtotal: 100,
        voidedLines: [
          {
            date: "2026-11-02",
            description: "voided work",
            hoursWorked: 2,
            hourlyRate: 50,
            amount: 100,
            notes: null,
          },
        ],
      });
    });
  },
);
