import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  classifyName,
  NAME_TARGETS,
  resolveFrozenNameKeyring,
} from "../../apps/backend/src/integrity/name-encryption-sweep";
import { discoverMigrations } from "../../apps/backend/src/testing/discoverMigrations";
import { CreateTaxRecordRequest } from "../../packages/api-contract/src/domains/tax";
import { DB_TESTS_ENABLED, resetSchema, runInTransaction, withClient } from "./db-test-support";
import type { PgClient } from "./pg-client";
import {
  parseArgs,
  seedNames,
  seedSynthetic,
  USER_DATA_TABLES,
  validateAssignment,
} from "./seed-synthetic";
import type { SeedClient } from "./seed-synthetic";
import { SYNTHETIC_PERSONAS } from "./synthetic-personas";

const P1_ID = "user_SYNTHETICP1TEST01";
const P2_ID = "user_SYNTHETICP2TEST02";
const P3_ID = "user_SYNTHETICP3TEST03";
const P5_ID = "user_SYNTHETICP5TEST05";
const REAL_LOOKING = "user_01REALPERSONNOTSYNTH";

function firstRow<Row>(rows: ReadonlyArray<Row>): Row {
  const row = rows[0];
  if (row === undefined) {
    throw new Error("expected at least one row");
  }
  return row;
}

describe("argument and persona validation (no database)", () => {
  test("every persona tax record is one the API accepts (SA-7: known source and category)", () => {
    for (const persona of Object.values(SYNTHETIC_PERSONAS)) {
      for (const record of persona.tax) {
        expect(CreateTaxRecordRequest.safeParse(record).success).toBe(true);
      }
    }
  });

  test("parseArgs reads --persona KEY=id pairs and rejects anything else", () => {
    expect(parseArgs(["--persona", `P1=${P1_ID}`, "--persona", `P2=${P2_ID}`])).toEqual({
      P1: P1_ID,
      P2: P2_ID,
    });
    expect(() => parseArgs(["--persona", "P1"])).toThrow("P1=<WorkOS user id>");
    expect(() => parseArgs(["--persona", `P1=${P1_ID}`, "--persona", `P1=${P2_ID}`])).toThrow(
      "twice",
    );
    expect(() => parseArgs(["--force"])).toThrow("Unknown argument");
  });

  test("validateAssignment rejects none, unknown keys, placeholders and shared ids", () => {
    expect(() => validateAssignment({})).toThrow("at least one");
    expect(() => validateAssignment({ P4: P1_ID } as never)).toThrow("Unknown persona");
    expect(() => validateAssignment({ P1: "<WorkOS user id>" })).toThrow("WorkOS user id");
    expect(() => validateAssignment({ P1: "user_xx'; DROP TABLE accounts;--" })).toThrow();
    expect(() => validateAssignment({ P1: P1_ID, P2: P1_ID })).toThrow("own WorkOS user id");
  });

  test("every persona is clearly synthetic", () => {
    for (const persona of Object.values(SYNTHETIC_PERSONAS)) {
      expect(persona.profile.firstName).toStartWith("Synthetic");
      for (const account of persona.accounts) {
        expect(account.name).toStartWith("Synthetic");
      }
    }
  });

  test("refuses when the database comment query reports anything but flump-staging", async () => {
    const calls: Array<string> = [];
    const fake: SeedClient = {
      query: async (sql: string) => {
        calls.push(sql.split(/\s+/)[0] ?? "");
        return { rows: [{ comment: "" }] };
      },
    };
    await expect(seedSynthetic(fake, { P1: P1_ID })).rejects.toThrow("flump-staging");
    expect(calls).toEqual(["BEGIN", "SET", "SELECT", "ROLLBACK"]); // nothing deleted or inserted
  });
});

const snapshot = async (client: PgClient) => {
  const out: Record<string, Array<unknown>> = {};
  for (const table of USER_DATA_TABLES) {
    // Drop generated ids and timestamps: they differ between runs by design.
    // The columns dropped below; every other column passes through in `rest`.
    const { rows } = await client.query<{
      id?: unknown;
      created_at?: unknown;
      updated_at?: unknown;
      last_active_at?: unknown;
      account_id?: unknown;
    }>(`SELECT * FROM "${table}"`);
    out[table] = rows
      .map((row) => {
        const { id, created_at, updated_at, last_active_at, account_id, ...rest } = row;
        return JSON.stringify(rest);
      })
      .sort();
  }
  return out;
};

describe("seedNames (E36 H4)", () => {
  const id = "3f0c9a52-1d7e-4b8a-9c3e-6a1b2c3d4e5f";

  test("writes names as typed while NAME_ENCRYPTION_MODE is unset", () => {
    expect(seedNames({ NODE_ENV: "production" }).account(id, "Everyday account")).toBe(
      "Everyday account",
    );
  });

  test("encrypts under the row id with the name keyring once the mode is set", () => {
    const env = {
      NODE_ENV: "production",
      NAME_ENCRYPTION_MODE: "write",
      NAME_ENCRYPTION_KEY: "k".repeat(40),
    };
    const stored = seedNames(env).account(id, "Everyday account");
    expect(stored).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
    expect(classifyName(NAME_TARGETS[0], id, stored, resolveFrozenNameKeyring(env))).toEqual({
      kind: "ciphertext",
      version: 1,
      plain: "Everyday account",
    });
  });

  test("encrypts a profile first and last name under the profile row and its own column", () => {
    const env = {
      NODE_ENV: "production",
      NAME_ENCRYPTION_MODE: "write",
      NAME_ENCRYPTION_KEY: "k".repeat(40),
    };
    const ring = resolveFrozenNameKeyring(env);
    const first = NAME_TARGETS.find(
      (t) => t.table === "user_profiles" && t.column === "first_name",
    );
    const last = NAME_TARGETS.find((t) => t.table === "user_profiles" && t.column === "last_name");
    if (!first || !last) {
      throw new Error("user_profiles name targets missing");
    }
    const stored = seedNames(env).profile(id, "first_name", "Synthetic");
    expect(classifyName(first, id, stored, ring)).toEqual({
      kind: "ciphertext",
      version: 1,
      plain: "Synthetic",
    });
    // Bound to its column: the same value read as the last name does not decrypt.
    expect(classifyName(last, id, stored, ring)).toMatchObject({ kind: "undecryptable" });
    expect(seedNames({ NODE_ENV: "production" }).profile(id, "last_name", "P1")).toBe("P1");
  });

  test("refuses before writing when the mode is set without a key", () => {
    expect(() => seedNames({ NODE_ENV: "production", NAME_ENCRYPTION_MODE: "strict" })).toThrow(
      "NAME_ENCRYPTION_KEY must be set to at least 32 characters.",
    );
  });
});

const count = async (client: PgClient, table: string) =>
  Number(
    firstRow((await client.query<{ n: unknown }>(`SELECT count(*)::int AS n FROM "${table}"`)).rows)
      .n,
  );

describe.skipIf(!DB_TESTS_ENABLED)("seed-synthetic (real Postgres, all migrations)", () => {
  let originalComment = "";
  let databaseName = "";

  const setComment = (client: PgClient, comment: string | null) =>
    client.query(
      `COMMENT ON DATABASE "${databaseName.replaceAll('"', '""')}" IS ${
        comment === null ? "NULL" : `'${comment.replaceAll("'", "''")}'`
      }`,
    );

  // The schema is rebuilt with EVERY migration (the same discovery the backend migration suite
  // uses), so a column rename or a new NOT NULL column makes this fail in CI.
  beforeAll(async () => {
    await withClient(async (client) => {
      databaseName = firstRow(
        (await client.query<{ d: string }>("SELECT current_database() AS d")).rows,
      ).d;
      originalComment =
        firstRow(
          (
            await client.query<{ c: string | null }>(
              "SELECT coalesce(shobj_description(oid, 'pg_database'), '') AS c FROM pg_database WHERE datname = current_database()",
            )
          ).rows,
        ).c ?? "";
      await resetSchema(client);
      for (const Migration of await discoverMigrations()) {
        await runInTransaction(client, new (Migration as new () => never)());
      }
      // What TypeORM keeps: the seed must never delete from it.
      await client.query(
        "CREATE TABLE migrations (id SERIAL PRIMARY KEY, timestamp bigint NOT NULL, name varchar NOT NULL)",
      );
      await client.query("INSERT INTO migrations (timestamp, name) VALUES (1, 'Synthetic')");
      // Stale user data from "restored production" and a non-persona user.
      const oldAccount = await client.query<{ id: string }>(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ('${REAL_LOOKING}', 'old account', 'Saving', 1, 'GBP') RETURNING id`,
      );
      await client.query(
        `INSERT INTO budget_entries (user_id, category, name, amount)
         VALUES ('${REAL_LOOKING}', 'bills', 'old', 1)`,
      );
      await client.query(
        `INSERT INTO user_profiles (user_id, first_name) VALUES ('${REAL_LOOKING}', 'old')`,
      );
      // A stale audit row: audit_events refuses an undeclared DELETE (SEC-F), so the reseed only
      // gets past it by declaring its reason.
      await client.query(
        `INSERT INTO audit_events (user_id, action) VALUES ('${REAL_LOOKING}', 'account.deleted')`,
      );
      // account_id is a uuid foreign key to accounts (BE-08), so it names the stale account.
      await client.query(
        `INSERT INTO transactions (account_id, user_id, amount, description, category)
         VALUES ($1, '${REAL_LOOKING}', 1, 'old', 'old')`,
        [firstRow(oldAccount.rows).id],
      );
    });
  });

  afterAll(async () => {
    if (!DB_TESTS_ENABLED) {
      return;
    }
    await withClient(async (client) => {
      await setComment(client, originalComment === "" ? null : originalComment);
    });
  });

  test("refuses without the marker and leaves every row alone", async () => {
    await withClient(async (client) => {
      await setComment(client, null);
      const before = await snapshot(client);
      await expect(seedSynthetic(client, { P1: P1_ID })).rejects.toThrow("flump-staging");
      await setComment(client, "flump-production");
      await expect(seedSynthetic(client, { P1: P1_ID })).rejects.toThrow("flump-staging");
      expect(await snapshot(client)).toEqual(before);
      expect(await count(client, "accounts")).toBe(1);
    });
  });

  test("replaces all user data with the personas, idempotently, for persona ids only", async () => {
    await withClient(async (client) => {
      await setComment(client, "flump-staging");
      const assignment = { P1: P1_ID, P2: P2_ID, P3: P3_ID, P5: P5_ID };

      const first = await seedSynthetic(client, assignment);
      const afterFirst = await snapshot(client);
      const second = await seedSynthetic(client, assignment);
      const afterSecond = await snapshot(client);

      expect(second).toEqual(first);
      expect(afterSecond).toEqual(afterFirst);

      const expectedAccounts = Object.values(SYNTHETIC_PERSONAS).reduce(
        (n, p) => n + p.accounts.length,
        0,
      );
      expect(first.accounts).toBe(expectedAccounts);
      // No terms agreement is written for a persona: they agree on the page at first sign-in.
      expect(first.terms_acceptances).toBe(0);
      expect(first.user_profiles).toBe(4);
      expect(first.transactions).toBe(0);
      expect(first.bank_connections).toBe(0);
      expect(first.mcp_tokens).toBe(0);

      const ids = [P1_ID, P2_ID, P3_ID, P5_ID];
      for (const table of USER_DATA_TABLES) {
        if (table === "account_details") {
          continue;
        } // keyed by account id, checked below
        if (table === "liability_sign_backfill") {
          continue;
        } // keyed by account id, no user_id
        if (table.endsWith("_backfill")) {
          continue;
        } // slice 4 and 6 images: keyed by account or profile id, no user_id
        if (table === "account_deletion_tombstones") {
          continue;
        } // a keyed hash, no user_id
        if (table === "sign_in_codes") {
          continue;
        } // codes by ticket, no user_id; emptied
        if (table === "rate_limit_buckets") {
          continue;
        } // counters by key, no user_id; emptied
        if (table === "household_invitations") {
          continue;
        } // inviter_user_id, not user_id; emptied
        if (table === "households") {
          continue;
        } // no user id at all; emptied
        if (table.startsWith("split_")) {
          continue;
        } // a group's rows, none of them one person's own; emptied
        if (table === "business_costs" || table === "business_payments") {
          // Keyed by their business, not user_id.
          expect(await count(client, table)).toBe(0);
          continue;
        }
        if (["plus_members", "plus_invitations", "view_accesses"].includes(table)) {
          // Who pays for whose Plus and who may look at whose figures: keyed by both people's ids.
          expect(await count(client, table)).toBe(0);
          continue;
        }
        const { rows } = await client.query<{ n: unknown }>(
          `SELECT count(*)::int AS n FROM "${table}" WHERE NOT (user_id = ANY($1::text[]))`,
          [ids],
        );
        expect(Number(firstRow(rows).n)).toBe(0);
      }
      const orphans = await client.query<{ n: unknown }>(
        `SELECT count(*)::int AS n FROM account_details d
         WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = d.account_id)`,
      );
      expect(Number(firstRow(orphans.rows).n)).toBe(0);

      // Current columns survive a round trip.
      const mortgage = await client.query(
        "SELECT term_months, to_char(fixed_rate_end_date, 'YYYY-MM-DD') AS d FROM accounts WHERE user_id = $1 AND type = 'Mortgage'",
        [P2_ID],
      );
      expect(mortgage.rows[0]).toEqual({ term_months: 240, d: "2028-03-31" });
      // migrations table is untouched.
      expect(await count(client, "migrations")).toBeGreaterThan(0);
    });
  });

  test("seeding a subset removes the personas that are no longer chosen", async () => {
    await withClient(async (client) => {
      await setComment(client, "flump-staging");
      await seedSynthetic(client, { P1: P1_ID });
      const { rows } = await client.query("SELECT DISTINCT user_id FROM user_profiles");
      expect(rows).toEqual([{ user_id: P1_ID }]);
      expect(await count(client, "tax_records")).toBe(0);
    });
  });
});
