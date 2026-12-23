import "reflect-metadata";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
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
import { ENTITIES } from "../../config/typeorm.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { budgetEntryHandler } from "../budget/budget-entry-change.handler";
import { createBudgetEntryIn } from "../budget/budget-writes";
import { balanceHandler } from "../snapshots/balance-change.handler";
import {
  checkMonthWrite,
  deleteBalanceIn,
  restoreBalanceBefore,
  writeMonthIn,
} from "../snapshots/balance-writes";
import { writeOnboardingSnapshot } from "../snapshots/first-snapshot";
import { SnapshotsService } from "../snapshots/snapshots.service";
import { AccountSnapshot, accountHandler } from "./account-change.handler";
import { AccountIntakeService } from "./account-intake.service";
import { accountDeleteRefusal, restoreAccountIn } from "./account-writes";
import { createGoalIn, deleteGoalIn, updateGoalIn } from "./goal-writes";
import { goalsWithTypes } from "./savings-goal-change.handler";

// Closed accounts that keep their history (owner, 22 Dec 2026), against real Postgres. Same
// throwaway-database rules as migrations.integration.spec.ts (this suite DROPs the schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vp test run src/modules/finance/account-closing.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
// Sample owner ids, built at runtime (sample values, not credentials).
const USER = ["closing", "owner"].join("-");
const OTHER = ["closing", "other"].join("-");
const TODAY = "2026-12-22";

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "closed accounts keep their history (real Postgres)",
  () => {
    let ds: DataSource;

    beforeAll(async () => {
      assertSafeTestDatabase(TEST_DATABASE_URL, process.env);
      ds = new DataSource({
        type: "postgres",
        url: TEST_DATABASE_URL,
        entities: ENTITIES,
        migrations: await discoverMigrations(),
        migrationsTransactionMode: "each",
        extra: { options: "-c TimeZone=UTC" },
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
    });
    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00Z`) });
      await ds.query("DELETE FROM budget_entries");
      await ds.query("DELETE FROM accounts");
    });
    afterEach(() => {
      vi.useRealTimers();
    });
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
    /** A saver with £1,200 now, £1,000 recorded in October and £1,100 in November. */
    const openSaver = async (userId = USER) => {
      const { id } = await intake().createAccount(userId, {
        name: "Holiday saver",
        type: "Saving",
        balance: 1200,
        monthlyContribution: 50,
      });
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, $2, 2026, 10, 1000, '2026-10-31', 'manual'),
                ($1, $2, 2026, 11, 1100, '2026-11-30', 'manual')`,
        [id, userId],
      );
      return id;
    };
    const months = async (id: string) =>
      (
        await ds
          .getRepository(AccountDetail)
          .find({ where: { accountId: id }, order: { year: "ASC", month: "ASC" } })
      ).map((d) => [`${d.year}-${d.month}`, Number(d.value)]);
    const stored = (id: string) => ds.getRepository(Account).findOneByOrFail({ id });
    const setMonth = (accountId: string, month: string, value: number) =>
      ds.transaction((em) =>
        writeMonthIn(em, USER, checkMonthWrite(month, { values: [{ accountId, value }] })),
      );

    it("closes at £0 today and leaves every earlier month as it was", async () => {
      const id = await openSaver();
      const closed = await intake().updateAccount(USER, id, { closed: true });
      expect(closed).toMatchObject({
        closedOn: TODAY,
        balance: 0,
        monthlyContribution: 0,
        name: "Holiday saver",
      });
      expect(await months(id)).toEqual([
        ["2026-10", 1000],
        ["2026-11", 1100],
        ["2026-12", 0],
      ]);
    });

    it("keeps a monthly amount that was never set as not set", async () => {
      const { id } = await intake().createAccount(USER, {
        name: "Card",
        type: "Credit Card",
        balance: 300,
      });
      const closed = await intake().updateAccount(USER, id, { closed: true });
      expect(closed).toMatchObject({ closedOn: TODAY, balance: 0, monthlyContribution: null });
    });

    it("turns the budget line that read it into a £0 line, and leaves the others alone", async () => {
      const id = await openSaver();
      const kept = await openSaver();
      const entries = ds.getRepository(BudgetEntry);
      const line = (linkAccountId: string, name: string) =>
        entries.save(
          entries.create({
            userId: USER,
            category: "savings",
            name,
            amount: 25,
            frequency: "monthly",
            isIncome: false,
            isEssential: false,
            linkKind: "savings",
            linkAccountId,
          }),
        );
      const mine = await line(id, "Holiday");
      const other = await line(kept, "Car");
      await intake().updateAccount(USER, id, { closed: true });
      expect(await entries.findOneByOrFail({ id: mine.id })).toMatchObject({
        name: "Holiday",
        amount: 0,
        linkKind: null,
        linkAccountId: null,
      });
      expect(await entries.findOneByOrFail({ id: other.id })).toMatchObject({
        amount: 25,
        linkKind: "savings",
        linkAccountId: kept,
      });
    });

    it("refuses every change to a closed account but reopening it, and changes nothing", async () => {
      const id = await openSaver();
      await intake().updateAccount(USER, id, { closed: true });
      for (const body of [{ name: "New name" }, { balance: 5 }, { closed: true }]) {
        await expect(intake().updateAccount(USER, id, body)).rejects.toThrow(
          "This account is closed. Reopen it to change it.",
        );
      }
      expect(await stored(id)).toMatchObject({
        name: "Holiday saver",
        balance: 0,
        closedOn: TODAY,
      });
    });

    it("reopens at £0, or at the balance sent with it, with its history", async () => {
      const id = await openSaver();
      await intake().updateAccount(USER, id, { closed: true });
      expect(await intake().updateAccount(USER, id, { closed: false })).toMatchObject({
        closedOn: null,
        balance: 0,
      });
      await intake().updateAccount(USER, id, { closed: true });
      expect(await intake().updateAccount(USER, id, { closed: false, balance: 40 })).toMatchObject({
        closedOn: null,
        balance: 40,
      });
      expect(await months(id)).toEqual([
        ["2026-10", 1000],
        ["2026-11", 1100],
        ["2026-12", 40],
      ]);
    });

    it("refuses closing sent with another change, and one that is not true or false", async () => {
      const id = await openSaver();
      await expect(intake().updateAccount(USER, id, { closed: true, balance: 9 })).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        // The contract can be switched to shadow, so the write checks it too.
        intake().updateAccount(USER, id, JSON.parse('{"closed":"yes"}')),
      ).rejects.toThrow("closed must be true or false");
      expect(await stored(id)).toMatchObject({ balance: 1200, closedOn: null });
    });

    it("refuses closing a bank-connected account, and another person's", async () => {
      const id = await openSaver();
      const connection = await ds.getRepository(BankConnection).save(
        ds.getRepository(BankConnection).create({
          userId: USER,
          institutionId: "monzo",
          status: "connected",
          authType: "oauth",
        }),
      );
      await ds.query("UPDATE accounts SET connection_id = $2 WHERE id = $1", [id, connection.id]);
      await expect(intake().updateAccount(USER, id, { closed: true })).rejects.toThrow(
        ConflictException,
      );
      await expect(intake().updateAccount(OTHER, id, { closed: true })).rejects.toThrow(
        NotFoundException,
      );
      expect(await stored(id)).toMatchObject({ balance: 1200, closedOn: null });
    });

    it("still corrects a month before it closed, and refuses the closing month", async () => {
      const id = await openSaver();
      await intake().updateAccount(USER, id, { closed: true });
      await setMonth(id, "2026-11", 1150);
      await expect(setMonth(id, "2026-12", 20)).rejects.toThrow(
        "This account is closed, so only the months before it closed can change.",
      );
      expect(await months(id)).toEqual([
        ["2026-10", 1000],
        ["2026-11", 1150],
        ["2026-12", 0],
      ]);
      expect(await stored(id)).toMatchObject({ balance: 0, closedOn: TODAY });
    });

    it("saves the open accounts of a check-in that still sends £0 for a closed one", async () => {
      // A phone app from before accounts could be closed lists every account it reads.
      const closed = await openSaver();
      const open = await openSaver();
      await intake().updateAccount(USER, closed, { closed: true });
      vi.setSystemTime(new Date("2027-01-31T12:00:00Z"));
      const save = (closedValue: number) =>
        new SnapshotsService(ds).upsertMonth(USER, "2027-01", {
          values: [
            { accountId: closed, value: closedValue },
            { accountId: open, value: 1300 },
          ],
          checkIn: true,
        });

      const saved = await save(0);
      expect(new Map(saved.values.map((v) => [v.accountId, v.value]))).toEqual(
        new Map([
          [closed, 0],
          [open, 1300],
        ]),
      );
      expect(await months(open)).toContainEqual(["2027-1", 1300]);
      expect(await months(closed)).toEqual([
        ["2026-10", 1000],
        ["2026-11", 1100],
        ["2026-12", 0],
      ]);

      // Any other value is refused, and nothing in the request is saved.
      await expect(save(5)).rejects.toBeInstanceOf(ConflictException);
      expect(await months(closed)).toHaveLength(3);
    });

    it("takes no new goal and no change to a saved one while closed, and lets one be deleted", async () => {
      const id = await openSaver();
      const goal = await ds.transaction((em) =>
        createGoalIn(em, USER, id, { targetAmount: 2000, label: "Holiday" }),
      );
      const listed = async () => (await goalsWithTypes(ds.manager, USER)).map((g) => g.id);
      expect(await listed()).toEqual([goal.id]);
      await intake().updateAccount(USER, id, { closed: true });

      expect(await listed()).toEqual([]);
      await expect(
        ds.transaction((em) => createGoalIn(em, USER, id, { targetAmount: 500 })),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(
        ds.transaction((em) => updateGoalIn(em, USER, goal.id, { targetAmount: 3000 })),
      ).rejects.toBeInstanceOf(ConflictException);
      const deleted = await ds.transaction((em) => deleteGoalIn(em, USER, goal.id));
      expect(Number(deleted.goal.targetAmount)).toBe(2000);
    });

    it("gets no first snapshot row", async () => {
      const closed = await openSaver();
      const open = await openSaver();
      await intake().updateAccount(USER, closed, { closed: true });
      const written = await writeOnboardingSnapshot(
        ds.getRepository(Account),
        ds.getRepository(AccountDetail),
        USER,
        new Date("2027-01-10T12:00:00Z"),
      );
      expect(written).toBe(1);
      expect(await months(open)).toContainEqual(["2027-1", 1200]);
      expect(await months(closed)).not.toContainEqual(["2027-1", 0]);
    });

    it("leaves a budget line put back by an undo unlinked", async () => {
      const id = await openSaver();
      const line = await ds.transaction((em) =>
        createBudgetEntryIn(em, USER, {
          category: "savings",
          name: "Holiday",
          amount: 0,
          linkKind: "savings",
          linkAccountId: id,
        }),
      );
      const { snapshot } = await ds.transaction((em) =>
        budgetEntryHandler.applyDelete(em, USER, line.id, line.updatedAt),
      );
      await intake().updateAccount(USER, id, { closed: true });
      await ds.transaction((em) => budgetEntryHandler.restore(em, USER, snapshot));
      const back = await ds.getRepository(BudgetEntry).findOneByOrFail({ id: line.id });
      expect(back.linkAccountId).toBeNull();
    });

    it("stays at £0 when its last month is deleted, or an older write is undone", async () => {
      const id = await openSaver();
      await intake().updateAccount(USER, id, { closed: true });
      const last = await ds
        .getRepository(AccountDetail)
        .findOneByOrFail({ accountId: id, year: 2026, month: 12 });
      await ds.transaction((em) => deleteBalanceIn(em, USER, last.id, last.updatedAt));
      expect(await stored(id)).toMatchObject({ balance: 0 });
      // An undo that finds the balance as its write left it (£0) puts the one before it back.
      await ds.transaction((em) =>
        restoreBalanceBefore(em, USER, { id, type: "Saving", balance: "0.00" }, "1200.00", "0.00"),
      );
      expect(await stored(id)).toMatchObject({ balance: 0, closedOn: TODAY });
    });

    it("is not offered to an agent, nor are its months", async () => {
      const closing = await openSaver();
      const open = await openSaver();
      await intake().updateAccount(USER, closing, { closed: true });
      const kept = await ds.getRepository(AccountDetail).findBy({ accountId: open });
      expect(await accountHandler.listIds(ds.manager, USER)).toEqual([{ id: open }]);
      expect((await balanceHandler.listIds(ds.manager, USER)).map((row) => row.id).sort()).toEqual(
        kept.map((row) => String(row.id)).sort(),
      );
    });

    it("comes back closed, with its months, when a delete is undone", async () => {
      const id = await openSaver();
      const { updatedAt } = await intake().updateAccount(USER, id, { closed: true });
      const before = await months(id);
      const { snapshot } = await ds.transaction((em) =>
        accountHandler.applyDelete(em, USER, id, updatedAt),
      );
      expect(await ds.getRepository(Account).countBy({ id })).toBe(0);
      expect(
        await ds.transaction((em) => restoreAccountIn(em, USER, AccountSnapshot.parse(snapshot))),
      ).toBe("restored");
      expect(await stored(id)).toMatchObject({ closedOn: TODAY, balance: 0 });
      expect(await months(id)).toEqual(before);
    });

    it("does not take a closed property as a mortgage's home", async () => {
      const property = await intake().createAccount(USER, {
        name: "Flat",
        type: "Property",
        balance: 200_000,
      });
      const mortgage = await intake().createAccount(USER, {
        name: "Loan",
        type: "Mortgage",
        balance: 150_000,
      });
      await intake().updateAccount(USER, property.id, { closed: true });
      await expect(
        intake().updateAccount(USER, mortgage.id, { linkedAccountId: property.id }),
      ).rejects.toThrow("linkedAccountId must be one of your Property accounts");
      // Nor through the home form's own route.
      await expect(
        intake().saveHomePair(USER, {
          property: { accountId: property.id, fields: {} },
          mortgage: { accountId: mortgage.id, fields: {} },
        }),
      ).rejects.toThrow(ConflictException);
      expect((await stored(mortgage.id)).linkedAccountId).toBeNull();
    });

    it("keeps a closed mortgage, unlinked, when its property is deleted", async () => {
      const homeAndMortgage = async () => {
        const home = await intake().createAccount(USER, {
          name: "Home",
          type: "Property",
          balance: 200_000,
        });
        const loan = await intake().createAccount(USER, {
          name: "Loan",
          type: "Mortgage",
          balance: 150_000,
          linkedAccountId: home.id,
        });
        return { home: home.id, loan: loan.id };
      };
      const first = await homeAndMortgage();
      // An open one must still be named.
      await expect(
        intake().deleteHomePair(USER, { propertyId: first.home, mortgageIds: [] }),
      ).rejects.toThrow(ConflictException);
      await intake().updateAccount(USER, first.loan, { closed: true });
      await intake().deleteHomePair(USER, { propertyId: first.home, mortgageIds: [] });
      expect(await stored(first.loan)).toMatchObject({ closedOn: TODAY, linkedAccountId: null });

      // An agent's delete, which cannot see the closed mortgage, is not refused for it either.
      const second = await homeAndMortgage();
      const refusal = () =>
        accountDeleteRefusal(ds.manager, USER, {
          id: second.home,
          type: "Property",
          connectionId: null,
        });
      expect(await refusal()).toBe("has_mortgage");
      await intake().updateAccount(USER, second.loan, { closed: true });
      expect(await refusal()).toBeNull();
    });
  },
);
