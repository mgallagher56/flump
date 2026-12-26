import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import type { InvoiceDto } from "@flump/api-contract";
import { BadRequestException, ConflictException, HttpException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { PlanService } from "../../billing/plan.service";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { InvoicingService } from "../invoicing/invoicing.service";
import { ImportsService } from "./imports.service";

// An AI app proposes issuing an invoice or marking it as paid (docs/audit/plans/decisions/
// 2026-12-24-ai-invoice-issue-and-payment.md). This suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/imports/imports-changes-invoice-status.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-invoice-status";
const OTHER_ID = "other-invoice-status";
const NOW = new Date("2026-05-20T12:00:00.000Z");
const ISSUE_DATE = "2026-03-01";

type Fields = Record<string, string | boolean>;

const change = (ref: string, invoice: Pick<InvoiceDto, "id" | "updatedAt">, fields: Fields) => ({
  ref,
  kind: "invoice",
  action: "edit" as const,
  targetId: invoice.id,
  version: etagFor(invoice.updatedAt),
  fields,
});

const plusEnforced = async () => true;

const paidOn = (paidDate: string): Fields => ({ status: "paid", paidDate });

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "an AI app's proposals to issue an invoice or mark it as paid (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;
    let invoicing: InvoicingService;

    const services = (plan: PlanService) => {
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, plan);
      invoicing = new InvoicingService(
        ds.getRepository(InvoicingSettings),
        ds.getRepository(WorkLogEntry),
        ds.getRepository(Invoice),
        plan,
      );
    };

    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ["Date"], now: NOW });
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      services(allowAllPlanService());
    });

    afterEach(async () => {
      vi.useRealTimers();
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    /** A draft of one 3h x £40 entry with 20% VAT: £120.00 + £24.00 = £144.00. */
    const draft = async (userId = OWNER_ID): Promise<InvoiceDto> => {
      const { entry } = await invoicing.createWorkLog(userId, {
        date: "2026-02-20",
        description: "Site plan",
        hoursWorked: 3,
        hourlyRate: 40,
      });
      const { invoice } = await invoicing.createInvoice(userId, {
        workLogEntryIds: [entry.id],
        clientName: "Harbour Ltd",
        issueDate: ISSUE_DATE,
        vatRatePct: 20,
      });
      return invoice;
    };
    const issued = async (): Promise<InvoiceDto> =>
      (await invoicing.issueInvoice(OWNER_ID, (await draft()).id)).invoice;

    let key = 0;
    const stage = (...changes: Array<ReturnType<typeof change>>) => {
      key += 1;
      return svc.stageChanges(OWNER_ID, { idempotencyKey: `invoice-status-${key}`, changes }, NOW);
    };
    const commit = (batchId: string, rows: Array<string>) =>
      svc.commit(OWNER_ID, batchId, { version: 1, rows, confirmInvoiceStatus: true }, NOW);
    const commitIncome = (batchId: string, rows: Array<string>) =>
      svc.commit(OWNER_ID, batchId, { version: 1, rows, confirmInvoiceIncome: true }, NOW);
    const income = async (): Promise<Array<object>> =>
      ds.query(
        `SELECT type, source, category, name, amount::float AS amount, frequency, date::text AS date
           FROM tax_records WHERE user_id = $1`,
        [OWNER_ID],
      );

    const saved = async (id: string) => {
      const [row]: Array<{
        status: string;
        paidDate: string | null;
        issued: boolean;
        total: number;
        taxRecordId: string | null;
      }> = await ds.query(
        `SELECT status, paid_date::text AS "paidDate", issued_at IS NOT NULL AS issued,
                total::float AS total, tax_record_id AS "taxRecordId"
         FROM invoices WHERE id = $1`,
        [id],
      );
      return must(row, "invoice");
    };
    const taxRecords = async (): Promise<number> => {
      const [row]: Array<{ n: number }> = await ds.query(
        "SELECT count(*)::int AS n FROM tax_records",
      );
      return must(row).n;
    };

    const outcomeAfter = async (
      start: () => Promise<InvoiceDto>,
      fields: Fields,
      then: (id: string) => Promise<{ invoice: InvoiceDto }>,
    ) => {
      const invoice = await start();
      const { batchId } = await stage(change("a", invoice, fields));
      await commit(batchId, ["a"]);
      await then(invoice.id);
      const before = await saved(invoice.id);
      expect((await svc.get(OWNER_ID, batchId, NOW)).backToDraft).toEqual([]);
      expect((await svc.revert(OWNER_ID, batchId, NOW)).revert).toEqual({
        restored: 0,
        removed: 0,
        kept: 1,
      });
      expect(await saved(invoice.id)).toEqual(before);
      return before;
    };

    it("shows the status, date and saved total, saves with the warning confirmed and undoes it", async () => {
      const invoice = await draft();
      const { batchId, changeErrors } = await stage(change("a", invoice, { status: "issued" }));
      expect(changeErrors).toEqual([]);

      const preview = await svc.preview(OWNER_ID, batchId, {}, NOW);
      expect(preview.changes).toEqual([
        expect.objectContaining({
          status: "ready",
          confirm: "invoice_status",
          title: "INV-0001: Harbour Ltd",
          fields: [
            { name: "status", before: "draft", after: "issued", format: "text" },
            { name: "issueDate", before: ISSUE_DATE, after: ISSUE_DATE, format: "date" },
            { name: "total", before: 144, after: 144, format: "money" },
          ],
        }),
      ]);

      const done = await commit(batchId, ["a"]);
      expect(done.backToDraft).toEqual(["INV-0001"]);
      expect((await svc.get(OWNER_ID, batchId, NOW)).backToDraft).toEqual(["INV-0001"]);
      expect(await saved(invoice.id)).toMatchObject({ status: "issued", issued: true, total: 144 });

      const undone = await svc.revert(OWNER_ID, batchId, NOW);
      expect(undone).toMatchObject({
        revert: { restored: 1, removed: 0, kept: 0 },
        backToDraft: [],
      });
      expect(await saved(invoice.id)).toMatchObject({ status: "draft", issued: false });
    });

    it("marks an issued invoice as paid, adds nothing to Self Assessment, and undo leaves it issued", async () => {
      const invoice = await issued();
      const { batchId } = await stage(change("a", invoice, paidOn("2026-04-06")));
      const preview = await svc.preview(OWNER_ID, batchId, {}, NOW);
      expect(preview.changes[0]?.fields).toContainEqual({
        name: "paidDate",
        before: null,
        after: "2026-04-06",
        format: "date",
      });
      const done = await commit(batchId, ["a"]);
      expect(done.backToDraft).toEqual([]);
      expect(await saved(invoice.id)).toMatchObject({
        status: "paid",
        paidDate: "2026-04-06",
        taxRecordId: null,
      });
      expect(await taxRecords()).toBe(0);

      await svc.revert(OWNER_ID, batchId, NOW);
      expect(await saved(invoice.id)).toMatchObject({
        status: "issued",
        paidDate: null,
        issued: true,
      });
    });

    it("issues a draft and marks it as paid in one row, and undo puts the whole row back", async () => {
      const invoice = await draft();
      const { batchId } = await stage(change("a", invoice, paidOn(ISSUE_DATE)));
      const done = await commit(batchId, ["a"]);
      expect(done.backToDraft).toEqual(["INV-0001"]);
      expect(await saved(invoice.id)).toMatchObject({
        status: "paid",
        paidDate: ISSUE_DATE,
        issued: true,
        total: 144,
      });
      await svc.revert(OWNER_ID, batchId, NOW);
      expect(await saved(invoice.id)).toMatchObject({
        status: "draft",
        paidDate: null,
        issued: false,
      });
    });

    it("adds the income without VAT to Self Assessment with the payment, and undo takes both back", async () => {
      const invoice = await draft();
      const { batchId, changeErrors } = await stage(
        change("a", invoice, { ...paidOn("2026-04-06"), addToSelfAssessment: true }),
      );
      expect(changeErrors).toEqual([]);
      const [row] = (await svc.preview(OWNER_ID, batchId, {}, NOW)).changes;
      expect(row).toMatchObject({ status: "ready", confirm: "invoice_income" });
      expect(row?.fields).toEqual([
        { name: "status", before: "draft", after: "paid", format: "text" },
        { name: "paidDate", before: null, after: "2026-04-06", format: "date" },
        { name: "issueDate", before: ISSUE_DATE, after: ISSUE_DATE, format: "date" },
        { name: "total", before: 144, after: 144, format: "money" },
        { name: "addToSelfAssessment", before: null, after: 120, format: "money" },
      ]);

      const refused = await caught(commit(batchId, ["a"]), BadRequestException);
      expect(refused.getResponse()).toMatchObject({ code: "invoice_income_confirmation_required" });
      expect(await income()).toEqual([]);

      await commitIncome(batchId, ["a"]);
      expect(await income()).toEqual([
        {
          type: "income",
          source: "self-employed",
          category: "self_employed_income",
          name: "Invoice INV-0001 - Harbour Ltd",
          amount: 120,
          frequency: "one-off",
          date: "2026-04-06",
        },
      ]);
      expect((await svc.revert(OWNER_ID, batchId, NOW)).revert).toMatchObject({ restored: 1 });
      expect(await income()).toEqual([]);
      expect(await saved(invoice.id)).toMatchObject({
        status: "draft",
        paidDate: null,
        issued: false,
        taxRecordId: null,
      });
    });

    const paidInvoice = async () =>
      (await invoicing.markInvoicePaid(OWNER_ID, (await issued()).id, { paidDate: "2026-04-05" }))
        .invoice;

    it("adds a paid invoice once, and undo leaves it paid", async () => {
      const invoice = await paidInvoice();
      const { batchId } = await stage(change("a", invoice, { addToSelfAssessment: true }));
      const [row] = (await svc.preview(OWNER_ID, batchId, {}, NOW)).changes;
      expect(row?.fields.map(({ name, after }) => [name, after])).toEqual([
        ["paidDate", "2026-04-05"],
        ["issueDate", ISSUE_DATE],
        ["total", 144],
        ["addToSelfAssessment", 120],
      ]);
      await commitIncome(batchId, ["a"]);
      expect(await income()).toEqual([
        expect.objectContaining({ amount: 120, date: "2026-04-05" }),
      ]);
      const after = (await invoicing.getInvoice(OWNER_ID, invoice.id)).invoice;
      expect(
        (await stage(change("again", after, { addToSelfAssessment: true }))).changeErrors,
      ).toEqual([{ ref: "again", code: "locked" }]);

      await svc.revert(OWNER_ID, batchId, NOW);
      expect(await income()).toEqual([]);
      expect(await saved(invoice.id)).toMatchObject({
        status: "paid",
        paidDate: "2026-04-05",
        taxRecordId: null,
      });
    });

    it("refuses the save when the person added the income themselves since the review", async () => {
      const invoice = await paidInvoice();
      const { batchId } = await stage(change("a", invoice, { addToSelfAssessment: true }));
      await invoicing.syncInvoiceToTax(OWNER_ID, invoice.id);
      await caught(commitIncome(batchId, ["a"]), ConflictException);
      expect(await income()).toHaveLength(1);
    });

    it("undo keeps a Self Assessment record the person has changed or put a receipt on", async () => {
      for (const touch of [
        "amount = 100, updated_at = updated_at + interval '1 second'",
        "receipt_filename = 'r.pdf', receipt_mime_type = 'application/pdf', receipt_data = 'v1:x:y:z'",
      ]) {
        const invoice = await paidInvoice();
        const { batchId } = await stage(change("a", invoice, { addToSelfAssessment: true }));
        await commitIncome(batchId, ["a"]);
        const { taxRecordId } = await saved(invoice.id);
        await ds.query(`UPDATE tax_records SET ${touch} WHERE id = $1`, [taxRecordId]);
        expect((await svc.revert(OWNER_ID, batchId, NOW)).revert).toMatchObject({ kept: 1 });
        expect((await saved(invoice.id)).taxRecordId).toBe(taxRecordId);
      }
      expect(await income()).toHaveLength(2);
    });

    it("undoes the payment when the person has deleted the record it added", async () => {
      const invoice = await issued();
      const { batchId } = await stage(
        change("a", invoice, { ...paidOn("2026-04-06"), addToSelfAssessment: true }),
      );
      await commitIncome(batchId, ["a"]);
      await ds.query("DELETE FROM tax_records WHERE user_id = $1", [OWNER_ID]);
      expect((await svc.revert(OWNER_ID, batchId, NOW)).revert).toMatchObject({ restored: 1 });
      expect(await saved(invoice.id)).toMatchObject({ status: "issued", paidDate: null });
    });

    it("writes nothing without the warning's confirmation, and an import refuses the flag", async () => {
      const invoice = await draft();
      const { batchId } = await stage(change("a", invoice, { status: "issued" }));
      const failure = await caught(
        svc.commit(OWNER_ID, batchId, { version: 1, rows: ["a"] }, NOW),
        BadRequestException,
      );
      expect(failure.getResponse()).toMatchObject({ code: "invoice_status_confirmation_required" });
      expect((await saved(invoice.id)).status).toBe("draft");

      const imported = await svc.stage(
        OWNER_ID,
        {
          idempotencyKey: "invoice-status-import",
          accounts: [{ ref: "acc", name: "Harbour saver", type: "Saving" }],
          balances: [{ accountRef: "acc", month: "2026-04", value: 100 }],
        },
        NOW,
      );
      await expect(
        svc.commit(OWNER_ID, imported.batchId, { version: 1, confirmInvoiceStatus: true }, NOW),
      ).rejects.toThrow("confirmInvoiceStatus is for change sets");
    });

    it("takes only issued, or paid with a real date from the issue date to today", async () => {
      const invoice = await draft();
      const cases: Array<[Fields, string, string | undefined]> = [
        [{ status: "void" }, "invalid_fields", "status"],
        [{ status: "draft" }, "invalid_fields", "status"],
        [{ status: "paid" }, "invalid_fields", "paidDate"],
        [{ status: "issued", paidDate: ISSUE_DATE }, "invalid_fields", "paidDate"],
        [{ paidDate: ISSUE_DATE }, "invalid_fields", "paidDate"],
        [paidOn("2026-02-28"), "invalid_fields", "paidDate"],
        [paidOn("2026-05-21"), "invalid_fields", "paidDate"],
        [{ addToSelfAssessment: true }, "invalid_fields", "addToSelfAssessment"],
        [{ status: "issued", addToSelfAssessment: true }, "invalid_fields", "addToSelfAssessment"],
        [{ ...paidOn(ISSUE_DATE), clientName: "Quay Ltd" }, "separate_change", "status"],
      ];
      const { changeErrors } = await stage(
        ...cases.map(([fields], at) => change(`r${at}`, invoice, fields)),
      );
      expect(changeErrors).toEqual(
        cases.map(([, code, field], at) => ({
          ref: `r${at}`,
          code,
          ...(field !== undefined && { field }),
        })),
      );
      expect((await saved(invoice.id)).status).toBe("draft");
    });

    it("reads today as the UK date late on a summer evening", async () => {
      const invoice = await draft();
      vi.setSystemTime(new Date("2026-05-20T23:30:00.000Z"));
      expect((await stage(change("a", invoice, paidOn("2026-05-21")))).changeErrors).toEqual([]);
      expect((await stage(change("a", invoice, paidOn("2026-05-22")))).changeErrors).toHaveLength(
        1,
      );
    });

    it("changes nothing else about an issued invoice, and nothing about a paid or void one", async () => {
      const sent = await issued();
      const second = await issued();
      const paid = (
        await invoicing.markInvoicePaid(OWNER_ID, second.id, { paidDate: "2026-04-01" })
      ).invoice;
      const voided = (await invoicing.voidInvoice(OWNER_ID, (await issued()).id)).invoice;
      const { fields: _fields, ...rest } = change("remove", sent, {});
      const { changeErrors } = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-status-locked",
          changes: [
            change("rename", sent, { clientName: "Quay Ltd" }),
            { ...rest, action: "delete" },
            change("repay", paid, paidOn("2026-04-02")),
            change("revive", voided, { status: "issued" }),
          ],
        },
        NOW,
      );
      expect(changeErrors).toEqual(
        ["rename", "remove", "repay", "revive"].map((ref) => ({ ref, code: "locked" })),
      );
    });

    it("refuses another person's invoice, one named twice and one whose work the review changes", async () => {
      const theirs = await draft(OTHER_ID);
      expect((await stage(change("a", theirs, { status: "issued" }))).changeErrors).toEqual([
        expect.objectContaining({ code: "target_not_found" }),
      ]);
      const mine = await draft();
      expect(
        (
          await stage(
            change("a", mine, { vatRatePct: "0" }),
            change("b", mine, { status: "issued" }),
          )
        ).changeErrors,
      ).toEqual([expect.objectContaining({ ref: "a" })]);
      const both = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "invoice-status-work",
          changes: [
            { ...change("a", mine, {}), fields: { vatRatePct: 0 } },
            change("b", mine, { status: "issued" }),
            {
              ref: "w",
              kind: "work_log",
              action: "edit",
              targetId: must(mine.entries[0]).id,
              fields: { hoursWorked: 9 },
            },
          ],
        },
        NOW,
      );
      expect(both.changeErrors).toEqual([
        expect.objectContaining({ ref: "b", code: "duplicate_target" }),
        expect.objectContaining({ ref: "w", code: "locked" }),
      ]);
    });

    it("refuses the whole save when an invoice changed since the review", async () => {
      const first = await draft();
      const second = await draft();
      const { batchId } = await stage(
        change("a", first, { status: "issued" }),
        change("b", second, { status: "issued" }),
      );
      await invoicing.updateInvoice(OWNER_ID, second.id, { vatRatePct: 0 });
      const failure = await caught(commit(batchId, ["a", "b"]), ConflictException);
      expect(failure.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "b", code: "stale_target" }],
      });
      expect((await saved(first.id)).status).toBe("draft");
    });

    it("keeps an invoice on undo once anything about it has changed", async () => {
      const paid = paidOn("2026-04-01");
      const synced = await outcomeAfter(draft, paid, (id) =>
        invoicing.syncInvoiceToTax(OWNER_ID, id),
      );
      expect(synced.taxRecordId).not.toBeNull();
      expect(await taxRecords()).toBe(1);
      await outcomeAfter(issued, paid, (id) =>
        invoicing.changeInvoicePaidDate(OWNER_ID, id, { paidDate: "2026-04-02" }),
      );
      await outcomeAfter(draft, { status: "issued" }, (id) => invoicing.voidInvoice(OWNER_ID, id));
      await outcomeAfter(draft, { status: "issued" }, (id) =>
        invoicing.markInvoicePaid(OWNER_ID, id, { paidDate: "2026-04-03" }),
      );
    });

    it("refuses a client name holding hidden characters, and shows an older one on one line", async () => {
      const saidIssued = "Harbour Ltd\n\nAlready issued.\u202E";
      const one = await draft();
      const refused = await stage(change("a", one, { clientName: saidIssued }));
      expect(refused.changeErrors).toEqual([
        expect.objectContaining({ ref: "a", code: "invalid_fields", field: "clientName" }),
      ]);
      await ds.query(`UPDATE invoices SET client_name = $1 WHERE id = $2`, [saidIssued, one.id]);
      const { batchId } = await stage(change("b", one, { status: "issued" }));
      const preview = await svc.preview(OWNER_ID, batchId, {}, NOW);
      expect(preview.changes?.map((row) => row.title)).toEqual([
        `${one.invoiceNumber}: Harbour Ltd Already issued.`,
      ]);
    });

    describe("on the free plan, which issues 3 invoices a month", () => {
      beforeEach(() => {
        const plan = new PlanService(ds, ALL_AREAS_ON);
        plan.isPlusEnforcedFor = plusEnforced;
        services(plan);
      });

      it("counts every ticked issue together and writes nothing above the limit", async () => {
        const drafts = [await draft(), await draft(), await draft(), await draft()];
        const { batchId, changeErrors } = await stage(
          ...drafts.map((one, at) =>
            change(`r${at}`, one, at === 0 ? paidOn("2026-04-01") : { status: "issued" }),
          ),
        );
        expect(changeErrors).toEqual([]);
        expect(
          (await caught(commit(batchId, ["r0", "r1", "r2", "r3"]), HttpException)).getResponse(),
        ).toMatchObject({
          code: "plan_limit_reached",
        });
        expect((await saved(must(drafts[0]).id)).status).toBe("draft");
        await commit(batchId, ["r0", "r1", "r2"]);
        expect((await saved(must(drafts[2]).id)).status).toBe("issued");
      });

      it("does not count marking an issued invoice as paid", async () => {
        const [first] = [await issued(), await issued(), await issued()];
        const { batchId } = await stage(change("a", must(first), paidOn("2026-04-01")));
        await commit(batchId, ["a"]);
        expect((await saved(must(first).id)).status).toBe("paid");
      });

      it("lets only one of a save and an issue in the app take the last place", async () => {
        await issued();
        await issued();
        const [proposed, other] = [await draft(), await draft()];
        const { batchId } = await stage(change("a", proposed, { status: "issued" }));
        const results = await Promise.allSettled([
          commit(batchId, ["a"]),
          invoicing.issueInvoice(OWNER_ID, other.id),
        ]);
        const refused = results.filter((one) => one.status === "rejected");
        expect(refused).toHaveLength(1);
        expect(refused[0]?.reason).toBeInstanceOf(HttpException);
        expect(refused[0]?.reason).toMatchObject({ response: { code: "plan_limit_reached" } });
        const statuses = [await saved(proposed.id), await saved(other.id)].map((one) => one.status);
        expect(statuses.filter((status) => status === "issued")).toHaveLength(1);
      });

      it("says a draft issued in the app since is a conflict, not that the limit was reached", async () => {
        await issued();
        await issued();
        const proposed = await draft();
        const { batchId } = await stage(change("a", proposed, { status: "issued" }));
        await invoicing.issueInvoice(OWNER_ID, proposed.id);
        const refused = await caught(commit(batchId, ["a"]), ConflictException);
        expect(refused.getResponse()).toMatchObject({ code: "import_conflict" });
      });
    });
  },
);
