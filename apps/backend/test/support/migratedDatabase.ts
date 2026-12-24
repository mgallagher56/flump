import { DataSource } from "typeorm";
import { typeOrmOptionsFromEnv } from "../../src/config/typeorm.options";
import { assertSafeTestDatabase } from "../../src/testing/assertSafeTestDatabase";
import { discoverMigrations } from "../../src/testing/discoverMigrations";
import { must } from "../../src/testing/must";

/**
 * One database with every migration applied, built once per run (migrated-database.
 * global-setup.mts) and copied by each spec that wants a fresh one. Running the migrations again
 * for every test cost tests x migrations, so the suite slowed with each migration added.
 */
export function migratedDatabaseName(baseUrl: string): string {
  const name = `${databaseOf(baseUrl)}_migrated`;
  if (!/^[A-Za-z0-9_-]+$/.test(name)) {
    throw new Error("TEST_DATABASE_URL database name must be letters, digits, _ or -");
  }
  // Postgres cuts names at 63 bytes; a cut name could be another database.
  if (name.length > 63) {
    throw new Error("TEST_DATABASE_URL database name is too long");
  }
  return name;
}

const databaseOf = (url: string): string => decodeURIComponent(new URL(url).pathname.slice(1));

async function onDatabase(url: string, run: (ds: DataSource) => Promise<void>): Promise<void> {
  const ds = new DataSource({ type: "postgres", url });
  await ds.initialize();
  try {
    await run(ds);
  } finally {
    await ds.destroy();
  }
}

/** Builds the migrated database afresh on each run, so it never holds an older migration. */
export async function buildMigratedDatabase(baseUrl: string): Promise<void> {
  assertSafeTestDatabase(baseUrl, process.env);
  const name = migratedDatabaseName(baseUrl);
  await dropMigratedDatabase(baseUrl);
  await onDatabase(baseUrl, async (admin) => {
    await admin.query(`CREATE DATABASE "${name}"`);
  });

  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: url.toString() });
  if (options.type !== "postgres") {
    throw new Error("the test database is Postgres");
  }
  const ds = new DataSource({
    ...options,
    type: "postgres",
    migrations: await discoverMigrations(),
    synchronize: false,
    migrationsRun: false,
  });
  await ds.initialize();
  try {
    await ds.runMigrations();
  } finally {
    await ds.destroy();
  }

  // Nothing may connect from here on: a connection could change it, and would block a copy.
  await onDatabase(baseUrl, async (admin) => {
    await admin.query(`ALTER DATABASE "${name}" WITH ALLOW_CONNECTIONS false`);
  });
}

export async function dropMigratedDatabase(baseUrl: string): Promise<void> {
  assertSafeTestDatabase(baseUrl, process.env);
  await onDatabase(baseUrl, async (admin) => {
    await admin.query(`DROP DATABASE IF EXISTS "${migratedDatabaseName(baseUrl)}" WITH (FORCE)`);
  });
}

/**
 * Gives a spec an empty database with every migration applied: replaces the worker's own database,
 * which `ds` is connected to, with a copy of the migrated one. `ds` is connected again on return;
 * query runners taken from it before the call are not.
 */
export async function resetToMigrated(ds: DataSource): Promise<void> {
  const workerUrl = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  // Set by perWorkerDatabase.ts, which gives each worker a database of its own.
  const baseUrl = must(
    process.env.TEST_DATABASE_URL_BEFORE_WORKER,
    "TEST_DATABASE_URL_BEFORE_WORKER",
  );
  assertSafeTestDatabase(workerUrl, process.env);
  assertSafeTestDatabase(baseUrl, process.env);
  const worker = databaseOf(workerUrl);
  const [connected] = await ds.query<Array<{ name: string }>>("SELECT current_database() AS name");
  if (connected?.name !== worker) {
    throw new Error("resetToMigrated: the DataSource is not on this worker's test database");
  }
  await ds.destroy();
  await onDatabase(baseUrl, async (admin) => {
    await admin.query(`DROP DATABASE "${worker}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${worker}" TEMPLATE "${migratedDatabaseName(baseUrl)}"`);
  });
  await ds.initialize();
}
