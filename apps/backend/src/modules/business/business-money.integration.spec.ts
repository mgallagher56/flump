import "reflect-metadata";
import { BUSINESS_DATES_MAX, BUSINESS_MONEY_IN_MAX } from "@flump/api-contract";
import type { SaveBusinessDateRequest, SaveBusinessMoneyInRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { BusinessDate } from "../../entities/business-date.entity";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { Business } from "../../entities/business.entity";
import {
  AddBusinessDatesAndMoney1799000000000,
  BUSINESS_DATES_AND_MONEY_DOWN_REFUSAL,
} from "../../migrations/AddBusinessDatesAndMoney1799000000000";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { CountingReceiptCleanup, receiptStoreDeps } from "../../testing/receiptStoreDeps";
import { whileLocked } from "../../testing/whileLocked";
import { BusinessMoneyService } from "./business-money.service";
import { BusinessService } from "./business.service";

// Same throwaway-database rules as business.integration.spec.ts.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = ["user", "money", "sam"].join("_");
const PRIYA = ["user", "money", "priya"].join("_");
const NOBODY = ["user", "money", "none"].join("_");
const SAMS = "00000000-0000-4000-8000-000000000801";
const PRIYAS = "00000000-0000-4000-8000-000000000802";
const MISSING = "00000000-0000-4000-8000-000000000899";
const MADE = new Date("2026-12-01T09:00:00.000Z");
const OLD = new Date("2026-11-01T09:00:00.000Z");

const missing = (what: string) => ({
  status: 404,
  response: { code: "not_found", message: `${what} not found.` },
});
const STALE = { status: 412 };

const dateBody = (over: Partial<SaveBusinessDateRequest> = {}): SaveBusinessDateRequest => ({
  name: "Confirmation statement",
  dueOn: "2028-01-04",
  repeats: "yearly",
  doneOn: null,
  notes: null,
  ...over,
});
const moneyBody = (over: Partial<SaveBusinessMoneyInRequest> = {}): SaveBusinessMoneyInRequest => ({
  name: "December sales",
  amount: 120.55,
  receivedOn: "2026-12-05",
  kind: "sales",
  notes: "From the shop",
  ...over,
});

const touch = (table: string) => `UPDATE "${table}" SET "updated_at" = $2 WHERE "id" = $1`;

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "business dates and money (real Postgres)",
  () => {
    let ds: DataSource;
    let service: BusinessMoneyService;
    let business: BusinessService;
    const overview = (userId = SAM) => business.get(userId);

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "businesses"`);
      await ds.getRepository(Business).insert([
        { id: SAMS, userId: SAM, name: "Acme Ltd", createdAt: MADE, updatedAt: MADE },
        { id: PRIYAS, userId: PRIYA, name: "Priya Ltd", createdAt: MADE, updatedAt: MADE },
      ]);
      service = new BusinessMoneyService(ds);
      business = new BusinessService(
        ds,
        ...receiptStoreDeps(
          new InMemoryReceiptObjectStore(),
          new CountingReceiptCleanup(),
          allowAllPlanService(),
        ),
      );
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    describe("dates", () => {
      it("keeps a deadline as typed, and moves it on when it is done", async () => {
        const { date } = await service.addDate(SAM, dateBody());
        expect(date).toMatchObject(dateBody());
        const done = dateBody({ dueOn: "2029-01-04", doneOn: "2027-12-22", notes: "£50" });
        const version = new Date(date.updatedAt);
        const saved = await service.updateDate(SAM, date.id, done, version);
        expect(saved.date).toMatchObject({ id: date.id, ...done });
        expect(new Date(saved.date.updatedAt).getTime()).toBeGreaterThan(version.getTime());
        await expect(service.updateDate(SAM, date.id, done, version)).rejects.toMatchObject(STALE);
        expect((await overview()).dates).toEqual([saved.date]);
        expect(await service.deleteDate(SAM, date.id)).toEqual({ id: date.id });
        expect((await overview()).dates).toEqual([]);
      });

      it("lists the soonest first", async () => {
        for (const dueOn of ["2028-09-22", "2027-12-22", "2028-01-04"]) {
          await service.addDate(SAM, dateBody({ dueOn }));
        }
        expect((await overview()).dates.map((d) => d.dueOn)).toEqual([
          "2027-12-22",
          "2028-01-04",
          "2028-09-22",
        ]);
      });

      it("is never another business's to change, and needs a business", async () => {
        const { date } = await service.addDate(PRIYA, dateBody());
        for (const id of [date.id, MISSING]) {
          for (const user of [SAM, NOBODY]) {
            await expect(service.updateDate(user, id, dateBody(), undefined)).rejects.toMatchObject(
              missing("Date"),
            );
            await expect(service.deleteDate(user, id)).rejects.toMatchObject(missing("Date"));
          }
        }
        await expect(service.addDate(NOBODY, dateBody())).rejects.toMatchObject(
          missing("Business"),
        );
        expect((await overview(PRIYA)).dates).toEqual([date]);
        expect((await overview()).dates).toEqual([]);
      });

      it("takes no more than its ceiling, counted for one business", async () => {
        await ds.query(
          `INSERT INTO "business_dates" ("business_id", "name", "due_on", "repeats")
           SELECT $1, 'Date', '2027-01-01', 'never' FROM generate_series(1, $2::int)`,
          [SAMS, BUSINESS_DATES_MAX - 1],
        );
        await service.addDate(SAM, dateBody());
        await expect(service.addDate(SAM, dateBody())).rejects.toMatchObject({
          status: 409,
          response: { code: "conflict", message: "You can have up to 200 dates." },
        });
        await service.addDate(PRIYA, dateBody());
      });
    });

    describe("money in", () => {
      it("keeps what was typed, to the penny, and can change and delete it", async () => {
        const { moneyIn } = await service.addMoneyIn(SAM, moneyBody());
        expect(moneyIn).toMatchObject(moneyBody());
        const changed = moneyBody({ amount: 9_999_999_999.99, kind: "owner", notes: null });
        const version = new Date(moneyIn.updatedAt);
        const saved = await service.updateMoneyIn(SAM, moneyIn.id, changed, version);
        expect(saved.moneyIn).toMatchObject({ id: moneyIn.id, ...changed });
        await expect(
          service.updateMoneyIn(SAM, moneyIn.id, changed, version),
        ).rejects.toMatchObject(STALE);
        expect((await overview()).moneyIn).toEqual([saved.moneyIn]);
        expect(await service.deleteMoneyIn(SAM, moneyIn.id)).toEqual({ id: moneyIn.id });
        expect((await overview()).moneyIn).toEqual([]);
      });

      it("lists the latest first", async () => {
        for (const receivedOn of ["2026-12-05", "2026-12-25", "2026-11-30"]) {
          await service.addMoneyIn(SAM, moneyBody({ receivedOn }));
        }
        expect((await overview()).moneyIn.map((m) => m.receivedOn)).toEqual([
          "2026-12-25",
          "2026-12-05",
          "2026-11-30",
        ]);
      });

      it("is never another business's to change, and needs a business", async () => {
        const { moneyIn } = await service.addMoneyIn(PRIYA, moneyBody());
        for (const id of [moneyIn.id, MISSING]) {
          for (const user of [SAM, NOBODY]) {
            await expect(
              service.updateMoneyIn(user, id, moneyBody(), undefined),
            ).rejects.toMatchObject(missing("Money in"));
            await expect(service.deleteMoneyIn(user, id)).rejects.toMatchObject(
              missing("Money in"),
            );
          }
        }
        await expect(service.addMoneyIn(NOBODY, moneyBody())).rejects.toMatchObject(
          missing("Business"),
        );
        expect((await overview(PRIYA)).moneyIn).toEqual([moneyIn]);
        expect((await overview()).moneyIn).toEqual([]);
      });

      it("takes no more than its ceiling, counted for one business", async () => {
        await ds.query(
          `INSERT INTO "business_money_in" ("business_id", "name", "amount", "received_on", "kind")
           SELECT $1, 'Sale', 1, '2027-01-01', 'sales' FROM generate_series(1, $2::int)`,
          [SAMS, BUSINESS_MONEY_IN_MAX - 1],
        );
        await service.addMoneyIn(SAM, moneyBody());
        await expect(service.addMoneyIn(SAM, moneyBody())).rejects.toMatchObject({
          status: 409,
          response: { code: "conflict", message: "You can record money in up to 2000 times." },
        });
        await service.addMoneyIn(PRIYA, moneyBody());
      });
    });

    describe("the balance", () => {
      it("is none until typed, may be overdrawn, and can be taken away", async () => {
        expect((await overview()).business?.balance).toBeNull();
        const balance = { amount: -12.34, date: "2026-12-24" };
        const set = await service.saveBalance(SAM, { balance }, MADE);
        expect(set.business).toMatchObject({ id: SAMS, name: "Acme Ltd", balance });
        expect((await overview()).business).toEqual(set.business);
        await expect(service.saveBalance(SAM, { balance: null }, OLD)).rejects.toMatchObject(STALE);
        const gone = await service.saveBalance(
          SAM,
          { balance: null },
          new Date(set.business.updatedAt),
        );
        expect(gone.business.balance).toBeNull();
        expect((await overview(PRIYA)).business?.balance).toBeNull();
      });

      it("shares its version with the name, and neither change undoes the other", async () => {
        const balance = { amount: 100, date: "2026-12-24" };
        const set = await service.saveBalance(SAM, { balance }, MADE);
        await expect(service.saveBalance(SAM, { balance: null }, MADE)).rejects.toMatchObject(
          STALE,
        );
        await expect(business.save(SAM, { name: "Beta Ltd" }, MADE)).rejects.toMatchObject(STALE);
        const version = new Date(set.business.updatedAt);
        const renamed = await business.save(SAM, { name: "Beta Ltd" }, version);
        expect(renamed.business).toMatchObject({ name: "Beta Ltd", balance });
        await expect(service.saveBalance(SAM, { balance: null }, version)).rejects.toMatchObject(
          STALE,
        );
      });

      it("needs a business", async () => {
        await expect(
          service.saveBalance(NOBODY, { balance: null }, undefined),
        ).rejects.toMatchObject(missing("Business"));
      });
    });

    describe("two changes at once", () => {
      const LATER = new Date("2026-12-02T09:00:00.000Z");

      it("waits for the first, then finds its own version is old", async () => {
        const { date } = await service.addDate(SAM, dateBody());
        const { moneyIn } = await service.addMoneyIn(SAM, moneyBody());
        const name = "Second";
        const changes: Array<[string, string, () => Promise<object>]> = [
          ["businesses", SAMS, () => service.saveBalance(SAM, { balance: null }, MADE)],
          [
            "business_dates",
            date.id,
            () => service.updateDate(SAM, date.id, dateBody({ name }), new Date(date.updatedAt)),
          ],
          [
            "business_money_in",
            moneyIn.id,
            () =>
              service.updateMoneyIn(
                SAM,
                moneyIn.id,
                moneyBody({ name }),
                new Date(moneyIn.updatedAt),
              ),
          ],
        ];
        for (const [table, id, change] of changes) {
          const { error } = await whileLocked(ds, [[touch(table), [id, LATER]]], change);
          expect(error).toMatchObject(STALE);
        }
        const read = await overview();
        expect([read.dates[0]?.name, read.moneyIn[0]?.name]).toEqual([date.name, moneyIn.name]);
      });

      it("does not add to a business another request has locked", async () => {
        const lock = `SELECT 1 FROM "businesses" WHERE "id" = $1 FOR NO KEY UPDATE`;
        const adds: Array<() => Promise<object>> = [
          () => service.addDate(SAM, dateBody()),
          () => service.addMoneyIn(SAM, moneyBody()),
        ];
        for (const add of adds) {
          expect((await whileLocked(ds, [[lock, [SAMS]]], add)).waited).toBe(true);
        }
      });
    });

    describe("in the database", () => {
      it("refuses what the API would never send", async () => {
        const dates = ds.getRepository(BusinessDate);
        const money = ds.getRepository(BusinessMoneyIn);
        const day = { businessId: SAMS, name: "x", dueOn: "2027-01-01" };
        const sale = { businessId: SAMS, name: "x", receivedOn: "2027-01-01" };
        await expect(
          ds.query(
            `INSERT INTO "business_dates" ("business_id", "name", "due_on", "repeats") VALUES ($1, 'x', '2027-01-01', 'weekly')`,
            [SAMS],
          ),
        ).rejects.toThrow("CHK_business_dates_repeats");
        await expect(
          dates.insert({ ...day, businessId: MISSING, repeats: "never" }),
        ).rejects.toThrow("FK_business_dates_business");
        await expect(money.insert({ ...sale, amount: 0, kind: "sales" })).rejects.toThrow(
          "CHK_business_money_in_amount",
        );
        await expect(
          ds.query(
            `INSERT INTO "business_money_in" ("business_id", "name", "amount", "received_on", "kind") VALUES ($1, 'x', 1, '2027-01-01', 'gift')`,
            [SAMS],
          ),
        ).rejects.toThrow("CHK_business_money_in_kind");
        await expect(
          money.insert({ ...sale, businessId: MISSING, amount: 1, kind: "sales" }),
        ).rejects.toThrow("FK_business_money_in_business");
        await expect(
          ds.getRepository(Business).update({ id: SAMS }, { balanceAmount: 1 }),
        ).rejects.toThrow("CHK_businesses_balance");
      });

      it("goes with the business", async () => {
        await service.addDate(SAM, dateBody());
        await service.addMoneyIn(SAM, moneyBody());
        await ds.getRepository(Business).delete({ id: SAMS });
        expect(await ds.getRepository(BusinessDate).count()).toBe(0);
        expect(await ds.getRepository(BusinessMoneyIn).count()).toBe(0);
      });

      it("is not lost by a revert, and an empty one goes back and forth", async () => {
        const migration = new AddBusinessDatesAndMoney1799000000000();
        const run = (step: "up" | "down") =>
          ds.transaction((em) => migration[step](must(em.queryRunner, "query runner")));
        const refused = () =>
          expect(run("down")).rejects.toThrow(BUSINESS_DATES_AND_MONEY_DOWN_REFUSAL);

        const { date } = await service.addDate(SAM, dateBody());
        await refused();
        await service.deleteDate(SAM, date.id);
        const { moneyIn } = await service.addMoneyIn(SAM, moneyBody());
        await refused();
        await service.deleteMoneyIn(SAM, moneyIn.id);
        const balance = { amount: 0, date: "2026-12-24" };
        await service.saveBalance(SAM, { balance }, undefined);
        await refused();
        expect((await overview()).business?.balance).toEqual(balance);
        await service.saveBalance(SAM, { balance: null }, undefined);

        await run("down");
        // What the code before this one reads.
        expect(await ds.query(`SELECT "name" FROM "businesses" ORDER BY "id"`)).toEqual([
          { name: "Acme Ltd" },
          { name: "Priya Ltd" },
        ]);
        await run("up");
        await run("up");
        await service.addDate(SAM, dateBody());
        expect((await overview()).dates).toHaveLength(1);
      });
    });
  },
);
