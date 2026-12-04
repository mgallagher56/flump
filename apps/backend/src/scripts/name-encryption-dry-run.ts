import "reflect-metadata";
import { DataSource } from "typeorm";
import { cliDataSourceOptions } from "../data-source.options";
import {
  countNames,
  describeNameCounts,
  resolveFrozenNameKeyring,
} from "../integrity/name-encryption-sweep";

/**
 * E36 H4 dry run: counts, per protected column, the rows that are empty, plaintext and ciphertext
 * per key version, and the longest stored value. `--verify` also decrypts every value in the
 * ciphertext format with the configured NAME_ENCRYPTION_KEYS and counts the failures. Never prints a
 * name, an id or a key. Read-only: one READ ONLY transaction, rolled back.
 *
 *   DATABASE_URL=... [NAME_ENCRYPTION_KEYS=...] bun run --cwd apps/backend name-encryption:dry-run [--verify]
 */
async function main(): Promise<void> {
  const verify = process.argv.includes("--verify");
  // Resolved before connecting, so a missing key fails without touching the database.
  const ring = verify ? resolveFrozenNameKeyring(process.env) : null;
  const ds = new DataSource({ ...cliDataSourceOptions(process.env), entities: [], migrations: [] });
  await ds.initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction("REPEATABLE READ");
    await runner.query("SET TRANSACTION READ ONLY");
    const counts = await countNames(runner, ring);
    // oxlint-disable-next-line eslint/no-console -- CLI script: the dry run report is its output.
    console.log(describeNameCounts(counts));
  } finally {
    if (runner.isTransactionActive) {
      await runner.rollbackTransaction();
    }
    await runner.release();
    await ds.destroy();
  }
}

/** The backend compiles to CommonJS, which has no top-level await, so the entry point is a plain call. */
function run(): void {
  main().catch((error: unknown) => {
    // The name only: a connection error can carry the URL, and key errors stay generic here.
    const message = error instanceof Error ? error.name : "error";
    // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
    console.error(
      `Dry run failed (${message}). Check DATABASE_URL, network access and, with --verify, NAME_ENCRYPTION_KEYS.`,
    );
    process.exit(1);
  });
}

run();
