import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { getRepositoryToken } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { ENTITIES } from "../../config/typeorm.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { agentDataWith } from "../../testing/agent-data";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { emptyEntityTables } from "../../testing/emptyTables";

const OWNER = `user_${randomUUID()}`;
const OTHER = `user_${randomUUID()}`;

const sortedIds = () => [randomUUID(), randomUUID(), randomUUID()].map(String).sort();

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent data queries (real Postgres)",
  () => {
    let ds: DataSource;
    const savedNodeEnv = process.env.NODE_ENV;

    beforeAll(async () => {
      const url = process.env.TEST_DATABASE_URL ?? "";
      assertSafeTestDatabase(url, process.env);
      process.env.NODE_ENV = "test";
      ds = new DataSource({
        type: "postgres",
        url,
        entities: ENTITIES,
        migrations: [],
        migrationsTransactionMode: "each",
      });
      await ds.initialize();
      await resetToMigrated(ds);
    }, 60_000);

    afterAll(async () => {
      process.env.NODE_ENV = savedNodeEnv;
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await emptyEntityTables(ds);
    });

    const service = () =>
      agentDataWith([
        [getRepositoryToken(TaxRecord), ds.getRepository(TaxRecord)],
        [getRepositoryToken(Account), ds.getRepository(Account)],
        [getRepositoryToken(AccountDetail), ds.getRepository(AccountDetail)],
        [getRepositoryToken(UserProfile), ds.getRepository(UserProfile)],
      ]);

    const account = async (userId: string, id: string, closedOn: string | null = null) => {
      await ds.getRepository(Account).insert({
        id,
        userId,
        name: "Saver",
        type: "Saving",
        balance: 0,
        closedOn,
      });
      return id;
    };

    const months = async (userId: string, accountId: string, numbers: ReadonlyArray<number>) => {
      await ds.getRepository(AccountDetail).insert(
        numbers.map((n) => {
          const year = 2020 + Math.floor(n / 12);
          const month = (n % 12) + 1;
          const asOfDate = `${year}-${String(month).padStart(2, "0")}-01`;
          return { accountId, userId, year, month, value: n, asOfDate, source: "manual" as const };
        }),
      );
    };

    const taxRecord = async (
      userId: string,
      name: string,
      frequency: "one-off" | "monthly" | "annual",
      date: string,
      endDate: string | null = null,
    ) => {
      await ds.getRepository(TaxRecord).insert({
        userId,
        type: "income",
        source: "rental",
        category: "rent",
        name,
        amount: 10,
        frequency,
        date,
        endDate,
      });
    };

    it("orders balances by year, month and account, inside the range only", async () => {
      const [first = "", second = "", third = ""] = sortedIds();
      for (const id of [third, first, second]) {
        await account(OWNER, id);
      }
      await months(OWNER, third, [1, 12]);
      await months(OWNER, second, [1, 0]);
      await months(OWNER, first, [13, 1, 11]);
      const page = await (
        await service()
      ).getBalances(OWNER, {
        from: "2020-02",
        to: "2021-01",
        limit: 500,
      });
      expect(page.balances.map((b) => [b.accountId, b.year, b.month])).toEqual([
        [first, 2020, 2],
        [second, 2020, 2],
        [third, 2020, 2],
        [first, 2020, 12],
        [third, 2021, 1],
      ]);
      expect(page.total).toBe(5);
    });

    it("reports each gap of each open account, the caller's only", async () => {
      const [first = "", second = "", closed = ""] = sortedIds();
      await account(OWNER, first);
      await account(OWNER, second);
      await account(OWNER, closed, "2021-01-01");
      const theirs = await account(OTHER, randomUUID());
      await months(OWNER, second, [9, 0, 2, 3, 6]);
      await months(OWNER, first, [4]);
      await months(OWNER, closed, [0, 5]);
      await months(OTHER, theirs, [0, 5]);
      const coverage = await (await service()).getDataCoverage(OWNER);
      expect(coverage.sort((a, b) => a.accountId.localeCompare(b.accountId))).toStrictEqual([
        {
          accountId: first,
          firstMonth: "2020-05",
          lastMonth: "2020-05",
          recordedMonths: 1,
          gaps: [],
          sources: ["manual"],
        },
        {
          accountId: second,
          firstMonth: "2020-01",
          lastMonth: "2020-10",
          recordedMonths: 5,
          gaps: [
            { from: "2020-02", to: "2020-02" },
            { from: "2020-05", to: "2020-06" },
            { from: "2020-08", to: "2020-09" },
          ],
          sources: ["manual"],
        },
      ]);
    });

    it("lists at most 50 gaps for an account", async () => {
      const id = await account(OWNER, randomUUID());
      // Every second month from 0 to 102 leaves 51 gaps of one month.
      await months(
        OWNER,
        id,
        Array.from({ length: 52 }, (_, i) => i * 2),
      );
      const [coverage] = await (await service()).getDataCoverage(OWNER);
      expect(coverage?.gaps).toHaveLength(50);
      // The 50th gap is month 99: April 2028.
      expect(coverage?.gaps.at(-1)).toEqual({ from: "2028-04", to: "2028-04" });
    });

    it("returns the tax records that fall in the range, oldest first, the caller's only", async () => {
      await taxRecord(OWNER, "last day", "one-off", "2026-04-30");
      await taxRecord(OWNER, "day after", "one-off", "2026-05-01");
      await taxRecord(OWNER, "first day", "annual", "2026-04-01");
      await taxRecord(OWNER, "day before", "one-off", "2026-03-31");
      await taxRecord(OWNER, "monthly, still running", "monthly", "2025-01-05");
      await taxRecord(OWNER, "monthly, ends on first day", "monthly", "2025-02-05", "2026-04-01");
      await taxRecord(OWNER, "monthly, ended", "monthly", "2025-03-05", "2026-03-31");
      await taxRecord(OWNER, "monthly, starts later", "monthly", "2026-05-05");
      await taxRecord(OWNER, "annual, from before", "annual", "2025-04-02");
      await taxRecord(OTHER, "theirs", "one-off", "2026-04-10");
      const rows = await (
        await service()
      ).getTaxRecords(OWNER, {
        fromDate: "2026-04-01",
        toDate: "2026-04-30",
      });
      expect(rows.map((r) => r.name)).toEqual([
        "monthly, still running",
        "monthly, ends on first day",
        "first day",
        "last day",
      ]);
    });

    it("gives the caller's own past pay, oldest first, with the pay held now marked", async () => {
      await ds.getRepository(UserProfile).insert({ userId: OWNER, annualSalary: 46_500 });
      await ds.query(
        `INSERT INTO pay_history (user_id, start_month, kind, amount) VALUES
           ($1, '2026-09-01', 'salary', 46500), ($1, NULL, 'salary', 41000),
           ($2, '2025-01-01', 'salary', 99000)`,
        [OWNER, OTHER],
      );
      const rows = await (await service()).getPayHistory(OWNER);
      expect(rows.map((r) => [r.startMonth, r.amount, r.current])).toEqual([
        [null, 41_000, false],
        ["2026-09", 46_500, true],
      ]);
    });

    it("counts a stretch of pay hours that shares only the first or last day of the range", async () => {
      await ds.query(
        `INSERT INTO pay_hours (user_id, period_start, period_end, hours) VALUES
           ($1, '2026-04-30', '2026-05-06', 4), ($1, '2026-05-07', '2026-05-13', 5),
           ($1, '2026-03-25', '2026-04-01', 2), ($1, '2026-03-18', '2026-03-24', 1)`,
        [OWNER],
      );
      const page = await (
        await service()
      ).getPayHours(OWNER, {
        fromDate: "2026-04-01",
        toDate: "2026-04-30",
        limit: 500,
      });
      expect(page.entries.map((e) => e.hours)).toEqual([2, 4]);
      expect(page.total).toBe(2);
    });
  },
);
