import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { isProductionLike } from "../auth/mcp-access";

type Env = Record<string, string | undefined>;

/**
 * Where receipt files live: encrypted bytes (encryptReceiptBytes) under an opaque key. Postgres
 * keeps only the key, size, type and file name (tax_records.receipt_key and friends).
 */
export interface ReceiptObjectStore {
  /** Writes (or overwrites) the object. */
  put(key: string, body: Uint8Array): Promise<void>;
  /** The object's bytes, or null when there is no such object. */
  get(key: string): Promise<Uint8Array | null>;
  /** Removes the object. Removing one that does not exist succeeds. */
  delete(key: string): Promise<void>;
}

/** Nest token for the configured store. */
export const RECEIPT_OBJECT_STORE = Symbol("RECEIPT_OBJECT_STORE");

/**
 * An object key: a fixed prefix and 128 random bits. Never a user id, record id or file name, so
 * the bucket's listing says nothing about whose file is whose.
 */
export const RECEIPT_KEY_PATTERN = /^receipts\/[0-9a-f]{32}$/;

export const newReceiptKey = (): string => `receipts/${randomBytes(16).toString("hex")}`;

const assertKey = (key: string): void => {
  if (!RECEIPT_KEY_PATTERN.test(key)) {
    throw new Error("Not a receipt object key");
  }
};

/** Tests and the in-process fallback: objects in a Map. */
export class InMemoryReceiptObjectStore implements ReceiptObjectStore {
  readonly objects = new Map<string, Uint8Array>();

  async put(key: string, body: Uint8Array): Promise<void> {
    assertKey(key);
    this.objects.set(key, Uint8Array.from(body));
  }

  async get(key: string): Promise<Uint8Array | null> {
    assertKey(key);
    const found = this.objects.get(key);
    return found ? Uint8Array.from(found) : null;
  }

  async delete(key: string): Promise<void> {
    assertKey(key);
    this.objects.delete(key);
  }
}

/**
 * Local development and CI without a bucket: one file per object in a directory. The bytes are the
 * same encrypted envelopes a bucket would hold. Never used in production or on Railway (boot
 * refuses there without the bucket variables, ReceiptStorageNotConfiguredError).
 */
export class DirectoryReceiptObjectStore implements ReceiptObjectStore {
  constructor(private readonly dir: string) {}

  private path(key: string): string {
    assertKey(key);
    return join(this.dir, key.slice("receipts/".length));
  }

  async put(key: string, body: Uint8Array): Promise<void> {
    const path = this.path(key);
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    await writeFile(path, body, { mode: 0o600 });
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.path(key)));
    } catch (error) {
      if (isNodeError(error) && error.code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }
}

const isNodeError = (error: unknown): error is { code?: unknown } =>
  typeof error === "object" && error !== null && "code" in error;

/**
 * The part of Bun's built-in S3 client (`Bun.S3Client`, Bun 1.2 and later) this store uses, typed
 * here so the backend needs no Bun type package. Production runs on Bun (apps/backend/Dockerfile).
 */
export interface S3ClientLike {
  write(key: string, data: Uint8Array, options?: { type?: string }): Promise<number>;
  file(key: string): { arrayBuffer(): Promise<ArrayBuffer> };
  delete(key: string): Promise<void>;
}

export interface S3ClientOptions {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  region?: string;
  virtualHostedStyle: boolean;
}

/** How long one bucket call may take before it fails, so a hung endpoint holds nothing for long. */
export const RECEIPT_STORE_CALL_TIMEOUT_MS = 20_000;

/** A bucket call that did not answer within its time limit. */
export class ReceiptStoreTimeoutError extends Error {
  override readonly name = "ReceiptStoreTimeoutError";
  constructor(operation: string, ms: number) {
    super(`Receipt storage ${operation} did not finish within ${ms} ms`);
  }
}

/** Settles with `work`, or rejects with ReceiptStoreTimeoutError after `ms`. */
async function withTimeout<T>(work: Promise<T>, operation: string, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ReceiptStoreTimeoutError(operation, ms)), ms);
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}

/** S3-compatible bucket (Railway Buckets) through Bun's S3 client. Every call has a time limit. */
export class S3ReceiptObjectStore implements ReceiptObjectStore {
  constructor(
    private readonly client: S3ClientLike,
    private readonly timeoutMs: number = RECEIPT_STORE_CALL_TIMEOUT_MS,
  ) {}

  async put(key: string, body: Uint8Array): Promise<void> {
    assertKey(key);
    // Opaque ciphertext: no type the bucket or a browser could act on.
    await withTimeout(
      this.client.write(key, body, { type: "application/octet-stream" }),
      "write",
      this.timeoutMs,
    );
  }

  async get(key: string): Promise<Uint8Array | null> {
    assertKey(key);
    try {
      return new Uint8Array(
        await withTimeout(this.client.file(key).arrayBuffer(), "read", this.timeoutMs),
      );
    } catch (error) {
      if (isNodeError(error) && error.code === "NoSuchKey") {
        return null;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    assertKey(key);
    await withTimeout(this.client.delete(key), "delete", this.timeoutMs);
  }
}

/** The variables Railway sets on a service that references a bucket. */
const RECEIPT_BUCKET_VARIABLES = [
  "AWS_ENDPOINT_URL",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_S3_BUCKET_NAME",
] as const;

const value = (env: Env, name: string): string => env[name]?.trim() ?? "";

/** The required bucket variables that are missing, by name. Empty when the bucket is configured. */
export function missingBucketVariables(env: Env): Array<string> {
  return RECEIPT_BUCKET_VARIABLES.filter((name) => value(env, name) === "");
}

/**
 * The endpoint with the bucket as its subdomain, as virtual-hosted requests need. Railway gives the
 * plain endpoint, and Bun's client uses a given endpoint as it is: in this style it ignores `bucket`.
 */
function bucketEndpoint(endpoint: string, bucket: string): string {
  const url = new URL(endpoint);
  if (!url.hostname.startsWith(`${bucket}.`)) {
    url.hostname = `${bucket}.${url.hostname}`;
  }
  return url.origin;
}

/** Bun's S3 client options from Railway's variables, or null when any required one is missing. */
export function s3OptionsFromEnv(env: Env): S3ClientOptions | null {
  if (missingBucketVariables(env).length > 0) {
    return null;
  }
  const region = value(env, "AWS_DEFAULT_REGION");
  const endpoint = value(env, "AWS_ENDPOINT_URL");
  const bucket = value(env, "AWS_S3_BUCKET_NAME");
  // Railway sets AWS_S3_URL_STYLE=virtual; "path" puts the bucket in the path instead.
  const virtualHostedStyle = value(env, "AWS_S3_URL_STYLE").toLowerCase() !== "path";
  return {
    endpoint: virtualHostedStyle ? bucketEndpoint(endpoint, bucket) : endpoint,
    accessKeyId: value(env, "AWS_ACCESS_KEY_ID"),
    secretAccessKey: value(env, "AWS_SECRET_ACCESS_KEY"),
    bucket,
    ...(region && { region }),
    virtualHostedStyle,
  };
}

type S3ClientConstructor = new (options: S3ClientOptions) => S3ClientLike;

/**
 * Bun's runtime global, as far as this store uses it. Declared for this module only (the backend
 * does not load Bun's types); under Node (vitest) it does not exist, so it is read only when
 * the global is there.
 */
declare const Bun: { S3Client?: S3ClientConstructor } | undefined;

/** Bun's S3 client class, or null when this process is not running on Bun (vitest runs on Node). */
function bunS3Client(): S3ClientConstructor | null {
  return "Bun" in globalThis ? (Bun?.S3Client ?? null) : null;
}

/**
 * Directory for the development store: RECEIPT_STORAGE_DIR, else `~/.flump/receipts-dev`. Never the
 * shared temp dir, where another local user could create the folder first and read the files.
 */
const developmentReceiptDir = (env: Env): string =>
  value(env, "RECEIPT_STORAGE_DIR") || join(homedir(), ".flump", "receipts-dev");

export type ReceiptStoreChoice =
  | { kind: "bucket"; options: S3ClientOptions }
  | { kind: "directory"; dir: string };

/**
 * Which store the process uses. A bucket whenever its variables are set. Without them a
 * production-like process (NODE_ENV=production or Railway) is refused, which boot already does
 * (assertBootGuards); anywhere else (local development, CI) files go to a local directory.
 */
export function chooseReceiptStore(env: Env): ReceiptStoreChoice {
  const options = s3OptionsFromEnv(env);
  if (options) {
    return { kind: "bucket", options };
  }
  if (isProductionLike(env)) {
    throw new Error(
      `Receipt storage needs ${missingBucketVariables(env).join(", ")} in production and on Railway`,
    );
  }
  return { kind: "directory", dir: developmentReceiptDir(env) };
}

/** Builds the store for this process. */
export function createReceiptObjectStore(
  env: Env,
  s3Client: S3ClientConstructor | null = bunS3Client(),
): ReceiptObjectStore {
  const choice = chooseReceiptStore(env);
  if (choice.kind === "directory") {
    return new DirectoryReceiptObjectStore(choice.dir);
  }
  if (!s3Client) {
    throw new Error("Receipt storage in a bucket needs the Bun runtime (Bun.S3Client)");
  }
  return new S3ReceiptObjectStore(new s3Client(choice.options));
}
