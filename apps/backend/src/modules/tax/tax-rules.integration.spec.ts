import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { Account } from "../../entities/account.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { CountingReceiptCleanup } from "../../testing/receiptStoreDeps";
import { TaxService, toTaxRecordResponse } from "./tax.service";
import type { BulkTaxRecordsBody } from "./tax.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "tax", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const MADE = new Date("2026-05-01T09:00:00.000Z");
const LATER = new Date("2026-05-02T09:00:00.000Z");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MISSING = uuid(999);
const PDF = Buffer.from("%PDF-1.4\n");
const PDF_URL = `data:application/pdf;base64,${PDF.toString("base64")}`;

const badRequest = (message: string) => ({
  status: 400,
  response: { statusCode: 400, message, error: "Bad Request" },
});
const notFound = (message: string) => ({
  status: 404,
  response: { statusCode: 404, message, error: "Not Found" },
});

const bonus = (n: number): Partial<TaxRecord> => ({
  type: "income",
  source: "paye",
  category: "paye_bonus",
  name: `Bonus ${n}`,
  amount: 100 + n,
  frequency: "one-off",
  date: "2026-05-01",
});

const saved = {
  ...bonus(1),
  id: uuid(1),
  userId: PERSON,
  createdAt: MADE,
  updatedAt: LATER,
};
const row = (fields: Partial<TaxRecord>) => Object.assign(new TaxRecord(), saved, fields);

const cap = (n: number) => ({ id: uuid(n), endDate: "2026-04-05" });
const many = (length: number) => Array.from({ length }, (_, i) => i + 1);
const uploadOf = (body: Buffer) => ({
  body,
  contentType: "application/pdf",
  filenameHeader: "a.pdf",
  expected: undefined,
});

describe("toTaxRecordResponse", () => {
  it.each<[string, Partial<TaxRecord>, boolean]>([
    ["legacy bytes", { receiptData: "bytes" }, true],
    ["an object key", { receiptKey: "key" }, true],
    ["a name and a type", { receiptFilename: "a.pdf", receiptMimeType: "application/pdf" }, true],
    ["a name alone", { receiptFilename: "a.pdf" }, false],
    ["a type alone", { receiptMimeType: "application/pdf" }, false],
    ["nothing loaded", {}, false],
    ["cleared columns", { receiptData: null, receiptKey: null }, false],
  ])("says whether there is a receipt from %s", (_, fields, expected) => {
    expect(toTaxRecordResponse(row(fields)).hasReceipt).toBe(expected);
  });

  it("keeps what is set, makes what is not null, and drops the storage columns", () => {
    expect(toTaxRecordResponse(row({ receiptSize: 9, receiptAttachedAt: MADE }))).toStrictEqual({
      ...saved,
      endDate: null,
      notes: null,
      receiptFilename: null,
      receiptMimeType: null,
      receiptDriveFileId: null,
      accountId: null,
      hasReceipt: false,
    });
    const set = {
      endDate: "2026-06-01",
      notes: "Paid late",
      receiptFilename: "a.pdf",
      receiptMimeType: "application/pdf",
      receiptDriveFileId: "drive-file-1",
      accountId: uuid(7),
    };
    expect(toTaxRecordResponse(row(set))).toStrictEqual({ ...saved, ...set, hasReceipt: true });
  });
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "tax record lists, refusals and receipts (real Postgres)",
  () => {
    let ds: DataSource;
    let service: TaxService;
    let cleanup: CountingReceiptCleanup;

    const records = () => ds.getRepository(TaxRecord);

    const add = async (n: number, fields: Partial<TaxRecord> = {}) => {
      await records().insert({
        id: uuid(n),
        userId: PERSON,
        ...bonus(n),
        updatedAt: MADE,
        ...fields,
      });
      return uuid(n);
    };

    const names = async () =>
      (await records().find({ order: { name: "ASC" } })).map((record) => record.name);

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
      await ds.query(`DELETE FROM "tax_records"`);
      cleanup = new CountingReceiptCleanup();
      service = new TaxService(
        records(),
        ds.getRepository(Account),
        new InMemoryReceiptObjectStore(),
        cleanup,
        allowAllPlanService(),
      );
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    it("pages a person's records newest date first, the higher id first on a shared date", async () => {
      await add(2, { date: "2026-03-10" });
      await add(5, { date: "2026-01-20" });
      await add(1, { date: "2026-03-10" });
      await add(4, { date: "2026-06-30" });
      await add(3, { date: "2026-03-10" });
      await add(6, { date: "2026-07-01", userId: OTHER });

      const pages: Array<Array<string>> = [];
      let cursor: string | null | undefined;
      while (cursor !== null) {
        const page = await service.listRecords(PERSON, { limit: 2, ...(cursor && { cursor }) });
        pages.push(page.items.map((record) => record.id));
        cursor = page.nextCursor;
      }
      expect(pages).toEqual([[uuid(4), uuid(3)], [uuid(2), uuid(1)], [uuid(5)]]);
    });

    describe("a bulk create", () => {
      it("takes 500 records and 500 caps, and refuses 501 of either, saving nothing", async () => {
        await expect(
          service.createBulk(PERSON, { records: many(501).map(bonus) }),
        ).rejects.toMatchObject(badRequest("A bulk request may contain at most 500 tax records"));
        await expect(
          service.createBulk(PERSON, {
            records: [bonus(1)],
            capPreviousRecordIds: many(501).map(cap),
          }),
        ).rejects.toMatchObject(
          badRequest("A bulk request may cap at most 500 previous tax records"),
        );
        expect(await records().count()).toBe(0);

        const made = await service.createBulk(PERSON, {
          records: many(500).map(bonus),
          capPreviousRecordIds: many(500).map(cap),
        });
        expect(made.map((record) => record.name)).toEqual(many(500).map((n) => `Bonus ${n}`));
        expect(await records().count()).toBe(500);
      });

      it.each([
        ["null", null, "Each capPreviousRecordIds item must be an object"],
        ["text", "record", "Each capPreviousRecordIds item must be an object"],
        [
          "a number as its id",
          { id: 5, endDate: "2026-04-05" },
          "Each capPreviousRecordIds item needs an id and an endDate",
        ],
        [
          "an empty id",
          { id: "", endDate: "2026-04-05" },
          "Each capPreviousRecordIds item needs an id and an endDate",
        ],
        [
          "no end date",
          { id: uuid(1) },
          "Each capPreviousRecordIds item needs an id and an endDate",
        ],
        [
          "an id that is not a uuid",
          { id: "x", endDate: "2026-04-05" },
          "Each capPreviousRecordIds id must be a uuid",
        ],
        [
          "a day that does not exist",
          { id: uuid(1), endDate: "2026-02-30" },
          "capPreviousRecordIds endDate must be a date in YYYY-MM-DD form",
        ],
      ])("refuses a cap that is %s, saving nothing", async (_, item, message) => {
        await add(1);
        const body: BulkTaxRecordsBody = { records: [bonus(2)] };
        Object.assign(body, { capPreviousRecordIds: [cap(1), item] });
        await expect(service.createBulk(PERSON, body)).rejects.toMatchObject(badRequest(message));
        expect(await names()).toEqual(["Bonus 1"]);
        expect((await service.getRecord(PERSON, uuid(1))).endDate).toBeNull();
      });

      it("caps only the person's own records, with no new record to save", async () => {
        await add(1);
        await add(2, { userId: OTHER });
        await add(3);
        expect(
          await service.createBulk(PERSON, {
            records: [],
            capPreviousRecordIds: [cap(1), cap(2)],
          }),
        ).toEqual([]);
        const ends = await records().find({ order: { id: "ASC" } });
        expect(ends.map((record) => record.endDate)).toEqual(["2026-04-05", null, null]);
      });
    });

    it("answers 404 for a record that is missing or another person's", async () => {
      const theirs = await add(1, { userId: OTHER });
      for (const id of [MISSING, theirs]) {
        const refusal = notFound("Tax record not found");
        await expect(service.getRecord(PERSON, id)).rejects.toMatchObject(refusal);
        await expect(service.deleteRecord(PERSON, id)).rejects.toMatchObject(refusal);
        await expect(service.uploadReceipt(PERSON, id, uploadOf(PDF))).rejects.toMatchObject(
          refusal,
        );
        await expect(
          service.updateRecord(PERSON, id, { name: "Taken" }, MADE),
        ).rejects.toMatchObject(refusal);
      }
      expect(await names()).toEqual(["Bonus 1"]);
    });

    it("updates only at the version of the record itself", async () => {
      const id = await add(1, { updatedAt: LATER });
      await add(2, { updatedAt: MADE });
      await expect(service.updateRecord(PERSON, id, { name: "Late" }, MADE)).rejects.toMatchObject({
        status: 412,
        response: {
          code: "precondition_failed",
          message: "This was changed somewhere else since you loaded it. Reload it and try again.",
        },
      });
      expect(await names()).toEqual(["Bonus 1", "Bonus 2"]);
      await service.updateRecord(PERSON, id, { name: "In time" }, LATER);
      expect(await names()).toEqual(["Bonus 2", "In time"]);
    });

    it("clears up receipt files after one delete and after a bulk one", async () => {
      await add(1);
      await add(2);
      await add(3);
      await add(4, { userId: OTHER });
      expect(await service.deleteRecord(PERSON, uuid(1))).toEqual({ success: true });
      expect(cleanup.kicks).toBe(1);
      expect(
        await service.deleteBulk(PERSON, { ids: [uuid(2), uuid(3), uuid(4), MISSING] }),
      ).toEqual({ deleted: 2 });
      expect(cleanup.kicks).toBe(2);
      expect(await names()).toEqual(["Bonus 4"]);
    });

    describe("a receipt kept in the old column", () => {
      it("is read with its bytes, type and name, and without a name when it has none", async () => {
        await add(1, {
          receiptData: PDF_URL,
          receiptFilename: "rent.pdf",
          receiptMimeType: "application/pdf",
        });
        await add(2, { receiptData: PDF_URL });
        const file = { bytes: PDF, type: "application/pdf" };
        expect(await service.readReceipt(PERSON, uuid(1))).toEqual({
          ...file,
          filename: "rent.pdf",
        });
        expect(await service.readReceipt(PERSON, uuid(2))).toEqual({ ...file, filename: null });
      });

      it.each<[string, Partial<TaxRecord>]>([
        [
          "its type is not the one recorded",
          { receiptData: PDF_URL, receiptMimeType: "image/png" },
        ],
        ["its name is no file name", { receiptData: PDF_URL, receiptFilename: "../rent.pdf" }],
        ["there is none", {}],
        ["it is another person's", { receiptData: PDF_URL, userId: OTHER }],
      ])("is a 404 when %s", async (_, fields) => {
        await add(1, fields);
        await expect(service.readReceipt(PERSON, uuid(1))).rejects.toMatchObject(
          notFound("Receipt not found"),
        );
      });
    });
  },
);
