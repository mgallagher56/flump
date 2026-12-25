import "reflect-metadata";
import {
  BUSINESS_COSTS_MAX,
  BUSINESS_PAYMENTS_MAX,
  CreateBusinessCostChangeRequest,
  CreateBusinessPaymentChangeRequest,
  etagFor,
  SaveBusinessCostRequest,
} from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { STAGED_REF_PREFIX } from "../../changes/change-handler";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { businessForAgent } from "../agent/business-for-agent";
import { lockOwnBusiness } from "../business/business-access";
import { createPaymentIn, updateCostIn } from "../business/business-writes";
import { ImportsService } from "./imports.service";
import type { StageChangesInput } from "./imports.types";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = "sam-business-changes";
const PRIYA = "priya-business-changes";
const NOBODY = "nobody-business-changes";
const SAMS = "00000000-0000-4000-8000-000000000901";
const PRIYAS = "00000000-0000-4000-8000-000000000902";
const JO = "jo-business-changes";
const JOS_PLACE = "00000000-0000-4000-8000-000000000903";
const OLD = new Date("2026-12-01T09:00:00.000Z");
const V = etagFor(OLD);

type Change = StageChangesInput["changes"][number];
type Kind = "business_cost" | "business_payment";

const add = (ref: string, kind: Kind, fields: object): Change => ({
  ref,
  kind,
  action: "add",
  fields: { ...fields },
});
const edit = (ref: string, kind: Kind, targetId: string, fields: object): Change => ({
  ref,
  kind,
  action: "edit",
  targetId,
  version: V,
  fields: { ...fields },
});
const remove = (ref: string, kind: Kind, targetId: string): Change => ({
  ref,
  kind,
  action: "delete",
  targetId,
  version: V,
});

const HOSTING = { name: "Hosting", amount: 12, frequency: "monthly" };
const PAID = { name: "Hosting", amount: 12, paidOn: "2026-12-03", paidBy: "business" };

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over a business's costs and payments (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;
    let sets = 0;

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "businesses"`);
      await ds.query(`DELETE FROM "import_batches"`);
      await ds.getRepository(Business).insert([
        { id: SAMS, userId: SAM, name: "Acme Ltd" },
        { id: PRIYAS, userId: PRIYA, name: "Priya Ltd" },
      ]);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const saveCost = async (over: Partial<BusinessCost> = {}) => {
      const { identifiers } = await ds.getRepository(BusinessCost).insert({
        businessId: SAMS,
        name: "Domain",
        amount: 60,
        frequency: "yearly",
        status: "active",
        updatedAt: OLD,
        ...over,
      });
      return String(must(identifiers[0], "cost").id);
    };
    const savePayment = async (over: Partial<BusinessPayment> = {}) => {
      const { identifiers } = await ds.getRepository(BusinessPayment).insert({
        businessId: SAMS,
        name: "Domain",
        amount: 60,
        paidOn: "2026-12-07",
        paidBy: "owner",
        updatedAt: OLD,
        ...over,
      });
      return String(must(identifiers[0], "payment").id);
    };
    const joJoins = (over: Partial<BusinessMember> = {}) =>
      ds.getRepository(BusinessMember).insert({
        id: JOS_PLACE,
        businessId: SAMS,
        memberUserId: JO,
        name: "Jo Smith",
        role: "director",
        joinedAt: OLD,
        ...over,
      });
    const costs = () => ds.getRepository(BusinessCost).find({ order: { name: "ASC" } });
    const payments = () => ds.getRepository(BusinessPayment).find({ order: { name: "ASC" } });

    const stage = (changes: Array<Change>, userId = SAM) => {
      sets += 1;
      return svc.stageChanges(
        userId,
        { idempotencyKey: `business-set-${sets}`, changes },
        new Date(),
      );
    };
    const review = (batchId: string) => svc.preview(SAM, batchId, {}, new Date());
    const save = (batchId: string, rows: Array<string>) =>
      svc.commit(SAM, batchId, { version: 1, rows, confirmDeletes: true }, new Date());
    const undo = async (batchId: string) => (await svc.revert(SAM, batchId, new Date())).revert;
    const read = (userId: string, options: { fromDate?: string; toDate?: string } = {}) =>
      businessForAgent(ds.manager, userId, { limit: 500, ...options });

    it("saves a cost with a payment for it, both added in one set, and undoes both", async () => {
      const staged = await stage([
        add("p", "business_payment", { ...PAID, costId: `${STAGED_REF_PREFIX}c`, paidBy: "owner" }),
        add("c", "business_cost", { ...HOSTING, notes: "Web app" }),
      ]);
      expect(staged.changeErrors).toEqual([]);
      expect([await costs(), await payments()]).toEqual([[], []]);

      const { changes } = await review(staged.batchId);
      expect(changes.find((c) => c.ref === "p")).toMatchObject({
        status: "ready",
        title: "Hosting",
        requires: ["c"],
        fields: [
          { name: "name", before: null, after: "Hosting", format: "text" },
          { name: "cost", before: null, after: "Hosting", format: "text" },
          { name: "amount", before: null, after: 12, format: "money" },
          { name: "paidOn", before: null, after: "2026-12-03", format: "date" },
          { name: "paidBy", before: null, after: "owner", format: "text" },
        ],
      });

      await save(staged.batchId, ["p", "c"]);
      const [cost] = await costs();
      expect(cost).toMatchObject({ businessId: SAMS, ...HOSTING, status: "active" });
      expect(await payments()).toMatchObject([
        { businessId: SAMS, costId: cost?.id, amount: 12, paidBy: "owner", repaidOn: null },
      ]);

      expect(await undo(staged.batchId)).toEqual({ restored: 0, removed: 2, kept: 0 });
      expect([await costs(), await payments()]).toEqual([[], []]);
    });

    it("does not save the payment without the cost it names", async () => {
      const staged = await stage([
        add("c", "business_cost", HOSTING),
        add("p", "business_payment", { ...PAID, costId: `${STAGED_REF_PREFIX}c` }),
      ]);
      await expect(save(staged.batchId, ["p"])).rejects.toMatchObject({ status: 409 });
      expect(await payments()).toEqual([]);
    });

    it("shows a price in another currency, and undoes an edit field by field", async () => {
      const id = await saveCost({
        amount: 75,
        originalAmount: 99,
        originalCurrency: "USD",
        rate: 1.32,
      });
      // $110 at $1.25 to the pound is £88.
      const staged = await stage([
        edit("e", "business_cost", id, {
          amount: 88,
          original: { amount: 110, currency: "USD", rate: 1.25 },
        }),
      ]);
      expect(staged.changeErrors).toEqual([]);
      expect((await review(staged.batchId)).changes[0]?.fields).toEqual([
        { name: "amount", before: 75, after: 88, format: "money" },
        { name: "originalPrice", before: "US$99.00", after: "US$110.00", format: "text" },
        { name: "rate", before: 1.32, after: 1.25, format: "number" },
      ]);
      await save(staged.batchId, ["e"]);
      expect(await costs()).toMatchObject([
        { id, name: "Domain", amount: 88, originalAmount: 110, rate: 1.25 },
      ]);
      expect(await undo(staged.batchId)).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(await costs()).toMatchObject([{ amount: 75, originalAmount: 99, rate: 1.32 }]);
    });

    it("refuses an edit or an add that would leave a record the page could not hold", async () => {
      const cost = await saveCost({
        amount: 75,
        originalAmount: 99,
        originalCurrency: "USD",
        rate: 1.32,
      });
      const payment = await savePayment({ paidBy: "business" });
      const staged = await stage([
        // The typed rate no longer gives the new amount.
        edit("rate", "business_cost", cost, { amount: 80 }),
        edit("empty", "business_cost", cost, { amount: null }),
        edit("repaid", "business_payment", payment, { repaidOn: "2026-12-20" }),
        add("own", "business_cost", {
          ...HOSTING,
          original: { amount: 12, currency: "GBP", rate: null },
        }),
        add("who", "business_payment", { name: "Hosting", amount: 12, paidOn: "2026-12-03" }),
      ]);
      expect(staged.changeErrors.map(({ ref, code }) => [ref, code])).toEqual([
        ["rate", "invalid_fields"],
        ["empty", "invalid_fields"],
        ["repaid", "invalid_fields"],
        ["own", "invalid_fields"],
        ["who", "invalid_fields"],
      ]);
      expect(staged.changeErrors.at(-1)).toMatchObject({ field: "paidBy" });
    });

    it("deletes a cost, keeps its payments, and puts it back on them", async () => {
      const cost = await saveCost();
      const mine = await savePayment({ costId: cost });
      const staged = await stage([remove("d", "business_cost", cost)]);
      await save(staged.batchId, ["d"]);
      expect(await costs()).toEqual([]);
      expect(await payments()).toMatchObject([{ id: mine, costId: null }]);
      expect(await undo(staged.batchId)).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(await costs()).toMatchObject([{ id: cost, name: "Domain", amount: 60 }]);
      expect(await payments()).toMatchObject([{ id: mine, costId: cost }]);
    });

    it("deletes a payment and puts it back, but never one with a receipt", async () => {
      const cost = await saveCost();
      const plain = await savePayment({ costId: cost, repaidOn: "2026-12-20", notes: "Card" });
      const kept = await savePayment({
        name: "With receipt",
        receiptFilename: "a.pdf",
        receiptMimeType: "application/pdf",
        receiptKey: `receipts/${"a".repeat(32)}`,
        receiptSize: 10,
        receiptAttachedAt: OLD,
      });
      const staged = await stage([
        remove("plain", "business_payment", plain),
        remove("kept", "business_payment", kept),
      ]);
      const { changes } = await review(staged.batchId);
      expect(staged.changeErrors).toEqual([{ ref: "kept", code: "has_receipt" }]);
      expect(changes.map(({ ref, status }) => [ref, status])).toEqual([["plain", "ready"]]);
      await save(staged.batchId, ["plain"]);
      expect((await payments()).map((p) => p.id)).toEqual([kept]);
      expect(await undo(staged.batchId)).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(await payments()).toMatchObject([
        { id: plain, costId: cost, repaidOn: "2026-12-20", notes: "Card" },
        { id: kept },
      ]);
    });

    it("does not delete a payment that got a receipt after the review was prepared", async () => {
      const id = await savePayment();
      const staged = await stage([remove("d", "business_payment", id)]);
      await ds.query(
        `UPDATE "business_payments" SET "receipt_filename" = 'a.pdf', "receipt_size" = 10,
           "receipt_mime_type" = 'application/pdf', "receipt_attached_at" = now(),
           "receipt_key" = $2 WHERE "id" = $1`,
        [id, `receipts/${"b".repeat(32)}`],
      );
      await expect(save(staged.batchId, ["d"])).rejects.toMatchObject({ status: 409 });
      expect(await payments()).toHaveLength(1);
    });

    it("keeps to the person's own business, and needs one", async () => {
      const theirCost = await saveCost({ businessId: PRIYAS });
      const theirPayment = await savePayment({ businessId: PRIYAS });
      const staged = await stage([
        edit("c", "business_cost", theirCost, { name: "Mine now" }),
        remove("p", "business_payment", theirPayment),
        add("n", "business_payment", { ...PAID, costId: theirCost }),
      ]);
      expect(staged.changeErrors.map(({ ref, code }) => [ref, code])).toEqual([
        ["c", "target_not_found"],
        ["p", "target_not_found"],
        ["n", "invalid_fields"],
      ]);
      const none = await stage([add("a", "business_cost", HOSTING)], NOBODY);
      expect(none.changeErrors).toEqual([{ ref: "a", code: "kind_not_available" }]);
      expect(await costs()).toMatchObject([{ name: "Domain", businessId: PRIYAS }]);
    });

    describe("with other people in the business", () => {
      it("gives nothing of it to the AI app of somebody who joined, and takes no change", async () => {
        await joJoins();
        const cost = await saveCost();
        expect(await read(JO)).toBeNull();
        const staged = await stage(
          [add("a", "business_cost", HOSTING), edit("e", "business_cost", cost, { amount: 1 })],
          JO,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "a", code: "kind_not_available" },
          { ref: "e", code: "target_not_found" },
        ]);
      });

      it("saves nothing once the business has been handed over", async () => {
        const staged = await stage([add("a", "business_cost", HOSTING)]);
        await joJoins({ memberUserId: SAM });
        await ds.getRepository(Business).update({ id: SAMS }, { userId: JO });
        await expect(save(staged.batchId, ["a"])).rejects.toMatchObject({ status: 409 });
        expect(await costs()).toEqual([]);
      });

      it("says a payment is owed to somebody else, never who, and does not change whom", async () => {
        await joJoins();
        const id = await savePayment({ paidByMemberId: JOS_PLACE });
        const shared = await read(SAM);
        expect(shared?.payments).toMatchObject([{ id, paidBy: "other_person" }]);
        expect(JSON.stringify(shared)).not.toMatch(/Jo Smith|000000000903/);

        const payer = await stage([edit("e", "business_payment", id, { paidBy: "business" })]);
        expect(payer.changeErrors).toEqual([{ ref: "e", code: "locked" }]);

        const staged = await stage([edit("e", "business_payment", id, { amount: 61 })]);
        await save(staged.batchId, ["e"]);
        expect(await payments()).toMatchObject([{ amount: 61, paidByMemberId: JOS_PLACE }]);
      });

      it("puts a deleted payment back as owed to the person who made it", async () => {
        await joJoins();
        const id = await savePayment({ paidByMemberId: JOS_PLACE });
        const staged = await stage([remove("d", "business_payment", id)]);
        expect((await review(staged.batchId)).changes[0]?.fields).toContainEqual({
          name: "paidBy",
          before: "other_person",
          after: null,
          format: "text",
        });
        await save(staged.batchId, ["d"]);
        expect(await undo(staged.batchId)).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await payments()).toMatchObject([{ id, paidByMemberId: JOS_PLACE }]);
      });

      it("puts nothing back into another business the person has named since", async () => {
        const cost = await saveCost();
        const payment = await savePayment();
        const staged = await stage([
          remove("c", "business_cost", cost),
          remove("p", "business_payment", payment),
        ]);
        await save(staged.batchId, ["c", "p"]);
        await ds.getRepository(Business).delete({ id: SAMS });
        await ds.getRepository(Business).insert({ userId: SAM, name: "Second Ltd" });
        expect(await undo(staged.batchId)).toEqual({ restored: 0, removed: 0, kept: 2 });
        expect([await costs(), await payments()]).toEqual([[], []]);
      });

      it("does not put it back as owed to the owner when that person is gone", async () => {
        await joJoins({ memberUserId: null, joinedAt: null, leftAt: OLD });
        const id = await savePayment({ paidByMemberId: JOS_PLACE });
        const staged = await stage([remove("d", "business_payment", id)]);
        await save(staged.batchId, ["d"]);
        expect(await ds.getRepository(BusinessMember).count()).toBe(0);
        expect(await undo(staged.batchId)).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(await payments()).toEqual([]);
      });
    });

    it("never says that a guessed name or payee is the saved one", async () => {
      const cost = await saveCost({ paidTo: "Jo Smith" });
      const payment = await savePayment({ costId: cost, paidTo: "Jo Smith" });
      const guesses = async (paidTo: string) => {
        const { changeErrors } = await stage([
          remove("gone", "business_cost", cost),
          edit("guess", "business_payment", payment, { paidTo, costId: cost }),
          edit("name", "business_cost", cost, { name: "Domain" }),
        ]);
        return changeErrors;
      };
      expect(await guesses("Jo Smith")).toEqual(await guesses("Someone else"));
      const alone = await stage([edit("e", "business_cost", cost, { paidTo: "Jo Smith" })]);
      expect(alone.changeErrors).toEqual([]);
    });

    it("refuses an edit that changes nothing an AI app can read", async () => {
      const original = { originalAmount: 99, originalCurrency: "USD", rate: 1.65 };
      const cost = await saveCost(original);
      const staged = await stage([
        edit("same", "business_cost", cost, {
          amount: 60,
          original: { rate: 1.65, currency: "USD", amount: 99 },
        }),
      ]);
      expect(staged.changeErrors).toEqual([{ ref: "same", code: "no_change" }]);
    });

    it.each([
      ["moves it to another cost", true],
      ["takes it off its cost", false],
    ])("undoes an edit that %s which the same set deletes", async (_, toAnother) => {
      const old = await saveCost({ name: "Old" });
      const kept = await saveCost({ name: "Kept" });
      const payment = await savePayment({ costId: old });
      const staged = await stage([
        edit("e", "business_payment", payment, { costId: toAnother ? kept : null, amount: 61 }),
        remove("d", "business_cost", old),
      ]);
      await save(staged.batchId, ["e", "d"]);
      expect(await payments()).toMatchObject([{ costId: toAnother ? kept : null, amount: 61 }]);
      expect(await undo(staged.batchId)).toEqual({ restored: 2, removed: 0, kept: 0 });
      expect(await payments()).toMatchObject([{ costId: old, amount: 60 }]);
    });

    it("waits for a payment added on the page at the same moment, and both are saved", async () => {
      const cost = await saveCost();
      const paid = { ...PAID, costId: cost };
      const payment = CreateBusinessPaymentChangeRequest.parse(paid);
      const body = SaveBusinessCostRequest.parse({
        ...CreateBusinessCostChangeRequest.parse(HOSTING),
      });
      let onPage: Promise<unknown> = Promise.resolve();
      await ds.transaction(async (em) => {
        await updateCostIn(em, await lockOwnBusiness(em, SAM, "Cost"), cost, body, undefined);
        onPage = ds.transaction(async (page) =>
          createPaymentIn(page, await lockOwnBusiness(page, SAM, "Business"), payment),
        );
        await vi.waitFor(async () => {
          const [{ waiting }] = await ds.query(
            `SELECT count(*)::int AS waiting FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          expect(waiting).toBe(1);
        });
        await createPaymentIn(em, await lockOwnBusiness(em, SAM, "Business"), payment);
      });
      await onPage;
      expect(await payments()).toHaveLength(2);
    });

    it("says when a record is already there", async () => {
      await saveCost({ name: "Hosting" });
      await savePayment({ name: "Hosting", amount: 12, paidOn: "2026-12-03" });
      const staged = await stage([
        add("c", "business_cost", { ...HOSTING, name: " hosting " }),
        add("p", "business_payment", PAID),
        add("other", "business_payment", { ...PAID, paidOn: "2026-12-04" }),
      ]);
      const { changes } = await review(staged.batchId);
      expect(changes.map((c) => [c.ref, c.possibleDuplicate])).toEqual([
        ["c", true],
        ["p", true],
        ["other", false],
      ]);
    });

    it.each([
      ["business_cost", BUSINESS_COSTS_MAX, HOSTING],
      ["business_payment", BUSINESS_PAYMENTS_MAX, PAID],
    ] as const)(
      "refuses a %s past the ceiling of %i, counting the set's own",
      async (kind, max, fields) => {
        await (kind === "business_cost"
          ? ds.query(
              `INSERT INTO "business_costs" ("business_id", "name", "amount", "frequency", "status")
             SELECT $1, 'Cost ' || n, 1, 'monthly', 'active' FROM generate_series(1, $2::int) n`,
              [SAMS, max - 1],
            )
          : ds.query(
              `INSERT INTO "business_payments" ("business_id", "name", "amount", "paid_on", "paid_by")
             SELECT $1, 'Paid ' || n, 1, '2026-01-01', 'business' FROM generate_series(1, $2::int) n`,
              [SAMS, max - 1],
            ));
        const staged = await stage([
          add("last", kind, { ...fields, name: "Last" }),
          add("over", kind, { ...fields, name: "Over" }),
        ]);
        const { changes } = await review(staged.batchId);
        expect([
          ...staged.changeErrors.map(({ ref, code }) => [ref, code]),
          ...changes.map(({ ref, code }) => [ref, code ?? null]),
        ]).toEqual(
          expect.arrayContaining([
            ["last", null],
            ["over", "locked"],
          ]),
        );
      },
    );

    describe("what an AI app reads", () => {
      it("gives the person's own business, never a note or anything of a receipt but that it is there", async () => {
        const cost = await saveCost({ paidTo: "Host Ltd", notes: "SECRET" });
        const paid = await savePayment({
          costId: cost,
          notes: "SECRET",
          receiptFilename: "SECRET.pdf",
          receiptMimeType: "application/pdf",
          receiptKey: `receipts/${"c".repeat(32)}`,
          receiptSize: 10,
          receiptAttachedAt: OLD,
        });
        await saveCost({ businessId: PRIYAS, name: "Theirs" });
        const shared = { original: null, sharePercent: null, updatedAt: OLD.toISOString() };
        const business = await read(SAM);
        expect(business).toEqual({
          name: "Acme Ltd",
          costs: [
            {
              id: cost,
              name: "Domain",
              paidTo: "Host Ltd",
              amount: 60,
              frequency: "yearly",
              status: "active",
              dueDate: null,
              ...shared,
            },
          ],
          payments: [
            {
              id: paid,
              costId: cost,
              name: "Domain",
              paidTo: null,
              amount: 60,
              paidOn: "2026-12-07",
              paidBy: "owner",
              repaidOn: null,
              hasReceipt: true,
              ...shared,
            },
          ],
          paymentTotal: 1,
        });
        expect(JSON.stringify(business)).not.toMatch(/SECRET|receipts\//);
        expect(await read(NOBODY)).toBeNull();
      });

      it("narrows the payments by day, both ends included, and counts them all", async () => {
        for (const paidOn of ["2026-10-31", "2026-11-01", "2026-11-30", "2026-12-01"]) {
          await savePayment({ paidOn });
        }
        const november = await read(SAM, { fromDate: "2026-11-01", toDate: "2026-11-30" });
        expect(november?.payments.map((p) => p.paidOn)).toEqual(["2026-11-30", "2026-11-01"]);
        expect(november?.paymentTotal).toBe(2);
        const one = await businessForAgent(ds.manager, SAM, { limit: 1 });
        expect([one?.payments.length, one?.paymentTotal]).toEqual([1, 4]);
      });
    });
  },
);
