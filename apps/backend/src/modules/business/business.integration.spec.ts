import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  BUSINESS_COSTS_MAX,
  BUSINESS_PAYMENTS_MAX,
  RECEIPT_ALLOWANCE_BYTES,
} from "@flump/api-contract";
import type { SaveBusinessCostRequest, SaveBusinessPaymentRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import type { MigrationInterface } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import type { PlanService } from "../../billing/plan.service";
import { cliDataSourceOptions } from "../../data-source.options";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  AddBusinessCosts1798440000000,
  BUSINESS_COSTS_DOWN_REFUSAL,
} from "../../migrations/AddBusinessCosts1798440000000";
import { AddBusinessDatesAndMoney1799000000000 } from "../../migrations/AddBusinessDatesAndMoney1799000000000";
import {
  AddBusinessPayments1798480000000,
  BUSINESS_PAYMENTS_DOWN_REFUSAL,
} from "../../migrations/AddBusinessPayments1798480000000";
import { AddBusinessPeople1799100000000 } from "../../migrations/AddBusinessPeople1799100000000";
import {
  BUSINESS_OWNER_REFUSAL,
  BusinessOwnsItsRecords1798670000000,
} from "../../migrations/BusinessOwnsItsRecords1798670000000";
import { InMemoryReceiptObjectStore, newReceiptKey } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { CountingReceiptCleanup, receiptStoreDeps } from "../../testing/receiptStoreDeps";
import { BusinessService } from "./business.service";

// The Business area against real Postgres. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vp test run src/modules/business
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = `sam_${randomUUID()}`;
const PRIYA = `priya_${randomUUID()}`;
const NO_BUSINESS = randomUUID();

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

const payment = (over: Partial<SaveBusinessPaymentRequest> = {}): SaveBusinessPaymentRequest => ({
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

const PDF = Buffer.from("%PDF-1.7\nreceipt body");
const upload = (body = PDF, expected?: Date, filenameHeader = "r%20(1).pdf") => ({
  body,
  contentType: "application/pdf",
  filenameHeader,
  expected,
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")("business (real Postgres)", () => {
  let ds: DataSource;
  let service: BusinessService;
  let store: InMemoryReceiptObjectStore;
  let cleanup: CountingReceiptCleanup;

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
    await ds.query(`DELETE FROM "user_profiles"`);
    await ds.query(`DELETE FROM "receipt_object_deletions"`);
    store = new InMemoryReceiptObjectStore();
    cleanup = new CountingReceiptCleanup();
    service = withPlan(allowAllPlanService());
  });

  afterAll(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  const withPlan = (plan: PlanService) =>
    new BusinessService(ds, ...receiptStoreDeps(store, cleanup, plan));

  const start = (userId = SAM) => service.save(userId, { name: "Acme Ltd" }, undefined);

  const add = async (over: Partial<SaveBusinessPaymentRequest> = {}, userId = SAM) =>
    (await service.addPayment(userId, payment(over))).payment;
  const payments = async (userId = SAM) => (await service.get(userId)).payments;
  const queued = async () =>
    (
      await ds.query<Array<{ object_key: string }>>(
        `SELECT "object_key" FROM "receipt_object_deletions"`,
      )
    ).map((r) => r.object_key);
  const keys = () => [...store.objects.keys()];

  const row = (over: Partial<BusinessCost>, businessId: string) =>
    ds.getRepository(BusinessCost).insert({
      businessId,
      name: "Cost",
      amount: 1,
      frequency: "monthly",
      status: "active",
      ...over,
    });

  /** Rows of a table whose user, once the column is back, is their business's owner. */
  const owners = (table: string) =>
    ds.query(
      `SELECT count(*)::int AS "n" FROM "${table}" JOIN "businesses" ON "businesses"."id" = "business_id"
       WHERE "${table}"."user_id" = "businesses"."user_id"`,
    );

  const migrate = (
    step: "up" | "down",
    migration: MigrationInterface = new AddBusinessCosts1798440000000(),
  ) => ds.transaction((em) => migration[step](must(em.queryRunner, "query runner")));

  describe("the business", () => {
    it("is nothing until it has a name, and then one that can be renamed", async () => {
      expect(await service.get(SAM)).toEqual({
        business: null,
        costs: [],
        payments: [],
        dates: [],
        moneyIn: [],
        people: [],
        access: null,
        currency: null,
      });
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
        `INSERT INTO "business_costs" ("business_id", "name", "amount", "frequency", "status")
         SELECT $1, 'Cost', 1, 'once', 'active' FROM generate_series(1, $2::int)`,
        [business.id, BUSINESS_COSTS_MAX - 1],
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

  describe("a payment", () => {
    it("needs a business first", async () => {
      await expect(service.addPayment(SAM, payment())).rejects.toMatchObject({ status: 404 });
    });

    it("reads back as it was typed, latest first", async () => {
      await start();
      const { id } = (await service.addCost(SAM, cost())).cost;
      const original = { amount: 99, currency: "USD", rate: 1.32 };
      const first = await add({ costId: id, notes: "Card" });
      const second = await add({ amount: 75, original, sharePercent: 60, paidOn: "2026-12-17" });
      const third = await add({ paidBy: "business", paidTo: null, paidOn: "2026-11-01" });
      expect(first).toMatchObject({ ...payment({ costId: id, notes: "Card" }) });
      expect(first).toMatchObject({ receiptFilename: null, receiptMimeType: null });
      expect(await payments()).toEqual([second, first, third]);
      expect(await payments(PRIYA)).toEqual([]);
      await expect(add({ amount: 75.01, original })).rejects.toMatchObject({ status: 400 });
    });

    it("is only ever for a cost of the person's own, and outlives it", async () => {
      await start();
      await start(PRIYA);
      const { id } = (await service.addCost(SAM, cost())).cost;
      await expect(add({ costId: id }, PRIYA)).rejects.toMatchObject({ status: 404 });
      const hers = await add({}, PRIYA);
      await expect(
        service.updatePayment(PRIYA, hers.id, payment({ costId: id }), undefined),
      ).rejects.toMatchObject({ status: 404 });
      const mine = await add({ costId: id });
      await service.deleteCost(SAM, id);
      expect(await payments()).toEqual([{ ...mine, costId: null }]);
    });

    it("changes whole, once for each version, and by nobody else", async () => {
      await start();
      await start(PRIYA);
      const first = await add({ notes: "Card" });
      const version = new Date(first.updatedAt);
      const next = payment({ amount: 5, repaidOn: "2026-12-22" });
      const { payment: second } = await service.updatePayment(SAM, first.id, next, version);
      expect(second).toMatchObject({ ...next, id: first.id, createdAt: first.createdAt });
      await expect(service.updatePayment(SAM, first.id, payment(), version)).rejects.toMatchObject({
        status: 412,
      });
      await expect(
        service.updatePayment(PRIYA, first.id, payment(), undefined),
      ).rejects.toMatchObject({ status: 404 });
      await expect(service.deletePayment(PRIYA, first.id)).rejects.toMatchObject({ status: 404 });
      expect(await payments()).toEqual([second]);
      expect(await service.deletePayment(SAM, first.id)).toEqual({ id: first.id });
      expect(await payments()).toEqual([]);
    });

    it("stops at the ceiling, even for two at once", async () => {
      const { business } = await start();
      await ds.query(
        `INSERT INTO "business_payments" ("business_id", "name", "amount", "paid_on", "paid_by")
         SELECT $1, 'Paid', 1, '2026-12-01', 'owner' FROM generate_series(1, $2::int)`,
        [business.id, BUSINESS_PAYMENTS_MAX - 1],
      );
      const results = await Promise.allSettled([add(), add()]);
      expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(results.find((r) => r.status === "rejected")).toMatchObject({
        reason: { status: 409 },
      });
    });

    describe("being repaid", () => {
      const repaidOn = "2026-12-22";

      it("marks each payment the owner made, to the total they were shown", async () => {
        await start();
        const a = await add({ amount: 180, sharePercent: 60 });
        const b = await add();
        const other = await add({ amount: 9 });
        // 60% of 180.00 = 108.00, + 4.60.
        const { payments: repaid } = await service.repayPayments(SAM, {
          paymentIds: [b.id, a.id],
          total: 112.6,
          repaidOn,
        });
        expect(repaid.map((p) => p.id).sort()).toEqual([a.id, b.id].sort());
        expect(repaid.map((p) => p.repaidOn)).toEqual([repaidOn, repaidOn]);
        expect(repaid.map((p) => p.updatedAt)).not.toContain(a.updatedAt);
        const after = await payments();
        expect(after).toHaveLength(3);
        expect(after).toEqual(expect.arrayContaining([...repaid, other]));
      });

      it("changes nothing when any of it is no longer so", async () => {
        await start();
        await start(PRIYA);
        const mine = await add();
        const byBusiness = await add({ paidBy: "business" });
        const done = await add({ repaidOn });
        const hers = await add({}, PRIYA);
        const before = await payments();
        for (const [paymentIds, total] of [
          [[mine.id], 4.61],
          [[mine.id, byBusiness.id], 4.6],
          [[mine.id, done.id], 4.6],
          [[mine.id, hers.id], 9.2],
          [[mine.id, randomUUID()], 4.6],
        ] satisfies Array<[Array<string>, number]>) {
          await expect(
            service.repayPayments(SAM, { paymentIds, total, repaidOn }),
          ).rejects.toMatchObject({ status: 409 });
        }
        expect(await payments()).toEqual(before);
        expect(await payments(PRIYA)).toEqual([hers]);
      });

      it("and deleting their cost at once both finish", async () => {
        await start();
        const { id: costId } = (await service.addCost(SAM, cost())).cost;
        const paid = await Promise.all([1, 2, 3, 4].map(() => add({ costId, amount: 1 })));
        // Rewritten in reverse, so the table's own order is not the order of the ids.
        for (const p of paid.sort((x, y) => (x.id < y.id ? 1 : -1))) {
          await service.updatePayment(SAM, p.id, payment({ costId, amount: 2 }), undefined);
        }
        await Promise.all([
          service.repayPayments(SAM, { paymentIds: paid.map((p) => p.id), total: 8, repaidOn }),
          service.deleteCost(SAM, costId),
        ]);
        expect((await payments()).map((p) => [p.costId, p.repaidOn])).toEqual(
          paid.map(() => [null, repaidOn]),
        );
      });

      it("happens once when it is asked for twice at once", async () => {
        await start();
        const { id } = await add();
        const repay = () => service.repayPayments(SAM, { paymentIds: [id], total: 4.6, repaidOn });
        const results = await Promise.allSettled([repay(), repay()]);
        expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
      });
    });

    describe("its receipt", () => {
      it("is stored sealed, reads back the same, and moves the version on", async () => {
        await start();
        const added = await add();
        await expect(service.readReceipt(SAM, added.id)).rejects.toMatchObject({ status: 404 });
        const version = new Date(added.updatedAt);
        const { payment: saved } = await service.uploadReceipt(SAM, added.id, upload(PDF, version));
        expect(saved).toEqual({
          ...added,
          receiptFilename: "r (1).pdf",
          receiptMimeType: "application/pdf",
          updatedAt: saved.updatedAt,
        });
        expect(await payments()).toEqual([saved]);
        const [sealed] = [...store.objects.values()];
        expect(Buffer.from(must(sealed, "object")).includes(PDF)).toBe(false);
        expect(await service.readReceipt(SAM, added.id)).toEqual({
          bytes: PDF,
          type: "application/pdf",
          filename: "r (1).pdf",
        });
        expect(await queued()).toEqual([]);
        // The version it was added at is now an old one, and nothing of that upload is kept.
        await expect(
          service.uploadReceipt(SAM, added.id, upload(PDF, version)),
        ).rejects.toMatchObject({ status: 412 });
        expect(await queued()).toHaveLength(1);
        expect(await payments()).toEqual([saved]);
      });

      it("is nobody else's to read, replace or remove", async () => {
        await start();
        await start(PRIYA);
        const { id } = await add();
        await service.uploadReceipt(SAM, id, upload());
        const before = keys();
        await expect(service.readReceipt(PRIYA, id)).rejects.toMatchObject({ status: 404 });
        await expect(service.uploadReceipt(PRIYA, id, upload())).rejects.toMatchObject({
          status: 404,
        });
        await expect(service.deleteReceipt(PRIYA, id)).rejects.toMatchObject({ status: 404 });
        expect(keys()).toEqual(before);
        expect(await queued()).toEqual([]);
      });

      it("queues its file for deletion when replaced, removed, or gone with its payment", async () => {
        await start();
        const { id } = await add();
        await service.uploadReceipt(SAM, id, upload());
        const [first] = keys();
        await service.uploadReceipt(SAM, id, upload(Buffer.from("%PDF-1.7\nanother")));
        expect(await queued()).toEqual([first]);
        const { payment: cleared } = await service.deleteReceipt(SAM, id);
        expect(cleared).toMatchObject({ receiptFilename: null, receiptMimeType: null });
        expect((await queued()).sort()).toEqual(keys().sort());
        await expect(service.deleteReceipt(SAM, id)).rejects.toMatchObject({ status: 404 });
        await service.uploadReceipt(SAM, id, upload());
        await service.deletePayment(SAM, id);
        expect((await queued()).sort()).toEqual(keys().sort());
        expect(keys()).toHaveLength(3);
        expect(cleanup.kicks).toBe(3);
      });

      it("shares one allowance and one yearly limit with Self Assessment receipts", async () => {
        await start();
        const { id } = await add();
        await ds.query(
          `INSERT INTO "tax_records" ("user_id", "type", "source", "category", "name", "amount", "date",
             "receipt_key", "receipt_size", "receipt_filename", "receipt_mime_type")
           VALUES ($1, 'expense', 'self-employed', 'office_costs', 'Tools', 10, '2026-05-01', $2, $3, 'r.pdf', 'application/pdf')`,
          [SAM, newReceiptKey(), RECEIPT_ALLOWANCE_BYTES - PDF.length],
        );
        await service.uploadReceipt(SAM, id, upload());
        // A replacement of the same size still fits; one byte more, or another payment's, does not.
        await service.uploadReceipt(SAM, id, upload());
        const more = Buffer.concat([PDF, Buffer.from("!")]);
        const full = { response: { code: "receipt_allowance_full" } };
        await expect(service.uploadReceipt(SAM, id, upload(more))).rejects.toMatchObject(full);
        const other = await add();
        await expect(service.uploadReceipt(SAM, other.id, upload())).rejects.toMatchObject(full);
        await ds.query(`DELETE FROM "tax_records" WHERE "user_id" = $1`, [SAM]);

        const stored = keys().length;
        const limited = withPlan(
          allowAllPlanService({ assertWithinLimit: () => Promise.reject(new Error("plan limit")) }),
        );
        await expect(limited.uploadReceipt(SAM, other.id, upload())).rejects.toThrow("plan limit");
        expect(keys()).toHaveLength(stored);
      });
    });
  });

  describe("the tables", () => {
    it("refuse what the API would never send", async () => {
      const { id } = (await start()).business;
      const refused: Array<[string, Partial<BusinessCost>]> = [
        ["FK_business_costs_business", { businessId: NO_BUSINESS }],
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

    it("refuse a payment the API would never send", async () => {
      const { id: businessId } = (await start()).business;
      await start(PRIYA);
      const hers = (await service.addCost(PRIYA, cost())).cost.id;
      const receipt = {
        receiptKey: newReceiptKey(),
        receiptSize: 1,
        receiptFilename: "r.pdf",
        receiptMimeType: "application/pdf",
        receiptAttachedAt: new Date(),
      };
      const insert = (over: Partial<BusinessPayment>) =>
        ds.getRepository(BusinessPayment).insert({
          businessId,
          name: "Paid",
          amount: 1,
          paidOn: "2026-12-01",
          paidBy: "owner",
          ...over,
        });
      const refused: Array<[string, Partial<BusinessPayment>]> = [
        ["FK_business_payments_business", { businessId: NO_BUSINESS }],
        ["FK_business_payments_cost", { costId: hers }],
        ["CHK_business_payments_amount", { amount: 0 }],
        ["CHK_business_payments_original", { originalAmount: 1 }],
        ["CHK_business_payments_share", { sharePercent: 100 }],
        ["CHK_business_payments_repaid", { paidBy: "business", repaidOn: "2026-12-01" }],
        ["CHK_business_payments_receipt_key", { ...receipt, receiptKey: "receipts/other" }],
        ["CHK_business_payments_receipt", { ...receipt, receiptSize: null }],
        ["CHK_business_payments_receipt", { receiptFilename: "r.pdf" }],
      ];
      for (const [name, over] of refused) {
        await expect(insert(over), name).rejects.toThrow(name);
      }
      await insert(receipt);
    });

    it("keep every row when the owner's column comes back and goes again", async () => {
      const owned = new BusinessOwnsItsRecords1798670000000();
      for (const person of [SAM, PRIYA]) {
        await start(person);
        const { id: costId } = (await service.addCost(person, cost())).cost;
        await add({ costId }, person);
      }
      const before = [await service.get(SAM), await service.get(PRIYA)];
      await migrate("down", owned);
      expect(await owners("business_costs")).toEqual([{ n: 2 }]);
      expect(await owners("business_payments")).toEqual([{ n: 2 }]);
      await migrate("up", owned);
      expect([await service.get(SAM), await service.get(PRIYA)]).toEqual(before);
    });

    it.each(["business_costs", "business_payments"])(
      "keep the owner's column while a row in %s names somebody else",
      async (table) => {
        const owned = new BusinessOwnsItsRecords1798670000000();
        await start();
        await service.addCost(SAM, cost());
        await add();
        await migrate("down", owned);
        const change = (user: string) =>
          ds.transaction(async (em) => {
            // The foreign keys refuse such a row, so they are off while it is made.
            await em.query("SET LOCAL session_replication_role = replica");
            await em.query(`UPDATE "${table}" SET "user_id" = $1`, [user]);
          });
        await change(PRIYA);
        await expect(migrate("up", owned)).rejects.toThrow(`${table} ${BUSINESS_OWNER_REFUSAL}`);
        expect(await ds.query(`SELECT "user_id" FROM "${table}"`)).toEqual([{ user_id: PRIYA }]);
        await change(SAM);
        await migrate("up", owned);
        expect((await service.get(SAM)).costs).toHaveLength(1);
      },
    );

    it("go back only while they are empty, and can be made again", async () => {
      const payments = new AddBusinessPayments1798480000000();
      const owned = new BusinessOwnsItsRecords1798670000000();
      const later = new AddBusinessDatesAndMoney1799000000000();
      const people = new AddBusinessPeople1799100000000();
      await start();
      await service.addPayment(SAM, payment());
      await migrate("down", people);
      await migrate("down", later);
      await migrate("down", owned);
      await expect(migrate("down", payments)).rejects.toThrow(BUSINESS_PAYMENTS_DOWN_REFUSAL);
      await ds.query(`DELETE FROM "business_payments"`);
      await migrate("down", payments);
      await migrate("down", payments);
      await expect(migrate("down")).rejects.toThrow(BUSINESS_COSTS_DOWN_REFUSAL);
      await ds.query(`DELETE FROM "businesses"`);
      await migrate("down");
      await migrate("down");
      await migrate("up");
      await migrate("up");
      await migrate("up", payments);
      await migrate("up", payments);
      await migrate("up", owned);
      await migrate("up", later);
      await migrate("up", people);
      expect((await start()).business.name).toBe("Acme Ltd");
    });
  });
});
