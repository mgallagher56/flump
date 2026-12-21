import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits for GCM
const AUTH_TAG_LENGTH = 16; // 128 bits

const DEFAULT_DEV_KEY = "flump_default_dev_banking_encryption_key_32_bytes!";
const DEFAULT_DEV_RECEIPT_KEY = "flump_default_dev_receipt_encryption_key_32_bytes!";
const DEFAULT_DEV_NAME_KEY = "flump_default_dev_name_encryption_key_32_bytes_long!";

const KEY_ENV_VAR = "BANKING_TOKEN_ENCRYPTION_KEY";
const KEYS_ENV_VAR = "BANKING_TOKEN_ENCRYPTION_KEYS";
const RECEIPT_KEY_ENV_VAR = "RECEIPT_ENCRYPTION_KEY";
const RECEIPT_KEYS_ENV_VAR = "RECEIPT_ENCRYPTION_KEYS";
const NAME_KEY_ENV_VAR = "NAME_ENCRYPTION_KEY";
const NAME_KEYS_ENV_VAR = "NAME_ENCRYPTION_KEYS";
const MIN_KEY_LENGTH = 32;

const DEFAULT_KEY_VERSION = 1;

const VERSIONED_TOKEN_PATTERN = /^v([1-9][0-9]*):([0-9a-f]{24}):([0-9a-f]{32}):([0-9a-f]+)$/i;

/**
 * Strict unless NODE_ENV is explicitly development or test AND the process is not on Railway
 * (SEC-A, finding S3): a Railway service never uses the committed development key, whatever its
 * NODE_ENV. The same rule as the dev auth bypass and the tombstone key in apps/backend.
 */
function isStrictEnv(env: Record<string, string | undefined>): boolean {
  const nodeEnv = env.NODE_ENV;
  return (nodeEnv !== "development" && nodeEnv !== "test") || Boolean(env.RAILWAY_ENVIRONMENT);
}

function resolveSecretKey(
  env: Record<string, string | undefined>,
  keyEnvVar: string,
  defaultDevKey: string,
): string {
  const configured = env[keyEnvVar];
  const strict = isStrictEnv(env);

  if (!strict) {
    return configured || defaultDevKey;
  }

  if (!configured || configured.length < MIN_KEY_LENGTH) {
    throw new Error(`${keyEnvVar} must be set to at least ${MIN_KEY_LENGTH} characters.`);
  }
  return configured;
}

/**
 * Resolves the banking token encryption secret. Outside `development` and `test`
 * (including when NODE_ENV is unset), and on any Railway service, a key of at least 32
 * characters is required;
 * otherwise the committed development default is used when the variable is unset.
 * Error messages never include key material.
 */
export function resolveBankingKey(env: Record<string, string | undefined>): string {
  return resolveSecretKey(env, KEY_ENV_VAR, DEFAULT_DEV_KEY);
}

/**
 * Resolves the receipt encryption secret (SEC-D, finding L4). Same strictness rules as
 * `resolveBankingKey`: required (>= 32 chars) outside `development`/`test` and on Railway.
 */
export function resolveReceiptKey(env: Record<string, string | undefined>): string {
  return resolveSecretKey(env, RECEIPT_KEY_ENV_VAR, DEFAULT_DEV_RECEIPT_KEY);
}

/** A set of versioned secrets. `activeVersion` encrypts; every version in `keys` can decrypt. */
export interface BankingKeyring {
  activeVersion: number;
  keys: ReadonlyMap<number, string>;
}

/** Builds a single-key keyring. Intended for tests and callers holding one secret. */
export function keyringFromSecret(secret: string, version = 1): BankingKeyring {
  if (!Number.isInteger(version) || version < 1) {
    throw new Error("Banking key version must be a positive integer.");
  }
  return { activeVersion: version, keys: new Map([[version, secret]]) };
}

function resolveVersionedKeyring(
  env: Record<string, string | undefined>,
  keysEnvVar: string,
  keyEnvVar: string,
  defaultDevKey: string,
): BankingKeyring {
  const raw = env[keysEnvVar]?.trim();
  if (!raw) {
    return keyringFromSecret(resolveSecretKey(env, keyEnvVar, defaultDevKey), DEFAULT_KEY_VERSION);
  }

  const strict = isStrictEnv(env);
  const keys = new Map<number, string>();
  let activeVersion: number | undefined;

  for (const [i, rawEntry] of raw.split(",").entries()) {
    const entry = rawEntry.trim();
    const position = i + 1;
    const sep = entry.indexOf(":");
    if (sep <= 0) {
      throw new Error(`${keysEnvVar} entry ${position} must be in the form <version>:<secret>.`);
    }
    const versionText = entry.slice(0, sep).trim();
    const secret = entry.slice(sep + 1).trim();
    if (!/^[1-9][0-9]*$/.test(versionText)) {
      throw new Error(
        `${keysEnvVar} entry ${position} must start with a positive integer version.`,
      );
    }
    const version = Number(versionText);
    if (!Number.isSafeInteger(version)) {
      throw new Error(`${keysEnvVar} entry ${position} has a version that is too large.`);
    }
    if (!secret) {
      throw new Error(`${keysEnvVar} entry ${position} has an empty secret.`);
    }
    if (keys.has(version)) {
      throw new Error(`${keysEnvVar} lists version ${version} more than once.`);
    }
    if (strict && secret.length < MIN_KEY_LENGTH) {
      throw new Error(
        `${keysEnvVar} version ${version} must be at least ${MIN_KEY_LENGTH} characters.`,
      );
    }
    keys.set(version, secret);
    activeVersion ??= version;
  }
  // Unreachable: a non-empty value has at least one entry, and each entry either throws or sets it.
  if (activeVersion === undefined) {
    throw new Error(`${keysEnvVar} lists no keys.`);
  }

  return { activeVersion, keys };
}

/**
 * Resolves the banking keyring. `BANKING_TOKEN_ENCRYPTION_KEYS` is an optional comma-separated
 * list of `<version>:<secret>` entries; the first entry is the active (encrypting) key. When it is
 * unset or empty, the keyring holds `resolveBankingKey(env)` as version 1. In strict mode every
 * secret must be at least 32 characters. Error messages never include key material.
 */
export function resolveBankingKeyring(env: Record<string, string | undefined>): BankingKeyring {
  return resolveVersionedKeyring(env, KEYS_ENV_VAR, KEY_ENV_VAR, DEFAULT_DEV_KEY);
}

/** 32 bytes as hex (`openssl rand -hex 32`). */
const HEX_32_BYTES = /^[0-9a-f]{64}$/i;
/**
 * 32 bytes as base64 or base64url (`openssl rand -base64 32`): 43 characters, then optional `=`.
 * 43 characters hold 258 bits, so the last one carries the final 4 bits and two zero bits: its
 * alphabet index is a multiple of 4.
 */
const BASE64_32_BYTES = /^(?:[A-Za-z0-9+/]{42}|[A-Za-z0-9_-]{42})[AEIMQUYcgkosw048]=?$/;

/** True when a secret looks like 32 generated random bytes: 64 hex characters or base64 of 32 bytes. */
export function looksLikeGeneratedKey(secret: string): boolean {
  const s = secret.trim();
  return HEX_32_BYTES.test(s) || BASE64_32_BYTES.test(s);
}

/** A configured banking key that works but is not in the generated form. Names only, no secret. */
export interface BankingKeyFormatWarning {
  variable: string;
  version: number;
}

/**
 * The configured banking keys (E3 D-11) that are accepted but are not 32 generated random bytes,
 * for a warning at boot. Never refuses anything: a key the resolvers accept today keeps booting.
 * Only configured values are checked (the development default is not); an invalid list is left to
 * `resolveBankingKeyring`, which refuses it at boot. Carries the variable and version only.
 */
export function bankingKeyFormatWarnings(
  env: Record<string, string | undefined>,
): Array<BankingKeyFormatWarning> {
  if (env[KEYS_ENV_VAR]?.trim()) {
    let keyring: BankingKeyring;
    try {
      keyring = resolveBankingKeyring(env);
    } catch {
      return [];
    }
    return [...keyring.keys]
      .filter(([, secret]) => !looksLikeGeneratedKey(secret))
      .map(([version]) => ({ variable: KEYS_ENV_VAR, version }));
  }
  const single = env[KEY_ENV_VAR];
  if (single && !looksLikeGeneratedKey(single)) {
    return [{ variable: KEY_ENV_VAR, version: DEFAULT_KEY_VERSION }];
  }
  return [];
}

/** The boot log line for one warning: what form is expected and where rotation is described. */
export function bankingKeyFormatWarningMessage(warning: BankingKeyFormatWarning): string {
  return `${warning.variable} key version ${warning.version} is not 32 generated random bytes (expected 64 hex characters from "openssl rand -hex 32", or base64 of 32 bytes). It still works; rotate to a generated key as in docs/runbooks/bank-token-key-rotation.md.`;
}

/**
 * Resolves the receipt encryption keyring (SEC-D, finding L4). Uses `RECEIPT_ENCRYPTION_KEYS`
 * or falls back to `resolveReceiptKey(env)` as version 1.
 */
export function resolveReceiptKeyring(env: Record<string, string | undefined>): BankingKeyring {
  return resolveVersionedKeyring(
    env,
    RECEIPT_KEYS_ENV_VAR,
    RECEIPT_KEY_ENV_VAR,
    DEFAULT_DEV_RECEIPT_KEY,
  );
}

/**
 * Resolves the name encryption keyring (E36 H4, decision SD5): account names, goal labels and MCP
 * token names. A third keyring, apart from bank tokens and receipts, so a leaked key for one never
 * opens the others. Uses `NAME_ENCRYPTION_KEYS` or falls back to `NAME_ENCRYPTION_KEY` as version 1,
 * with the same strict rules as the receipt keyring: at least 32 characters, required outside
 * `development` and `test` and on any Railway service. Error messages never include key material.
 */
export function resolveNameKeyring(env: Record<string, string | undefined>): BankingKeyring {
  return resolveVersionedKeyring(env, NAME_KEYS_ENV_VAR, NAME_KEY_ENV_VAR, DEFAULT_DEV_NAME_KEY);
}

function deriveKey(secret: string): Buffer {
  // SHA-256 guarantees a strict 32-byte key.
  return createHash("sha256").update(secret).digest();
}

function keyForVersion(keyring: BankingKeyring, version: number): Buffer {
  const secret = keyring.keys.get(version);
  if (!secret) {
    throw new Error(`No banking token key is configured for version ${version}.`);
  }
  return deriveKey(secret);
}

export interface BankingCryptoOptions {
  /** Associated data bound to the ciphertext (for example a connection id and field name). */
  aad?: string;
  /** Keyring to use. Defaults to `resolveBankingKeyring(process.env)`. */
  keyring?: BankingKeyring;
}

interface ParsedToken {
  version: number;
  ivHex: string;
  tagHex: string;
  ctHex: string;
}

function parseToken(token: string): ParsedToken | null {
  if (!token || typeof token !== "string") {
    return null;
  }
  const v = VERSIONED_TOKEN_PATTERN.exec(token);
  if (!v) {
    return null;
  }
  const [, versionText, ivHex, tagHex, ctHex] = v;
  // The pattern's four groups are all required, so a match always has them.
  if (
    versionText === undefined ||
    ivHex === undefined ||
    tagHex === undefined ||
    ctHex === undefined
  ) {
    return null;
  }
  return {
    version: Number(versionText),
    ivHex,
    tagHex,
    ctHex,
  };
}

/**
 * Encrypts a plaintext string with AES-256-GCM under the active key, returning
 * `v<version>:<ivHex>:<tagHex>:<ctHex>`. When `aad` is given it must be supplied again to decrypt.
 */
export function encryptBankingToken(plaintext: string, options: BankingCryptoOptions = {}): string {
  const keyring = options.keyring ?? resolveBankingKeyring(process.env);
  const version = keyring.activeVersion;
  const key = keyForVersion(keyring, version);
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  if (options.aad !== undefined) {
    cipher.setAAD(Buffer.from(options.aad, "utf8"));
  }

  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag().toString("hex");

  return `v${version}:${iv.toString("hex")}:${tag}:${encrypted}`;
}

/**
 * Decrypts a token in the versioned `v<version>:iv:tag:ciphertext` format (S4: unprefixed legacy
 * tokens are refused). Throws on a malformed or unprefixed token, an unknown key version, a wrong
 * key, mismatched AAD or tampering.
 */
export function decryptBankingToken(token: string, options: BankingCryptoOptions = {}): string {
  const parsed = parseToken(token);
  if (!parsed) {
    throw new Error(
      'Invalid encrypted banking token format. Expected "v<version>:iv:tag:ciphertext".',
    );
  }

  const keyring = options.keyring ?? resolveBankingKeyring(process.env);
  const key = keyForVersion(keyring, parsed.version);
  const iv = Buffer.from(parsed.ivHex, "hex");
  const tag = Buffer.from(parsed.tagHex, "hex");

  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  if (options.aad !== undefined) {
    decipher.setAAD(Buffer.from(options.aad, "utf8"));
  }
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(parsed.ctHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

/**
 * The key version of a string in the versioned `v<version>:iv:tag:ciphertext` format, or null when
 * the string is not in that format. The one parser for every keyring.
 */
export function encryptedTokenVersion(token: string): number | null {
  return parseToken(token)?.version ?? null;
}

/** Checks whether a string is in the versioned `v<version>:iv:tag:ciphertext` encrypted format. */
export function isEncryptedToken(token: string): boolean {
  return parseToken(token) !== null;
}

/**
 * True when a versioned encrypted token was written under a key version that is not the active
 * one. Non-encrypted or unprefixed input returns false.
 */
export function bankingTokenNeedsReencrypt(token: string, keyring?: BankingKeyring): boolean {
  const parsed = parseToken(token);
  if (!parsed) {
    return false;
  }
  const ring = keyring ?? resolveBankingKeyring(process.env);
  return parsed.version !== ring.activeVersion;
}

/**
 * Decrypts a banking token, throwing if a non-empty token cannot be decrypted
 * (not in encrypted format, unknown key version, wrong key, wrong AAD or tampered). Empty input
 * is returned unchanged. Errors never include the token, ciphertext, plaintext or key.
 */
export function safeDecryptBankingToken(token: string, options: BankingCryptoOptions = {}): string {
  if (!token) {
    return token;
  }
  const parsed = parseToken(token);
  if (!parsed) {
    throw new Error("Banking token is not in the encrypted format.");
  }

  const keyring = options.keyring ?? resolveBankingKeyring(process.env);
  if (!keyring.keys.has(parsed.version)) {
    throw new Error(
      `Failed to decrypt banking token: key version ${parsed.version} is not configured.`,
    );
  }

  try {
    return decryptBankingToken(token, { ...options, keyring });
  } catch {
    throw new Error("Failed to decrypt banking token: wrong key or corrupted data.");
  }
}

/** Associated data binding a receipt ciphertext to its tax record id (SEC-D, finding L4). */
export function receiptAad(recordId: string): string {
  if (!recordId) {
    throw new Error("Receipt record id is required for AAD binding.");
  }
  return `tax-record:${recordId}:receipt`;
}

/**
 * Encrypts a tax record's `receipt_data` blob using versioned AES-256-GCM with the record id as
 * associated data (SEC-D, finding L4).
 */
export function encryptReceiptData(
  plaintext: string,
  recordId: string,
  keyring?: BankingKeyring,
): string {
  return encryptBankingToken(plaintext, {
    aad: receiptAad(recordId),
    keyring: keyring ?? resolveReceiptKeyring(process.env),
  });
}

/**
 * Decrypts a tax record's `receipt_data` blob, verifying the record id AAD (SEC-D, finding L4).
 * Empty input is returned unchanged. Throws if malformed, tampered, or bound to another record.
 */
export function decryptReceiptData(
  ciphertext: string,
  recordId: string,
  keyring?: BankingKeyring,
): string {
  if (!ciphertext) {
    return ciphertext;
  }
  return safeDecryptBankingToken(ciphertext, {
    aad: receiptAad(recordId),
    keyring: keyring ?? resolveReceiptKeyring(process.env),
  });
}

/**
 * The binary receipt envelope (receipts in object storage): one format byte, the key version as a
 * 16-bit big-endian number, the 12-byte IV, the 16-byte GCM tag, then the raw ciphertext. Same
 * AES-256-GCM and the same receipt keyring as `encryptReceiptData`, but no hex or base64, so a stored
 * receipt is its own size plus 31 bytes. The AAD is domain-separated from the text format
 * (`receipt-bytes:v1:<recordId>`) and also covers the format byte, the key version and the IV, so
 * a text-format ciphertext can never be passed off as a binary one and the header cannot be edited.
 */
const RECEIPT_BYTES_FORMAT = 0x01;
const RECEIPT_BYTES_HEADER_LENGTH = 1 + 2 + IV_LENGTH + AUTH_TAG_LENGTH;
const MAX_BINARY_KEY_VERSION = 0xff_ff;

/** Associated data for a binary receipt envelope: the domain, the record id and the header bytes. */
function receiptBytesAad(recordId: string, header: Uint8Array): Buffer {
  if (!recordId) {
    throw new Error("Receipt record id is required for AAD binding.");
  }
  return Buffer.concat([Buffer.from(`receipt-bytes:v1:${recordId}`, "utf8"), header]);
}

/** Bytes a binary receipt envelope adds to the plaintext. */
export const RECEIPT_BYTES_OVERHEAD = RECEIPT_BYTES_HEADER_LENGTH;

/** Encrypts a receipt file's bytes for object storage, bound to its tax record id. */
export function encryptReceiptBytes(
  plaintext: Uint8Array,
  recordId: string,
  keyring?: BankingKeyring,
): Buffer {
  const ring = keyring ?? resolveReceiptKeyring(process.env);
  const version = ring.activeVersion;
  if (version > MAX_BINARY_KEY_VERSION) {
    throw new Error("Receipt key version is too large for the binary format.");
  }
  const key = keyForVersion(ring, version);
  const iv = randomBytes(IV_LENGTH);
  const prefix = Buffer.alloc(3);
  prefix.writeUInt8(RECEIPT_BYTES_FORMAT, 0);
  prefix.writeUInt16BE(version, 1);
  const aad = receiptBytesAad(recordId, Buffer.concat([prefix, iv]));
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([prefix, iv, cipher.getAuthTag(), ciphertext]);
}

/**
 * Decrypts a binary receipt envelope, verifying the record id AAD. Throws on an unknown format, an
 * unknown key version, a wrong key, another record's id or tampering. Errors never carry bytes.
 */
export function decryptReceiptBytes(
  envelope: Uint8Array,
  recordId: string,
  keyring?: BankingKeyring,
): Buffer {
  if (!recordId) {
    throw new Error("Receipt record id is required for AAD binding.");
  }
  const blob = Buffer.from(envelope.buffer, envelope.byteOffset, envelope.byteLength);
  if (blob.length < RECEIPT_BYTES_HEADER_LENGTH || blob.readUInt8(0) !== RECEIPT_BYTES_FORMAT) {
    throw new Error("Receipt is not in the binary encrypted format.");
  }
  const version = blob.readUInt16BE(1);
  const ring = keyring ?? resolveReceiptKeyring(process.env);
  if (!ring.keys.has(version)) {
    throw new Error(`Failed to decrypt receipt: key version ${version} is not configured.`);
  }
  const iv = blob.subarray(3, 3 + IV_LENGTH);
  const tag = blob.subarray(3 + IV_LENGTH, RECEIPT_BYTES_HEADER_LENGTH);
  try {
    const decipher = createDecipheriv(ALGORITHM, keyForVersion(ring, version), iv, {
      authTagLength: AUTH_TAG_LENGTH,
    });
    decipher.setAAD(receiptBytesAad(recordId, blob.subarray(0, 3 + IV_LENGTH)));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(blob.subarray(RECEIPT_BYTES_HEADER_LENGTH)),
      decipher.final(),
    ]);
  } catch {
    throw new Error("Failed to decrypt receipt: wrong key or corrupted data.");
  }
}
