import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { ABSENT_VERSION } from "../../changes/change-handler";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { ImportBatch } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { ImportsService } from "./imports.service";
import type { CommitImportInput, StageChangesInput, StageImportInput } from "./imports.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "imports", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const NOW = new Date("2026-11-14T12:00:00.000Z");
const EXPIRES = new Date("2026-11-21T12:00:00.000Z");
const AFTER_EXPIRY = new Date("2026-11-22T12:00:00.000Z");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MISSING = uuid(999);

const conflict = (message: string) => ({
  status: 409,
  response: { statusCode: 409, message, error: "Conflict" },
});
const badRequest = (message: string) => ({
  status: 400,
  response: { statusCode: 400, message, error: "Bad Request" },
});
const NOT_FOUND = {
  status: 404,
  response: { statusCode: 404, message: "Import not found", error: "Not Found" },
};
const KEY_TAKEN = conflict("idempotencyKey belongs to another import");
const NOT_OPEN = conflict("Import is not open");

const isa = { ref: "isa", name: "Stocks ISA", type: "Investment" };
const balance = (month: string, value: number, accountRef = "isa") => ({
  accountRef,
  month,
  value,
});
const work = (ref: string, hoursWorked = 2) => ({
  ref,
  kind: "work_log",
  action: "add" as const,
  fields: { date: "2026-11-02", description: `Job ${ref}`, hoursWorked, hourlyRate: 50 },
});

const months = Array.from({ length: 24 }, (_, i) => {
  const at = 2024 * 12 + 11 + i;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
});

const needs = (code: string, message: string) => ({ status: 400, response: { code, message } });
const refused = (reason: object) => ({ status: "rejected", reason });
const close = (id: string, status: ImportBatch["status"]) => async (em: EntityManager) => {
  await em.query(`UPDATE "import_batches" SET "status" = $2 WHERE "id" = $1`, [id, status]);
};
const wrote = (accountId: string, year: number, month: number, written: number) => ({
  accountId,
  year,
  month,
  written,
  prior: null,
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "import limits, refusals and what is stored (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;

    const stage = (input: Partial<StageImportInput>, key: string, userId = PERSON) =>
      svc.stage(userId, { idempotencyKey: key, accounts: [], balances: [], ...input }, NOW);
    const stageChanges = (
      changes: StageChangesInput["changes"],
      key: string,
      batchId?: string,
      userId = PERSON,
    ) =>
      svc.stageChanges(
        userId,
        { idempotencyKey: key, changes, ...(batchId !== undefined && { batchId }) },
        NOW,
      );
    const open = (key: string, userId = PERSON) =>
      stage({ accounts: [isa], balances: [balance("2026-10", 1000)] }, key, userId);

    const commitAll = (id: string, now: Date) => svc.commit(PERSON, id, { version: 1 }, now);

    const stored = (id: string) => ds.getRepository(ImportBatch).findOneByOrFail({ id });

    const addAccount = (n: number, fields: Partial<Account> = {}) =>
      ds.getRepository(Account).insert({
        id: uuid(n),
        userId: PERSON,
        name: "Stocks ISA",
        type: "Investment",
        balance: 500,
        ...fields,
      });
    const addMonth = (month: number, value: number, source: AccountDetail["source"]) =>
      ds.getRepository(AccountDetail).insert({
        accountId: uuid(1),
        userId: PERSON,
        year: 2026,
        month,
        value,
        asOfDate: `2026-${String(month).padStart(2, "0")}-05`,
        source,
      });
    const cells = async () =>
      (await ds.getRepository(AccountDetail).find({ order: { year: "ASC", month: "ASC" } })).map(
        (cell) => [cell.accountId, `${cell.year}-${cell.month}`, Number(cell.value)],
      );
    const balanceOf = async (n: number) =>
      (await ds.getRepository(Account).findOneByOrFail({ id: uuid(n) })).balance;

    const blocked = async () => {
      const [row] = await ds.query<Array<{ n: number }>>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      return must(row).n;
    };
    const whileHeld = async <T>(
      hold: (em: EntityManager) => Promise<void>,
      call: () => Promise<T>,
    ) => {
      let waiting: Promise<PromiseSettledResult<T>> | undefined;
      await ds.transaction(async (em) => {
        await hold(em);
        waiting = Promise.allSettled([call()]).then(([outcome]) => outcome);
        await expect.poll(blocked, { interval: 10, timeout: 4000 }).toBe(1);
      });
      return must(await waiting);
    };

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
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "account_details"`);
      await ds.query(`DELETE FROM "accounts"`);
      await ds.query(`DELETE FROM "import_batches"`);
      await ds.query(`DELETE FROM "work_log_entries"`);
      await ds.query(`DELETE FROM "invoices"`);
      await ds.query(`DELETE FROM "invoicing_settings"`);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    describe("staging accounts and balances", () => {
      it("answers a key sent again with its own part's errors, and refuses it for another import", async () => {
        const first = await stage(
          { accounts: [isa], balances: [balance("2026-13", 1)] },
          "part-one-key",
        );
        const other = await open("other-import-key");
        const errors = [{ ref: "isa", code: "bad_month" }];
        expect(first.validationErrors).toStrictEqual(errors);
        const second = await stage(
          { batchId: first.batchId, balances: [balance("2027-01", 1), balance("2026-10", 5, "x")] },
          "part-two-key",
        );
        const secondErrors = [
          { ref: "isa", month: "2027-01", code: "future_month" },
          { ref: "x", month: "2026-10", code: "unknown_account_ref" },
        ];
        expect(second.validationErrors).toStrictEqual(secondErrors);

        expect((await stage({}, "part-one-key")).validationErrors).toStrictEqual(errors);
        expect(await stage({ batchId: first.batchId.toUpperCase() }, "part-two-key")).toMatchObject(
          { batchId: first.batchId, validationErrors: secondErrors },
        );
        await expect(stage({ batchId: other.batchId }, "part-one-key")).rejects.toMatchObject(
          KEY_TAKEN,
        );
        expect((await stored(other.batchId)).payload).toEqual({
          accounts: [{ ...isa, newId: expect.any(String) }],
          balances: [balance("2026-10", 1000)],
          chunkKeys: [],
        });
        expect((await stored(first.batchId)).payload.chunkKeys).toEqual(["part-two-key"]);
      });

      it("takes 200 accounts and 5,000 rows, and refuses one more of either", async () => {
        const refs = Array.from({ length: 200 }, (_, i) => `a${i}`);
        // 200 accounts + 200 x 24 months = 5,000 rows.
        const full = await stage(
          {
            accounts: refs.map((ref) => ({ ref, name: ref, type: "Saving" })),
            balances: refs.flatMap((ref) => months.map((month) => balance(month, 1, ref))),
          },
          "full-import",
        );
        expect(full).toMatchObject({ rows: 5000, validationErrors: [] });
        const { batchId } = full;
        await expect(
          stage({ batchId, balances: [balance("2024-11", 1, "a0")] }, "one-row-more"),
        ).rejects.toMatchObject(badRequest("At most 5000 rows per import"));
        await expect(stage({ batchId, accounts: [isa] }, "one-account-more")).rejects.toMatchObject(
          badRequest("At most 200 accounts per import"),
        );
        expect((await svc.get(PERSON, batchId, NOW)).rows).toBe(5000);
      });

      it("counts every refused row but lists 100 of a part", async () => {
        const first = await stage(
          { balances: Array.from({ length: 101 }, () => balance("2026-10", 1, "ghost")) },
          "many-errors",
        );
        expect(first.validationErrors).toHaveLength(100);
        expect(first.counts.errors).toBe(101);
      });

      it("refuses a part for a saved import or one that is not there", async () => {
        const { batchId } = await open("saved-import");
        await svc.commit(PERSON, batchId, { version: 1 }, NOW);
        await expect(stage({ batchId }, "late-part")).rejects.toMatchObject(NOT_OPEN);
        await expect(stage({ batchId: MISSING }, "lost-part")).rejects.toMatchObject(NOT_FOUND);
      });
    });

    describe("staging changes", () => {
      it("answers a key sent again with its own part, and refuses it for another set", async () => {
        const first = await stageChanges([work("a"), work("bad", -1)], "changes-one");
        const errors = [{ ref: "bad", code: "invalid_fields", field: "hoursWorked" }];
        expect(first).toMatchObject({ validationErrors: [], changeErrors: errors });
        const other = await stageChanges([work("b")], "changes-other");
        const second = await stageChanges(
          [work("c"), work("worse", -2)],
          "changes-two",
          first.batchId,
        );
        const secondErrors = [{ ref: "worse", code: "invalid_fields", field: "hoursWorked" }];
        expect(second.changeErrors).toEqual(secondErrors);

        for (const batchId of [undefined, first.batchId]) {
          expect(await stageChanges([work("a")], "changes-one", batchId)).toEqual({
            ...second,
            changeErrors: errors,
          });
        }
        expect((await stageChanges([work("a")], "changes-two")).changeErrors).toEqual(secondErrors);
        expect(await stageChanges([work("a")], "changes-other")).toEqual(other);
        await expect(stageChanges([work("a")], "changes-one", other.batchId)).rejects.toMatchObject(
          KEY_TAKEN,
        );
        expect((await stored(first.batchId)).payload).toMatchObject({
          accounts: [],
          balances: [],
          chunkKeys: ["changes-two"],
          mode: "changes",
          changes: [{ ref: "a" }, { ref: "c" }],
        });
        expect((await stored(other.batchId)).payload.chunkKeys).toEqual([]);
      });

      it("counts every refused change but lists 100 of a part", async () => {
        const view = await stageChanges(
          Array.from({ length: 101 }, (_, i) => work(`bad-${i}`, -1)),
          "many-bad-changes",
        );
        expect(view.changeErrors).toHaveLength(100);
        expect(view.counts.errors).toBe(101);
      });

      it("holds a person to three open sets, counting only their own open ones", async () => {
        const saved = await open("limit-saved");
        await svc.commit(PERSON, saved.batchId, { version: 1 }, NOW);
        for (const n of [1, 2, 3]) {
          await stageChanges([work("a")], `limit-other-${n}`, undefined, OTHER);
        }
        for (const n of [1, 2, 3]) {
          await stageChanges([work("a")], `limit-own-${n}`);
        }
        await expect(stageChanges([work("a")], "limit-own-4")).rejects.toMatchObject(
          conflict("At most 3 open imports"),
        );
        expect(await ds.getRepository(ImportBatch).countBy({ userId: PERSON })).toBe(4);
      });
    });

    it("knows a key already used, by its first part or a later one, for that person only", async () => {
      const { batchId } = await open("replay-first");
      await stage({ batchId }, "replay-second");
      expect(await svc.isReplay(PERSON, "replay-first")).toBe(true);
      expect(await svc.isReplay(PERSON, "replay-second")).toBe(true);
      expect(await svc.isReplay(PERSON, "replay-third")).toBe(false);
      expect(await svc.isReplay(OTHER, "replay-first")).toBe(false);
    });

    it("gives the records and id fields of a kind an AI app can name", async () => {
      await addAccount(1);
      await addAccount(2, { userId: OTHER });
      const targets = must(await svc.changeTargets(PERSON, "account"));
      expect(targets.shortIdKind).toBe("acc");
      expect(targets.ids.map((record) => record.id)).toEqual([uuid(1)]);
      expect(await svc.changeTargets(PERSON, "invoicing_settings")).toBeNull();
      expect(await svc.changeTargets(PERSON, "no_such_kind")).toBeNull();

      expect(svc.changeIdFields("invoice")).toEqual({ workLogEntryIds: "work_log" });
      expect(svc.changeIdFields("balance")).toEqual({ accountId: "account" });
      expect(svc.changeIdFields("no_such_kind")).toEqual({});
      expect(svc.changeNestedRefs("retirement_plan")).toEqual([
        { field: "target", list: "lineSettings", key: "budgetEntryId", kind: "budget_entry" },
      ]);
      expect(svc.changeNestedRefs("work_log")).toEqual([]);
      expect(svc.changeNestedRefs("no_such_kind")).toEqual([]);
    });

    describe("the review", () => {
      it("lists rows by month then account, against what is saved", async () => {
        await addAccount(1);
        await addMonth(10, 300, "manual");
        const pot = { ref: "pot", name: "Rainy day", type: "Saving" };
        const { batchId } = await stage(
          {
            accounts: [{ ...isa, details: { interestRate: 4.5 } }, pot],
            balances: [
              balance("2026-11", 60, "pot"),
              balance("2026-10", 310),
              balance("2026-09", 290),
              balance("2026-10", 50, "pot"),
              balance("2026-09", 40, "pot"),
            ],
          },
          "review-rows",
        );
        const fresh = { prior: null, priorSource: null, status: "new", needsTick: false };
        expect(await svc.preview(PERSON, batchId, { accountMap: { isa: uuid(1) } }, NOW)).toEqual({
          batchId,
          status: "staged",
          expiresAt: EXPIRES.toISOString(),
          version: 1,
          stillArriving: false,
          mode: "import",
          parts: ["accounts"],
          matches: [],
          netWorth: null,
          changes: [],
          accounts: [
            {
              ...isa,
              mappedAccountId: uuid(1),
              suggestedAccountId: uuid(1),
              details: { interestRate: 4.5 },
            },
            { ...pot, mappedAccountId: null, suggestedAccountId: null, details: {} },
          ],
          rows: [
            { key: "isa:2026-09", ref: "isa", month: "2026-09", value: 290, ...fresh },
            { key: "pot:2026-09", ref: "pot", month: "2026-09", value: 40, ...fresh },
            {
              key: "isa:2026-10",
              ref: "isa",
              month: "2026-10",
              value: 310,
              prior: 300,
              priorSource: "manual",
              status: "overwrite",
              needsTick: true,
            },
            { key: "pot:2026-10", ref: "pot", month: "2026-10", value: 50, ...fresh },
            { key: "pot:2026-11", ref: "pot", month: "2026-11", value: 60, ...fresh },
          ],
          totals: { new: 4, overwrite: 1, unchanged: 0, needsTick: 1, errors: 0 },
        });
      });

      it("shows a change set with no accounts or rows", async () => {
        const { batchId } = await stageChanges([work("a"), work("bad", -1)], "review-changes");
        const preview = await svc.preview(PERSON, batchId, {}, NOW);
        expect(preview.changes.map((change) => [change.ref, change.status])).toEqual([
          ["a", "ready"],
        ]);
        expect({ ...preview, changes: [] }).toEqual({
          batchId,
          status: "staged",
          expiresAt: EXPIRES.toISOString(),
          version: 1,
          stillArriving: false,
          mode: "changes",
          parts: ["changes"],
          matches: [],
          netWorth: null,
          changes: [],
          accounts: [],
          rows: [],
          totals: { new: 0, overwrite: 0, unchanged: 0, needsTick: 0, errors: 1 },
        });
        await expect(svc.preview(PERSON, batchId, { accountMap: {} }, NOW)).rejects.toMatchObject(
          badRequest("accountMap is for accounts and balances imports"),
        );
      });

      it("refuses an import that is missing, saved or expired", async () => {
        const saved = await open("review-saved");
        await svc.commit(PERSON, saved.batchId, { version: 1 }, NOW);
        const old = await open("review-old");
        await expect(svc.preview(PERSON, MISSING, {}, NOW)).rejects.toMatchObject(NOT_FOUND);
        await expect(svc.preview(PERSON, saved.batchId, {}, NOW)).rejects.toMatchObject(NOT_OPEN);
        const expired = conflict("Import has expired");
        await expect(svc.preview(PERSON, old.batchId, {}, EXPIRES)).rejects.toMatchObject(expired);
        expect((await stored(old.batchId)).status).toBe("expired");
      });

      it("does not wait for a save that holds the same month", async () => {
        await addAccount(1);
        await addMonth(10, 300, "manual");
        const { batchId } = await open("review-no-wait");
        const rows = await ds.transaction(async (em) => {
          await em.query(`SELECT 1 FROM "account_details" FOR UPDATE`);
          return (await svc.preview(PERSON, batchId, { accountMap: { isa: uuid(1) } }, NOW)).rows;
        });
        expect(rows.map((row) => row.prior)).toEqual([300]);
      });
    });

    describe("saving an import", () => {
      it.each<[string, CommitImportInput, string]>([
        ["rows", { rows: ["isa"] }, "rows and confirmDeletes are for change sets"],
        ["confirmDeletes", { confirmDeletes: true }, "rows and confirmDeletes are for change sets"],
        [
          "confirmBusinessDetails",
          { confirmBusinessDetails: true },
          "confirmBusinessDetails is for change sets",
        ],
        [
          "confirmInvoiceStatus",
          { confirmInvoiceStatus: true },
          "confirmInvoiceStatus is for change sets",
        ],
      ])("refuses %s, which is for change sets", async (_, input, message) => {
        const { batchId } = await open("commit-wrong-kind");
        await expect(
          svc.commit(PERSON, batchId, { version: 1, ...input }, NOW),
        ).rejects.toMatchObject(badRequest(message));
        expect(await cells()).toEqual([]);
        expect((await stored(batchId)).status).toBe("staged");
      });

      it("refuses one that is missing, saved or expired", async () => {
        const { batchId } = await open("commit-twice");
        const old = await open("commit-old");
        await commitAll(batchId, NOW);
        await expect(commitAll(batchId, NOW)).rejects.toMatchObject(NOT_OPEN);
        await expect(commitAll(MISSING, NOW)).rejects.toMatchObject(NOT_FOUND);
        await expect(commitAll(old.batchId, AFTER_EXPIRY)).rejects.toMatchObject(
          conflict("Import has expired"),
        );
        expect(await cells()).toHaveLength(1);
      });

      it("saves each kind of row, keeps what an undo needs, and undoes only what is unchanged", async () => {
        await addAccount(1);
        await addMonth(10, 300, "manual");
        await addMonth(9, 290, "manual");
        await addMonth(8, 280, "agent");
        const details = {
          interestRate: 5.25,
          monthlyContribution: 700,
          termMonths: 240,
          fixedRateEndDate: "2028-02-29",
          repaymentType: "repayment" as const,
        };
        const { batchId } = await stage(
          {
            accounts: [isa, { ref: "home", name: "Home loan", type: "Mortgage", details }],
            balances: [
              balance("2026-11", 900),
              balance("2025-11", 100),
              balance("2026-10", 310),
              balance("2026-09", 295),
              balance("2026-08", 280),
              balance("2026-10", 80_000, "home"),
              balance("2026-11", 79_500, "home"),
              balance("2026-09", 80_500, "home"),
              balance("2026-10", 1, "ghost"),
            ],
          },
          "commit-each-kind",
        );
        const done = await svc.commit(
          PERSON,
          batchId,
          { version: 1, accountMap: { isa: uuid(1) }, overwriteManual: ["isa:2026-10"] },
          NOW,
        );
        // New: isa 2025-11 and 2026-11, and the loan's 3 months. 2 accounts + 8 balances = 10 rows.
        expect(done).toMatchObject({
          batchId,
          status: "committed",
          rows: 10,
          skippedManual: ["isa:2026-09"],
          counts: {
            staged: 8,
            accounts: 1,
            new: 5,
            overwrite: 1,
            unchanged: 1,
            skipped: 1,
            errors: 1,
          },
        });
        const loan = await ds.getRepository(Account).findOneByOrFail({ type: "Mortgage" });
        expect(loan).toMatchObject({ ...details, name: "Home loan", balance: -79_500 });
        expect(await balanceOf(1)).toBe(900);

        expect((await stored(batchId)).revertData).toEqual({
          rows: [
            wrote(uuid(1), 2026, 11, 900),
            wrote(uuid(1), 2025, 11, 100),
            {
              ...wrote(uuid(1), 2026, 10, 310),
              prior: { value: 300, asOfDate: "2026-10-05", source: "manual", importBatchId: null },
            },
            wrote(loan.id, 2026, 10, -80_000),
            wrote(loan.id, 2026, 11, -79_500),
            wrote(loan.id, 2026, 9, -80_500),
          ],
          createdAccountIds: [loan.id],
          balances: [{ accountId: uuid(1), year: 2026, month: 11, prior: 500, written: 900 }],
          skippedManual: ["isa:2026-09"],
        });

        await ds.query(`UPDATE "account_details" SET "value" = 101 WHERE "year" = 2025`);
        await ds.query(`DELETE FROM "account_details" WHERE "account_id" = $1 AND "month" = 9`, [
          loan.id,
        ]);
        // Kept: the month changed since and the one deleted since. Removed: isa 2026-11, loan 2.
        const outcome = { restored: 1, removed: 3, kept: 2 };
        expect(await svc.revert(PERSON, batchId, NOW)).toMatchObject({
          status: "reverted",
          revert: outcome,
          skippedManual: ["isa:2026-09"],
        });
        expect((await stored(batchId)).revertData).toEqual({
          rows: [],
          createdAccountIds: [],
          balances: [],
          skippedManual: ["isa:2026-09"],
          result: outcome,
        });
        expect(await cells()).toEqual([
          [uuid(1), "2025-11", 101],
          [uuid(1), "2026-8", 280],
          [uuid(1), "2026-9", 290],
          [uuid(1), "2026-10", 300],
        ]);
        expect(await ds.getRepository(Account).count()).toBe(1);
        expect(await balanceOf(1)).toBe(300);
      });

      it("leaves the balance alone when an undo puts no month back", async () => {
        await addAccount(1);
        const { batchId } = await open("undo-nothing");
        await svc.commit(PERSON, batchId, { version: 1, accountMap: { isa: uuid(1) } }, NOW);
        await ds.query(`UPDATE "account_details" SET "value" = 1001`);
        await ds.query(`UPDATE "accounts" SET "balance" = 777`);
        expect((await svc.revert(PERSON, batchId, NOW)).revert).toEqual({
          restored: 0,
          removed: 0,
          kept: 1,
        });
        expect(await balanceOf(1)).toBe(777);
      });

      it("puts a debt back below zero when its earlier value was kept unsigned", async () => {
        await addAccount(1, { type: "Loan", balance: -300 });
        await addMonth(10, -300, "agent");
        const { batchId } = await stage(
          { accounts: [{ ...isa, type: "Loan" }], balances: [balance("2026-10", 250)] },
          "undo-unsigned",
        );
        await svc.commit(PERSON, batchId, { version: 1, accountMap: { isa: uuid(1) } }, NOW);
        expect(await cells()).toEqual([[uuid(1), "2026-10", -250]]);
        await ds.query(
          `UPDATE "import_batches" SET "revert_data" = jsonb_set("revert_data", '{rows,0,prior,value}', '300')`,
        );
        await svc.revert(PERSON, batchId, NOW);
        expect(await cells()).toEqual([[uuid(1), "2026-10", -300]]);
        expect(await balanceOf(1)).toBe(-300);
      });

      it("undoes only a saved import, once", async () => {
        const { batchId } = await open("undo-open");
        const refusal = conflict("Only a committed import can be reverted");
        await expect(svc.revert(PERSON, batchId, NOW)).rejects.toMatchObject(refusal);
        await expect(svc.revert(PERSON, MISSING, NOW)).rejects.toMatchObject(NOT_FOUND);
        await svc.commit(PERSON, batchId, { version: 1 }, NOW);
        await svc.revert(PERSON, batchId, NOW);
        await expect(svc.revert(PERSON, batchId, NOW)).rejects.toMatchObject(refusal);
      });
    });

    describe("a call that lands while the import is being changed elsewhere", () => {
      it("waits, then refuses a part, a save and an undo of one closed meanwhile", async () => {
        const balances = await open("race-balances");
        const changes = await stageChanges([work("a")], "race-changes");
        const saved = await open("race-saved");
        await svc.commit(PERSON, saved.batchId, { version: 1 }, NOW);

        expect(
          await whileHeld(close(balances.batchId, "expired"), () =>
            stage({ batchId: balances.batchId }, "race-balances-two"),
          ),
        ).toMatchObject(refused(NOT_OPEN));
        expect(
          await whileHeld(close(changes.batchId, "expired"), () =>
            stageChanges([work("b")], "race-changes-two", changes.batchId),
          ),
        ).toMatchObject(refused(NOT_OPEN));
        await close(balances.batchId, "staged")(ds.manager);
        expect(
          await whileHeld(close(balances.batchId, "expired"), () =>
            svc.commit(PERSON, balances.batchId, { version: 1 }, NOW),
          ),
        ).toMatchObject(refused(NOT_OPEN));
        expect(
          await whileHeld(close(saved.batchId, "reverted"), () =>
            svc.revert(PERSON, saved.batchId, NOW),
          ),
        ).toMatchObject(refused(conflict("Only a committed import can be reverted")));
        expect((await cells()).map(([, month]) => month)).toEqual(["2026-10"]);
      });

      it("keeps for the undo the value a month held once the other write was done", async () => {
        await addAccount(1);
        await addMonth(10, 300, "agent");
        const { batchId } = await open("race-month");
        await whileHeld(
          async (em) => {
            await em.query(`UPDATE "account_details" SET "value" = 350`);
          },
          () => svc.commit(PERSON, batchId, { version: 1, accountMap: { isa: uuid(1) } }, NOW),
        );
        expect(await cells()).toEqual([[uuid(1), "2026-10", 1000]]);
        await svc.revert(PERSON, batchId, NOW);
        expect(await cells()).toEqual([[uuid(1), "2026-10", 350]]);
      });
    });

    describe("saving a change set", () => {
      it.each<[string, CommitImportInput]>([
        ["accountMap", { accountMap: {} }],
        ["overwriteManual", { overwriteManual: [] }],
      ])("refuses %s, which is for imports", async (_, input) => {
        const { batchId } = await stageChanges([work("a")], "changes-wrong-kind");
        await expect(
          svc.commit(PERSON, batchId, { version: 1, rows: ["a"], ...input }, NOW),
        ).rejects.toMatchObject(badRequest("accountMap and overwriteManual are for imports"));
        expect(await ds.getRepository(WorkLogEntry).count()).toBe(0);
      });

      it("asks for each confirmation by name, then saves, keeps the undo and undoes", async () => {
        const entry = await ds.getRepository(WorkLogEntry).save({
          userId: PERSON,
          date: "2026-11-03",
          description: "Old job",
          hoursWorked: 1,
          hourlyRate: 40,
          amount: 40,
          incomeSource: "self-employed",
        });
        const invoice = await ds.getRepository(Invoice).save({
          userId: PERSON,
          invoiceNumber: "INV-7",
          status: "draft" as const,
          clientName: "Harbour Ltd",
          issueDate: "2026-11-10",
          dueDate: "2026-12-10",
          subtotal: 100,
          vatAmount: 0,
          total: 100,
        });
        await ds.getRepository(WorkLogEntry).insert({
          userId: PERSON,
          invoiceId: invoice.id,
          date: "2026-11-04",
          description: "Site plan",
          hoursWorked: 2,
          hourlyRate: 50,
          amount: 100,
          incomeSource: "self-employed",
        });
        const before = await stageChanges([work("a")], "confirm-before");
        const { batchId, changeErrors } = await stageChanges(
          [
            {
              ref: "gone",
              kind: "work_log",
              action: "delete",
              targetId: entry.id,
              version: etagFor(entry.updatedAt),
            },
            {
              ref: "biz",
              kind: "invoicing_settings",
              action: "edit",
              version: etagFor(ABSENT_VERSION),
              fields: { businessName: "North Studio Ltd" },
            },
            {
              ref: "sent",
              kind: "invoice",
              action: "edit",
              targetId: invoice.id,
              version: etagFor(invoice.updatedAt),
              fields: { status: "issued" },
            },
            work("new"),
            work("left"),
          ],
          "confirm-each",
        );
        const after = await stageChanges([work("a")], "confirm-after");
        expect(changeErrors).toEqual([]);

        const commit = (input: CommitImportInput) =>
          svc.commit(PERSON, batchId, { version: 1, ...input }, NOW);
        const all = {
          confirmDeletes: true,
          confirmBusinessDetails: true,
          confirmInvoiceStatus: true,
        };
        await expect(
          commit({ ...all, rows: ["gone"], confirmDeletes: false }),
        ).rejects.toMatchObject(
          needs("delete_confirmation_required", "Confirm the deletes in Flump before saving them."),
        );
        await expect(
          commit({ ...all, rows: ["biz"], confirmBusinessDetails: false }),
        ).rejects.toMatchObject(
          needs(
            "business_details_confirmation_required",
            "Confirm the new business details in Flump before saving them.",
          ),
        );
        await expect(
          commit({ ...all, rows: ["sent"], confirmInvoiceStatus: false }),
        ).rejects.toMatchObject(
          needs(
            "invoice_status_confirmation_required",
            "Confirm the invoices to issue or mark as paid before saving them.",
          ),
        );
        expect((await stored(batchId)).status).toBe("staged");

        const done = await commit({ ...all, rows: ["gone", "biz", "sent", "new"] });
        expect(done).toMatchObject({
          batchId,
          status: "committed",
          backToDraft: ["INV-7"],
          counts: { changes: { add: 2, edit: 2, delete: 1, saved: 4, skipped: 1, conflicts: 0 } },
        });
        const kept = must((await stored(batchId)).revertData);
        expect(
          must(kept.changes)
            .map((change) => change.ref)
            .sort(),
        ).toEqual(["biz", "gone", "new", "sent"]);
        const cleared = { rows: [], createdAccountIds: [], balances: [], skippedManual: [] };
        expect({ ...kept, changes: [] }).toEqual({ ...cleared, changes: [] });

        const undone = await svc.revert(PERSON, batchId, NOW);
        expect(undone).toMatchObject({ batchId, status: "reverted" });
        expect((await stored(batchId)).revertData).toEqual({
          ...cleared,
          changes: [],
          result: undone.revert,
        });
        expect(undone.revert).toEqual({ restored: 3, removed: 1, kept: 0 });
        for (const { batchId: id } of [before, after]) {
          expect(await svc.get(PERSON, id, NOW)).toMatchObject({ batchId: id, status: "staged" });
        }
      });
    });
  },
);
