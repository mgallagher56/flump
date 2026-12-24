import "reflect-metadata";
import { DataSource } from "typeorm";
import type { DataSourceOptions } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { Account } from "../../entities/account.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { ImportsService } from "./imports.service";

// BE-13 (audit L13): import commit creates every new account in one insert, and revert restores
// rows and current-month balances in one statement each. These pin the batched writes to the
// per-row behaviour they replaced. Real Postgres only; this suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/imports/imports-batched-writes.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-11-14T12:00:00Z");
const OWNER_ID = "owner-be13";

const stageOne = (svc: ImportsService, value: number, idempotencyKey: string) =>
  svc.stage(
    OWNER_ID,
    {
      idempotencyKey,
      accounts: [{ ref: "pot", name: "Rainy day", type: "Saving" }],
      balances: [{ accountRef: "pot", month: "2026-10", value }],
    },
    NOW,
  );

const stageAccounts = async (svc: ImportsService) =>
  svc.stage(
    OWNER_ID,
    {
      idempotencyKey: "leave-out-accounts",
      accounts: [
        { ref: "isa", name: "Stocks ISA", type: "Investment" },
        { ref: "pot", name: "Rainy day", type: "Saving" },
      ],
      balances: [
        { accountRef: "isa", month: "2026-10", value: 1000 },
        { accountRef: "pot", month: "2026-09", value: 40 },
        { accountRef: "pot", month: "2026-10", value: 60 },
      ],
    },
    NOW,
  );

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "import commit and revert batch their writes (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE_URL,
      }) as DataSourceOptions;
      ds = new DataSource({
        ...options,
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const savedAccounts = async () => {
      const rows: Array<{ id: string; name: string; balance: number }> = await ds.query(
        `SELECT id, name, balance::float AS balance FROM accounts WHERE user_id = $1 ORDER BY name`,
        [OWNER_ID],
      );
      return rows;
    };

    const insertAccount = async (name: string, type: string, balance: number): Promise<string> => {
      const [row] = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, $2, $3, $4, 'GBP') RETURNING id`,
        [OWNER_ID, name, type, balance],
      );
      return row.id;
    };

    const insertManual = async (accountId: string, month: number, value: number) => {
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, $2, 2026, $3, $4, make_date(2026, $3, 1), 'manual')`,
        [accountId, OWNER_ID, month, value],
      );
    };

    interface HistoryRow {
      month: number;
      value: number;
      source: string;
      asOfDate: string;
      importBatchId: string | null;
    }
    const history = async (accountId: string): Promise<Array<HistoryRow>> =>
      ds.query(
        `SELECT month, value::float AS value, source, as_of_date::text AS "asOfDate",
                import_batch_id AS "importBatchId"
         FROM account_details WHERE account_id = $1 ORDER BY year, month`,
        [accountId],
      );

    const balanceOf = async (accountId: string): Promise<number> =>
      Number(
        (await ds.query(`SELECT balance FROM accounts WHERE id = $1`, [accountId]))[0].balance,
      );

    const insertProfile = (userId: string) =>
      ds.query(`INSERT INTO user_profiles (user_id) VALUES ($1)`, [userId]);
    const profileOf = async (userId: string): Promise<{ done: boolean; updatedAt: Date }> => {
      const rows: Array<{ done: boolean; updatedAt: Date }> = await ds.query(
        `SELECT onboarding_completed AS done, updated_at AS "updatedAt"
         FROM user_profiles WHERE user_id = $1`,
        [userId],
      );
      return must(rows[0], "profile");
    };

    it("gives each new account its own id and history, then reverts them all", async () => {
      const svc = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      );
      const staged = await svc.stage(
        OWNER_ID,
        {
          idempotencyKey: "be13-new-accounts",
          accounts: [
            { ref: "isa", name: "Stocks ISA", type: "Investment" },
            { ref: "card", name: "Credit card", type: "Credit Card" },
            { ref: "pot", name: "Rainy day", type: "Saving" },
          ],
          balances: [
            { accountRef: "isa", month: "2026-10", value: 1000 },
            { accountRef: "card", month: "2026-10", value: 250 },
            { accountRef: "pot", month: "2026-09", value: 40 },
            { accountRef: "pot", month: "2026-10", value: 60 },
          ],
        },
        NOW,
      );
      const committed = await svc.commit(OWNER_ID, staged.batchId, { version: 1 }, NOW);
      expect(committed.counts.new).toBe(4);

      const accounts: Array<{ id: string; name: string; type: string; balance: string }> =
        await ds.query(`SELECT id, name, type, balance FROM accounts WHERE user_id = $1`, [
          OWNER_ID,
        ]);
      const byName = new Map(accounts.map((a) => [a.name, a]));
      expect(accounts).toHaveLength(3);
      expect(byName.get("Stocks ISA")?.type).toBe("Investment");
      expect(byName.get("Credit card")?.type).toBe("Credit Card");
      expect(byName.get("Rainy day")?.type).toBe("Saving");
      expect(Number(byName.get("Credit card")?.balance)).toBe(-250);
      expect(
        (await history(must(byName.get("Stocks ISA"), "Stocks ISA").id)).map((r) => r.value),
      ).toEqual([1000]);
      expect(
        (await history(must(byName.get("Credit card"), "Credit card").id)).map((r) => r.value),
      ).toEqual([-250]);
      expect(
        (await history(must(byName.get("Rainy day"), "Rainy day").id)).map((r) => r.value),
      ).toEqual([40, 60]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId);
      expect(reverted.revert).toEqual({ restored: 0, removed: 4, kept: 0 });
      expect(await ds.query(`SELECT id FROM accounts WHERE user_id = $1`, [OWNER_ID])).toEqual([]);
    });

    describe("an import that adds figures finishes set-up", () => {
      it("when it is saved, for that person only, leaving the profile's version alone", async () => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        await insertProfile(OWNER_ID);
        await insertProfile("someone-else");
        const before = await profileOf(OWNER_ID);
        const staged = await stageOne(svc, 40, "set-up-by-import");
        expect((await profileOf(OWNER_ID)).done).toBe(false);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1 }, NOW);
        expect(await profileOf(OWNER_ID)).toEqual({ done: true, updatedAt: before.updatedAt });
        expect((await profileOf("someone-else")).done).toBe(false);
      });

      it("not when it saved nothing", async () => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        await insertProfile(OWNER_ID);
        const accountId = await insertAccount("Rainy day", "Saving", 40);
        await insertManual(accountId, 10, 40);
        // The same figure is already saved, so nothing is written.
        const staged = await stageOne(svc, 40, "nothing-new");
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, accountMap: { pot: accountId } },
          NOW,
        );
        expect((await profileOf(OWNER_ID)).done).toBe(false);
      });
    });

    it("adds no mortgage while that area is off, but still updates a saved one", async () => {
      await ds.query(`INSERT INTO feature_states (key, state) VALUES ('mortgage', 'off')`);
      const saved = await insertAccount("Home loan", "Mortgage", -1000);
      const svc = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      );
      const staged = await svc.stage(
        OWNER_ID,
        {
          idempotencyKey: "mortgage-area-off",
          accounts: [
            { ref: "pot", name: "Rainy day", type: "Saving" },
            { ref: "loan", name: "Loan on the flat", type: "Mortgage" },
          ],
          balances: [{ accountRef: "loan", month: "2026-10", value: 900 }],
        },
        NOW,
      );
      await expect(
        svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, accountMap: { pot: null, loan: null } },
          NOW,
        ),
      ).rejects.toMatchObject({ response: { code: "feature_disabled" } });
      const count = async () => await ds.getRepository(Account).countBy({ userId: OWNER_ID });
      expect(await count()).toBe(1);

      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, accountMap: { pot: null, loan: saved } },
        NOW,
      );
      expect(await count()).toBe(2);
      expect(await balanceOf(saved)).toBe(-900);
    });

    it("fills only the months before an account closed, and reverting leaves it closed at £0", async () => {
      const svc = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      );
      const saver = await insertAccount("Old saver", "Saving", 0);
      await insertManual(saver, 9, 300);
      await insertManual(saver, 11, 0);
      await ds.query(`UPDATE accounts SET closed_on = '2026-11-02' WHERE id = $1`, [saver]);
      const before = await history(saver);

      const staged = await svc.stage(
        OWNER_ID,
        {
          idempotencyKey: "closed-account",
          accounts: [{ ref: "old", name: "Old saver", type: "Saving" }],
          balances: [
            { accountRef: "old", month: "2026-10", value: 350 },
            { accountRef: "old", month: "2026-11", value: 900 },
          ],
        },
        NOW,
      );
      const committed = await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, accountMap: { old: saver } },
        NOW,
      );
      expect(committed.counts).toMatchObject({ new: 1, errors: 1 });
      expect((await history(saver)).map((r) => [r.month, r.value])).toEqual([
        [9, 300],
        [10, 350],
        [11, 0],
      ]);
      expect(await balanceOf(saver)).toBe(0);

      await svc.revert(OWNER_ID, staged.batchId);
      expect(await history(saver)).toEqual(before);
      expect(await balanceOf(saver)).toBe(0);
      expect(
        await ds.query(`SELECT closed_on::text AS day FROM accounts WHERE id = $1`, [saver]),
      ).toEqual([{ day: "2026-11-02" }]);
    });

    it("restores every overwritten row, and today's balance follows the newest month left", async () => {
      const svc = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      );
      const current = await insertAccount("Current account", "Current", 500);
      const saving = await insertAccount("Saver", "Saving", 2000);
      await insertManual(current, 9, 300);
      await insertManual(current, 10, 400);
      await insertManual(saving, 10, 1900);

      const staged = await svc.stage(
        OWNER_ID,
        {
          idempotencyKey: "be13-overwrite",
          accounts: [
            { ref: "cur", name: "Current account", type: "Current" },
            { ref: "sav", name: "Saver", type: "Saving" },
          ],
          balances: [
            { accountRef: "cur", month: "2026-09", value: 310 },
            { accountRef: "cur", month: "2026-10", value: 410 },
            { accountRef: "cur", month: "2026-11", value: 520 },
            { accountRef: "sav", month: "2026-10", value: 1950 },
            { accountRef: "sav", month: "2026-11", value: 2100 },
          ],
        },
        NOW,
      );
      const committed = await svc.commit(
        OWNER_ID,
        staged.batchId,
        {
          version: 1,
          accountMap: { cur: current, sav: saving },
          overwriteManual: ["cur:2026-09", "cur:2026-10", "sav:2026-10"],
        },
        NOW,
      );
      expect(committed.counts).toMatchObject({ new: 2, overwrite: 3, skipped: 0 });
      expect(await balanceOf(current)).toBe(520);
      expect(await balanceOf(saving)).toBe(2100);

      // The user edits the saver's balance after the commit. A balance edit records this month
      // (as PATCH /accounts/:id does), so the row is theirs and the revert keeps it.
      await ds.query(
        `UPDATE account_details SET value = 2222, source = 'manual', import_batch_id = NULL
          WHERE account_id = $1 AND year = 2026 AND month = 11`,
        [saving],
      );
      await ds.query(`UPDATE accounts SET balance = 2222 WHERE id = $1`, [saving]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId);
      expect(reverted.revert).toEqual({ restored: 3, removed: 1, kept: 1 });

      expect(await history(current)).toEqual([
        { month: 9, value: 300, source: "manual", asOfDate: "2026-09-01", importBatchId: null },
        { month: 10, value: 400, source: "manual", asOfDate: "2026-10-01", importBatchId: null },
      ]);
      expect(await history(saving)).toEqual([
        { month: 10, value: 1900, source: "manual", asOfDate: "2026-10-01", importBatchId: null },
        expect.objectContaining({ month: 11, value: 2222, source: "manual", importBatchId: null }),
      ]);
      // Decision 8 option A (system audit slice 4): with November undone, October's 400 is the
      // newest record of the current account, so it is today's balance (it was 500, a figure
      // with no record, before slice 4). The saver keeps the 2,222 the user recorded.
      expect(await balanceOf(current)).toBe(400);
      expect(await balanceOf(saving)).toBe(2222);
    });

    describe("what the person leaves out or renames", () => {
      it("makes no account for one left out, and saves the other under its new name", async () => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        const staged = await stageAccounts(svc);
        const done = await svc.commit(
          OWNER_ID,
          staged.batchId,
          {
            version: 1,
            leaveOutAccounts: ["isa"],
            leaveOutRows: ["pot:2026-10"],
            accountNames: { pot: "Emergency fund" },
          },
          NOW,
        );
        const saved = await savedAccounts();
        // Only September is saved, so the account opens on 40, not the 60 left out.
        expect(saved).toEqual([{ id: expect.any(String), name: "Emergency fund", balance: 40 }]);
        expect((await history(saved[0]?.id ?? "")).map((r) => [r.month, r.value])).toEqual([
          [9, 40],
        ]);
        expect(done.counts).toMatchObject({ accounts: 1, new: 1, skipped: 2, errors: 0 });
      });

      it.each([
        ["a ref the import does not hold", { leaveOutAccounts: ["other"] }],
        ["a balance the import does not hold", { leaveOutRows: ["pot:2020-01"] }],
        ["a name for a ref the import does not hold", { accountNames: { other: "Mine" } }],
      ])("refuses %s and saves nothing", async (_, choice) => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        const staged = await stageAccounts(svc);
        await expect(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, ...choice }, NOW),
        ).rejects.toThrow("not in the import");
        expect(await savedAccounts()).toEqual([]);
      });

      it("counts a left out balance that could not be saved as an error, as the review does", async () => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        const staged = await stageAccounts(svc);
        const closed = await insertAccount("Old saver", "Saving", 0);
        await ds.query(`UPDATE "accounts" SET "closed_on" = '2026-10-05' WHERE "id" = $1`, [
          closed,
        ]);
        const accountMap = { pot: closed };
        const { totals } = await svc.preview(OWNER_ID, staged.batchId, { accountMap }, NOW);
        const done = await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, accountMap, leaveOutAccounts: ["pot"] },
          NOW,
        );
        expect(totals).toMatchObject({ new: 2, errors: 1 });
        expect(done.counts).toMatchObject({ accounts: 1, new: 1, skipped: 1, errors: 1 });
      });

      it("refuses a new name for an account matched to one already in Flump", async () => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        const staged = await stageAccounts(svc);
        const mine = await insertAccount("My saver", "Saving", 5);
        await expect(
          svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, accountMap: { pot: mine }, accountNames: { pot: "Renamed" } },
            NOW,
          ),
        ).rejects.toThrow("for new accounts only");
        expect((await savedAccounts()).map((a) => a.name)).toEqual(["My saver"]);
      });
    });
  },
);
