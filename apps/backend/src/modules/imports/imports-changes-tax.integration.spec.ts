import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { etagFor } from "@flump/api-contract";
import type { CreateTaxRecordChangeRequest } from "@flump/api-contract";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { createTaxRecordIn } from "../tax/tax-writes";
import { ImportsService } from "./imports.service";
import type { StageChangesInput } from "./imports.service";

// Agent change sets PR D: staging, review, commit and undo of Self Assessment record changes
// against real Postgres, through the same tax record writes as the form. This suite DROPs the
// public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/imports/imports-changes-tax.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-tax-changes";
const OTHER_ID = "other-tax-changes";

interface TaxRow {
  id: string;
  name: string;
  amount: number;
  frequency: string;
  date: string;
  endDate: string | null;
  accountId: string | null;
  receiptFilename: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A record's stored columns but its id and times (storedRecords). */
interface StoredRecord {
  name: string;
  type: string;
  source: string;
  category: string;
  amount: number;
  frequency: string;
  date: string;
  endDate: string | null;
  notes: string | null;
  accountId: string | null;
  receiptFilename: string | null;
  receiptKey: string | null;
  receiptData: string | null;
}

const interest = (ref: string, accountId: string, fields: Record<string, string> = {}) => ({
  ref,
  kind: "tax_record",
  action: "add" as const,
  fields: {
    type: "income",
    source: "savings",
    category: "savings_interest",
    name: `Interest ${ref}`,
    amount: 20,
    date: "2026-05-10",
    accountId,
    ...fields,
  },
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over Self Assessment records (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;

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
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const record = async (id: string): Promise<TaxRow | undefined> => {
      const rows: Array<TaxRow> = await ds.query(
        `SELECT id, name, amount::float AS amount, frequency, date::text AS date,
                end_date::text AS "endDate", account_id AS "accountId",
                receipt_filename AS "receiptFilename",
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM tax_records WHERE id = $1`,
        [id],
      );
      return rows[0];
    };

    const insertRecord = async (
      userId: string,
      over: {
        name: string;
        amount: number;
        source?: string;
        category?: string;
        accountId?: string;
      },
    ): Promise<TaxRow> => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO tax_records (user_id, type, source, category, name, amount, frequency, date, account_id, created_at)
         VALUES ($1, 'income', $2, $3, $4, $5, 'one-off', '2026-05-10', $6, now() - interval '3 days')
         RETURNING id`,
        [
          userId,
          over.source ?? "self-employed",
          over.category ?? "self_employed_income",
          over.name,
          over.amount,
          over.accountId ?? null,
        ],
      );
      return must(await record(must(row, "inserted row").id), "inserted record");
    };

    const insertAccount = async (userId: string, type = "Saving"): Promise<string> => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, 'Easy saver', $2, 1000, 'GBP') RETURNING id`,
        [userId, type],
      );
      return must(row, "inserted account").id;
    };

    const attachReceipt = async (id: string) => {
      await ds.query(
        `UPDATE tax_records SET receipt_filename = 'receipt.pdf', receipt_mime_type = 'application/pdf',
                receipt_data = 'v1:x:y:z', updated_at = updated_at + interval '1 second'
         WHERE id = $1`,
        [id],
      );
    };

    const namesOf = async (userId: string): Promise<Array<string>> => {
      const rows: Array<{ name: string }> = await ds.query(
        `SELECT name FROM tax_records WHERE user_id = $1 ORDER BY name`,
        [userId],
      );
      return rows.map((r) => r.name);
    };

    const auditActions = async (): Promise<Array<string>> =>
      (await ds.manager.find(AuditEvent, { where: { userId: OWNER_ID } })).map((e) => e.action);

    /** One add, one edit and one delete over two existing records. */
    const stageMixed = async (now: Date) => {
      const fees = await insertRecord(OWNER_ID, { name: "Design fees", amount: 1200 });
      const old = await insertRecord(OWNER_ID, { name: "Old invoice", amount: 300 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-mixed",
          changes: [
            {
              ref: "add-1",
              kind: "tax_record",
              action: "add",
              fields: {
                type: "expense",
                source: "self-employed",
                category: "office_costs",
                name: "Laptop stand",
                amount: 45.99,
                frequency: "annual",
                date: "2026-06-01",
              },
            },
            {
              ref: "edit-1",
              kind: "tax_record",
              action: "edit",
              targetId: fees.id,
              version: etagFor(fees.updatedAt),
              fields: { amount: 1350.5 },
            },
            { ref: "del-1", kind: "tax_record", action: "delete", targetId: old.id },
          ],
        },
        now,
      );
      return { fees, old, staged };
    };

    const commitAll = (batchId: string, now: Date) =>
      svc.commit(
        OWNER_ID,
        batchId,
        { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
        now,
      );

    it("previews, then commits an add, an edit and a delete through the form's rules", async () => {
      const now = new Date();
      const { fees, old, staged } = await stageMixed(now);
      expect(staged.changeErrors).toEqual([]);

      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes.map((c) => [c.ref, c.status, c.title])).toEqual([
        ["add-1", "ready", "Laptop stand"],
        ["edit-1", "ready", "Design fees"],
        ["del-1", "ready", "Old invoice"],
      ]);
      expect(preview.changes[1]?.fields).toEqual([
        { name: "amount", before: 1200, after: 1350.5, format: "money" },
      ]);

      const committed = await commitAll(staged.batchId, now);
      expect(committed.counts.changes).toMatchObject({ saved: 3, skipped: 0 });

      expect(must(await record(fees.id))).toMatchObject({ amount: 1350.5 });
      expect(await record(old.id)).toBeUndefined();
      const [added] = await ds.query(
        `SELECT amount::float AS amount, frequency, end_date::text AS "endDate"
         FROM tax_records WHERE user_id = $1 AND name = 'Laptop stand'`,
        [OWNER_ID],
      );
      // An annual record dated 1 June 2026 belongs to the 2026/27 tax year, which ends on
      // 5 April 2027: the form derives that end date, and so does the change set.
      expect(added).toEqual({ amount: 45.99, frequency: "annual", endDate: "2027-04-05" });
      expect(await auditActions()).toEqual(["change_set.committed"]);
    });

    it("writes nothing when a ticked record changed after staging (409 import_conflict)", async () => {
      const now = new Date();
      const { fees, staged } = await stageMixed(now);
      await ds.query(
        `UPDATE tax_records SET name = 'Design fees (edited)', updated_at = updated_at + interval '1 second' WHERE id = $1`,
        [fees.id],
      );
      const error = await caught(commitAll(staged.batchId, now), ConflictException);
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "edit-1", code: "stale_target" }],
      });
      expect(await namesOf(OWNER_ID)).toEqual(["Design fees (edited)", "Old invoice"]);
    });

    it("writes nothing when a ticked delete is not confirmed", async () => {
      const now = new Date();
      const { staged } = await stageMixed(now);
      const error = await caught(
        svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["add-1", "del-1"] }, now),
        BadRequestException,
      );
      expect(error.getResponse()).toMatchObject({ code: "delete_confirmation_required" });
      expect(await namesOf(OWNER_ID)).toEqual(["Design fees", "Old invoice"]);
    });

    it("undoes each action, and restores a delete with its id, creation time and own links", async () => {
      const now = new Date();
      const account = await insertAccount(OWNER_ID);
      const interest = await insertRecord(OWNER_ID, {
        name: "Saver interest",
        amount: 82.4,
        source: "savings",
        category: "savings_interest",
        accountId: account,
      });
      const [invoice] = await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status, tax_record_id)
         VALUES ($1, 'INV-0007', 'Client', '2026-05-01', '2026-05-31', 'paid', $2) RETURNING id, updated_at AS "updatedAt"`,
        [OWNER_ID, interest.id],
      );
      const { fees, staged } = await stageMixed(now);
      const more = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-linked",
          batchId: staged.batchId,
          changes: [{ ref: "del-2", kind: "tax_record", action: "delete", targetId: interest.id }],
        },
        now,
      );
      expect(more.changeErrors).toEqual([]);
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 2, rows: ["add-1", "edit-1", "del-1", "del-2"], confirmDeletes: true },
        now,
      );
      // The delete cleared the invoice's link (ON DELETE SET NULL).
      const [cleared] = await ds.query(`SELECT tax_record_id FROM invoices WHERE id = $1`, [
        invoice.id,
      ]);
      expect(cleared.tax_record_id).toBeNull();

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 3, removed: 1, kept: 0 });
      expect(await namesOf(OWNER_ID)).toEqual(["Design fees", "Old invoice", "Saver interest"]);
      expect(must(await record(fees.id)).amount).toBe(1200);
      const restored = must(await record(interest.id));
      expect(restored.createdAt).toEqual(interest.createdAt);
      expect(restored.accountId).toBe(account);
      const [relinked] = await ds.query(
        `SELECT tax_record_id, updated_at AS "updatedAt" FROM invoices WHERE id = $1`,
        [invoice.id],
      );
      // The paid invoice is synced to the record again, its version unmoved.
      expect(relinked).toEqual({ tax_record_id: interest.id, updatedAt: invoice.updatedAt });
      expect(await auditActions()).toEqual(["change_set.committed", "change_set.reverted"]);
    });

    it("re-links on undo only the invoices still paid and not synced again", async () => {
      const now = new Date();
      const fees = await insertRecord(OWNER_ID, { name: "Client fees", amount: 500 });
      const invoices: Array<{ id: string }> = await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status, tax_record_id)
         SELECT $1, 'INV-' || n, 'Client', '2026-05-01', '2026-05-31', 'paid', $2
         FROM generate_series(1, 3) AS n ORDER BY n RETURNING id`,
        [OWNER_ID, fees.id],
      );
      const [stillPaid, voided, resynced] = invoices.map((i) => i.id);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-invoices",
          changes: [{ ref: "d", kind: "tax_record", action: "delete", targetId: fees.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await ds.query(`UPDATE invoices SET status = 'void' WHERE id = $1`, [voided]);
      const other = await insertRecord(OWNER_ID, { name: "Synced again", amount: 500 });
      await ds.query(`UPDATE invoices SET tax_record_id = $2 WHERE id = $1`, [resynced, other.id]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      const links: Array<{ id: string; tax_record_id: string | null }> = await ds.query(
        `SELECT id, tax_record_id FROM invoices WHERE user_id = $1`,
        [OWNER_ID],
      );
      const linkOf = new Map(links.map((l) => [l.id, l.tax_record_id]));
      expect(linkOf.get(must(stillPaid))).toBe(fees.id);
      expect(linkOf.get(must(voided))).toBeNull();
      expect(linkOf.get(must(resynced))).toBe(other.id);
    });

    it("keeps a record deleted when its invoice was marked as not paid since, so no unpaid income comes back", async () => {
      const now = new Date();
      const fees = await insertRecord(OWNER_ID, { name: "Client fees", amount: 500 });
      const [invoice]: Array<{ id: string }> = await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status, paid_date, tax_record_id)
         VALUES ($1, 'INV-1', 'Client', '2026-05-01', '2026-05-31', 'paid', '2026-05-10', $2) RETURNING id`,
        [OWNER_ID, fees.id],
      );
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-unpaid",
          changes: [{ ref: "d", kind: "tax_record", action: "delete", targetId: fees.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await ds.query(`UPDATE invoices SET status = 'issued', paid_date = NULL WHERE id = $1`, [
        must(invoice).id,
      ]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      expect(await namesOf(OWNER_ID)).toEqual([]);
    });

    it("keeps a record deleted when its invoice was issued again since, as its amount may differ", async () => {
      const now = new Date();
      const fees = await insertRecord(OWNER_ID, { name: "Client fees", amount: 100 });
      await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status, paid_date, tax_record_id, subtotal, total, issued_at)
         VALUES ($1, 'INV-1', 'Client', '2026-05-01', '2026-05-31', 'paid', '2026-05-10', $2, 100, 100, now() - interval '1 day')`,
        [OWNER_ID, fees.id],
      );
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-reissued",
          changes: [{ ref: "d", kind: "tax_record", action: "delete", targetId: fees.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await ds.query(
        `UPDATE invoices SET subtotal = 400, total = 400, issued_at = now() + interval '1 minute' WHERE user_id = $1`,
        [OWNER_ID],
      );

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      expect(await namesOf(OWNER_ID)).toEqual([]);
    });

    it("restores a record on the paid date its invoice has now, in that date's tax year", async () => {
      const now = new Date();
      const fees = await insertRecord(OWNER_ID, { name: "Client fees", amount: 500 });
      await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status, paid_date, tax_record_id)
         VALUES ($1, 'INV-1', 'Client', '2026-03-01', '2026-03-31', 'paid', '2026-05-10', $2)`,
        [OWNER_ID, fees.id],
      );
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-redated",
          changes: [{ ref: "d", kind: "tax_record", action: "delete", targetId: fees.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await ds.query(`UPDATE invoices SET paid_date = '2026-04-05' WHERE user_id = $1`, [OWNER_ID]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      const [row] = await ds.query(
        `SELECT t.date::text AS "date", i.tax_record_id = t.id AS "linked"
           FROM tax_records t JOIN invoices i ON i.user_id = t.user_id WHERE t.id = $1`,
        [fees.id],
      );
      expect(row).toEqual({ date: "2026-04-05", linked: true });
    });

    it("restores a delete through the form's rules, keeping its id and creation time", async () => {
      const now = new Date();
      const rec = await insertRecord(OWNER_ID, { name: "  Yearly fees ", amount: 700 });
      // Saved before the end date was derived: an annual record whose end date is not 5 April.
      await ds.query(
        `UPDATE tax_records SET frequency = 'annual', end_date = '2026-12-31' WHERE id = $1`,
        [rec.id],
      );
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-restore-rules",
          changes: [{ ref: "d", kind: "tax_record", action: "delete", targetId: rec.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      const restored = must(await record(rec.id));
      // Dated 10 May 2026, so in the 2026/27 tax year, which ends on 5 April 2027.
      expect(restored).toMatchObject({ frequency: "annual", endDate: "2027-04-05", amount: 700 });
      expect(restored.createdAt).toEqual(rec.createdAt);
    });

    it("restores a deleted record's account link only to the user's own account that still exists", async () => {
      const now = new Date();
      const gone = await insertAccount(OWNER_ID);
      const moved = await insertAccount(OWNER_ID);
      const a = await insertRecord(OWNER_ID, {
        name: "Interest A",
        amount: 10,
        source: "savings",
        category: "savings_interest",
        accountId: gone,
      });
      const b = await insertRecord(OWNER_ID, {
        name: "Interest B",
        amount: 20,
        source: "savings",
        category: "savings_interest",
        accountId: moved,
      });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-links",
          changes: [
            { ref: "a", kind: "tax_record", action: "delete", targetId: a.id },
            { ref: "b", kind: "tax_record", action: "delete", targetId: b.id },
          ],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["a", "b"], confirmDeletes: true },
        now,
      );
      await ds.query(`DELETE FROM accounts WHERE id = $1`, [gone]);
      // The other account is someone else's now: the restored record must not point at it.
      await ds.query(`UPDATE accounts SET user_id = $2 WHERE id = $1`, [moved, OTHER_ID]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
      expect(must(await record(a.id)).accountId).toBeNull();
      expect(must(await record(b.id)).accountId).toBeNull();
    });

    const stage = (changes: StageChangesInput["changes"]) =>
      svc.stageChanges(
        OWNER_ID,
        { idempotencyKey: `tax-links-${randomUUID()}`, changes },
        new Date(),
      );

    it("adds and moves a record's linked account, shown by name, and undoes both", async () => {
      const now = new Date();
      const first = await insertAccount(OWNER_ID);
      const second = await insertAccount(OWNER_ID, "Investment");
      await ds.query("UPDATE accounts SET name = 'Second pot' WHERE id = $1", [second]);
      const rec = await insertRecord(OWNER_ID, {
        name: "Bank interest",
        amount: 10,
        source: "savings",
        category: "savings_interest",
        accountId: first,
      });
      const staged = await stage([
        interest("a", first),
        {
          ref: "e",
          kind: "tax_record",
          action: "edit",
          targetId: rec.id,
          fields: { accountId: second },
        },
      ]);
      expect(staged.changeErrors).toEqual([]);
      const { changes } = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(changes[0]?.fields).toContainEqual({
        name: "accountId",
        before: null,
        after: "Easy saver",
        format: "text",
      });
      expect(changes[1]?.fields).toEqual([
        { name: "accountId", before: "Easy saver", after: "Second pot", format: "text" },
      ]);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a", "e"] }, now);
      expect(must(await record(rec.id)).accountId).toBe(second);
      expect(
        await ds.query("SELECT account_id AS id FROM tax_records WHERE name = 'Interest a'"),
      ).toEqual([{ id: first }]);

      await svc.revert(OWNER_ID, staged.batchId, now);
      expect(must(await record(rec.id)).accountId).toBe(first);
      expect(await namesOf(OWNER_ID)).toEqual(["Bank interest"]);
    });

    it("refuses an account that is not theirs, does not fit, or that the set deletes or retypes", async () => {
      const theirs = await insertAccount(OTHER_ID);
      const card = await insertAccount(OWNER_ID, "Current");
      const pension = await insertAccount(OWNER_ID, "Pension");
      const saver = await insertAccount(OWNER_ID);
      const retyped = await insertAccount(OWNER_ID);
      const { changeErrors } = await stage([
        interest("theirs", theirs),
        interest("card", card),
        interest("pension", pension),
        interest("paid-in", pension, { type: "expense", category: "personal_pension" }),
        interest("deleted", saver),
        { ref: "gone", kind: "account", action: "delete", targetId: saver },
        {
          ref: "type",
          kind: "account",
          action: "edit",
          targetId: retyped,
          fields: { type: "Pension" },
        },
        interest("retyped", retyped),
      ]);
      const unfit = { code: "account_not_countable", field: "accountId" };
      expect(changeErrors).toEqual([
        { ref: "theirs", ...unfit },
        { ref: "card", ...unfit },
        { ref: "pension", ...unfit },
        { ref: "gone", code: "deleted_in_set" },
        { ref: "retyped", code: "retyped_in_set", field: "accountId" },
      ]);
    });

    it("tells only the review that a record leaves an account the set retypes", async () => {
      const old = await insertAccount(OWNER_ID);
      const next = await insertAccount(OWNER_ID);
      const rec = await insertRecord(OWNER_ID, {
        name: "Bank interest",
        amount: 10,
        source: "savings",
        category: "savings_interest",
        accountId: old,
      });
      for (const accountId of [next, null]) {
        const { batchId, changeErrors } = await stage([
          {
            ref: "type",
            kind: "account",
            action: "edit",
            targetId: old,
            fields: { type: "Current" },
          },
          { ref: "e", kind: "tax_record", action: "edit", targetId: rec.id, fields: { accountId } },
        ]);
        expect(changeErrors).toEqual([]);
        const { changes } = await svc.preview(OWNER_ID, batchId, {}, new Date());
        expect(changes.map((c) => [c.status, c.code])).toEqual([
          ["ready", undefined],
          ["conflict", "retyped_in_set"],
        ]);
      }
    });

    it("refuses a new category that leaves the saved link unfit, unless the link ends with it", async () => {
      const saver = await insertAccount(OWNER_ID);
      const rec = await insertRecord(OWNER_ID, {
        name: "Bank interest",
        amount: 10,
        source: "savings",
        category: "savings_interest",
        accountId: saver,
      });
      const edit = (fields: Record<string, string | null>) =>
        stage([{ ref: "e", kind: "tax_record", action: "edit", targetId: rec.id, fields }]);
      const pension = { type: "expense", category: "personal_pension" };
      expect((await edit(pension)).changeErrors).toHaveLength(1);
      expect((await edit({ ...pension, accountId: null })).changeErrors).toEqual([]);
    });

    it("flags a link whose account went since staging, and undo leaves no link to one gone", async () => {
      const now = new Date();
      const gone = await insertAccount(OWNER_ID);
      const kept = await insertAccount(OWNER_ID);
      const waiting = await stage([interest("w", gone)]);
      const rec = await insertRecord(OWNER_ID, {
        name: "Bank interest",
        amount: 10,
        source: "savings",
        category: "savings_interest",
        accountId: gone,
      });
      const moved = await stage([
        {
          ref: "e",
          kind: "tax_record",
          action: "edit",
          targetId: rec.id,
          fields: { accountId: kept, amount: 12 },
        },
      ]);
      await svc.commit(OWNER_ID, moved.batchId, { version: 1, rows: ["e"] }, now);
      await ds.query("DELETE FROM accounts WHERE id = $1", [gone]);
      expect(
        (await svc.preview(OWNER_ID, waiting.batchId, {}, now)).changes.map((c) => [
          c.status,
          c.code,
        ]),
      ).toEqual([["conflict", "account_not_countable"]]);
      expect((await svc.revert(OWNER_ID, moved.batchId, now)).revert).toMatchObject({
        restored: 1,
      });
      expect(await record(rec.id)).toMatchObject({ accountId: null, amount: 10 });
    });

    it("keeps records changed after the commit, and undoes the rest", async () => {
      const now = new Date();
      const { fees, staged } = await stageMixed(now);
      await commitAll(staged.batchId, now);
      await ds.query(
        `UPDATE tax_records SET name = name || ' (later)', updated_at = updated_at + interval '1 second'
         WHERE user_id = $1`,
        [OWNER_ID],
      );
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      // The edit and the add were changed since; the delete is restored.
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 2 });
      expect(must(await record(fees.id))).toMatchObject({
        name: "Design fees (later)",
        amount: 1350.5,
      });
      expect(await namesOf(OWNER_ID)).toEqual([
        "Design fees (later)",
        "Laptop stand (later)",
        "Old invoice",
      ]);
    });

    it("refuses to stage the delete of a record with a receipt, and still stages an edit of it", async () => {
      const now = new Date();
      const receipt = await insertRecord(OWNER_ID, { name: "Train to client", amount: 64 });
      await attachReceipt(receipt.id);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-receipt",
          changes: [
            { ref: "d", kind: "tax_record", action: "delete", targetId: receipt.id },
            {
              ref: "e",
              kind: "tax_record",
              action: "edit",
              targetId: receipt.id,
              fields: { amount: 66 },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([{ ref: "d", code: "has_receipt" }]);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
      // The edit kept the receipt as it was.
      expect(must(await record(receipt.id))).toMatchObject({
        amount: 66,
        receiptFilename: "receipt.pdf",
      });
    });

    it("blocks a staged delete once a receipt is attached, and refuses its commit", async () => {
      const now = new Date();
      const rec = await insertRecord(OWNER_ID, { name: "Printer ink", amount: 30 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-receipt-later",
          changes: [{ ref: "d", kind: "tax_record", action: "delete", targetId: rec.id }],
        },
        now,
      );
      // A receipt attached without moving the version: only the receipt rule can refuse it.
      await ds.query(
        `UPDATE tax_records SET receipt_filename = 'ink.png', receipt_mime_type = 'image/png',
                receipt_data = 'v1:x:y:z' WHERE id = $1`,
        [rec.id],
      );
      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes[0]).toMatchObject({ status: "blocked", code: "has_receipt" });
      const error = await caught(
        svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          now,
        ),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "d", code: "has_receipt" }],
      });
      expect(await record(rec.id)).toBeDefined();
    });

    it("refuses a receipt, an id that is no account, and a merged record the form refuses, writing nothing", async () => {
      const now = new Date();
      const fees = await insertRecord(OWNER_ID, { name: "Design fees", amount: 1200 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-refused",
          changes: [
            {
              ref: "r",
              kind: "tax_record",
              action: "edit",
              targetId: fees.id,
              fields: { receiptData: "data:image/png;base64,AAAA" },
            },
            {
              ref: "a",
              kind: "tax_record",
              action: "edit",
              targetId: fees.id,
              fields: { accountId: fees.id },
            },
            // self_employed_income is not a rental category: the form refuses the merged record.
            {
              ref: "s",
              kind: "tax_record",
              action: "edit",
              targetId: fees.id,
              fields: { source: "rental" },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([
        { ref: "r", code: "unknown_field" },
        { ref: "a", code: "account_not_countable", field: "accountId" },
        { ref: "s", code: "invalid_fields" },
      ]);
      // The staging check ran the write in a savepoint and rolled it back: nothing moved.
      expect(must(await record(fees.id)).updatedAt).toEqual(fees.updatedAt);
    });

    it("flags a possible duplicate add", async () => {
      const now = new Date();
      await insertRecord(OWNER_ID, { name: "Design fees", amount: 1200 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-dup",
          changes: [
            {
              ref: "same",
              kind: "tax_record",
              action: "add",
              fields: {
                type: "income",
                source: "self-employed",
                category: "self_employed_income",
                name: " design FEES ",
                amount: 1200,
                date: "2026-05-10",
              },
            },
            {
              ref: "other",
              kind: "tax_record",
              action: "add",
              fields: {
                type: "income",
                source: "self-employed",
                category: "self_employed_income",
                name: "Design fees",
                amount: 1200.01,
                date: "2026-05-10",
              },
            },
          ],
        },
        now,
      );
      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes.map((c) => [c.ref, c.possibleDuplicate])).toEqual([
        ["same", true],
        ["other", false],
      ]);
    });

    /** Every stored column of the user's records but the id and times, by name. */
    const storedRecords = async (userId: string): Promise<Array<StoredRecord>> =>
      ds.query(
        `SELECT name, type, source, category, amount::float AS amount, frequency,
                date::text AS date, end_date::text AS "endDate", notes,
                account_id AS "accountId", receipt_filename AS "receiptFilename",
                receipt_key AS "receiptKey", receipt_data AS "receiptData"
           FROM tax_records WHERE user_id = $1 ORDER BY name`,
        [userId],
      );

    /** Records of every shape an agent can add: one-off, monthly with an end, annual, notes. */
    const batchBodies: Array<CreateTaxRecordChangeRequest> = [
      {
        type: "expense",
        source: "self-employed",
        category: "office_costs",
        name: "Desk",
        amount: 199.99,
        date: "2026-06-01",
      },
      {
        type: "income",
        source: "rental",
        category: "rental_income",
        name: "Flat rent",
        amount: 950,
        frequency: "monthly",
        date: "2026-04-06",
        endDate: "2027-04-05",
        notes: "Tenant pays on the 6th",
      },
      {
        type: "expense",
        source: "self-employed",
        category: "office_costs",
        name: "Software",
        amount: 120,
        frequency: "annual",
        // In the 2026/27 tax year (6 April 2026 to 5 April 2027): its end date is 5 April 2027.
        date: "2026-12-01",
      },
    ];

    it("saves a batch of adds as the form saves each record", async () => {
      const now = new Date();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-batch",
          changes: batchBodies.map((fields, i) => ({
            ref: `a${i}`,
            kind: "tax_record" as const,
            action: "add" as const,
            fields,
          })),
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: batchBodies.map((_, i) => `a${i}`) },
        now,
      );
      // The same bodies through the form's one-record write, for another user.
      for (const body of batchBodies) {
        await createTaxRecordIn(ds.manager, OTHER_ID, body);
      }
      const batched = await storedRecords(OWNER_ID);
      expect(batched).toEqual(await storedRecords(OTHER_ID));
      // By hand: a record sent with no frequency is one-off; an annual record ends on the 5 April
      // closing its tax year.
      expect(batched.map((r) => [r.name, r.frequency, r.endDate])).toEqual([
        ["Desk", "one-off", null],
        ["Flat rent", "monthly", "2027-04-05"],
        ["Software", "annual", "2027-04-05"],
      ]);
    });

    it("undoes a batch of adds, keeping records given a receipt, saved or deleted since", async () => {
      const now = new Date();
      const bodies = ["One", "Two", "Three", "Four", "Five"].map((name) => ({
        ...batchBodies[0],
        name,
      }));
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-batch-undo",
          changes: bodies.map((fields, i) => ({
            ref: `a${i}`,
            kind: "tax_record" as const,
            action: "add" as const,
            fields,
          })),
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: bodies.map((_, i) => `a${i}`) },
        now,
      );
      const idOf = async (name: string): Promise<string> => {
        const [row]: Array<{ id: string }> = await ds.query(
          `SELECT id FROM tax_records WHERE user_id = $1 AND name = $2`,
          [OWNER_ID, name],
        );
        return must(row, name).id;
      };
      // A receipt attached with the version left as it was: only the receipt rule keeps it.
      await ds.query(
        `UPDATE tax_records SET receipt_filename = 'r.pdf', receipt_mime_type = 'application/pdf'
          WHERE id = $1`,
        [await idOf("One")],
      );
      await ds.query(
        `UPDATE tax_records SET amount = 1, updated_at = updated_at + interval '1 second'
          WHERE id = $1`,
        [await idOf("Two")],
      );
      await ds.query(`DELETE FROM tax_records WHERE id = $1`, [await idOf("Three")]);
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 2, kept: 3 });
      expect(await namesOf(OWNER_ID)).toEqual(["One", "Two"]);
    });

    it("never stages, shows, saves or undoes another user's records or batch", async () => {
      const now = new Date();
      const theirs = await insertRecord(OTHER_ID, { name: "Their fees", amount: 10 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "tax-changes-idor",
          changes: [
            {
              ref: "e",
              kind: "tax_record",
              action: "edit",
              targetId: theirs.id,
              fields: { amount: 99 },
            },
            { ref: "d", kind: "tax_record", action: "delete", targetId: theirs.id },
            {
              ref: "a",
              kind: "tax_record",
              action: "add",
              fields: {
                type: "income",
                source: "self-employed",
                category: "self_employed_income",
                name: "Mine",
                amount: 1,
                date: "2026-05-10",
              },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([
        { ref: "e", code: "target_not_found" },
        { ref: "d", code: "target_not_found" },
      ]);
      await expect(svc.preview(OTHER_ID, staged.batchId, {}, now)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        svc.commit(OTHER_ID, staged.batchId, { version: 1, rows: ["a"] }, now),
      ).rejects.toThrow(NotFoundException);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
      await expect(svc.revert(OTHER_ID, staged.batchId, now)).rejects.toThrow(NotFoundException);
      expect(must(await record(theirs.id)).amount).toBe(10);
      expect(await namesOf(OTHER_ID)).toEqual(["Their fees"]);
    });
  },
);
