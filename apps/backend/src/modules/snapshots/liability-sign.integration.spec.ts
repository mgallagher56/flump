import "reflect-metadata";
import { BankSyncOrchestrator } from "@flump/banking/server";
import { DataSource } from "typeorm";
import type { DataSourceOptions, QueryRunner } from "typeorm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  BEFORE_IMAGE_TABLE,
  planLiabilitySignBackfill,
} from "../../integrity/liability-sign-backfill";
import { LiabilitySignRule1794358050000 } from "../../migrations/LiabilitySignRule1794358050000";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import type { MigrationClass } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { financeServiceWithIntake } from "../../testing/finance-service";
import { at, must } from "../../testing/must";
import { accessTokenAad } from "../banking/bank-connection-sync";
import { AccountIntakeService } from "../finance/account-intake.service";
import { ImportsService } from "../imports/imports.service";
import { writeOnboardingSnapshot } from "./first-snapshot";
import { SnapshotsService } from "./snapshots.service";
import { STORED_NEGATIVE_ACCOUNT_TYPES } from "./stored-balance";

// BE-05 (audit H6): every write path stores a liability negative, the backfill corrects old rows,
// and the database refuses a wrong-sign row. Real Postgres only; same throwaway-database rules
// as migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/snapshots/liability-sign.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const MIGRATION_NAME = "LiabilitySignRule1794358050000";
const NOW = new Date("2026-11-14T12:00:00Z");
const USER = "user-be05";

// Every account type the API accepts, with whether it is stored negative.
const ALL_TYPES = [
  "Current",
  "Saving",
  "Mortgage",
  "Loan",
  "Credit Card",
  "Owed",
  "Investment",
  "Pension",
  "Property",
  "Student Loan",
] as const;
const LIABILITY = new Set<string>(STORED_NEGATIVE_ACCOUNT_TYPES);
// Signed inputs, including the edge cases (zero, a penny, a large debt).
const VALUES = [500, -500, 0.01, -0.01, 0, 123_456.78];
const expected = (type: string, value: number): number =>
  LIABILITY.has(type) && value !== 0 ? -Math.abs(value) : value;

// Orders rows of monthly values by their first month.
const byFirst = (a: Array<number>, b: Array<number>): number => (a[0] ?? 0) - (b[0] ?? 0);
const stamp = (m: MigrationClass) => Number(m.name.match(/(\d{13})$/)?.[1] ?? 0);

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "liability sign rule (real Postgres)",
  () => {
    let ds: DataSource;
    let options: DataSourceOptions;
    let migrations: Array<MigrationClass> = [];

    beforeAll(async () => {
      migrations = await discoverMigrations();
    });

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE_URL,
      }) as DataSourceOptions;
      ds = new DataSource({ ...options, migrations, synchronize: false, migrationsRun: false });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const applied = async (): Promise<Array<string>> =>
      (await ds.query("SELECT name FROM migrations ORDER BY id")).map(
        (r: { name: string }) => r.name,
      );

    /** Every migration up to (not including) BE-05: the schema the backfill meets in production. */
    const migrateToBeforeRule = async (): Promise<void> => {
      await resetToMigrated(ds);
      while ((await applied()).includes(MIGRATION_NAME)) {
        await ds.undoLastMigration();
      }
    };

    /**
     * Pending migrations up to and including BE-05 only, so a test can look at what the backfill
     * left before AccountIdForeignKeys1794358200000 deletes orphan history (such as "legacy-1").
     */
    const runMigrationsThroughRule = async (): Promise<void> => {
      const upTo = new DataSource({
        ...options,
        migrations: migrations.filter((m) => stamp(m) <= 1_794_358_050_000),
        synchronize: false,
        migrationsRun: false,
      });
      await upTo.initialize();
      try {
        await upTo.runMigrations();
      } finally {
        await upTo.destroy();
      }
    };

    const inTransaction = async (work: (qr: QueryRunner) => Promise<void>): Promise<void> => {
      const runner = ds.createQueryRunner();
      try {
        await runner.startTransaction();
        await work(runner);
        await runner.commitTransaction();
      } catch (error) {
        if (runner.isTransactionActive) {
          await runner.rollbackTransaction();
        }
        throw error;
      } finally {
        await runner.release();
      }
    };

    const insertAccount = async (type: string, balance: number, user = USER): Promise<string> => {
      const [row] = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
       VALUES ($1, 'Account', $2, $3, 'GBP') RETURNING id`,
        [user, type, balance],
      );
      return row.id;
    };

    const insertDetail = async (
      accountId: string,
      month: number,
      value: number,
      user = USER,
    ): Promise<number> => {
      const day = new Date(Date.UTC(2026, month, 0)).getUTCDate();
      const [row] = await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
       VALUES ($1, $2, 2026, $3, $4, $5, 'manual') RETURNING id`,
        [accountId, user, month, value, `2026-${String(month).padStart(2, "0")}-${day}`],
      );
      return row.id;
    };

    const balanceOf = async (id: string): Promise<number> =>
      Number((await ds.query("SELECT balance FROM accounts WHERE id = $1", [id]))[0].balance);

    const historyOf = async (id: string): Promise<Array<number>> =>
      (
        await ds.query(
          "SELECT value FROM account_details WHERE account_id = $1 ORDER BY year, month",
          [id],
        )
      ).map((r: { value: string }) => Number(r.value));

    /** The invariant: no liability row anywhere is stored positive. */
    const wrongSignRows = async (): Promise<number> => {
      const [{ n }] = await ds.query(
        `SELECT (
         (SELECT count(*) FROM accounts WHERE type = ANY($1) AND balance > 0) +
         (SELECT count(*) FROM account_details d JOIN accounts a ON a.id::text = d.account_id::text
          WHERE a.type = ANY($1) AND d.value > 0)
       )::int AS n`,
        [[...STORED_NEGATIVE_ACCOUNT_TYPES]],
      );
      return n;
    };

    const intake = () =>
      new AccountIntakeService(
        ds.getRepository(Account),
        ds.getRepository(AccountDetail),
        ds.getRepository(BankConnection),
      );

    const seedMixedSigns = async () => {
      const card = await insertAccount("Credit Card", 500);
      const mortgage = await insertAccount("Mortgage", -200_000);
      const studentLoan = await insertAccount("Student Loan", 42_000);
      const overdraft = await insertAccount("Overdraft", 0);
      const current = await insertAccount("Current", -150);
      const saving = await insertAccount("Saving", 3000);
      await insertDetail(card, 9, 450);
      await insertDetail(card, 10, -480);
      await insertDetail(mortgage, 10, -200_500);
      await insertDetail(studentLoan, 8, 41_000);
      await insertDetail(studentLoan, 9, 41_500);
      await insertDetail(current, 10, -150);
      await insertDetail(saving, 10, 3000);
      // A history row whose account id names no account (legacy text id): never touched.
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ('legacy-1', $1, 2026, 10, 75, '2026-10-31', 'manual')`,
        [USER],
      );
      return { card, mortgage, studentLoan, overdraft, current, saving };
    };

    describe("backfill migration", () => {
      it("re-signs only positive liability rows, records a before-image and logs the plan's counts", async () => {
        await migrateToBeforeRule();
        const ids = await seedMixedSigns();
        await insertAccount("Loan", 900, "user-other");

        const plan = await planLiabilitySignBackfill(ds);
        expect(plan).toEqual({
          accounts: [
            { type: "Credit Card", rows: 1 },
            { type: "Loan", rows: 1 },
            { type: "Student Loan", rows: 1 },
          ],
          accountDetails: [
            { type: "Credit Card", rows: 1 },
            { type: "Student Loan", rows: 2 },
          ],
          users: 2,
        });

        await runMigrationsThroughRule();

        expect(await balanceOf(ids.card)).toBe(-500);
        expect(await balanceOf(ids.mortgage)).toBe(-200_000);
        expect(await balanceOf(ids.studentLoan)).toBe(-42_000);
        expect(await balanceOf(ids.overdraft)).toBe(0);
        expect(await balanceOf(ids.current)).toBe(-150);
        expect(await balanceOf(ids.saving)).toBe(3000);
        expect(await historyOf(ids.card)).toEqual([-450, -480]);
        expect(await historyOf(ids.mortgage)).toEqual([-200_500]);
        expect(await historyOf(ids.studentLoan)).toEqual([-41_000, -41_500]);
        expect(await historyOf(ids.current)).toEqual([-150]);
        expect(await historyOf(ids.saving)).toEqual([3000]);
        expect(await historyOf("legacy-1")).toEqual([75]);
        expect(await wrongSignRows()).toBe(0);

        const image = await ds.query(
          `SELECT table_name, old_value::float AS old, new_value::float AS new
         FROM ${BEFORE_IMAGE_TABLE} ORDER BY table_name, old_value`,
        );
        expect(image).toEqual([
          { table_name: "account_details", old: 450, new: -450 },
          { table_name: "account_details", old: 41_000, new: -41_000 },
          { table_name: "account_details", old: 41_500, new: -41_500 },
          { table_name: "accounts", old: 500, new: -500 },
          { table_name: "accounts", old: 900, new: -900 },
          { table_name: "accounts", old: 42_000, new: -42_000 },
        ]);
        // Nothing left to change: the dry run after deploy reads all zeros.
        expect(await planLiabilitySignBackfill(ds)).toEqual({
          accounts: [],
          accountDetails: [],
          users: 0,
        });
      }, 30_000);

      it("is idempotent: running it again changes nothing and adds no before-image rows", async () => {
        await migrateToBeforeRule();
        const ids = await seedMixedSigns();
        await ds.runMigrations();
        const imageRows = async () =>
          Number((await ds.query(`SELECT count(*) FROM ${BEFORE_IMAGE_TABLE}`))[0].count);
        const before = await imageRows();

        await inTransaction((qr) => new LiabilitySignRule1794358050000().up(qr));

        expect(await imageRows()).toBe(before);
        expect(await balanceOf(ids.card)).toBe(-500);
        // The later slice 4 migration 4 records today's balance (-42,000) in the month the loan
        // was created, after its newest record, so the balance sync keeps it.
        expect(await historyOf(ids.studentLoan)).toEqual([-41_000, -41_500, -42_000]);
      });

      it("is safe on an empty database", async () => {
        await resetToMigrated(ds);
        expect(await applied()).toContain(MIGRATION_NAME);
        expect(await wrongSignRows()).toBe(0);
      });

      it("down() restores the recorded old signs, except values changed since, and drops the checks", async () => {
        await migrateToBeforeRule();
        const ids = await seedMixedSigns();
        await ds.runMigrations();
        // The user edits the card after deploy: their value is kept on rollback.
        await ds.query("UPDATE accounts SET balance = -650 WHERE id = $1", [ids.card]);

        while ((await applied()).includes(MIGRATION_NAME)) {
          await ds.undoLastMigration();
        }

        expect(await balanceOf(ids.card)).toBe(-650);
        expect(await balanceOf(ids.studentLoan)).toBe(42_000);
        expect(await historyOf(ids.card)).toEqual([450, -480]);
        expect(await historyOf(ids.studentLoan)).toEqual([41_000, 41_500]);
        expect(await balanceOf(ids.mortgage)).toBe(-200_000);
        const [{ exists }] = await ds.query("SELECT to_regclass($1) IS NOT NULL AS exists", [
          `public.${BEFORE_IMAGE_TABLE}`,
        ]);
        expect(exists).toBe(false);
        // The checks are gone with it.
        await expect(insertAccount("Credit Card", 10)).resolves.toBeTypeOf("string");
      });

      it("deletes an account's before-image rows with the account", async () => {
        await migrateToBeforeRule();
        const ids = await seedMixedSigns();
        await ds.runMigrations();
        await ds.query("DELETE FROM account_details WHERE account_id = $1", [ids.studentLoan]);
        await ds.query("DELETE FROM accounts WHERE id = $1", [ids.studentLoan]);
        const [{ n }] = await ds.query(
          `SELECT count(*)::int AS n FROM ${BEFORE_IMAGE_TABLE} WHERE account_id = $1`,
          [ids.studentLoan],
        );
        expect(n).toBe(0);
      });
    });

    describe("database checks", () => {
      beforeEach(async () => {
        await resetToMigrated(ds);
      });

      it("rejects a positive liability balance on insert and update", async () => {
        for (const type of STORED_NEGATIVE_ACCOUNT_TYPES) {
          await expect(insertAccount(type, 1)).rejects.toThrow(
            /CHK_accounts_liability_balance_non_positive/,
          );
        }
        const card = await insertAccount("Credit Card", -1);
        await expect(
          ds.query("UPDATE accounts SET balance = 1 WHERE id = $1", [card]),
        ).rejects.toThrow(/CHK_accounts_liability_balance_non_positive/);
        // Assets keep any sign.
        await expect(insertAccount("Current", -1)).resolves.toBeTypeOf("string");
        await expect(insertAccount("Saving", 1)).resolves.toBeTypeOf("string");
      });

      it("rejects a positive liability history value, checked at commit", async () => {
        const card = await insertAccount("Credit Card", -100);
        await expect(insertDetail(card, 10, 100)).rejects.toThrow(/liability history/);
        const row = await insertDetail(card, 10, -100);
        await expect(
          ds.query("UPDATE account_details SET value = 5 WHERE id = $1", [row]),
        ).rejects.toThrow(/liability history/);
        const saving = await insertAccount("Saving", 100);
        await expect(insertDetail(saving, 10, 100)).resolves.toBeTypeOf("number");
      });

      it("rejects a type change to a liability while history is positive, in either order inside a transaction", async () => {
        const acc = await insertAccount("Saving", -100);
        await insertDetail(acc, 10, 100);
        await expect(
          ds.query("UPDATE accounts SET type = 'Loan' WHERE id = $1", [acc]),
        ).rejects.toThrow(/liability history/);

        // Type first, then history: the deferred check sees the final state and passes.
        await inTransaction(async (qr) => {
          await qr.query("UPDATE accounts SET type = 'Loan' WHERE id = $1", [acc]);
          await qr.query("UPDATE account_details SET value = -value WHERE account_id = $1", [acc]);
        });
        expect(await historyOf(acc)).toEqual([-100]);
      });
    });

    describe("every write path stores a liability negative", { timeout: 60_000 }, () => {
      beforeEach(async () => {
        await resetToMigrated(ds);
      });

      it("POST /accounts (createAccount), for every type and signed value", async () => {
        const svc = intake();
        for (const type of ALL_TYPES) {
          for (const value of VALUES) {
            const created = await svc.createAccount(USER, {
              name: "A",
              type,
              balance: value,
            });
            expect(await balanceOf(created.id), `${type} ${value}`).toBe(expected(type, value));
          }
        }
        expect(await wrongSignRows()).toBe(0);
      });

      it("PATCH /accounts/:id balance edit, with its history row", async () => {
        const svc = intake();
        for (const type of ALL_TYPES) {
          const id = await insertAccount(type, 0);
          for (const value of VALUES) {
            await svc.updateAccount(USER, id, { balance: value });
            expect(await balanceOf(id), `${type} ${value}`).toBe(expected(type, value));
            expect((await historyOf(id)).at(-1)).toBe(expected(type, value));
          }
        }
        expect(await wrongSignRows()).toBe(0);
      });

      it("PATCH /accounts/:id type change re-signs the balance and the whole history", async () => {
        const svc = intake();
        const id = await insertAccount("Saving", 800);
        await insertDetail(id, 8, 700);
        await insertDetail(id, 9, -5);
        await svc.updateAccount(USER, id, { type: "Credit Card" });
        expect(await balanceOf(id)).toBe(-800);
        expect(await historyOf(id)).toEqual([-700, -5]);

        // A debt that becomes a current account keeps its sign (CH-4): a current account can be
        // overdrawn, so -800 is an overdrawn balance and the months stay as they are.
        await svc.updateAccount(USER, id, { type: "Current" });
        expect(await balanceOf(id)).toBe(-800);
        expect(await historyOf(id)).toEqual([-700, -5]);

        // A debt that becomes a saving flips positive (CH-4): a saving cannot be overdrawn, so
        // the amounts are money held. Back to Credit Card first (already negative, no change),
        // then Saving: -800 -> 800, history -700, -5 -> 700, 5.
        await svc.updateAccount(USER, id, { type: "Credit Card" });
        expect(await balanceOf(id)).toBe(-800);
        await svc.updateAccount(USER, id, { type: "Saving" });
        expect(await balanceOf(id)).toBe(800);
        expect(await historyOf(id)).toEqual([700, 5]);

        // Type and balance together: the balance follows the new type.
        await svc.updateAccount(USER, id, { type: "Student Loan", balance: 30_000 });
        expect(await balanceOf(id)).toBe(-30_000);
        expect(await wrongSignRows()).toBe(0);
      });

      it("PUT /snapshots/:month, past and current month", async () => {
        const svc = new SnapshotsService(ds);
        for (const type of ALL_TYPES) {
          const id = await insertAccount(type, 0);
          for (const value of VALUES) {
            await svc.upsertMonth(USER, "2026-10", { values: [{ accountId: id, value }] }, NOW);
            await svc.upsertMonth(USER, "2026-11", { values: [{ accountId: id, value }] }, NOW);
            expect(await historyOf(id), `${type} ${value}`).toEqual([
              expected(type, value),
              expected(type, value),
            ]);
            expect(await balanceOf(id)).toBe(expected(type, value));
          }
        }
        expect(await wrongSignRows()).toBe(0);
      });

      it("the onboarding snapshot", async () => {
        const card = await insertAccount("Credit Card", -250);
        const saving = await insertAccount("Saving", 900);
        await writeOnboardingSnapshot(
          ds.getRepository(Account),
          ds.getRepository(AccountDetail),
          USER,
          NOW,
        );
        expect(await historyOf(card)).toEqual([-250]);
        expect(await historyOf(saving)).toEqual([900]);
      });

      it("staged import commit, for new and mapped accounts", async () => {
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        const mapped = await insertAccount("Mortgage", -1000);
        // Every type but Property, and an incoming "Overdraft", which the import still takes.
        const types = [...ALL_TYPES.filter((t) => t !== "Property"), "Overdraft"];
        const staged = await svc.stage(
          USER,
          {
            idempotencyKey: "be05-commit-1",
            accounts: [
              ...types.map((type, i) => ({ ref: `r${i}`, name: `A${i}`, type })),
              { ref: "mapped", name: "Home loan", type: "Mortgage" },
            ],
            balances: [
              ...types.flatMap((_, i) => [
                { accountRef: `r${i}`, month: "2026-09", value: 300 },
                { accountRef: `r${i}`, month: "2026-10", value: -400 },
              ]),
              { accountRef: "mapped", month: "2026-10", value: 1200 },
            ],
          },
          NOW,
        );
        await svc.commit(USER, staged.batchId, { version: 1, accountMap: { mapped } }, NOW);

        const rows: Array<{ type: string; balance: string; values: Array<string> }> =
          await ds.query(
            `SELECT a.type, a.balance, array_agg(d.value ORDER BY d.year, d.month) AS values
         FROM accounts a JOIN account_details d ON d.account_id::text = a.id::text
         WHERE a.user_id = $1 GROUP BY a.id, a.type, a.balance`,
            [USER],
          );
        // A staged "Overdraft" is imported as a current account below zero: its figures are
        // amounts overdrawn, so 300 and -400 are both stored as minus the amount (-300, -400).
        // The staged "Current" keeps its sign (300, -400). Exactly one of each.
        const currentRows = rows.filter((r) => r.type === "Current");
        expect(currentRows.map((r) => r.values.map(Number)).sort(byFirst)).toEqual([
          [-300, -400],
          [300, -400],
        ]);
        for (const r of rows) {
          if (r.type === "Mortgage" && r.values.length === 1) {
            expect(r.values.map(Number)).toEqual([-1200]);
            continue;
          }
          if (r.type === "Current") {
            expect(Number(r.balance), r.type).toBe(-400);
            continue;
          }
          expect(r.values.map(Number), r.type).toEqual([
            expected(r.type, 300),
            expected(r.type, -400),
          ]);
          expect(Number(r.balance), r.type).toBe(expected(r.type, -400));
        }
        expect(await wrongSignRows()).toBe(0);
      });

      it("bank sync, for a new account and for a provider that reclassifies an account", async () => {
        const connection = await ds.getRepository(BankConnection).save(
          ds.getRepository(BankConnection).create({
            userId: USER,
            institutionId: "test-bank",
            status: "connected",
          } as Partial<BankConnection>),
        );
        await ds.getRepository(BankConnection).update(connection.id, {
          accessToken: BankSyncOrchestrator.encryptToken("token", accessTokenAad(connection.id)),
        });
        let provided = [
          {
            externalAccountId: "ext-1",
            name: "Card",
            type: "Credit Card",
            balance: 640,
            currency: "GBP",
          },
          {
            externalAccountId: "ext-2",
            name: "Flex",
            type: "Saving",
            balance: 120,
            currency: "GBP",
          },
        ];
        const registry = {
          getProvider: () => ({ fetchAccounts: async () => provided }),
        };
        const finance = financeServiceWithIntake(
          ds.getRepository(Account),
          ds.getRepository(AccountDetail),
          ds.getRepository(BankConnection),
          ds.getRepository(UserProfile),
          registry,
          { get: () => undefined },
        );
        await finance.syncBankConnection(USER, connection.id);
        const byExt = async (ext: string) =>
          (await ds.query("SELECT id FROM accounts WHERE external_account_id = $1", [ext]))[0].id;
        const card = await byExt("ext-1");
        const flex = await byExt("ext-2");
        expect(await balanceOf(card)).toBe(-640);
        expect(await historyOf(card)).toEqual([-640]);
        expect(await balanceOf(flex)).toBe(120);

        // The provider now reports the saver as a loan: balance and history follow.
        await ds.query("UPDATE account_details SET source = 'manual' WHERE account_id = $1", [
          flex,
        ]);
        provided = [{ ...at(provided, 1), type: "Loan", balance: 130 }];
        await finance.syncBankConnection(USER, connection.id);
        expect(await balanceOf(flex)).toBe(-120);
        expect(await historyOf(flex)).toEqual([-120]);
        expect(await wrongSignRows()).toBe(0);

        // A saver the person marked as a child's Junior ISA. The bank calls it a current account:
        // the person's type and mark stay, and the balance still follows the bank.
        const marked = () =>
          ds.query(
            `SELECT type, account_subtype, child_money, balance::float AS balance
               FROM accounts WHERE id = $1`,
            [flex],
          );
        provided = [{ ...at(provided, 0), type: "Saving", balance: 120 }];
        await finance.syncBankConnection(USER, connection.id);
        await ds.query(
          `UPDATE accounts SET child_money = true, account_subtype = 'junior_isa' WHERE id = $1`,
          [flex],
        );
        await ds.query("UPDATE account_details SET source = 'connected' WHERE account_id = $1", [
          flex,
        ]);
        provided = [{ ...at(provided, 0), type: "Current", balance: 125 }];
        await finance.syncBankConnection(USER, connection.id);
        expect(await marked()).toEqual([
          { type: "Saving", account_subtype: "junior_isa", child_money: true, balance: 125 },
        ]);

        // A debt can never be a child's savings: the bank's type wins, and the mark comes off.
        provided = [{ ...at(provided, 0), type: "Loan", balance: 130 }];
        await finance.syncBankConnection(USER, connection.id);
        expect(await marked()).toMatchObject([
          { type: "Loan", account_subtype: null, child_money: false },
        ]);
      });
    });

    it("import revert restores a prior value recorded before the backfill with the rule applied", async () => {
      // The import service needs the uuid account_id of AccountIdForeignKeys1794358200000, so the
      // batch is committed on the current schema and its recorded prior is then set to what a
      // commit before BE-05 recorded: the card's old positive October value.
      await resetToMigrated(ds);
      const card = await insertAccount("Credit Card", -700);
      await insertDetail(card, 10, -700);
      const svc = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      );
      const staged = await svc.stage(
        USER,
        {
          idempotencyKey: "be05-revert-1",
          accounts: [{ ref: "card", name: "Card", type: "Credit Card" }],
          balances: [{ accountRef: "card", month: "2026-10", value: 720 }],
        },
        NOW,
      );
      await svc.commit(
        USER,
        staged.batchId,
        { version: 1, accountMap: { card }, overwriteManual: ["card:2026-10"] },
        NOW,
      );
      expect(await historyOf(card)).toEqual([-720]);
      await ds.query(
        `UPDATE import_batches
         SET revert_data = jsonb_set(revert_data, '{rows,0,prior,value}', '700'::jsonb)
         WHERE id = $1`,
        [staged.batchId],
      );
      const [{ prior }] = await ds.query(
        "SELECT (revert_data #>> '{rows,0,prior,value}')::float AS prior FROM import_batches WHERE id = $1",
        [staged.batchId],
      );
      expect(prior).toBe(700);

      await svc.revert(USER, staged.batchId);

      expect(await historyOf(card)).toEqual([-700]);
      expect(await wrongSignRows()).toBe(0);
    });
  },
);
