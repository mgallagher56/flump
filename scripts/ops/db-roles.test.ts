import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DB_TESTS_ENABLED, resetSchema, runPsql, withClient } from "./db-test-support";
import type { PgClient } from "./pg-client";

const SQL = readFileSync(resolve(import.meta.dir, "db-roles.sql"), "utf8");
const ROLES = ["flump_migrator", "flump_app", "flump_readonly"];

describe("db-roles.sql (static)", () => {
  test("sets no password and never makes a privileged role", () => {
    const code = SQL.split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(code).not.toMatch(/PASSWORD/i);
    expect(code).not.toMatch(/\b(?<!NO)(SUPERUSER|CREATEDB|CREATEROLE|REPLICATION|BYPASSRLS)\b/);
    expect(code).not.toMatch(/GRANT[^;]*\bTRUNCATE\b/i);
  });
});

// The parts of the real schema the roles care about: a plain table with a serial id, the
// migrations table, and audit_events with an append-only trigger like SEC-F's.
const MINI_SCHEMA = `
  CREATE TABLE accounts (id serial PRIMARY KEY, name text NOT NULL);
  CREATE TABLE migrations (id serial PRIMARY KEY, "timestamp" bigint NOT NULL, name varchar NOT NULL);
  INSERT INTO migrations ("timestamp", name) VALUES (1, 'First1');
  CREATE TABLE audit_events (id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), action varchar(64) NOT NULL);
  CREATE FUNCTION audit_events_append_only() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'audit_events is append-only'; END $$;
  CREATE TRIGGER "TRG_audit_events_append_only" BEFORE UPDATE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION audit_events_append_only();
`;

const applyScript = () => runPsql(`\\set ON_ERROR_STOP 1\nBEGIN;\n${SQL}\nCOMMIT;\n`);

/** Runs `sql` as `role` and answers the error message, or "ok". */
async function as(client: PgClient, role: string, sql: string): Promise<string> {
  await client.query("BEGIN");
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    await client.query(sql);
    return "ok";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    await client.query("ROLLBACK");
  }
}

describe.skipIf(!DB_TESTS_ENABLED)("db-roles.sql (real Postgres)", () => {
  beforeAll(async () => {
    await withClient(async (client) => {
      await resetSchema(client);
      await client.query(MINI_SCHEMA);
    });
    const first = applyScript();
    expect(first.stderr).toBe("");
    expect(first.exitCode).toBe(0);
  });

  afterAll(async () => {
    await withClient(async (client) => {
      await resetSchema(client);
      for (const role of ROLES) {
        await client.query(
          `DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
             EXECUTE 'DROP OWNED BY ${role}'; EXECUTE 'DROP ROLE ${role}'; END IF;
           -- Roles are cluster-wide: one still granted in another local database stays behind.
           EXCEPTION WHEN dependent_objects_still_exist THEN NULL; END $$`,
        );
      }
    });
  });

  test("runs a second time without error", () => {
    const again = applyScript();
    expect(again.exitCode).toBe(0);
  });

  test("hands every table, sequence and function to the migrator", async () => {
    await withClient(async (client) => {
      const owners = await client.query(
        `SELECT DISTINCT pg_get_userbyid(c.relowner) AS owner FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind IN ('r', 'S')`,
      );
      expect(owners.rows).toEqual([{ owner: "flump_migrator" }]);
      const fn = await client.query(
        `SELECT pg_get_userbyid(proowner) AS owner FROM pg_proc WHERE proname = 'audit_events_append_only'`,
      );
      expect(fn.rows).toEqual([{ owner: "flump_migrator" }]);
    });
  });

  test("the app reads and writes rows but cannot change the schema", async () => {
    await withClient(async (client) => {
      expect(await as(client, "flump_app", "INSERT INTO accounts (name) VALUES ('a')")).toBe("ok");
      expect(await as(client, "flump_app", "UPDATE accounts SET name = 'b'")).toBe("ok");
      expect(await as(client, "flump_app", "DELETE FROM accounts")).toBe("ok");
      expect(await as(client, "flump_app", "SELECT count(*) FROM migrations")).toBe("ok");
      expect(await as(client, "flump_app", "CREATE TABLE x (i int)")).toContain(
        "permission denied for schema public",
      );
      expect(await as(client, "flump_app", "ALTER TABLE accounts ADD COLUMN z int")).toContain(
        "must be owner",
      );
      expect(await as(client, "flump_app", "TRUNCATE accounts")).toContain("permission denied");
      expect(
        await as(
          client,
          "flump_app",
          "INSERT INTO migrations (\"timestamp\", name) VALUES (2, 'x')",
        ),
      ).toContain("permission denied");
    });
  });

  test("the app can append to the audit trail but not rewrite it or drop its guard", async () => {
    await withClient(async (client) => {
      expect(await as(client, "flump_app", "INSERT INTO audit_events (action) VALUES ('a')")).toBe(
        "ok",
      );
      expect(await as(client, "flump_app", "UPDATE audit_events SET action = 'b'")).toContain(
        "permission denied",
      );
      expect(
        await as(
          client,
          "flump_app",
          'DROP TRIGGER "TRG_audit_events_append_only" ON audit_events',
        ),
      ).toContain("must be owner");
    });
  });

  test("read-only reads everything and writes nothing", async () => {
    await withClient(async (client) => {
      expect(await as(client, "flump_readonly", "SELECT count(*) FROM audit_events")).toBe("ok");
      expect(
        await as(client, "flump_readonly", "INSERT INTO accounts (name) VALUES ('a')"),
      ).toContain("permission denied");
    });
  });

  test("a table the migrator creates later gets the app and read-only grants", async () => {
    await withClient(async (client) => {
      await client.query("SET ROLE flump_migrator");
      await client.query("CREATE TABLE later_table (id serial PRIMARY KEY, v int)");
      await client.query("RESET ROLE");
      expect(await as(client, "flump_app", "INSERT INTO later_table (v) VALUES (1)")).toBe("ok");
      expect(await as(client, "flump_readonly", "SELECT * FROM later_table")).toBe("ok");
      await client.query("DROP TABLE later_table");
    });
  });
});
