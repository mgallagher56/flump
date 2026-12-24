// Global setup for the "db" Vitest project (vitest.config.ts): runs the migrations once, before any
// worker starts, into the database that resetToMigrated copies (src/testing/migratedDatabase.ts).
// Without a database URL the specs skip, or fail at collection under REQUIRE_DB_TESTS=1.
import { buildMigratedDatabase, dropMigratedDatabase } from "../../src/testing/migratedDatabase.js";

export default async function setup(): Promise<(() => Promise<void>) | undefined> {
  const baseUrl = process.env.TEST_DATABASE_URL;
  if (!baseUrl) {
    return undefined;
  }
  await buildMigratedDatabase(baseUrl);
  return () => dropMigratedDatabase(baseUrl);
}
