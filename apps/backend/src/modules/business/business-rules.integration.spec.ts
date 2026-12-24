import "reflect-metadata";
import { BUSINESS_COSTS_MAX, BUSINESS_PAYMENTS_MAX } from "@flump/api-contract";
import type { SaveBusinessCostRequest, SaveBusinessPaymentRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { CountingReceiptCleanup, receiptStoreDeps } from "../../testing/receiptStoreDeps";
import { BusinessService } from "./business.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = ["user", "business", "sam"].join("_");
const PRIYA = ["user", "business", "priya"].join("_");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SAMS = uuid(901);
const PRIYAS = uuid(902);
const MISSING = uuid(999);
const MADE = new Date("2026-12-01T09:00:00.000Z");
const LATER = new Date("2026-12-02T09:00:00.000Z");
const REPAID = "2026-12-22";

const missing = (what: string) => ({
  status: 404,
  response: { code: "not_found", message: `${what} not found.` },
});
const bad = (message: string) => ({ status: 400, response: { code: "bad_request", message } });
const clash = (message: string) => ({ status: 409, response: { code: "conflict", message } });
const STALE = {
  status: 412,
  response: {
    code: "precondition_failed",
    message: "This was changed somewhere else since you loaded it. Reload it and try again.",
  },
};

const costBody = (over: Partial<SaveBusinessCostRequest> = {}): SaveBusinessCostRequest => ({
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
const paymentBody = (
  over: Partial<SaveBusinessPaymentRequest> = {},
): SaveBusinessPaymentRequest => ({
  costId: null,
  name: "Hosting",
  paidTo: "Railway",
  amount: 4.6,
  original: null,
  paidOn: "2026-12-03",
  paidBy: "owner",
  sharePercent: null,
  repaidOn: null,
  notes: null,
  ...over,
});

const touch = (table: string) => `UPDATE "${table}" SET "updated_at" = $2 WHERE "id" = $1`;

describe.skipIf(resolveDbTestMode(process.env) === "skip")("business rules (real Postgres)", () => {
  let ds: DataSource;
  let service: BusinessService;
  let assertWithinLimit = vi.fn(async () => undefined);

  const costs = () => ds.getRepository(BusinessCost);
  const payments = () => ds.getRepository(BusinessPayment);
  const addCost = (n: number, over: Partial<BusinessCost> = {}) =>
    costs().insert({
      id: uuid(n),
      userId: SAM,
      businessId: SAMS,
      name: `Cost ${n}`,
      amount: 10,
      frequency: "monthly",
      status: "active",
      createdAt: MADE,
      updatedAt: MADE,
      ...over,
    });
  const addPayment = (n: number, over: Partial<BusinessPayment> = {}) =>
    payments().insert({
      id: uuid(n),
      userId: SAM,
      businessId: SAMS,
      name: `Payment ${n}`,
      amount: 10,
      paidOn: "2026-12-03",
      paidBy: "owner",
      createdAt: MADE,
      updatedAt: MADE,
      ...over,
    });

  const whileHeld = async <T>(sql: string, params: Array<unknown>, action: () => Promise<T>) => {
    const holder = ds.createQueryRunner();
    await holder.connect();
    await holder.startTransaction();
    try {
      await holder.query(sql, params);
      let done = false;
      const result = action().then(
        (value) => ({ value, error: undefined }),
        (error: unknown) => ({ value: undefined, error }),
      );
      void result.then(() => {
        done = true;
      });
      let waited = false;
      while (!done && !waited) {
        const rows: Array<object> = await ds.query(
          `SELECT 1 FROM pg_stat_activity
           WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        waited = rows.length > 0;
      }
      await holder.commitTransaction();
      return { waited, ...(await result) };
    } finally {
      if (holder.isTransactionActive) {
        await holder.rollbackTransaction();
      }
      await holder.release();
    }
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
  });

  beforeEach(async () => {
    await ds.query(`DELETE FROM "businesses"`);
    await ds.query(`DELETE FROM "user_profiles"`);
    await ds.getRepository(Business).insert([
      { id: SAMS, userId: SAM, name: "Acme Ltd", createdAt: MADE, updatedAt: LATER },
      { id: PRIYAS, userId: PRIYA, name: "Priya Ltd", createdAt: LATER, updatedAt: MADE },
    ]);
    assertWithinLimit = vi.fn(async () => undefined);
    service = new BusinessService(
      ds,
      ...receiptStoreDeps(
        new InMemoryReceiptObjectStore(),
        new CountingReceiptCleanup(),
        allowAllPlanService({ assertWithinLimit }),
      ),
    );
  });

  afterAll(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  describe("what is read", () => {
    it("answers every field of the business, a cost and a payment", async () => {
      await addCost(1, {
        paidTo: "Railway",
        amount: 75,
        originalAmount: 99,
        originalCurrency: "USD",
        rate: 1.32,
        frequency: "yearly",
        status: "planned",
        dueDate: "2027-01-03",
        sharePercent: 60,
        notes: "Card",
        updatedAt: LATER,
      });
      await addPayment(2, {
        costId: uuid(1),
        paidTo: "Vercel",
        amount: 50,
        originalAmount: 58,
        originalCurrency: "EUR",
        rate: null,
        sharePercent: 40,
        repaidOn: REPAID,
        notes: "Bank",
        updatedAt: LATER,
      });
      expect(await service.get(SAM)).toEqual({
        business: {
          id: SAMS,
          name: "Acme Ltd",
          createdAt: MADE.toISOString(),
          updatedAt: LATER.toISOString(),
        },
        costs: [
          {
            id: uuid(1),
            name: "Cost 1",
            paidTo: "Railway",
            amount: 75,
            original: { amount: 99, currency: "USD", rate: 1.32 },
            frequency: "yearly",
            status: "planned",
            dueDate: "2027-01-03",
            sharePercent: 60,
            notes: "Card",
            createdAt: MADE.toISOString(),
            updatedAt: LATER.toISOString(),
          },
        ],
        payments: [
          {
            id: uuid(2),
            costId: uuid(1),
            name: "Payment 2",
            paidTo: "Vercel",
            amount: 50,
            original: { amount: 58, currency: "EUR", rate: null },
            paidOn: "2026-12-03",
            paidBy: "owner",
            sharePercent: 40,
            repaidOn: REPAID,
            notes: "Bank",
            receiptFilename: null,
            receiptMimeType: null,
            createdAt: MADE.toISOString(),
            updatedAt: LATER.toISOString(),
          },
        ],
      });
    });

    it("lists costs oldest first and payments latest first, ties by id", async () => {
      await addCost(3, { createdAt: LATER });
      await addCost(2);
      await addCost(4, { createdAt: LATER });
      await addCost(1);
      await addPayment(14, { paidOn: "2026-11-01", createdAt: LATER });
      await addPayment(13);
      await addPayment(12);
      await addPayment(15, { createdAt: LATER });
      await addPayment(16, { paidOn: "2026-12-09" });
      const read = await service.get(SAM);
      expect(read.costs.map((c) => c.id)).toEqual([1, 2, 3, 4].map(uuid));
      expect(read.costs.map((c) => c.original)).toEqual([null, null, null, null]);
      expect(read.payments.map((p) => p.id)).toEqual([16, 15, 12, 13, 14].map(uuid));
    });
  });

  describe("refusals", () => {
    it("names what was not found", async () => {
      await addCost(1, { userId: PRIYA, businessId: PRIYAS });
      await addPayment(2, { userId: PRIYA, businessId: PRIYAS });
      await addPayment(3);
      const nobody = `${SAM}_nobody`;
      const file = {
        body: Buffer.from("%PDF-1.7\nbody"),
        contentType: "application/pdf",
        filenameHeader: "r.pdf",
        expected: undefined,
      };
      const tries: Array<[() => Promise<object>, string]> = [
        [() => service.addCost(nobody, costBody()), "Business"],
        [() => service.addPayment(nobody, paymentBody()), "Business"],
        [() => service.updateCost(SAM, uuid(1), costBody(), undefined), "Cost"],
        [() => service.deleteCost(SAM, uuid(1)), "Cost"],
        [() => service.addPayment(SAM, paymentBody({ costId: uuid(1) })), "Cost"],
        [() => service.updatePayment(SAM, uuid(2), paymentBody(), undefined), "Payment"],
        [() => service.deletePayment(SAM, uuid(2)), "Payment"],
        [() => service.uploadReceipt(SAM, uuid(2), file), "Payment"],
        [() => service.deleteReceipt(SAM, uuid(2)), "Payment"],
        [() => service.readReceipt(SAM, uuid(2)), "Receipt"],
        [() => service.readReceipt(SAM, uuid(3)), "Receipt"],
        [() => service.deleteReceipt(SAM, uuid(3)), "Receipt"],
      ];
      for (const [attempt, what] of tries) {
        await expect(attempt()).rejects.toMatchObject(missing(what));
      }
      expect(await costs().count()).toBe(1);
      expect(await payments().count()).toBe(2);
    });

    it("says why a price in another currency is refused, saving nothing", async () => {
      // 99.00 at 1.32 is 75.00, not 75.01.
      const original = { amount: 99, currency: "USD", rate: 1.32 };
      const wrongRate = bad("The amount does not match the exchange rate.");
      await expect(
        service.addCost(SAM, costBody({ amount: 75.01, original })),
      ).rejects.toMatchObject(wrongRate);
      await expect(
        service.addPayment(SAM, paymentBody({ amount: 75.01, original })),
      ).rejects.toMatchObject(wrongRate);
      await ds.getRepository(UserProfile).save({ userId: SAM, currency: "USD" });
      await expect(service.addCost(SAM, costBody({ amount: 75, original }))).rejects.toMatchObject(
        bad("The other currency is the same as yours."),
      );
      expect(await service.get(SAM)).toMatchObject({ costs: [], payments: [] });
    });

    it("counts only the person's own costs and payments towards the most they can have", async () => {
      await ds.query(
        `INSERT INTO "business_costs" ("user_id", "business_id", "name", "amount", "frequency", "status")
         SELECT $1, $2, 'Cost', 1, 'once', 'active' FROM generate_series(1, $3::int)`,
        [SAM, SAMS, BUSINESS_COSTS_MAX],
      );
      await ds.query(
        `INSERT INTO "business_payments" ("user_id", "business_id", "name", "amount", "paid_on", "paid_by")
         SELECT $1, $2, 'Paid', 1, '2026-12-01', 'owner' FROM generate_series(1, $3::int)`,
        [SAM, SAMS, BUSINESS_PAYMENTS_MAX],
      );
      await expect(service.addCost(SAM, costBody())).rejects.toMatchObject(
        clash(`You can have up to ${BUSINESS_COSTS_MAX} costs.`),
      );
      await expect(service.addPayment(SAM, paymentBody())).rejects.toMatchObject(
        clash(`You can have up to ${BUSINESS_PAYMENTS_MAX} payments.`),
      );
      expect((await service.addCost(PRIYA, costBody())).cost.name).toBe("Hosting");
      expect((await service.addPayment(PRIYA, paymentBody())).payment.name).toBe("Hosting");
      expect(await costs().countBy({ userId: SAM })).toBe(BUSINESS_COSTS_MAX);
      expect(await payments().countBy({ userId: SAM })).toBe(BUSINESS_PAYMENTS_MAX);
    });
  });

  describe("changes", () => {
    it("keeps the version when a business is saved under the name it has", async () => {
      const same = await service.save(SAM, { name: "Acme Ltd" }, LATER);
      expect(same.business.updatedAt).toBe(LATER.toISOString());
      const renamed = await service.save(SAM, { name: "Beta Ltd" }, LATER);
      expect(renamed.business).toMatchObject({ id: SAMS, name: "Beta Ltd" });
      expect(Date.parse(renamed.business.updatedAt)).toBeGreaterThan(LATER.getTime());
    });

    it("answers repaid payments in id order, or says the sum has changed", async () => {
      for (const n of [3, 1, 2]) {
        await addPayment(n, { amount: n });
      }
      const paymentIds = [uuid(2), uuid(3), uuid(1)];
      const changed = clash("What the business owes you has changed.");
      await expect(
        service.repayPayments(SAM, { paymentIds, total: 6.01, repaidOn: REPAID }),
      ).rejects.toMatchObject(changed);
      // 1.00 + 2.00 + 3.00.
      const { payments: repaid } = await service.repayPayments(SAM, {
        paymentIds,
        total: 6,
        repaidOn: REPAID,
      });
      expect(repaid.map((p) => [p.id, p.amount, p.repaidOn])).toEqual([
        [uuid(1), 1, REPAID],
        [uuid(2), 2, REPAID],
        [uuid(3), 3, REPAID],
      ]);
    });

    it("checks the plan's yearly receipts for that payment, before and as it is stored", async () => {
      await addPayment(1);
      await service.uploadReceipt(SAM, uuid(1), {
        body: Buffer.from("%PDF-1.7\nbody"),
        contentType: "application/pdf",
        filenameHeader: "r.pdf",
        expected: undefined,
      });
      const check = [
        SAM,
        "receipts_per_tax_year",
        { manager: expect.any(Object), receiptOn: uuid(1) },
      ];
      expect(assertWithinLimit.mock.calls).toEqual([check, check]);
    });
  });

  describe("two changes at once", () => {
    it.each<[string, () => Promise<object>]>([
      ["businesses", () => service.save(SAM, { name: "Beta Ltd" }, MADE)],
      ["business_costs", () => service.updateCost(SAM, uuid(1), costBody(), MADE)],
      ["business_payments", () => service.updatePayment(SAM, uuid(2), paymentBody(), MADE)],
    ])("waits for a change to %s, then finds its version is old", async (table, change) => {
      await ds.getRepository(Business).update({ id: SAMS }, { updatedAt: MADE });
      await addCost(1);
      await addPayment(2);
      const id = { businesses: SAMS, business_costs: uuid(1) }[table] ?? uuid(2);
      const { error } = await whileHeld(touch(table), [id, LATER], change);
      expect(error).toMatchObject(STALE);
      const read = await service.get(SAM);
      expect([read.business?.name, read.costs[0]?.name, read.payments[0]?.name]).toEqual([
        "Acme Ltd",
        "Cost 1",
        "Payment 2",
      ]);
    });

    it("does not add to a business another request has locked", async () => {
      const lock = `SELECT 1 FROM "businesses" WHERE "id" = $1 FOR NO KEY UPDATE`;
      expect((await whileHeld(lock, [SAMS], () => service.addCost(SAM, costBody()))).waited).toBe(
        true,
      );
      expect(
        (await whileHeld(lock, [SAMS], () => service.addPayment(SAM, paymentBody()))).waited,
      ).toBe(true);
      expect((await whileHeld(lock, [PRIYAS], () => service.addCost(SAM, costBody()))).waited).toBe(
        false,
      );
    });

    it("answers 404 for a cost being deleted by another request", async () => {
      const remove = `DELETE FROM "business_costs" WHERE "id" = $1`;
      await addCost(1);
      const paid = await whileHeld(remove, [uuid(1)], () =>
        service.addPayment(SAM, paymentBody({ costId: uuid(1) })),
      );
      expect(paid.error).toMatchObject(missing("Cost"));
      await addCost(1);
      const deleted = await whileHeld(remove, [uuid(1)], () => service.deleteCost(SAM, uuid(1)));
      expect(deleted.error).toMatchObject(missing("Cost"));
      expect(await payments().count()).toBe(0);
    });

    it("deletes a cost without waiting for payments that were not for it", async () => {
      await addCost(1);
      await addCost(2);
      await addPayment(3, { costId: uuid(1) });
      await addPayment(4, { costId: uuid(2) });
      const { waited, value } = await whileHeld(
        `SELECT 1 FROM "business_payments" WHERE "id" = $1 FOR UPDATE`,
        [uuid(4)],
        () => service.deleteCost(SAM, uuid(1)),
      );
      expect({ waited, value }).toEqual({ waited: false, value: { id: uuid(1) } });
      expect((await service.get(SAM)).payments.map((p) => [p.id, p.costId])).toEqual([
        [uuid(3), null],
        [uuid(4), uuid(2)],
      ]);
    });

    it("does not repay a payment another request has just repaid", async () => {
      await addPayment(1);
      const { error } = await whileHeld(
        `UPDATE "business_payments" SET "repaid_on" = $2 WHERE "id" = $1`,
        [uuid(1), "2026-12-20"],
        () => service.repayPayments(SAM, { paymentIds: [uuid(1)], total: 10, repaidOn: REPAID }),
      );
      expect(error).toMatchObject(clash("What the business owes you has changed."));
      expect((await service.get(SAM)).payments[0]?.repaidOn).toBe("2026-12-20");
    });

    it("refuses to repay a payment that is not there", async () => {
      await expect(
        service.repayPayments(SAM, { paymentIds: [MISSING], total: 10, repaidOn: REPAID }),
      ).rejects.toMatchObject(clash("What the business owes you has changed."));
    });
  });
});
