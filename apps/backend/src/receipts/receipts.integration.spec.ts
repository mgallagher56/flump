import "reflect-metadata";
import {
  encryptReceiptBytes,
  encryptReceiptData,
  decryptReceiptBytes,
} from "@flump/banking/server";
import { Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ENTITIES } from "../config/typeorm.options";
import { Account } from "../entities/account.entity";
import { TaxRecord } from "../entities/tax-record.entity";
import { TaxService } from "../modules/tax/tax.service";
import { assertSafeTestDatabase } from "../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../testing/dbTestMode";
import { discoverMigrations } from "../testing/discoverMigrations";
import { emptyEntityTables } from "../testing/emptyTables";
import { must } from "../testing/must";
import { CountingReceiptCleanup, receiptStoreDeps } from "../testing/receiptStoreDeps";
import { legacyReceiptBytes, moveLegacyReceipts } from "./move-legacy-receipts";
import { DRAIN_LEASE_MS, ReceiptCleanup } from "./receipt-cleanup";
import { InMemoryReceiptObjectStore, newReceiptKey } from "./receipt-object-store";
import { UNCLAIMED_RECEIPT_GRACE_MS } from "./receipt-objects";

// Receipts in object storage on real Postgres: the deletion trigger, uploads and the allowance,
// the clean-up and the legacy move job. Drops the public schema, so a throwaway database only.

const USER = "user_receipts_A";
const OTHER = "user_receipts_B";
const PDF = Buffer.from("%PDF-1.7\nreceipt body");
const MIB = 1024 * 1024;

/** One upload as the controller hands it over. */
const upload = (body: Buffer, contentType = "application/pdf") => ({
  body,
  contentType,
  filenameHeader: "r.pdf",
  expected: undefined,
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "receipts in object storage (real Postgres)",
  () => {
    let ds: DataSource;
    let store: InMemoryReceiptObjectStore;
    const savedNodeEnv = process.env.NODE_ENV;

    const queue = async (): Promise<
      Array<{ object_key: string; due_at: Date; attempts: number }>
    > =>
      ds.query<Array<{ object_key: string; due_at: Date; attempts: number }>>(
        `SELECT "object_key", "due_at", "attempts" FROM "receipt_object_deletions" ORDER BY "object_key"`,
      );

    const addRecord = async (
      userId: string,
      receipt: { key?: string; size?: number; data?: string; filename?: string | null } = {},
    ): Promise<string> => {
      const [row] = await ds.query<Array<{ id: string }>>(
        `INSERT INTO "tax_records" ("user_id", "type", "source", "category", "name", "amount", "date",
         "receipt_key", "receipt_size", "receipt_data", "receipt_filename", "receipt_mime_type")
       VALUES ($1, 'expense', 'self-employed', 'office_costs', 'Tools', 10, '2026-05-01', $2, $3, $4, $5, $6)
       RETURNING "id"`,
        [
          userId,
          receipt.key ?? null,
          receipt.size ?? null,
          receipt.data ?? null,
          receipt.filename === undefined
            ? receipt.key || receipt.data
              ? "r.pdf"
              : null
            : receipt.filename,
          receipt.key || receipt.data ? "application/pdf" : null,
        ],
      );
      return must(row, "inserted tax record").id;
    };

    const service = (cleanup = new CountingReceiptCleanup()) =>
      new TaxService(
        ds.getRepository(TaxRecord),
        ds.getRepository(Account),
        ...receiptStoreDeps(store, cleanup),
      );

    beforeAll(async () => {
      const url = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
      assertSafeTestDatabase(url, process.env);
      process.env.NODE_ENV = "test";
      // The app's entities and migrations; the session pinned to UTC as the app's pool is.
      ds = new DataSource({
        type: "postgres",
        url,
        entities: ENTITIES,
        migrations: await discoverMigrations(),
        migrationsTransactionMode: "each",
        synchronize: false,
        migrationsRun: false,
        extra: { options: "-c TimeZone=UTC" },
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
    }, 60_000);

    afterAll(async () => {
      process.env.NODE_ENV = savedNodeEnv;
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await emptyEntityTables(ds);
      store = new InMemoryReceiptObjectStore();
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    });

    describe("the deletion trigger", () => {
      it("queues the key when a row with one is deleted, due now, and nothing for a row without", async () => {
        const key = newReceiptKey();
        const withKey = await addRecord(USER, { key, size: 10 });
        const without = await addRecord(USER);
        const before = new Date(Date.now() - 1000);
        await ds.query(`DELETE FROM "tax_records" WHERE "id" = ANY($1)`, [[withKey, without]]);
        const rows = await queue();
        expect(rows.map((r) => r.object_key)).toEqual([key]);
        expect(at0(rows).due_at.getTime()).toBeGreaterThanOrEqual(before.getTime());
        expect(at0(rows).due_at.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
      });

      it("queues the old key when the key changes or is cleared, never the new one", async () => {
        const [k1, k2] = [newReceiptKey(), newReceiptKey()];
        const id = await addRecord(USER, { key: k1, size: 10 });
        await ds.query(`UPDATE "tax_records" SET "receipt_key" = $1 WHERE "id" = $2`, [k2, id]);
        expect((await queue()).map((r) => r.object_key)).toEqual([k1]);
        await ds.query(
          `UPDATE "tax_records" SET "receipt_key" = NULL, "receipt_size" = NULL WHERE "id" = $1`,
          [id],
        );
        expect((await queue()).map((r) => r.object_key).sort()).toEqual([k1, k2].sort());
        // Another column changing queues nothing more.
        await ds.query(`UPDATE "tax_records" SET "name" = 'Renamed' WHERE "id" = $1`, [id]);
        expect(await queue()).toHaveLength(2);
      });

      it("queues nothing when the delete rolls back", async () => {
        const id = await addRecord(USER, { key: newReceiptKey(), size: 10 });
        await ds
          .transaction(async (em) => {
            await em.query(`DELETE FROM "tax_records" WHERE "id" = $1`, [id]);
            throw new Error("roll back");
          })
          .catch(() => undefined);
        expect(await queue()).toEqual([]);
      });

      it("brings an upload's reserved entry forward when its key is dropped", async () => {
        const key = newReceiptKey();
        const later = new Date(Date.now() + UNCLAIMED_RECEIPT_GRACE_MS);
        await ds.query(
          `INSERT INTO "receipt_object_deletions" ("object_key", "due_at") VALUES ($1, $2)`,
          [key, later],
        );
        const id = await addRecord(USER, { key, size: 10 });
        await ds.query(`DELETE FROM "tax_records" WHERE "id" = $1`, [id]);
        const [row] = await queue();
        expect(row?.due_at.getTime()).toBeLessThan(later.getTime() - 60_000);
      });

      it("refuses a key that is not an opaque receipt key, and a key without a size", async () => {
        await expect(addRecord(USER, { key: `receipts/${USER}/r.pdf`, size: 10 })).rejects.toThrow(
          /CHK_tax_records_receipt_key/,
        );
        await expect(
          ds.query(
            `INSERT INTO "tax_records" ("user_id", "type", "source", "category", "name", "amount", "date", "receipt_key")
           VALUES ($1, 'expense', 'self-employed', 'office_costs', 'x', 1, '2026-05-01', $2)`,
            [USER, newReceiptKey()],
          ),
        ).rejects.toThrow(/CHK_tax_records_receipt_size/);
      });
    });

    describe("uploads", () => {
      it("stores the object, saves key and size, claims the key and clears the legacy column", async () => {
        const id = await addRecord(USER, { data: "legacy" });
        const saved = await service().uploadReceipt(USER, id, upload(PDF));
        const [row] = await ds.query(
          `SELECT "receipt_key", "receipt_size", "receipt_data", "receipt_filename" FROM "tax_records" WHERE "id" = $1`,
          [id],
        );
        expect(row).toMatchObject({
          receipt_size: PDF.length,
          receipt_data: null,
          receipt_filename: "r.pdf",
        });
        expect(row.receipt_key).toMatch(/^receipts\/[0-9a-f]{32}$/);
        // The answer is the record as the routes return it: the key stays out of it.
        expect(saved).toMatchObject({
          id,
          receiptFilename: "r.pdf",
          receiptMimeType: "application/pdf",
        });
        expect(saved.receiptKey).toBeUndefined();
        expect(decryptReceiptBytes(must(store.objects.get(row.receipt_key), "object"), id)).toEqual(
          PDF,
        );
        expect(await queue()).toEqual([]);
        const file = await service().readReceipt(USER, id);
        expect(file.bytes).toEqual(PDF);
      });

      it("queues the replaced object, and another user's record is a 404 with nothing stored", async () => {
        const id = await addRecord(USER);
        const tax = service();
        await tax.uploadReceipt(USER, id, upload(PDF));
        const [{ receipt_key: first }] = await ds.query(
          `SELECT "receipt_key" FROM "tax_records" WHERE "id" = $1`,
          [id],
        );
        await tax.uploadReceipt(USER, id, upload(PDF));
        expect((await queue()).map((r) => r.object_key)).toEqual([first]);
        const objects = store.objects.size;
        await expect(tax.uploadReceipt(OTHER, id, upload(PDF))).rejects.toMatchObject({
          status: 404,
        });
        expect(store.objects.size).toBe(objects);
      });

      it("PATCH receiptData null clears the receipt and queues its object for deletion now", async () => {
        const key = newReceiptKey();
        const id = await addRecord(USER, { key, size: PDF.length });
        await store.put(key, encryptReceiptBytes(PDF, id));
        const updated = await service().updateRecord(USER, id, { receiptData: null }, undefined);
        expect(updated).toMatchObject({ receiptFilename: null, receiptMimeType: null });
        const [row] = await ds.query(
          `SELECT "receipt_key", "receipt_size", "receipt_filename" FROM "tax_records" WHERE "id" = $1`,
          [id],
        );
        expect(row).toEqual({ receipt_key: null, receipt_size: null, receipt_filename: null });
        const rows = await queue();
        expect(rows.map((r) => r.object_key)).toEqual([key]);
        expect(at0(rows).due_at.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
        // One clean-up run deletes the object.
        await new ReceiptCleanup(ds, store).drain();
        expect(store.objects.has(key)).toBe(false);
        expect(await queue()).toEqual([]);
      });

      it.each([
        ["deleted", `DELETE FROM "receipt_object_deletions"`],
        [
          "leased",
          `UPDATE "receipt_object_deletions" SET "due_at" = now() + interval '10 minutes'`,
        ],
      ])(
        "refuses to save a key whose queue entry the clean-up %s during the upload",
        async (_, cleanupStep) => {
          const id = await addRecord(USER);
          // The clean-up takes the entry while the object is being written (a very slow upload).
          const slow = new InMemoryReceiptObjectStore();
          const put = slow.put.bind(slow);
          slow.put = async (key, body) => {
            await put(key, body);
            await ds.query(cleanupStep);
          };
          store = slow;
          await expect(service().uploadReceipt(USER, id, upload(PDF))).rejects.toMatchObject({
            status: 503,
          });
          const [row] = await ds.query(
            `SELECT "receipt_key", "receipt_size" FROM "tax_records" WHERE "id" = $1`,
            [id],
          );
          expect(row).toEqual({ receipt_key: null, receipt_size: null });
        },
      );

      it("lets only one of two uploads at once take the last of the allowance", async () => {
        // Used: 250 MiB less 3 MiB. Two 2 MiB images: either fits alone, both do not (4 > 3 MiB).
        await addRecord(USER, { key: newReceiptKey(), size: 250 * MIB - 3 * MIB });
        const [a, b] = [await addRecord(USER), await addRecord(USER)];
        const image = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(2 * MIB - 3)]);
        const tax = service();
        const results = await Promise.allSettled([
          tax.uploadReceipt(USER, a, upload(image, "image/jpeg")),
          tax.uploadReceipt(USER, b, upload(image, "image/jpeg")),
        ]);
        expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
        const refused = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
        expect(refused?.reason).toMatchObject({
          status: 409,
          response: { code: "receipt_allowance_full" },
        });
        // The refused upload was stopped either by the check before it wrote its object or by the
        // one inside the save. Either way nothing waits an hour: a written object is due now, and
        // after one clean-up run only the saved upload's object is left.
        for (const row of await queue()) {
          expect(row.due_at.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
        }
        await new ReceiptCleanup(ds, store).drain();
        const saved: Array<{ receipt_key: string }> = await ds.query(
          `SELECT "receipt_key" FROM "tax_records" WHERE "id" = ANY($1) AND "receipt_key" IS NOT NULL`,
          [[a, b]],
        );
        expect([...store.objects.keys()]).toEqual(saved.map((r) => r.receipt_key));
        // Another user's allowance is their own.
        const theirs = await addRecord(OTHER);
        await tax.uploadReceipt(OTHER, theirs, upload(image, "image/jpeg"));
        const [{ receipt_size: theirSize }] = await ds.query(
          `SELECT "receipt_size" FROM "tax_records" WHERE "id" = $1`,
          [theirs],
        );
        expect(theirSize).toBe(2 * MIB);
      });
    });

    describe("the clean-up", () => {
      it("deletes each due object and then its row, and leaves rows not yet due", async () => {
        const [due, later] = [newReceiptKey(), newReceiptKey()];
        await store.put(due, new Uint8Array([1]));
        await store.put(later, new Uint8Array([2]));
        await ds.query(
          `INSERT INTO "receipt_object_deletions" ("object_key", "due_at") VALUES ($1, now() - interval '1 second'), ($2, now() + interval '1 hour')`,
          [due, later],
        );
        const report = await new ReceiptCleanup(ds, store).drain();
        expect(report).toEqual({ deleted: 1, failed: 0 });
        expect([...store.objects.keys()]).toEqual([later]);
        expect((await queue()).map((r) => r.object_key)).toEqual([later]);
      });

      it("keeps the row when the bucket fails, counts the try and retries after the lease", async () => {
        const key = newReceiptKey();
        await ds.query(
          `INSERT INTO "receipt_object_deletions" ("object_key", "due_at") VALUES ($1, now() - interval '1 second')`,
          [key],
        );
        const failing = new InMemoryReceiptObjectStore();
        failing.delete = vi.fn().mockRejectedValue(new Error("bucket down"));
        const now = new Date();
        expect(await new ReceiptCleanup(ds, failing).drain(now)).toEqual({ deleted: 0, failed: 1 });
        const [row] = await queue();
        expect(row?.attempts).toBe(1);
        expect(row?.due_at.getTime()).toBe(now.getTime() + DRAIN_LEASE_MS);
        // Not retried inside the lease; retried after it.
        expect(await new ReceiptCleanup(ds, store).drain(now)).toEqual({ deleted: 0, failed: 0 });
        const after = new Date(now.getTime() + DRAIN_LEASE_MS + 1);
        expect(await new ReceiptCleanup(ds, store).drain(after)).toEqual({ deleted: 1, failed: 0 });
        expect(await queue()).toEqual([]);
      });

      it("never hands one row to two runs at once", async () => {
        const keys = Array.from({ length: 30 }, () => newReceiptKey());
        for (const key of keys) {
          await ds.query(
            `INSERT INTO "receipt_object_deletions" ("object_key", "due_at") VALUES ($1, now() - interval '1 second')`,
            [key],
          );
        }
        const deleted: Array<string> = [];
        const counting = new InMemoryReceiptObjectStore();
        counting.delete = async (key: string) => {
          deleted.push(key);
        };
        const reports = await Promise.all([
          new ReceiptCleanup(ds, counting).drain(),
          new ReceiptCleanup(ds, counting).drain(),
        ]);
        expect(reports.reduce((n, r) => n + r.deleted, 0)).toBe(30);
        expect(new Set(deleted).size).toBe(deleted.length);
        expect(await queue()).toEqual([]);
      });
    });

    describe("moving legacy receipts", () => {
      const pdfUrl = `data:application/pdf;base64,${PDF.toString("base64")}`;

      it("moves encrypted and plaintext rows, keeps updated_at, skips unreadable ones, and is safe to repeat", async () => {
        const encrypted = await addRecord(USER);
        await ds.query(
          `UPDATE "tax_records" SET "receipt_data" = $1, "receipt_filename" = NULL, "receipt_mime_type" = 'application/pdf' WHERE "id" = $2`,
          [encryptReceiptData(pdfUrl, encrypted), encrypted],
        );
        const plaintext = await addRecord(USER, { data: pdfUrl });
        const unreadable = await addRecord(USER, {
          data: encryptReceiptData(pdfUrl, "another-record"),
        });
        const [{ updated_at: before }] = await ds.query(
          `SELECT "updated_at" FROM "tax_records" WHERE "id" = $1`,
          [plaintext],
        );

        const dry = await moveLegacyReceipts(ds, store, { dryRun: true });
        expect(dry).toMatchObject({ moved: 0, wouldMove: 2, unreadable: [unreadable] });
        expect(store.objects.size).toBe(0);

        const report = await moveLegacyReceipts(ds, store, { batch: 1 });
        expect(report).toMatchObject({
          moved: 2,
          bytesMoved: 2 * PDF.length,
          unreadable: [unreadable],
          changedMeanwhile: 0,
        });
        const rows = await ds.query<
          Array<{
            id: string;
            receipt_key: string;
            receipt_size: number;
            receipt_data: string | null;
            receipt_filename: string;
            updated_at: Date;
          }>
        >(
          `SELECT "id", "receipt_key", "receipt_size", "receipt_data", "receipt_filename", "updated_at" FROM "tax_records" WHERE "id" = ANY($1)`,
          [[encrypted, plaintext]],
        );
        for (const row of rows) {
          expect(row.receipt_data).toBeNull();
          expect(row.receipt_size).toBe(PDF.length);
          expect(
            decryptReceiptBytes(must(store.objects.get(row.receipt_key), "object"), row.id),
          ).toEqual(PDF);
        }
        // A row with no name gets one for its type, so the app still shows it has a receipt.
        expect(rows.find((r) => r.id === encrypted)?.receipt_filename).toBe("receipt.pdf");
        expect(rows.find((r) => r.id === plaintext)?.updated_at).toEqual(before);
        expect(await queue()).toEqual([]);

        const again = await moveLegacyReceipts(ds, store);
        expect(again).toMatchObject({ moved: 0, unreadable: [unreadable] });
        expect(store.objects.size).toBe(2);
        // The receipt route reads the moved receipt from the bucket.
        expect((await service().readReceipt(USER, plaintext)).bytes).toEqual(PDF);
      });

      it("leaves the row as it was when the clean-up took the move's queue entry meanwhile", async () => {
        const id = await addRecord(USER, { data: pdfUrl });
        const slow = new InMemoryReceiptObjectStore();
        const put = slow.put.bind(slow);
        slow.put = async (key, body) => {
          await put(key, body);
          await ds.query(`DELETE FROM "receipt_object_deletions"`);
        };
        await expect(moveLegacyReceipts(ds, slow)).rejects.toThrow(/no longer there to claim/);
        const [row] = await ds.query(
          `SELECT "receipt_key", "receipt_data" FROM "tax_records" WHERE "id" = $1`,
          [id],
        );
        expect(row).toEqual({ receipt_key: null, receipt_data: pdfUrl });
      });

      it("reads a legacy value the way the receipt route did", () => {
        expect(
          legacyReceiptBytes({
            id: "r1",
            receipt_data: encryptReceiptData(pdfUrl, "r1"),
            receipt_filename: "a.pdf",
            receipt_mime_type: "application/pdf",
          }),
        ).toEqual({ bytes: PDF, type: "application/pdf" });
        expect(
          legacyReceiptBytes({
            id: "r1",
            receipt_data: "data:text/html;base64,PGI+",
            receipt_filename: "a.html",
            receipt_mime_type: "text/html",
          }),
        ).toBeNull();
      });
    });

    it("an object written for one record never reads back for another", async () => {
      const id = await addRecord(USER);
      const key = newReceiptKey();
      await store.put(key, encryptReceiptBytes(PDF, "someone-else"));
      await ds.query(
        `UPDATE "tax_records" SET "receipt_key" = $1, "receipt_size" = 5 WHERE "id" = $2`,
        [key, id],
      );
      await expect(service().readReceipt(USER, id)).rejects.toMatchObject({ status: 404 });
    });
  },
);

const at0 = <T>(rows: Array<T>): T => must(rows[0], "row");
