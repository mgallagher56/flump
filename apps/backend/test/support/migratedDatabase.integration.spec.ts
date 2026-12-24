import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { discoverMigrations } from "../../src/testing/discoverMigrations";
import { migratedDatabaseName, resetToMigrated } from "./migratedDatabase";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

const named = (length: number) => `postgres://u:p@localhost:5432/${"a".repeat(length)}`;

describe("migratedDatabaseName", () => {
  it("sits beside the base database and keeps the word the safety check looks for", () => {
    expect(migratedDatabaseName("postgres://u:p@localhost:5432/flump_ci_test")).toBe(
      "flump_ci_test_migrated",
    );
  });

  it("refuses a name it would have to quote, or that Postgres would cut short", () => {
    expect(() => migratedDatabaseName("postgres://u:p@localhost:5432/x%22test")).toThrow(
      "letters, digits",
    );
    // 54 characters + "_migrated" = 63 bytes, Postgres's limit; 55 is one past it.
    expect(migratedDatabaseName(named(54))).toHaveLength(63);
    expect(() => migratedDatabaseName(named(55))).toThrow("too long");
  });
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "resetToMigrated (real Postgres)",
  () => {
    let ds: DataSource;

    beforeEach(async () => {
      ds = new DataSource({ type: "postgres", url: TEST_DATABASE_URL });
      await ds.initialize();
    });

    afterEach(async () => {
      vi.unstubAllEnvs();
      if (ds.isInitialized) {
        await ds.destroy();
      }
    });

    it("has every migration applied, in order", async () => {
      await resetToMigrated(ds);
      const rows = await ds.query<Array<{ name: string }>>(
        `SELECT name FROM migrations ORDER BY id`,
      );
      expect(rows.map((row) => row.name)).toEqual((await discoverMigrations()).map((m) => m.name));
    });

    it("takes away what the last test left, rows and tables alike", async () => {
      await resetToMigrated(ds);
      await ds.query(`INSERT INTO "user_profiles" ("user_id") VALUES ('left-behind')`);
      await ds.query(`CREATE TABLE "left_behind" ("id" integer)`);

      await resetToMigrated(ds);

      expect(await ds.query(`SELECT "user_id" FROM "user_profiles"`)).toEqual([]);
      expect(await ds.query(`SELECT to_regclass('left_behind')::text AS "table"`)).toEqual([
        { table: null },
      ]);
    });

    it("refuses a connection to any database but the worker's own, and drops nothing", async () => {
      vi.stubEnv("TEST_DATABASE_URL", "postgres://u:p@localhost:5432/flump_other_test");
      await expect(resetToMigrated(ds)).rejects.toThrow("not on this worker's test database");
      expect(ds.isInitialized).toBe(true);
    });

    it("refuses a server that is not local", async () => {
      vi.stubEnv(
        "TEST_DATABASE_URL_BEFORE_WORKER",
        "postgres://u:p@db.example.com:5432/flump_ci_test",
      );
      await expect(resetToMigrated(ds)).rejects.toThrow("not local");
      expect(ds.isInitialized).toBe(true);
    });
  },
);
