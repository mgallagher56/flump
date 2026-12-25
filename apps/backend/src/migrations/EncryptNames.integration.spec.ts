import "reflect-metadata";
import { keyringFromSecret } from "@flump/banking/server";
import { DataSource } from "typeorm";
import type { QueryRunner } from "typeorm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../data-source.options";
import { AccountGoal } from "../entities/account-goal.entity";
import { Account } from "../entities/account.entity";
import { McpToken } from "../entities/mcp-token.entity";
import { decryptName, encryptName } from "../security/name-cipher";
import { EncryptNames1795770100000 } from "../staged-migrations/EncryptNames1795770100000";
import { NameCiphertextChecks1795780000000 } from "../staged-migrations/NameCiphertextChecks1795780000000";
import { assertSafeTestDatabase } from "../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../testing/dbTestMode";
import { discoverMigrations } from "../testing/discoverMigrations";
import type { MigrationClass } from "../testing/discoverMigrations";
import { must } from "../testing/must";
import { WidenAccountGoalLabel1795770000000 } from "./WidenAccountGoalLabel1795770000000";

// E36 H4 on real Postgres: the backfill, its reverse, the label widening, the deploy 2 constraint
// migration and the entity subscriber. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema).
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
// Low entropy on purpose, built at runtime: a test key must not look like a real secret.
const KEY = "n".repeat(40);
const OTHER_KEY = "o".repeat(40);
const RING = keyringFromSecret(KEY);
const FORMAT = /^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/;

// The literals the backfill must carry byte for byte.
const MULTIBYTE = "Compte épargne 🏠 ü";
const LONG_LABEL = "😀".repeat(120); // 120 characters, 480 UTF-8 bytes
// Not in the format (23 IV digits), so plaintext: it is encrypted like any other name.
const NEAR_LOOKALIKE = `v1:${"0".repeat(23)}:${"1".repeat(32)}:abcd`;
// In the format but never encrypted: a value under a lost key. Must stop the backfill.
const UNDECRYPTABLE = `v1:${"0".repeat(24)}:${"1".repeat(32)}:abcd`;

type Snapshot = Array<{ table: string; id: string; value: string | null; updated: string | null }>;

const decrypted = (row: Snapshot[number]): string | null => {
  if (row.value === null || row.value === "") {
    return row.value;
  }
  if (row.table === "account_goals") {
    return decryptName("account_goals", "label", row.id, row.value, RING);
  }
  if (row.table === "user_profiles.first_name") {
    return decryptName("user_profiles", "first_name", row.id, row.value, RING);
  }
  if (row.table === "view_accesses") {
    return decryptName("view_accesses", "email", row.id, row.value, RING);
  }
  if (row.table === "user_profiles.last_name") {
    return decryptName("user_profiles", "last_name", row.id, row.value, RING);
  }
  return row.table === "accounts"
    ? decryptName("accounts", "name", row.id, row.value, RING)
    : decryptName("mcp_tokens", "name", row.id, row.value, RING);
};

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "name encryption (real Postgres)",
  () => {
    let ds: DataSource;
    let runner: QueryRunner;
    let migrations: Array<MigrationClass> = [];

    beforeAll(async () => {
      migrations = await discoverMigrations();
    });

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("RAILWAY_ENVIRONMENT", "");
      vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
      vi.stubEnv("NAME_ENCRYPTION_KEY", KEY);
      vi.stubEnv("NAME_ENCRYPTION_MODE", "");
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations,
        synchronize: false,
      });
      await ds.initialize();
      // The backfill is staged outside src/migrations, so boot never runs it.
      await resetToMigrated(ds);
      runner = ds.createQueryRunner();
    });

    afterEach(async () => {
      vi.unstubAllEnvs();
      await runner?.release();
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const insertAccount = async (name: string, user = "user-a"): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance) VALUES ($1, $2, 'Current', 10) RETURNING id::text AS id`,
        [user, name],
      );
      return rows[0]?.id ?? "";
    };
    const insertGoal = async (accountId: string, label: string | null): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO account_goals (user_id, account_id, label) VALUES ('user-a', $1, $2) RETURNING id::text AS id`,
        [accountId, label],
      );
      return rows[0]?.id ?? "";
    };
    const insertToken = async (name: string): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO mcp_tokens (user_id, name, token_hash, token_prefix) VALUES ('user-a', $1, md5(random()::text), 'flmp_') RETURNING id::text AS id`,
        [name],
      );
      return rows[0]?.id ?? "";
    };

    /** A profile with both names; returns its row id. */
    const insertProfile = async (
      user: string,
      first: string | null,
      last: string | null,
    ): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO user_profiles (user_id, first_name, last_name) VALUES ($1, $2, $3) RETURNING id::text AS id`,
        [user, first, last],
      );
      return rows[0]?.id ?? "";
    };

    const insertAccess = async (email: string | null): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO view_accesses (giver_user_id, email, kind, parts, tax_years, ends_on, ended_on)
         VALUES ('user-a', $1, 'other', '{pay}', '{}', '2027-03-25', '2026-12-26') RETURNING id::text AS id`,
        [email],
      );
      return rows[0]?.id ?? "";
    };

    /** Seeds every literal the design lists and returns the plaintext by row (and column). */
    const seed = async (): Promise<Map<string, string | null>> => {
      const plain = new Map<string, string | null>();
      const a1 = await insertAccount(MULTIBYTE);
      const a2 = await insertAccount(NEAR_LOOKALIKE);
      const a3 = await insertAccount("");
      plain.set(a1, MULTIBYTE).set(a2, NEAR_LOOKALIKE).set(a3, "");
      plain.set(await insertGoal(a1, LONG_LABEL), LONG_LABEL);
      plain.set(await insertGoal(a2, null), null);
      plain.set(await insertToken("Claude desktop"), "Claude desktop");
      // A person's own names (owner, 25 December 2026): keyed by row and column, since one row
      // holds both.
      const p1 = await insertProfile("user-a", "Zoë", "O'Neill");
      const p2 = await insertProfile("user-b", null, "");
      plain.set(`${p1}.first_name`, "Zoë").set(`${p1}.last_name`, "O'Neill");
      plain.set(`${p2}.first_name`, null).set(`${p2}.last_name`, "");
      // The address typed for view-only access, and the row of a viewer whose account has gone.
      plain.set(await insertAccess("priya@example.co.uk"), "priya@example.co.uk");
      plain.set(await insertAccess(null), null);
      return plain;
    };

    const snapshot = async (): Promise<Snapshot> => {
      const rows: Snapshot = await ds.query(
        `SELECT 'accounts' AS "table", id::text AS id, name AS value, updated_at::text AS updated FROM accounts
       UNION ALL SELECT 'account_goals', id::text, label, updated_at::text FROM account_goals
       UNION ALL SELECT 'mcp_tokens', id::text, name, NULL FROM mcp_tokens
       UNION ALL SELECT 'user_profiles.first_name', id::text, first_name, updated_at::text FROM user_profiles
       UNION ALL SELECT 'user_profiles.last_name', id::text, last_name, updated_at::text FROM user_profiles
       UNION ALL SELECT 'view_accesses', id::text, email, updated_at::text FROM view_accesses
       ORDER BY 1, 2`,
      );
      return rows;
    };

    describe("EncryptNames1795770100000", () => {
      it("up encrypts every value under its row, keeps empty and null, and leaves updated_at", async () => {
        const plain = await seed();
        const before = await snapshot();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");

        await new EncryptNames1795770100000().up(runner);

        const after = await snapshot();
        expect(after.map((r) => [r.id, r.updated])).toEqual(before.map((r) => [r.id, r.updated]));
        expect(after.filter((r) => r.table.startsWith("user_profiles"))).toHaveLength(4);
        for (const row of after) {
          const column = row.table.startsWith("user_profiles.") ? row.table.slice(14) : null;
          const expected = plain.get(column ? `${row.id}.${column}` : row.id);
          if (expected === null || expected === "") {
            expect(row.value).toBe(expected);
          } else {
            expect(row.value).toMatch(FORMAT);
            expect(decrypted(row)).toBe(expected);
          }
        }
        // The 120-character 4-byte label fits now that the column is text.
        const [{ type }] = await ds.query(
          `SELECT data_type AS type FROM information_schema.columns WHERE table_name = 'account_goals' AND column_name = 'label'`,
        );
        expect(type).toBe("text");
      });

      it("a second up updates nothing", async () => {
        await seed();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await new EncryptNames1795770100000().up(runner);
        const once = await snapshot();
        await new EncryptNames1795770100000().up(runner);
        expect(await snapshot()).toEqual(once);
      });

      it("down restores each value byte for byte, and ignores plaintext written after up", async () => {
        await seed();
        const before = await snapshot();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await new EncryptNames1795770100000().up(runner);
        const lateId = await insertToken("Written after up in plaintext");

        await new EncryptNames1795770100000().down(runner);

        const after = await snapshot();
        expect(after.filter((r) => r.id !== lateId)).toEqual(before);
        expect(after.find((r) => r.id === lateId)?.value).toBe("Written after up in plaintext");
        const bytes = await ds.query(
          `SELECT encode(convert_to(label, 'UTF8'), 'hex') AS hex FROM account_goals WHERE label IS NOT NULL`,
        );
        expect(bytes).toEqual([{ hex: Buffer.from(LONG_LABEL, "utf8").toString("hex") }]);
      });

      it("is staged: boot does not run it and records no migration", async () => {
        expect(migrations.map((m) => m.name)).not.toContain("EncryptNames1795770100000");
        const recorded = await ds.query(
          `SELECT name FROM migrations WHERE name LIKE 'EncryptNames%'`,
        );
        expect(recorded).toEqual([]);
      });

      it("with the mode unset, up refuses before any row changes", async () => {
        await seed();
        const before = await snapshot();
        await expect(new EncryptNames1795770100000().up(runner)).rejects.toThrow(
          "EncryptNames refused: set NAME_ENCRYPTION_MODE to write first. Nothing was changed.",
        );
        expect(await snapshot()).toEqual(before);
      });

      it("resolves the key even with the mode unset, and throws when it is missing", async () => {
        await seed();
        const before = await snapshot();
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("NAME_ENCRYPTION_KEY", "");
        await expect(new EncryptNames1795770100000().up(runner)).rejects.toThrow(
          "NAME_ENCRYPTION_KEY must be set to at least 32 characters.",
        );
        expect(await snapshot()).toEqual(before);
      });

      it("treats upper-case hex as plaintext: up encrypts it and down leaves it alone", async () => {
        const upper = `v1:${"A".repeat(24)}:${"B".repeat(32)}:ABCD`;
        const id = await insertToken(upper);
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await new EncryptNames1795770100000().up(runner);
        const [encrypted] = await ds.query(`SELECT name FROM mcp_tokens WHERE id = $1`, [id]);
        expect(decryptName("mcp_tokens", "name", id, encrypted.name, RING)).toBe(upper);
        await new EncryptNames1795770100000().down(runner);
        const lateId = await insertToken(upper);
        await new EncryptNames1795770100000().down(runner);
        const rows: Array<{ id: string; name: string }> = await ds.query(
          `SELECT id::text AS id, name FROM mcp_tokens ORDER BY id`,
        );
        expect(rows.map((r) => r.name)).toEqual([upper, upper]);
        expect(rows.map((r) => r.id).sort()).toEqual([id, lateId].sort());
      });

      it("a missing key throws before any row changes", async () => {
        await seed();
        const before = await snapshot();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("NAME_ENCRYPTION_KEY", "");
        await expect(new EncryptNames1795770100000().up(runner)).rejects.toThrow(
          "NAME_ENCRYPTION_KEY must be set to at least 32 characters.",
        );
        expect(await snapshot()).toEqual(before);
      });

      it("ciphertext that does not decrypt aborts up before any row changes", async () => {
        await seed();
        await insertToken(UNDECRYPTABLE);
        const before = await snapshot();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await expect(new EncryptNames1795770100000().up(runner)).rejects.toThrow(
          "EncryptNames refused: 1 in mcp_tokens.name in the ciphertext format",
        );
        expect(await snapshot()).toEqual(before);
      });

      it("a wrong key aborts up and down before any row changes, never double-encrypting", async () => {
        await seed();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await new EncryptNames1795770100000().up(runner);
        const encrypted = await snapshot();
        vi.stubEnv("NAME_ENCRYPTION_KEY", OTHER_KEY);
        await expect(new EncryptNames1795770100000().up(runner)).rejects.toThrow(
          /refused: 2 in accounts\.name, 1 in account_goals\.label, 1 in mcp_tokens\.name/,
        );
        await expect(new EncryptNames1795770100000().down(runner)).rejects.toThrow(
          /EncryptNames down refused/,
        );
        expect(await snapshot()).toEqual(encrypted);
      });

      it("updates in batches of 500 across a keyset boundary", async () => {
        await ds.query(
          `INSERT INTO mcp_tokens (user_id, name, token_hash, token_prefix)
         SELECT 'user-b', 'Token ' || k, md5(k::text), 'flmp_' FROM generate_series(1, 1001) k`,
        );
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await new EncryptNames1795770100000().up(runner);
        const [{ plain }] = await ds.query(
          `SELECT count(*)::int AS plain FROM mcp_tokens WHERE name !~ '^v1:'`,
        );
        expect(plain).toBe(0);
      });
    });

    describe("WidenAccountGoalLabel1795770000000 down", () => {
      it("refuses while a label is longer than 120 characters, and narrows when all fit", async () => {
        const goal = await insertGoal(await insertAccount("A"), "x".repeat(121));
        await runner.startTransaction();
        await expect(new WidenAccountGoalLabel1795770000000().down(runner)).rejects.toThrow(
          "WidenAccountGoalLabel down refused: 1 account_goals.label values are longer than 120 characters",
        );
        await runner.rollbackTransaction();
        await ds.query(`UPDATE account_goals SET label = $1 WHERE id = $2`, [
          "x".repeat(120),
          goal,
        ]);
        await runner.startTransaction();
        await new WidenAccountGoalLabel1795770000000().down(runner);
        await runner.commitTransaction();
        const [{ len }] = await ds.query(
          `SELECT character_maximum_length AS len FROM information_schema.columns WHERE table_name = 'account_goals' AND column_name = 'label'`,
        );
        expect(len).toBe(120);
      });
    });

    const checks = async (): Promise<Array<{ name: string; valid: boolean }>> => {
      const rows: Array<{ name: string; valid: boolean }> = await ds.query(
        `SELECT conname AS name, convalidated AS valid FROM pg_constraint WHERE conname LIKE 'CHK_%_encrypted' ORDER BY conname`,
      );
      return rows;
    };

    describe("NameCiphertextChecks1795780000000 (deploy 2, staged)", () => {
      it("refuses with the mode unset, changing nothing", async () => {
        await insertAccount("Plain");
        await expect(new NameCiphertextChecks1795780000000().up(runner)).rejects.toThrow(
          "NameCiphertextChecks refused: set NAME_ENCRYPTION_MODE to strict (or write) first.",
        );
        expect(await checks()).toEqual([]);
      });

      it("sweeps plaintext written behind the backfill, validates, then refuses new plaintext", async () => {
        await seed();
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        await new EncryptNames1795770100000().up(runner);
        // An older build wrote this during the rollout, after the backfill passed.
        const late = await insertAccount("Late plaintext");
        vi.stubEnv("NAME_ENCRYPTION_MODE", "strict");

        await new NameCiphertextChecks1795780000000().up(runner);

        expect(await checks()).toEqual([
          { name: "CHK_account_goals_label_encrypted", valid: true },
          { name: "CHK_accounts_name_encrypted", valid: true },
          { name: "CHK_business_members_name_encrypted", valid: true },
          { name: "CHK_businesses_owner_name_encrypted", valid: true },
          { name: "CHK_mcp_tokens_name_encrypted", valid: true },
          { name: "CHK_plans_changes_encrypted", valid: true },
          { name: "CHK_plans_name_encrypted", valid: true },
          { name: "CHK_split_activity_what_encrypted", valid: true },
          { name: "CHK_split_costs_what_encrypted", valid: true },
          { name: "CHK_split_groups_name_encrypted", valid: true },
          { name: "CHK_split_links_token_encrypted", valid: true },
          { name: "CHK_split_people_name_encrypted", valid: true },
          { name: "CHK_user_profiles_first_name_encrypted", valid: true },
          { name: "CHK_user_profiles_last_name_encrypted", valid: true },
          { name: "CHK_view_accesses_email_encrypted", valid: true },
        ]);
        const [{ name }] = await ds.query(`SELECT name FROM accounts WHERE id = $1`, [late]);
        expect(decryptName("accounts", "name", late, name, RING)).toBe("Late plaintext");
        await expect(insertAccount("New plaintext")).rejects.toThrow(/CHK_accounts_name_encrypted/);
        await expect(insertToken("Plain token")).rejects.toThrow(/CHK_mcp_tokens_name_encrypted/);
        // Empty and null still pass.
        expect(await insertAccount("")).toMatch(/^[0-9a-f-]{36}$/);

        await new NameCiphertextChecks1795780000000().down(runner);
        expect(await checks()).toEqual([]);
      });

      it("undecryptable ciphertext aborts before any check is added", async () => {
        await insertToken(UNDECRYPTABLE);
        vi.stubEnv("NAME_ENCRYPTION_MODE", "strict");
        await expect(new NameCiphertextChecks1795780000000().up(runner)).rejects.toThrow(
          "NameCiphertextChecks refused: 1 in mcp_tokens.name",
        );
        expect(await checks()).toEqual([]);
      });
    });

    describe("NameEncryptionSubscriber (design 4.4)", () => {
      beforeEach(() => {
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
      });

      it("save then find returns plaintext, a raw select shows ciphertext, the returned entity holds plaintext", async () => {
        const repo = ds.getRepository(Account);
        const saved = await repo.save(
          repo.create({ userId: "user-a", name: MULTIBYTE, type: "Current", balance: 5 }),
        );
        expect(saved.name).toBe(MULTIBYTE);
        expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
        const [raw] = await ds.query(`SELECT name FROM accounts WHERE id = $1`, [saved.id]);
        expect(raw.name).toMatch(FORMAT);
        expect(decryptName("accounts", "name", saved.id, raw.name, RING)).toBe(MULTIBYTE);
        expect((await repo.findOneByOrFail({ id: saved.id })).name).toBe(MULTIBYTE);
        const viaBuilder = await repo
          .createQueryBuilder("a")
          .where("a.id = :id", { id: saved.id })
          .getOneOrFail();
        expect(viaBuilder.name).toBe(MULTIBYTE);

        saved.name = "Renamed";
        const resaved = await repo.save(saved);
        expect(resaved.name).toBe("Renamed");
        expect((await repo.findOneByOrFail({ id: saved.id })).name).toBe("Renamed");
      });

      it("keeps the id the caller supplies on insert", async () => {
        const repo = ds.getRepository(McpToken);
        const id = "5b2e9a41-0c3d-4e8f-9a1b-2c3d4e5f6a7b";
        await repo.insert({
          id,
          userId: "user-a",
          name: "Supplied id",
          tokenHash: "h1",
          tokenPrefix: "flmp_",
        });
        const [raw] = await ds.query(`SELECT name FROM mcp_tokens WHERE id = $1`, [id]);
        expect(decryptName("mcp_tokens", "name", id, raw.name, RING)).toBe("Supplied id");
      });

      it("repo.update of the label with no id throws and writes nothing, even pre-encrypted", async () => {
        const accountId = await insertAccount("Owner");
        const repo = ds.getRepository(AccountGoal);
        const goal = await repo.save(repo.create({ userId: "user-a", accountId, label: "First" }));
        const other = await repo.save(
          repo.create({ userId: "user-a", accountId: await insertAccount("Other"), label: "B" }),
        );
        const [before] = await ds.query(`SELECT label FROM account_goals WHERE id = $1`, [goal.id]);
        const message =
          "account_goals.label is updated without its row id; use save, or raw SQL with writeName.";

        await expect(repo.update({ id: goal.id }, { label: "Plain" })).rejects.toThrow(message);
        // Ciphertext for another row would pass a format check; without the id it is refused.
        const copied = encryptName("account_goals", "label", other.id, "Copied", RING);
        await expect(repo.update({ id: goal.id }, { label: copied })).rejects.toThrow(message);
        const own = encryptName("account_goals", "label", goal.id, "Second", RING);
        await expect(repo.update({ id: goal.id }, { label: own })).rejects.toThrow(message);
        const [unchanged] = await ds.query(`SELECT label FROM account_goals WHERE id = $1`, [
          goal.id,
        ]);
        expect(unchanged.label).toBe(before.label);
        expect((await repo.findOneByOrFail({ id: goal.id })).label).toBe("First");
      });

      it("save refuses ciphertext copied from another row", async () => {
        const repo = ds.getRepository(Account);
        const a = await repo.save(
          repo.create({ userId: "user-a", name: "A", type: "Current", balance: 1 }),
        );
        const b = await repo.save(
          repo.create({ userId: "user-a", name: "B", type: "Current", balance: 1 }),
        );
        const [rawA] = await ds.query(`SELECT name FROM accounts WHERE id = $1`, [a.id]);
        b.name = rawA.name;
        await expect(repo.save(b)).rejects.toThrow(
          "accounts.name did not decrypt: wrong key, another row or corrupted data.",
        );
        expect((await repo.findOneByOrFail({ id: b.id })).name).toBe("B");
      });

      it("a raw plaintext row still reads in write mode and throws in strict", async () => {
        const id = await insertAccount("Old plaintext");
        const repo = ds.getRepository(Account);
        expect((await repo.findOneByOrFail({ id })).name).toBe("Old plaintext");
        vi.stubEnv("NAME_ENCRYPTION_MODE", "strict");
        await expect(repo.findOneByOrFail({ id })).rejects.toThrow(
          "accounts.name holds plaintext, which strict mode refuses.",
        );
      });
    });
  },
);
