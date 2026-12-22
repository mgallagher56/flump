import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { BUSINESS_COSTS_MAX } from "@flump/api-contract";
import type { SaveBusinessCostRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { BusinessCost } from "../../entities/business-cost.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  AddBusinessCosts1798440000000,
  BUSINESS_COSTS_DOWN_REFUSAL,
} from "../../migrations/AddBusinessCosts1798440000000";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { BusinessService } from "./business.service";

// The Business area against real Postgres. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vp test run src/modules/business
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = `sam_${randomUUID()}`;
const PRIYA = `priya_${randomUUID()}`;

const cost = (over: Partial<SaveBusinessCostRequest> = {}): SaveBusinessCostRequest => ({
  name: "Hosting",
  paidTo: "Railway",
  amount: 4.6,
  original: null,
  frequency: "monthly",
  status: "active",
  dueDate: "2027-01-03",
  sharePercent: null,
  notes: null,
  ...over,
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")("business (real Postgres)", () => {
  let ds: DataSource;
  let service: BusinessService;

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
    service = new BusinessService(ds);
  });

  beforeEach(async () => {
    await ds.query(`DELETE FROM "businesses"`);
    await ds.query(`DELETE FROM "user_profiles"`);
  });

  afterAll(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  const start = (userId = SAM) => service.save(userId, { name: "Acme Ltd" }, undefined);

  const row = (over: Partial<BusinessCost>, businessId: string) =>
    ds.getRepository(BusinessCost).insert({
      userId: SAM,
      businessId,
      name: "Cost",
      amount: 1,
      frequency: "monthly",
      status: "active",
      ...over,
    });

  const migrate = (step: "up" | "down") =>
    ds.transaction((em) =>
      new AddBusinessCosts1798440000000()[step](must(em.queryRunner, "query runner")),
    );

  describe("the business", () => {
    it("is nothing until it has a name, and then one that can be renamed", async () => {
      expect(await service.get(SAM)).toEqual({ business: null, costs: [] });
      const { business } = await start();
      const renamed = await service.save(SAM, { name: "Beta Ltd" }, new Date(business.updatedAt));
      expect(renamed.business).toMatchObject({ id: business.id, name: "Beta Ltd" });
      expect((await service.get(SAM)).business).toEqual(renamed.business);
      expect((await service.get(PRIYA)).business).toBeNull();
    });

    it("refuses a rename from an older version, or of a business that is gone", async () => {
      const old = new Date((await start()).business.updatedAt);
      await service.save(SAM, { name: "Beta Ltd" }, old);
      await expect(service.save(SAM, { name: "Gamma Ltd" }, old)).rejects.toMatchObject({
        status: 412,
      });
      await expect(service.save(PRIYA, { name: "Gamma Ltd" }, old)).rejects.toMatchObject({
        status: 412,
      });
      expect((await service.get(PRIYA)).business).toBeNull();
    });

    it("stays one when it is named twice at once", async () => {
      const [a, b] = await Promise.all([start(), start()]);
      expect(a.business.id).toBe(b.business.id);
      expect(await ds.getRepository(Business).count()).toBe(1);
    });
  });

  describe("a cost", () => {
    it("needs a business first", async () => {
      await expect(service.addCost(SAM, cost())).rejects.toMatchObject({ status: 404 });
    });

    it("reads back as it was typed", async () => {
      await start();
      const original = { amount: 99, currency: "USD", rate: 1.32 };
      const bodies = [
        cost(),
        cost({ amount: 75, original, frequency: "yearly", status: "planned", sharePercent: 60 }),
        cost({ amount: null, frequency: "as-you-go", paidTo: null, dueDate: null, notes: "Usage" }),
        // What the bank charged, so there is no rate to check.
        cost({ amount: 76.12, original: { ...original, rate: null }, frequency: "once" }),
      ];
      for (const body of bodies) {
        expect((await service.addCost(SAM, body)).cost).toMatchObject(body);
      }
      expect((await service.get(SAM)).costs).toMatchObject(bodies);
      expect((await service.get(PRIYA)).costs).toEqual([]);
    });

    it("refuses a price that does not match its rate, or is in the person's own currency", async () => {
      await start();
      const original = { amount: 99, currency: "USD", rate: 1.32 };
      await expect(service.addCost(SAM, cost({ amount: 75.01, original }))).rejects.toMatchObject({
        status: 400,
      });
      await ds.getRepository(UserProfile).save({ userId: SAM, currency: "USD" });
      await expect(service.addCost(SAM, cost({ amount: 75, original }))).rejects.toMatchObject({
        status: 400,
      });
      expect((await service.get(SAM)).costs).toEqual([]);
    });

    it("changes whole, once for each version", async () => {
      await start();
      const original = { amount: 99, currency: "USD", rate: 1.32 };
      const { cost: first } = await service.addCost(SAM, cost({ amount: 75, original }));
      const version = new Date(first.updatedAt);
      const next = cost({ name: "Servers", amount: 20, status: "ended", dueDate: null });
      const { cost: second } = await service.updateCost(SAM, first.id, next, version);
      expect(second).toMatchObject({ ...next, id: first.id, createdAt: first.createdAt });
      expect((await service.get(SAM)).costs).toEqual([second]);
      await expect(service.updateCost(SAM, first.id, cost(), version)).rejects.toMatchObject({
        status: 412,
      });
      expect((await service.get(SAM)).costs).toEqual([second]);
    });

    it("cannot be changed or deleted by anyone else", async () => {
      await start();
      await start(PRIYA);
      const { id } = (await service.addCost(SAM, cost())).cost;
      await expect(service.updateCost(PRIYA, id, cost(), undefined)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.deleteCost(PRIYA, id)).rejects.toMatchObject({ status: 404 });
      expect((await service.get(SAM)).costs).toHaveLength(1);
      expect(await service.deleteCost(SAM, id)).toEqual({ id });
      await expect(service.deleteCost(SAM, id)).rejects.toMatchObject({ status: 404 });
      expect((await service.get(SAM)).costs).toEqual([]);
    });

    it("stops at the ceiling, even for two at once", async () => {
      const { business } = await start();
      await ds.query(
        `INSERT INTO "business_costs" ("user_id", "business_id", "name", "amount", "frequency", "status")
         SELECT $1, $2, 'Cost', 1, 'once', 'active' FROM generate_series(1, $3::int)`,
        [SAM, business.id, BUSINESS_COSTS_MAX - 1],
      );
      const results = await Promise.allSettled([
        service.addCost(SAM, cost()),
        service.addCost(SAM, cost()),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(results.find((r) => r.status === "rejected")).toMatchObject({
        reason: { status: 409 },
      });
    });
  });

  describe("the tables", () => {
    it("refuse what the API would never send", async () => {
      const { id } = (await start()).business;
      const refused: Array<[string, Partial<BusinessCost>]> = [
        ["FK_business_costs_business", { userId: PRIYA }],
        ["CHK_business_costs_amount", { amount: null }],
        ["CHK_business_costs_amount", { amount: 0 }],
        ["CHK_business_costs_original", { originalAmount: 1 }],
        ["CHK_business_costs_original", { rate: 1 }],
        ["CHK_business_costs_share", { sharePercent: 100 }],
      ];
      for (const [name, over] of refused) {
        await expect(row(over, id), name).rejects.toThrow(name);
      }
      await row({}, id);
    });

    it("go back only while they are empty, and can be made again", async () => {
      await start();
      await expect(migrate("down")).rejects.toThrow(BUSINESS_COSTS_DOWN_REFUSAL);
      await ds.query(`DELETE FROM "businesses"`);
      await migrate("down");
      await migrate("down");
      await migrate("up");
      await migrate("up");
      expect((await start()).business.name).toBe("Acme Ltd");
    });
  });
});
