import "reflect-metadata";
import { BadRequestException } from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { ENTITIES } from "../../config/typeorm.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { countingRevenueCatCleanup, countingStripeCleanup } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { countingReceiptCleanup } from "../../testing/receiptStoreDeps";
import { BankConsentBeforeErasure } from "../banking/bank-consent-before-erasure";
import { LoggingBankConsentRevoker } from "../banking/bank-consent-revoker";
import { BudgetService } from "../budget/budget.service";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { updateProfileIn } from "../profile/profile-writes";
import { UserProfileService } from "../profile/user-profile.service";
import { AccountIntakeService } from "./account-intake.service";

// One currency per person, no conversion (plan "Opening Flump beyond the UK", 21 Dec 2026),
// against real Postgres. Same throwaway-database rules as migrations.integration.spec.ts (this
// suite DROPs the schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vp test run src/modules/finance/account-currency.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
// Sample owner ids, built at runtime (sample values, not credentials).
const IRELAND = ["currency", "ireland"].join("-");
const UK = ["currency", "uk"].join("-");

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "accounts are in the person's one currency (real Postgres)",
  () => {
    let ds: DataSource;

    beforeAll(async () => {
      assertSafeTestDatabase(TEST_DATABASE_URL, process.env);
      ds = new DataSource({
        type: "postgres",
        url: TEST_DATABASE_URL,
        entities: ENTITIES,
        migrations: [],
        migrationsTransactionMode: "each",
        extra: { options: "-c TimeZone=UTC" },
      });
      await ds.initialize();
      await resetToMigrated(ds);
    });
    beforeEach(async () => {
      vi.stubEnv("OPEN_COUNTRIES", "GB,IE");
      await ds.query("DELETE FROM accounts");
      await ds.query("DELETE FROM user_profiles");
      await ds.query(
        `INSERT INTO user_profiles (user_id, country, currency)
         VALUES ($1, 'IE', 'EUR'), ($2, 'GB', 'GBP')`,
        [IRELAND, UK],
      );
    });
    afterEach(() => vi.unstubAllEnvs());
    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const intake = () =>
      new AccountIntakeService(
        ds.getRepository(Account),
        ds.getRepository(AccountDetail),
        ds.getRepository(BankConnection),
      );
    const saver = { name: "Rainy day", type: "Saving", balance: 1200 };
    const currencies = async (userId: string) =>
      (await ds.getRepository(Account).find({ where: { userId } })).map((a) => a.currency);
    const moveTo = async (userId: string, country: "GB" | "IE") => {
      const { updatedAt } = await ds
        .getRepository(UserProfile)
        .findOneOrFail({ where: { userId } });
      return ds.transaction((em) => updateProfileIn(em, userId, { country }, updatedAt));
    };

    it("stores a new account in the person's currency when none is sent", async () => {
      expect((await intake().createAccount(IRELAND, saver)).currency).toBe("EUR");
      expect((await intake().createAccount(UK, saver)).currency).toBe("GBP");
    });

    it("refuses a new account in another currency and stores nothing", async () => {
      await expect(intake().createAccount(IRELAND, { ...saver, currency: "GBP" })).rejects.toThrow(
        new BadRequestException("currency must be EUR, the currency you use"),
      );
      expect(await currencies(IRELAND)).toEqual([]);
      expect((await intake().createAccount(IRELAND, { ...saver, currency: "EUR" })).currency).toBe(
        "EUR",
      );
    });

    it("puts both a mortgage and its property in the person's currency", async () => {
      await intake().createMortgageWithProperty(IRELAND, {
        mortgage: { name: "Home loan", balance: 200_000 },
        property: { balance: 300_000 },
      });
      expect(await currencies(IRELAND)).toEqual(["EUR", "EUR"]);
    });

    it("refuses an edit to another currency, and takes the account's own sent back", async () => {
      const { id } = await intake().createAccount(IRELAND, saver);
      await expect(intake().updateAccount(IRELAND, id, { currency: "USD" })).rejects.toThrow(
        BadRequestException,
      );
      const edited = await intake().updateAccount(IRELAND, id, { currency: "EUR", balance: 5 });
      expect(edited).toMatchObject({ currency: "EUR", balance: 5 });
      // A bank account kept in its own currency.
      await ds.query("UPDATE accounts SET currency = 'USD' WHERE id = $1", [id]);
      expect((await intake().updateAccount(IRELAND, id, { currency: "USD" })).currency).toBe("USD");
    });

    it("moves the person's accounts with their country, amounts unchanged, and nobody else's", async () => {
      const { id } = await intake().createAccount(UK, saver);
      await intake().createAccount(IRELAND, saver);
      await moveTo(UK, "IE");
      expect(await ds.getRepository(Account).findOneByOrFail({ id })).toMatchObject({
        currency: "EUR",
        balance: 1200,
      });
      await moveTo(IRELAND, "GB");
      expect(await currencies(IRELAND)).toEqual(["GBP"]);
      expect(await currencies(UK)).toEqual(["EUR"]);
    });

    it("moves the accounts too when the caller sends no version (no If-Match)", async () => {
      await intake().createAccount(UK, saver);
      await ds.transaction((em) => updateProfileIn(em, UK, { country: "IE" }));
      expect(await currencies(UK)).toEqual(["EUR"]);
    });

    it("a loan plan edit and a change of country at the same moment both finish", async () => {
      const loan = { name: "Student loan", type: "Student Loan", balance: 9000 };
      const { id } = await intake().createAccount(UK, loan);
      for (let i = 0; i < 10; i++) {
        await ds.query("UPDATE user_profiles SET student_loan_plans = NULL");
        await Promise.all([
          intake().updateAccount(UK, id, { studentLoanPlan: "PLAN_2" }),
          ds.transaction((em) => updateProfileIn(em, UK, { country: i % 2 === 0 ? "IE" : "GB" })),
        ]);
      }
      expect(await currencies(UK)).toEqual(["GBP"]);
    });

    /**
     * Runs `write`, with a change of country to Ireland arriving just after its first read of
     * `entity`: the change either commits there and then, or waits for a lock `write` holds.
     */
    const movedAfterReading = async (
      entity: typeof Account | typeof UserProfile,
      write: () => Promise<object>,
    ) => {
      let move: Promise<boolean> | undefined;
      const findOne = EntityManager.prototype.findOne;
      const spy = vi.spyOn(EntityManager.prototype, "findOne");
      spy.mockImplementation(async function (this: EntityManager, target, options) {
        const row = await findOne.call(this, target, options);
        if (target === entity && !move) {
          let moved = false;
          move = ds
            .transaction((em) => updateProfileIn(em, UK, { country: "IE" }))
            .then(() => (moved = true));
          await vi.waitFor(async () => {
            const [locks] = await ds.query<Array<{ n: number }>>(
              "SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted",
            );
            expect(moved || (locks?.n ?? 0) > 0).toBe(true);
          });
        }
        return row;
      });
      try {
        await write();
        await move;
      } finally {
        spy.mockRestore();
      }
      expect(move).toBeDefined();
      const profile = await ds.getRepository(UserProfile).findOneByOrFail({ userId: UK });
      expect(profile).toMatchObject({ country: "IE", currency: "EUR" });
      expect(new Set(await currencies(UK))).toEqual(new Set(["EUR"]));
      return profile;
    };

    it("a balance edit, a checklist tick or a new budget category never undoes a change of country", async () => {
      const { id } = await intake().createAccount(UK, saver);
      await movedAfterReading(Account, () => intake().updateAccount(UK, id, { balance: 7 }));
      expect((await ds.getRepository(Account).findOneByOrFail({ id })).balance).toBe(7);

      await moveTo(UK, "GB");
      const identity = new InMemoryIdentityAdapter();
      const revoker = new LoggingBankConsentRevoker();
      const profiles = new UserProfileService(
        ds.getRepository(UserProfile),
        ds.getRepository(Account),
        ds.getRepository(AccountDetail),
        ds.getRepository(BankConnection),
        identity,
        ds,
        revoker,
        new AccountDeletionService(
          ds,
          identity,
          new BankConsentBeforeErasure(ds, revoker),
          countingReceiptCleanup(),
          countingStripeCleanup(),
          countingRevenueCatCleanup(),
          FLUMP_USER_DATA,
        ),
        { requirePlus: async () => undefined },
        FLUMP_USER_DATA,
      );
      const ticked = await movedAfterReading(UserProfile, () =>
        profiles.updateChecklist(UK, { step: "accounts", completed: true }),
      );
      expect(ticked.setupChecklistCompletedSteps).toEqual(["accounts"]);

      await moveTo(UK, "GB");
      const budget = new BudgetService(
        ds.getRepository(BudgetEntry),
        ds.getRepository(UserProfile),
        ds.getRepository(Account),
        { isEnabled: async () => true },
      );
      const added = await movedAfterReading(UserProfile, () =>
        budget.addCustomCategory(UK, { category: "Holidays" }),
      );
      expect(added.customBudgetCategories).toEqual(["holidays"]);
    });

    it("a connected account keeps the currency its bank reports", async () => {
      const { id } = await intake().createAccount(UK, saver);
      await intake().createAccount(UK, { ...saver, name: "Mine" });
      const [connection] = await ds.query<Array<{ id: string }>>(
        `INSERT INTO bank_connections (user_id, institution_id) VALUES ($1, 'bank') RETURNING id`,
        [UK],
      );
      await ds.query(
        "UPDATE accounts SET connection_id = $2, external_account_id = 'a1' WHERE id = $1",
        [id, connection?.id],
      );
      await moveTo(UK, "IE");
      expect(await currencies(UK)).toHaveLength(2);
      expect(new Set(await currencies(UK))).toEqual(new Set(["EUR", "GBP"]));
      expect((await ds.getRepository(Account).findOneByOrFail({ id })).currency).toBe("GBP");
    });

    it("an account added while the country changes ends in the new currency", async () => {
      for (let i = 0; i < 5; i++) {
        await Promise.all([
          intake().createAccount(UK, saver),
          moveTo(UK, i % 2 === 0 ? "IE" : "GB"),
        ]);
        const { currency } = await ds
          .getRepository(UserProfile)
          .findOneOrFail({ where: { userId: UK } });
        expect(new Set(await currencies(UK))).toEqual(new Set([currency]));
      }
    });
  },
);
