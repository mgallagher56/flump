// Support for the E36 H4 name encryption migrations (EncryptNames1795770100000 and the deploy 2
// constraint migration NameCiphertextChecks1795780000000), the dry run
// (scripts/name-encryption-dry-run.ts) and scripts/ops/seed-synthetic.ts. It lives outside
// src/migrations because TypeORM loads every exported function in that folder as a migration.
//
// Frozen on purpose, as EncryptTaxReceipts1795200000000 keeps its own copy: a migration must keep
// meaning what it meant, and the TypeORM CLI and the repo scripts run without the workspace packages
// built, so this uses node:crypto only. The format, key derivation, AAD and keyring rules must stay
// byte-for-byte those of packages/banking/src/server/crypto.ts and security/name-cipher.ts;
// name-encryption-sweep.spec.ts checks each direction against them.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** The protected columns, in the order the migrations visit them. */
export const NAME_TARGETS = [
  { table: "accounts", column: "name" },
  { table: "account_goals", column: "label" },
  { table: "mcp_tokens", column: "name" },
  { table: "split_groups", column: "name" },
  { table: "split_people", column: "name" },
  { table: "split_costs", column: "what" },
  { table: "split_activity", column: "what" },
  { table: "split_links", column: "token" },
  { table: "plans", column: "name" },
  { table: "plans", column: "changes" },
  { table: "user_profiles", column: "first_name" },
  { table: "user_profiles", column: "last_name" },
  { table: "view_accesses", column: "email" },
  { table: "businesses", column: "owner_name" },
  { table: "business_members", column: "name" },
] as const;

export type NameTarget = (typeof NAME_TARGETS)[number];

/** The ciphertext format as a Postgres regular expression (lower-case hex, as Flump writes it). */
export const CIPHERTEXT_SQL_PATTERN = "^v[1-9][0-9]*:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$";
const CIPHERTEXT_PATTERN = /^v([1-9][0-9]*):([0-9a-f]{24}):([0-9a-f]{32}):([0-9a-f]+)$/;

const DEFAULT_DEV_NAME_KEY = "flump_default_dev_name_encryption_key_32_bytes_long!";
const MIN_KEY_LENGTH = 32;

export interface FrozenNameKeyring {
  activeVersion: number;
  keys: ReadonlyMap<number, string>;
}

export type FrozenNameMode = "off" | "write" | "strict";

/** NAME_ENCRYPTION_MODE as name-cipher.ts reads it. */
export function frozenNameMode(env: Record<string, string | undefined>): FrozenNameMode {
  const raw = env.NAME_ENCRYPTION_MODE?.trim().toLowerCase() ?? "";
  if (raw === "") {
    return "off";
  }
  if (raw === "write" || raw === "strict") {
    return raw;
  }
  throw new Error("NAME_ENCRYPTION_MODE must be write or strict.");
}

/**
 * The name keyring with the rules of resolveNameKeyring: `NAME_ENCRYPTION_KEYS` (`<version>:<secret>`
 * list, first active) or `NAME_ENCRYPTION_KEY` as version 1; at least 32 characters and required
 * outside development and test and on any Railway service. Messages never carry key material.
 */
export function resolveFrozenNameKeyring(
  env: Record<string, string | undefined>,
): FrozenNameKeyring {
  const strict =
    (env.NODE_ENV !== "development" && env.NODE_ENV !== "test") || Boolean(env.RAILWAY_ENVIRONMENT);
  const raw = env.NAME_ENCRYPTION_KEYS?.trim();
  if (!raw) {
    const configured = env.NAME_ENCRYPTION_KEY;
    if (!strict) {
      return { activeVersion: 1, keys: new Map([[1, configured || DEFAULT_DEV_NAME_KEY]]) };
    }
    if (!configured || configured.length < MIN_KEY_LENGTH) {
      throw new Error(`NAME_ENCRYPTION_KEY must be set to at least ${MIN_KEY_LENGTH} characters.`);
    }
    return { activeVersion: 1, keys: new Map([[1, configured]]) };
  }
  const keys = new Map<number, string>();
  let activeVersion: number | undefined;
  for (const [index, part] of raw.split(",").entries()) {
    const entry = part.trim();
    const position = index + 1;
    const sep = entry.indexOf(":");
    if (sep <= 0) {
      throw new Error(
        `NAME_ENCRYPTION_KEYS entry ${position} must be in the form <version>:<secret>.`,
      );
    }
    const versionText = entry.slice(0, sep).trim();
    const secret = entry.slice(sep + 1).trim();
    if (!/^[1-9][0-9]*$/.test(versionText)) {
      throw new Error(
        `NAME_ENCRYPTION_KEYS entry ${position} must start with a positive integer version.`,
      );
    }
    const version = Number(versionText);
    if (!Number.isSafeInteger(version)) {
      throw new Error(`NAME_ENCRYPTION_KEYS entry ${position} has a version that is too large.`);
    }
    if (!secret) {
      throw new Error(`NAME_ENCRYPTION_KEYS entry ${position} has an empty secret.`);
    }
    if (keys.has(version)) {
      throw new Error(`NAME_ENCRYPTION_KEYS lists version ${version} more than once.`);
    }
    if (strict && secret.length < MIN_KEY_LENGTH) {
      throw new Error(
        `NAME_ENCRYPTION_KEYS version ${version} must be at least ${MIN_KEY_LENGTH} characters.`,
      );
    }
    keys.set(version, secret);
    activeVersion ??= version;
  }
  return { activeVersion: activeVersion ?? 1, keys };
}

const aadFor = (target: NameTarget, id: string): Buffer =>
  Buffer.from(`name:${target.table}:${id}:${target.column}`, "utf8");

const keyFor = (secret: string): Buffer => createHash("sha256").update(secret).digest();

/** Encrypts one non-empty name under the active key, bound to its row and column. */
export function frozenEncryptName(
  target: NameTarget,
  id: string,
  plain: string,
  ring: FrozenNameKeyring,
): string {
  if (!id) {
    throw new Error(`${target.table}.${target.column} needs its row id to be encrypted.`);
  }
  if (plain === "") {
    return plain;
  }
  const secret = ring.keys.get(ring.activeVersion);
  if (!secret) {
    throw new Error(`No name key is configured for version ${ring.activeVersion}.`);
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(secret), iv, { authTagLength: 16 });
  cipher.setAAD(aadFor(target, id));
  const ct = cipher.update(plain, "utf8", "hex") + cipher.final("hex");
  return `v${ring.activeVersion}:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${ct}`;
}

/** The key version of a value in the ciphertext format, or null for anything else. */
export function ciphertextVersion(value: string): number | null {
  const match = CIPHERTEXT_PATTERN.exec(value);
  return match ? Number(match[1]) : null;
}

export type NameValueState =
  | { kind: "empty" }
  | { kind: "plaintext" }
  | { kind: "ciphertext"; version: number; plain: string }
  | { kind: "undecryptable"; version: number; reason: "unknown_key_version" | "decrypt_failed" };

/**
 * What a stored value is (review fix 1): null and "" are empty; a value outside the format is
 * plaintext; a value in the format either decrypts under its row or is undecryptable, never
 * plaintext.
 */
export function classifyName(
  target: NameTarget,
  id: string,
  value: string | null,
  ring: FrozenNameKeyring,
): NameValueState {
  if (value === null || value === "") {
    return { kind: "empty" };
  }
  const match = CIPHERTEXT_PATTERN.exec(value);
  if (!match) {
    return { kind: "plaintext" };
  }
  const [, versionText = "", ivHex = "", tagHex = "", ctHex = ""] = match;
  const version = Number(versionText);
  const secret = ring.keys.get(version);
  if (!secret) {
    return { kind: "undecryptable", version, reason: "unknown_key_version" };
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFor(secret), Buffer.from(ivHex, "hex"), {
      authTagLength: 16,
    });
    decipher.setAAD(aadFor(target, id));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const plain = decipher.update(ctHex, "hex", "utf8") + decipher.final("utf8");
    return { kind: "ciphertext", version, plain };
  } catch {
    return { kind: "undecryptable", version, reason: "decrypt_failed" };
  }
}

/** One result row as Postgres returns it for these queries. */
type SqlRow = Readonly<Record<string, string | number | boolean | null>>;

/** The part of a TypeORM QueryRunner the sweep needs. */
export interface SweepRunner {
  query(sql: string, params?: Array<unknown>): Promise<ReadonlyArray<SqlRow>>;
  startTransaction(): Promise<void>;
  commitTransaction(): Promise<void>;
  rollbackTransaction(): Promise<void>;
}

const SWEEP_BATCH_SIZE = 500;

interface StoredRow {
  id: string;
  value: string | null;
}

/** Keyset batches by id over one column, each batch read on its own. */
async function* batches(
  runner: Pick<SweepRunner, "query">,
  target: NameTarget,
  batchSize: number,
): AsyncGenerator<Array<StoredRow>> {
  let after: string | null = null;
  for (;;) {
    const rows: Array<StoredRow> = (
      await runner.query(
        `SELECT "id"::text AS "id", "${target.column}" AS "value" FROM "${target.table}"
          WHERE ($1::uuid IS NULL OR "id" > $1::uuid)
          ORDER BY "id" LIMIT ${batchSize}`,
        [after],
      )
    ).map((row) => ({
      id: String(row.id),
      value: typeof row.value === "string" ? row.value : null,
    }));
    if (rows.length === 0) {
      return;
    }
    yield rows;
    if (rows.length < batchSize) {
      return;
    }
    after = rows.at(-1)?.id ?? null;
  }
}

/** Values in the ciphertext format that do not decrypt, per column. Empty when all is well. */
export async function findUndecryptable(
  runner: Pick<SweepRunner, "query">,
  ring: FrozenNameKeyring,
  batchSize = SWEEP_BATCH_SIZE,
): Promise<Array<{ target: NameTarget; count: number }>> {
  const found: Array<{ target: NameTarget; count: number }> = [];
  for (const target of NAME_TARGETS) {
    let count = 0;
    for await (const rows of batches(runner, target, batchSize)) {
      for (const row of rows) {
        if (classifyName(target, row.id, row.value, ring).kind === "undecryptable") {
          count += 1;
        }
      }
    }
    if (count > 0) {
      found.push({ target, count });
    }
  }
  return found;
}

/** Throws, naming columns and counts only, when any ciphertext does not decrypt. */
export function refuseUndecryptable(
  label: string,
  found: Array<{ target: NameTarget; count: number }>,
): void {
  if (found.length === 0) {
    return;
  }
  const where = found.map((f) => `${f.count} in ${f.target.table}.${f.target.column}`).join(", ");
  throw new Error(
    `${label} refused: ${where} in the ciphertext format but not decrypting with the configured NAME_ENCRYPTION_KEYS versions. Check the key; nothing was changed.`,
  );
}

export type SweepDirection = "encrypt" | "decrypt";

/**
 * Encrypts every plaintext value (or decrypts every ciphertext value) in keyset batches, one short
 * transaction a batch. Each update is `WHERE "id" = <id> AND "<col>" = <old value>`, so a rename
 * that lands meanwhile is never overwritten. Raw SQL leaves `updated_at` alone, so ETags hold.
 * Rows already in the target form are skipped, so a second run updates nothing. Ciphertext that
 * does not decrypt throws (callers check first with findUndecryptable, so this only catches a value
 * written between the check and its batch). Returns the rows updated per table.
 */
export async function sweepNames(
  runner: SweepRunner,
  ring: FrozenNameKeyring,
  direction: SweepDirection,
  batchSize = SWEEP_BATCH_SIZE,
): Promise<Record<NameTarget["table"], number>> {
  const updated: Record<NameTarget["table"], number> = {
    accounts: 0,
    account_goals: 0,
    mcp_tokens: 0,
    split_groups: 0,
    split_people: 0,
    split_costs: 0,
    split_activity: 0,
    split_links: 0,
    plans: 0,
    user_profiles: 0,
    view_accesses: 0,
    businesses: 0,
    business_members: 0,
  };
  for (const target of NAME_TARGETS) {
    for await (const rows of batches(runner, target, batchSize)) {
      const changes: Array<{ id: string; old: string; next: string }> = [];
      for (const row of rows) {
        const value = row.value ?? "";
        const state = classifyName(target, row.id, value, ring);
        if (state.kind === "undecryptable") {
          refuseUndecryptable(`Name ${direction}ion`, [{ target, count: 1 }]);
        }
        if (direction === "encrypt" && state.kind === "plaintext") {
          changes.push({
            id: row.id,
            old: value,
            next: frozenEncryptName(target, row.id, value, ring),
          });
        } else if (direction === "decrypt" && state.kind === "ciphertext") {
          changes.push({ id: row.id, old: value, next: state.plain });
        }
      }
      if (changes.length === 0) {
        continue;
      }
      await runner.startTransaction();
      try {
        const result = await runner.query(
          `WITH "changed" AS (
             UPDATE "${target.table}" t SET "${target.column}" = v."next"
               FROM unnest($1::uuid[], $2::text[], $3::text[]) AS v("id", "old", "next")
              WHERE t."id" = v."id" AND t."${target.column}" = v."old"
             RETURNING 1)
           SELECT count(*)::int AS "n" FROM "changed"`,
          [changes.map((c) => c.id), changes.map((c) => c.old), changes.map((c) => c.next)],
        );
        await runner.commitTransaction();
        updated[target.table] += Number(result[0]?.n ?? 0);
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      }
    }
  }
  return updated;
}

/** Counts for one column. Never a name or an id. */
export interface NameColumnCounts {
  column: string;
  rows: number;
  empty: number;
  plaintext: number;
  /** Values in the ciphertext format, per key version (decryption not checked). */
  ciphertextByVersion: Record<string, number>;
  /** Longest stored value, in characters. */
  longest: number;
  /** With verify: values in the format that do not decrypt with the configured keys. */
  undecryptable?: number;
}

/** The dry run's counts. With a keyring, every value in the format is also decrypted. */
export async function countNames(
  runner: Pick<SweepRunner, "query">,
  ring: FrozenNameKeyring | null,
  batchSize = SWEEP_BATCH_SIZE,
): Promise<Array<NameColumnCounts>> {
  const out: Array<NameColumnCounts> = [];
  for (const target of NAME_TARGETS) {
    const counts: NameColumnCounts = {
      column: `${target.table}.${target.column}`,
      rows: 0,
      empty: 0,
      plaintext: 0,
      ciphertextByVersion: {},
      longest: 0,
    };
    if (ring) {
      counts.undecryptable = 0;
    }
    for await (const rows of batches(runner, target, batchSize)) {
      for (const row of rows) {
        counts.rows += 1;
        const value = row.value ?? "";
        counts.longest = Math.max(counts.longest, Array.from(value).length);
        if (value === "") {
          counts.empty += 1;
          continue;
        }
        const version = ciphertextVersion(value);
        if (version === null) {
          counts.plaintext += 1;
          continue;
        }
        counts.ciphertextByVersion[`v${version}`] =
          (counts.ciphertextByVersion[`v${version}`] ?? 0) + 1;
        if (ring && classifyName(target, row.id, value, ring).kind === "undecryptable") {
          counts.undecryptable = (counts.undecryptable ?? 0) + 1;
        }
      }
    }
    out.push(counts);
  }
  return out;
}

/** The dry run report: one line per column, counts only. */
export function describeNameCounts(counts: Array<NameColumnCounts>): string {
  return counts
    .map((c) => {
      const versions = Object.entries(c.ciphertextByVersion)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([v, n]) => `${v}=${n}`)
        .join(" ");
      const verify = c.undecryptable === undefined ? "" : ` undecryptable=${c.undecryptable}`;
      return `${c.column}: rows=${c.rows} empty=${c.empty} plaintext=${c.plaintext} ciphertext=[${versions}] longest=${c.longest}${verify}`;
    })
    .join("\n");
}
