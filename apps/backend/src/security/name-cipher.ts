import {
  decryptBankingToken,
  encryptBankingToken,
  resolveNameKeyring,
} from "@flump/banking/server";
import type { BankingKeyring } from "@flump/banking/server";

/**
 * Field-level encryption of user-typed names (E36 H4, decision SD5; design
 * name-encryption-design.md with its section 6 review fixes). The only module that calls the name
 * keyring. Format and algorithm are the bank token ones: AES-256-GCM, 96-bit random IV, 128-bit
 * tag, `v<n>:<iv hex>:<tag hex>:<ct hex>`. The associated data binds each value to its row and
 * column, `name:<table>:<row id>:<column>`, so a value copied to another row, column or table does
 * not decrypt.
 *
 * Fail closed (review fix 1): a value in the ciphertext format that does not decrypt (an unknown key
 * version, a wrong key, another row's AAD or a flipped bit) is always an error, never plaintext. Only
 * a value that is not in the format at all is plaintext. Errors never carry a name, a ciphertext or
 * key material.
 *
 * The format is matched case-sensitively, lower-case hex only, as encryptName writes it and as the
 * backfill, the dry run and the deploy 2 CHECK constraints match it. The bank token parser in
 * packages/banking also accepts upper-case hex for bank token reads; a name in upper-case hex is
 * plaintext here. The API contract refuses typed names in this format, so no stored plaintext name
 * can look like ciphertext.
 */

/** The name ciphertext format: `v<n>:<24 hex>:<32 hex>:<hex>`, lower-case hex only. */
export const NAME_CIPHERTEXT_PATTERN = /^v([1-9][0-9]*):([0-9a-f]{24}):([0-9a-f]{32}):([0-9a-f]+)$/;

/** The key version of a value in the name ciphertext format, or null for anything else. */
export function nameCiphertextVersion(value: string): number | null {
  const match = NAME_CIPHERTEXT_PATTERN.exec(value);
  return match ? Number(match[1]) : null;
}

export const NAME_COLUMNS = {
  accounts: ["name"],
  account_goals: ["label"],
  mcp_tokens: ["name"],
  split_groups: ["name"],
  split_people: ["name"],
  split_costs: ["what"],
  split_activity: ["what"],
  split_links: ["token"],
  plans: ["name", "changes"],
  // A person's own first and last name (owner, 25 December 2026). Raw SQL readers (the household
  // partner name) select the row id with the value and decrypt with readName.
  user_profiles: ["first_name", "last_name"],
  // The address a person typed for somebody who may not use Flump (DPIA view-only access, R10).
  view_accesses: ["email"],
  businesses: ["owner_name"],
  business_members: ["name"],
} as const;

export type NameTable = keyof typeof NAME_COLUMNS;
export type NameColumn<T extends NameTable> = (typeof NAME_COLUMNS)[T][number];

/**
 * `NAME_ENCRYPTION_MODE`. Unset is "off": nothing is encrypted or decrypted, so a deploy without a
 * key behaves exactly as before. "write" encrypts every write and reads both forms; "strict" also
 * refuses plaintext on read (deploy 2, with the CHECK constraints).
 */
export type NameEncryptionMode = "off" | "write" | "strict";

export type NameCipherErrorCode =
  | "invalid_mode"
  | "unknown_column"
  | "missing_id"
  | "not_ciphertext"
  | "unknown_key_version"
  | "decrypt_failed"
  | "plaintext_in_strict";

/** A refused name operation. The message names the table and column only. */
export class NameCipherError extends Error {
  override readonly name = "NameCipherError";
  constructor(
    readonly code: NameCipherErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface NameCipherOptions {
  /** Defaults to `nameEncryptionMode(process.env)`. */
  mode?: NameEncryptionMode;
  /** Defaults to `resolveNameKeyring(process.env)`, resolved only when a value needs it. */
  keyring?: BankingKeyring;
}

/** Reads `NAME_ENCRYPTION_MODE`: unset or blank is "off"; anything but write or strict throws. */
export function nameEncryptionMode(env: Record<string, string | undefined>): NameEncryptionMode {
  const raw = env.NAME_ENCRYPTION_MODE?.trim().toLowerCase() ?? "";
  if (raw === "") {
    return "off";
  }
  if (raw === "write" || raw === "strict") {
    return raw;
  }
  throw new NameCipherError("invalid_mode", "NAME_ENCRYPTION_MODE must be write or strict.");
}

const COLUMNS_BY_TABLE: ReadonlyMap<string, ReadonlyArray<string>> = new Map(
  Object.entries(NAME_COLUMNS),
);

export function isNameTable(table: string): table is NameTable {
  return COLUMNS_BY_TABLE.has(table);
}

function checkColumn(table: string, column: string): void {
  if (!COLUMNS_BY_TABLE.get(table)?.includes(column)) {
    throw new NameCipherError("unknown_column", `${table}.${column} is not an encrypted name.`);
  }
}

function checkId(table: string, column: string, id: string | null | undefined): string {
  if (typeof id !== "string" || id === "") {
    throw new NameCipherError("missing_id", `${table}.${column} needs its row id to be encrypted.`);
  }
  return id;
}

/** The associated data for one value: `name:<table>:<row id>:<column>`. */
export function nameAad<T extends NameTable>(table: T, column: NameColumn<T>, id: string): string {
  checkColumn(table, column);
  return `name:${table}:${checkId(table, column, id)}:${column}`;
}

/**
 * Encrypts one name under the active key, bound to its row. The empty string stays empty: the
 * format needs at least one ciphertext digit, so an encrypted "" would not parse (design 2).
 */
export function encryptName<T extends NameTable>(
  table: T,
  column: NameColumn<T>,
  id: string,
  plain: string,
  keyring?: BankingKeyring,
): string {
  const aad = nameAad(table, column, id);
  if (plain === "") {
    return plain;
  }
  return encryptBankingToken(plain, { aad, keyring: keyring ?? resolveNameKeyring(process.env) });
}

/**
 * Decrypts one stored ciphertext bound to its row. Throws a NameCipherError when the value is not
 * in the format, its key version is not configured, or it fails its tag check (wrong key, another
 * row, column or table, or tampering).
 */
export function decryptName<T extends NameTable>(
  table: T,
  column: NameColumn<T>,
  id: string,
  stored: string,
  keyring?: BankingKeyring,
): string {
  const aad = nameAad(table, column, id);
  const version = nameCiphertextVersion(stored);
  if (version === null) {
    throw new NameCipherError(
      "not_ciphertext",
      `${table}.${column} is not in the encrypted format.`,
    );
  }
  const ring = keyring ?? resolveNameKeyring(process.env);
  if (!ring.keys.has(version)) {
    throw new NameCipherError(
      "unknown_key_version",
      `${table}.${column} uses name key version ${version}, which is not configured.`,
    );
  }
  try {
    return decryptBankingToken(stored, { aad, keyring: ring });
  } catch {
    throw new NameCipherError(
      "decrypt_failed",
      `${table}.${column} did not decrypt: wrong key, another row or corrupted data.`,
    );
  }
}

/**
 * The value to show for a stored name. Off: unchanged. Null and "" pass through. A value in the
 * ciphertext format must decrypt under this row, or this throws. Anything else is plaintext, kept
 * in write mode and refused in strict mode.
 */
export function readName<T extends NameTable>(
  table: T,
  column: NameColumn<T>,
  id: string | null | undefined,
  stored: string | null,
  options: NameCipherOptions = {},
): string | null {
  checkColumn(table, column);
  const mode = options.mode ?? nameEncryptionMode(process.env);
  if (mode === "off" || stored === null || stored === "") {
    return stored;
  }
  const rowId = checkId(table, column, id);
  if (nameCiphertextVersion(stored) !== null) {
    return decryptName(table, column, rowId, stored, options.keyring);
  }
  if (mode === "strict") {
    throw new NameCipherError(
      "plaintext_in_strict",
      `${table}.${column} holds plaintext, which strict mode refuses.`,
    );
  }
  return stored;
}

/**
 * The value to store for a name. Off: unchanged. Null and "" pass through. A value in the
 * ciphertext format must already be ciphertext for this row, and is kept as it is (review fix 3);
 * one that does not decrypt (an unknown key version, a wrong key, another row's value or a typed
 * lookalike) throws and is never encrypted again, so a wrong key cannot double-encrypt a name.
 * Anything else is plaintext and is encrypted.
 */
export function writeName<T extends NameTable>(
  table: T,
  column: NameColumn<T>,
  id: string | null | undefined,
  plain: string | null,
  options: NameCipherOptions = {},
): string | null {
  checkColumn(table, column);
  const mode = options.mode ?? nameEncryptionMode(process.env);
  if (mode === "off" || plain === null || plain === "") {
    return plain;
  }
  const rowId = checkId(table, column, id);
  const keyring = options.keyring ?? resolveNameKeyring(process.env);
  if (nameCiphertextVersion(plain) !== null) {
    // Fail closed: throws unless this is ciphertext for this row under a configured key.
    decryptName(table, column, rowId, plain, keyring);
    return plain;
  }
  return encryptName(table, column, rowId, plain, keyring);
}
