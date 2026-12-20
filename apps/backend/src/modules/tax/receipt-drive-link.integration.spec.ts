import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { TaxRecord } from "../../entities/tax-record.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";

// The Drive link check on tax_records against real Postgres. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:56330/flump_drive_test \
//     bunx vitest run src/modules/tax/receipt-drive-link.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "drive", String(Date.now())].join("_");
const DRIVE_ID = "1AbC-dEf_GhIjKlMnOpQrStUvWxYz0123";
const KEY = `receipts/${"ab".repeat(16)}`;

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "receipt Drive link (real Postgres)",
  () => {
    let ds: DataSource;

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

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const record = (fields: Partial<TaxRecord>) =>
      ds.getRepository(TaxRecord).insert({
        userId: PERSON,
        type: "expense",
        source: "self-employed",
        category: "office_costs",
        name: "Printer ink",
        amount: 20,
        date: "2026-05-01",
        ...fields,
      });

    it("keeps a Drive id beside a receipt file", async () => {
      const { identifiers } = await record({
        receiptKey: KEY,
        receiptSize: 9,
        receiptDriveFileId: DRIVE_ID,
      });
      const saved = await ds
        .getRepository(TaxRecord)
        .findOneByOrFail({ id: String(identifiers[0]?.id) });
      expect(saved.receiptDriveFileId).toBe(DRIVE_ID);
    });

    it("refuses a Drive id on a record with no receipt file", async () => {
      await expect(record({ receiptDriveFileId: DRIVE_ID })).rejects.toThrow(
        /CHK_tax_records_receipt_drive_file_id/,
      );
    });

    it.each([
      ["a character a Drive id never has", "1AbC/dEf_GhIjKlMn"],
      ["a quote", "1AbCdEfGhIj'Kl"],
      ["fewer than 10 characters", "a".repeat(9)],
    ])("refuses an id with %s", async (_, id) => {
      await expect(
        record({
          receiptKey: `receipts/${"cd".repeat(16)}`,
          receiptSize: 9,
          receiptDriveFileId: id,
        }),
      ).rejects.toThrow(/CHK_tax_records_receipt_drive_file_id/);
    });

    it("refuses clearing the receipt file but leaving its Drive id", async () => {
      const key = `receipts/${"ef".repeat(16)}`;
      const { identifiers } = await record({
        receiptKey: key,
        receiptSize: 9,
        receiptDriveFileId: DRIVE_ID,
      });
      await expect(
        ds
          .getRepository(TaxRecord)
          .update({ id: String(identifiers[0]?.id) }, { receiptKey: null, receiptSize: null }),
      ).rejects.toThrow(/CHK_tax_records_receipt_drive_file_id/);
    });
  },
);
