import "reflect-metadata";
import { DataSource } from "typeorm";
import { cliDataSourceOptions } from "../data-source.options";
import { describeMoveReport, moveLegacyReceipts } from "../receipts/move-legacy-receipts";
import { createReceiptObjectStore } from "../receipts/receipt-object-store";

/**
 * Moves the receipts still in tax_records.receipt_data to object storage (cost fix, 11 Dec 2026).
 * Run once after the deploy that added ReceiptObjectStorage1797100000000, in the backend service
 * (it needs the same DATABASE_URL, RECEIPT_ENCRYPTION_KEY(S) and bucket variables, and Bun for the
 * bucket client). Safe to run again; `--dry-run` only counts. Prints counts and record ids only.
 *
 *   bun run --cwd apps/backend receipts:to-object-storage [--dry-run]
 *   (in the image: bun dist/scripts/receipts-to-object-storage.js [--dry-run])
 */
async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  // Built before connecting, so missing bucket variables fail without touching the database.
  const store = createReceiptObjectStore(process.env);
  const ds = new DataSource({ ...cliDataSourceOptions(process.env), entities: [], migrations: [] });
  await ds.initialize();
  try {
    const report = await moveLegacyReceipts(ds, store, { dryRun });
    for (const line of describeMoveReport(report, dryRun)) {
      // oxlint-disable-next-line eslint/no-console -- CLI job: the report is its output.
      console.log(line);
    }
  } finally {
    await ds.destroy();
  }
}

/** The backend compiles to CommonJS, which has no top-level await, so the entry point is a plain call. */
function run(): void {
  main().catch((error: unknown) => {
    // The error name only: a connection error can carry the URL, and secrets are never printed.
    const name = error instanceof Error ? error.name : "error";
    // oxlint-disable-next-line eslint/no-console -- CLI job: stderr is its error channel.
    console.error(`receipts move failed (${name}). Nothing half-done is kept: run it again.`);
    process.exit(1);
  });
}

run();
