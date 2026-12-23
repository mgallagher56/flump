import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  chooseReceiptStore,
  createReceiptObjectStore,
  DirectoryReceiptObjectStore,
  InMemoryReceiptObjectStore,
  missingBucketVariables,
  newReceiptKey,
  RECEIPT_KEY_PATTERN,
  RECEIPT_STORE_CALL_TIMEOUT_MS,
  ReceiptStoreTimeoutError,
  S3ReceiptObjectStore,
  s3OptionsFromEnv,
} from "./receipt-object-store";
import type { S3ClientLike, S3ClientOptions } from "./receipt-object-store";

const BUCKET = {
  AWS_ENDPOINT_URL: "https://storage.example.invalid",
  AWS_ACCESS_KEY_ID: "id",
  AWS_SECRET_ACCESS_KEY: "secret",
  AWS_S3_BUCKET_NAME: "receipts",
};

const endpointFrom = (url: string) =>
  s3OptionsFromEnv({ ...BUCKET, AWS_ENDPOINT_URL: url })?.endpoint;

/**
 * Where Bun's own client sends an object. The options alone do not show it: Bun ignores `bucket`
 * beside a virtual-hosted endpoint.
 */
const addressFor = (style: string) => {
  const options = JSON.stringify(s3OptionsFromEnv({ ...BUCKET, AWS_S3_URL_STYLE: style }));
  const script = `console.log(new Bun.S3Client(${options}).presign("receipts/a"))`;
  return execFileSync("bun", ["-e", script], { encoding: "utf8" }).split("?")[0];
};

describe("receipt object keys", () => {
  it("are a fixed prefix and 32 random hex characters, never repeated", () => {
    const keys = new Set(Array.from({ length: 200 }, () => newReceiptKey()));
    expect(keys.size).toBe(200);
    for (const key of keys) {
      expect(key).toMatch(/^receipts\/[0-9a-f]{32}$/);
    }
    expect(RECEIPT_KEY_PATTERN.test("receipts/../x")).toBe(false);
    expect(RECEIPT_KEY_PATTERN.test(`receipts/${"a".repeat(31)}`)).toBe(false);
  });

  it("are refused by every store when not of that shape", async () => {
    await expect(
      new InMemoryReceiptObjectStore().put("user_1/r.pdf", new Uint8Array()),
    ).rejects.toThrow("Not a receipt object key");
    await expect(
      new DirectoryReceiptObjectStore("/nowhere").get("receipts/../../etc"),
    ).rejects.toThrow("Not a receipt object key");
  });
});

describe("InMemoryReceiptObjectStore", () => {
  it("keeps a copy, answers null for a missing key and deletes idempotently", async () => {
    const store = new InMemoryReceiptObjectStore();
    const key = newReceiptKey();
    const body = new Uint8Array([1, 2, 3]);
    await store.put(key, body);
    body[0] = 9;
    expect(await store.get(key)).toEqual(new Uint8Array([1, 2, 3]));
    await store.delete(key);
    await store.delete(key);
    expect(await store.get(key)).toBeNull();
  });
});

describe("DirectoryReceiptObjectStore", () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("writes one file per object named by the random part only", async () => {
    dir = await mkdtemp(join(tmpdir(), "receipts-spec-"));
    const store = new DirectoryReceiptObjectStore(join(dir, "store"));
    const key = newReceiptKey();
    await store.put(key, new Uint8Array([7, 8]));
    expect(await readdir(join(dir, "store"))).toEqual([key.slice("receipts/".length)]);
    expect(await store.get(key)).toEqual(new Uint8Array([7, 8]));
    await store.delete(key);
    await store.delete(key);
    expect(await store.get(key)).toBeNull();
  });
});

/** A fake Bun S3 client holding its objects in a map. */
const fakeS3Client = () => {
  const objects = new Map<string, Uint8Array>();
  const fake = {
    write: vi.fn(async (key: string, data: Uint8Array) => {
      objects.set(key, data);
      return data.length;
    }),
    file: (key: string) => ({
      arrayBuffer: async () => {
        const found = objects.get(key);
        if (!found) {
          throw Object.assign(new Error("not found"), { name: "S3Error", code: "NoSuchKey" });
        }
        return found.slice().buffer;
      },
    }),
    delete: vi.fn(async (key: string) => {
      objects.delete(key);
    }),
  } satisfies S3ClientLike;
  return fake;
};

describe("S3ReceiptObjectStore", () => {
  it("writes opaque bytes, reads them back and maps NoSuchKey to null", async () => {
    const fake = fakeS3Client();
    const store = new S3ReceiptObjectStore(fake);
    const key = newReceiptKey();
    await store.put(key, new Uint8Array([4, 5]));
    expect(fake.write).toHaveBeenCalledWith(key, new Uint8Array([4, 5]), {
      type: "application/octet-stream",
    });
    expect(await store.get(key)).toEqual(new Uint8Array([4, 5]));
    await store.delete(key);
    expect(await store.get(key)).toBeNull();
  });

  it("passes any other bucket failure on", async () => {
    const failing = {
      ...fakeS3Client(),
      file: () => ({
        arrayBuffer: async () => {
          throw Object.assign(new Error("denied"), { code: "AccessDenied" });
        },
      }),
    };
    await expect(new S3ReceiptObjectStore(failing).get(newReceiptKey())).rejects.toThrow("denied");
  });
});

/** A bucket call that never answers. */
const hang = <T>(): Promise<T> =>
  new Promise<T>(() => {
    // Never settles.
  });

describe("S3ReceiptObjectStore time limits", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fails a write, a read or a delete that hangs past the limit, and not before", async () => {
    vi.useFakeTimers();
    const hung: S3ClientLike = {
      write: () => hang<number>(),
      file: () => ({ arrayBuffer: () => hang<ArrayBuffer>() }),
      delete: () => hang<undefined>(),
    };
    const store = new S3ReceiptObjectStore(hung);
    expect(RECEIPT_STORE_CALL_TIMEOUT_MS).toBe(20_000);
    const key = newReceiptKey();
    const calls = [store.put(key, new Uint8Array([1])), store.get(key), store.delete(key)].map(
      (call) =>
        call.then(
          () => "settled",
          (error: unknown) => error,
        ),
    );
    await vi.advanceTimersByTimeAsync(19_999);
    const pending = Symbol("pending");
    expect(await Promise.race([calls[0], Promise.resolve(pending)])).toBe(pending);
    await vi.advanceTimersByTimeAsync(1);
    const results = await Promise.all(calls);
    expect(results.map((r) => (r instanceof Error ? r.message : String(r)))).toEqual([
      "Receipt storage write did not finish within 20000 ms",
      "Receipt storage read did not finish within 20000 ms",
      "Receipt storage delete did not finish within 20000 ms",
    ]);
    expect(results.every((r) => r instanceof ReceiptStoreTimeoutError)).toBe(true);
  });
});

describe("choosing the store", () => {
  it("reads Railway's bucket variables, virtual-hosted unless the style is path", () => {
    expect(
      s3OptionsFromEnv({ ...BUCKET, AWS_DEFAULT_REGION: "auto", AWS_S3_URL_STYLE: "virtual" }),
    ).toEqual({
      endpoint: "https://receipts.storage.example.invalid",
      accessKeyId: "id",
      secretAccessKey: "secret",
      bucket: "receipts",
      region: "auto",
      virtualHostedStyle: true,
    });
    expect(s3OptionsFromEnv({ ...BUCKET, AWS_S3_URL_STYLE: "PATH" })).toMatchObject({
      endpoint: "https://storage.example.invalid",
      virtualHostedStyle: false,
    });
    expect(s3OptionsFromEnv({ ...BUCKET, AWS_S3_BUCKET_NAME: " " })).toBeNull();
    expect(missingBucketVariables({ AWS_ENDPOINT_URL: "x" })).toEqual([
      "AWS_ACCESS_KEY_ID",
      "AWS_SECRET_ACCESS_KEY",
      "AWS_S3_BUCKET_NAME",
    ]);
  });

  it("puts the bucket in the endpoint's host once, and keeps its port", () => {
    expect(endpointFrom("https://receipts.storage.example.invalid/")).toBe(
      "https://receipts.storage.example.invalid",
    );
    expect(endpointFrom("http://localhost:9000")).toBe("http://receipts.localhost:9000");
  });

  it("makes Bun's own client address the bucket, in either style", () => {
    expect(addressFor("virtual")).toBe("https://receipts.storage.example.invalid/receipts/a");
    expect(addressFor("path")).toBe("https://storage.example.invalid/receipts/receipts/a");
  });

  it("uses the bucket when set, a directory locally, and refuses production or Railway without one", () => {
    expect(chooseReceiptStore({ ...BUCKET, NODE_ENV: "production" }).kind).toBe("bucket");
    expect(chooseReceiptStore({ NODE_ENV: "development", RECEIPT_STORAGE_DIR: "/tmp/r" })).toEqual({
      kind: "directory",
      dir: "/tmp/r",
    });
    expect(chooseReceiptStore({ NODE_ENV: "test" })).toEqual({
      kind: "directory",
      dir: join(homedir(), ".flump", "receipts-dev"),
    });
    expect(() => chooseReceiptStore({ NODE_ENV: "production" })).toThrow(/AWS_ENDPOINT_URL/);
    expect(() =>
      chooseReceiptStore({ NODE_ENV: "development", RAILWAY_ENVIRONMENT: "staging" }),
    ).toThrow(/production and on Railway/);
  });

  it("builds Bun's S3 client from the options, and needs Bun for a bucket", () => {
    const made: Array<S3ClientOptions> = [];
    class FakeClient {
      constructor(options: S3ClientOptions) {
        made.push(options);
      }
      write = async () => 0;
      file = () => ({ arrayBuffer: async () => new ArrayBuffer(0) });
      delete = async () => undefined;
    }
    expect(createReceiptObjectStore(BUCKET, FakeClient)).toBeInstanceOf(S3ReceiptObjectStore);
    expect(made[0]?.bucket).toBe("receipts");
    expect(() => createReceiptObjectStore(BUCKET, null)).toThrow(/needs the Bun runtime/);
    expect(createReceiptObjectStore({ NODE_ENV: "test" }, null)).toBeInstanceOf(
      DirectoryReceiptObjectStore,
    );
  });
});
