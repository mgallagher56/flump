import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { join } from "node:path";
import {
  AccountListResponse,
  BudgetEntryResponse,
  DeleteBudgetEntryResponse,
} from "@flump/api-contract";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "./backend-error.js";
import {
  API_VERSION_PREFIX,
  callBackend,
  callBackendAll,
  MAX_PAGES,
  parseResponse,
  stringField,
  versionedPath,
} from "./transport.js";
import type { ContractIssue, ContractSchema, TransportConfig } from "./transport.js";

const recorded = JSON.parse(
  readFileSync(join(__dirname, "__fixtures__", "recorded-responses.json"), "utf8"),
);

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/** The first recorded call, or a clear failure when the mock was never called. */
function firstCall<T>(calls: ReadonlyArray<T>): T {
  const first = calls[0];
  if (first === undefined) {
    throw new Error("expected at least one fetch call");
  }
  return first;
}

function setup(overrides: Partial<TransportConfig> = {}) {
  const fetchMock = vi.fn();
  const cfg: TransportConfig = {
    baseUrl: "https://api.example.test/",
    fetch: fetchMock,
    headers: () => ({ Authorization: "Bearer tok", "x-request-id": "sent-1" }),
    ...overrides,
  };
  return { cfg, fetchMock };
}

/** The transport always sends headers as a plain object; this reads them without a cast. */
function plainHeaders(init: RequestInit): Record<string, string> {
  const { headers } = init;
  if (headers === undefined || headers instanceof Headers || Array.isArray(headers)) {
    throw new Error("expected plain object headers");
  }
  return headers;
}

/** The rejection of a call, which these tests expect to be a `BackendError`. */
async function rejectionOf(call: Promise<unknown>): Promise<BackendError> {
  const error = await call.then(
    () => undefined,
    (error_: unknown) => error_,
  );
  if (!(error instanceof BackendError)) {
    throw new Error("expected the call to reject with a BackendError");
  }
  return error;
}

describe("versionedPath", () => {
  it("prefixes /v1 once", () => {
    expect(API_VERSION_PREFIX).toBe("/v1");
    expect(versionedPath("/accounts")).toBe("/v1/accounts");
    expect(versionedPath("accounts")).toBe("/v1/accounts");
    expect(versionedPath("/v1/accounts")).toBe("/v1/accounts");
    expect(versionedPath("/v1")).toBe("/v1");
    expect(versionedPath("/v1?x=1")).toBe("/v1?x=1");
    expect(versionedPath("/v10/x")).toBe("/v1/v10/x");
  });
});

describe("callBackend against recorded responses", () => {
  it("calls /v1 and parses a recorded list with its contract schema", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, recorded.accountsPage1, { "x-request-id": "res-1" }));
    const result = await callBackend(cfg, "/accounts", { schema: AccountListResponse });
    expect(result.data[0]?.details[0]?.value).toBe(1100.1);
    expect(result).toMatchObject({ status: 200, nextCursor: null, requestId: "res-1" });
    const [url, init] = firstCall(fetchMock.mock.calls);
    expect(url).toBe("https://api.example.test/v1/accounts");
    expect(init.headers.Authorization).toBe("Bearer tok");
  });

  it("skips versioning when the config says so (a proxy that adds /v1 itself)", async () => {
    const { cfg, fetchMock } = setup({
      baseUrl: "/api",
      version: false,
      credentials: "same-origin",
    });
    fetchMock.mockResolvedValue(json(200, recorded.budgetEntry));
    await callBackend(cfg, "/budget-entries/x", { schema: BudgetEntryResponse });
    const [url, init] = firstCall(fetchMock.mock.calls);
    expect(url).toBe("/api/budget-entries/x");
    expect(init.credentials).toBe("same-origin");
  });

  it("maps a shape mismatch to bad-response with the request id and issue paths, never values", async () => {
    const { cfg, fetchMock } = setup();
    const leaked = { ...recorded.budgetEntry, amount: "secret-1200.00", internalNote: "secret" };
    fetchMock.mockResolvedValue(json(201, leaked, { "x-request-id": "res-bad" }));
    const err = await rejectionOf(
      callBackend(cfg, "/budget-entries", {
        method: "POST",
        body: {},
        schema: BudgetEntryResponse,
      }),
    );
    expect(err).toBeInstanceOf(BackendError);
    expect(err).toMatchObject({ kind: "bad-response", status: 201, requestId: "res-bad" });
    expect(err.issuePaths).toEqual(expect.arrayContaining(["amount"]));
    expect(err.cause).toBeUndefined();
    const { message, ...fields } = err;
    expect(JSON.stringify({ ...fields, message })).not.toContain("secret");
  });

  it("falls back to the sent request id when the response has none", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, { nope: true }));
    const err = await callBackend(cfg, "/x", { schema: DeleteBudgetEntryResponse }).catch(
      (error: unknown) => error,
    );
    expect(err).toMatchObject({ kind: "bad-response", requestId: "sent-1" });
  });

  it("returns undefined for no-body endpoints and rejects an empty body otherwise", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(
      callBackend(cfg, "/x", { method: "DELETE", schema: null, allowEmpty: true }),
    ).resolves.toMatchObject({ data: undefined, status: 204 });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 200 }));
    await expect(
      callBackend(cfg, "/x", { schema: DeleteBudgetEntryResponse }),
    ).rejects.toMatchObject({ kind: "bad-response" });
  });

  it("appends the query", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, []));
    await callBackend(cfg, "/accounts", {
      schema: AccountListResponse,
      query: { limit: 10, cursor: undefined, anonymize: null },
    });
    expect(firstCall(fetchMock.mock.calls)[0]).toBe(
      "https://api.example.test/v1/accounts?limit=10",
    );
  });
});

describe("write conventions", () => {
  it("sends a fresh Idempotency-Key on every POST unless told not to", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockImplementation(async () => json(201, recorded.budgetEntry));
    const post = { method: "POST", body: { name: "Gym" }, schema: BudgetEntryResponse } as const;
    await callBackend(cfg, "/budget-entries", post);
    await callBackend(cfg, "/budget-entries", post);
    await callBackend(cfg, "/budget-entries", { ...post, idempotencyKey: "retry-me" });
    await callBackend(cfg, "/budget-entries", { ...post, idempotencyKey: false });
    const keys = fetchMock.mock.calls.map(([, init]) => plainHeaders(init)["Idempotency-Key"]);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[2]).toBe("retry-me");
    expect(keys[3]).toBeUndefined();
  });

  it("says when the answer is an earlier request's, replayed", async () => {
    const { cfg, fetchMock } = setup();
    const onReplayed = vi.fn();
    const post = {
      method: "POST",
      body: { name: "Gym" },
      schema: BudgetEntryResponse,
      onReplayed,
    } as const;
    fetchMock.mockResolvedValueOnce(json(201, recorded.budgetEntry));
    await callBackend(cfg, "/budget-entries", post);
    expect(onReplayed).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(
      json(201, recorded.budgetEntry, { "Idempotent-Replayed": "true" }),
    );
    await callBackend(cfg, "/budget-entries", post);
    expect(onReplayed).toHaveBeenCalledTimes(1);
  });

  it("returns the response ETag, the version of what was read or written", async () => {
    const { cfg, fetchMock } = setup();
    const etag = '"2026-04-06T09:15:00.000Z"';
    fetchMock.mockResolvedValueOnce(json(200, recorded.budgetEntry, { ETag: etag }));
    fetchMock.mockResolvedValueOnce(json(200, recorded.budgetEntry));
    const opts = { method: "PATCH", body: { amount: 1 }, schema: BudgetEntryResponse } as const;
    expect((await callBackend(cfg, "/budget-entries/x", opts)).etag).toBe(etag);
    expect((await callBackend(cfg, "/budget-entries/x", opts)).etag).toBeNull();
  });

  it("never sends Idempotency-Key on other methods, and sends If-Match and If-None-Match when given", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, recorded.budgetEntry));
    await callBackend(cfg, "/budget-entries/x", {
      method: "PATCH",
      body: { amount: 1 },
      schema: BudgetEntryResponse,
      ifMatch: '"2026-04-06T09:15:00.000Z"',
      ifNoneMatch: "*",
    });
    const [, init] = firstCall(fetchMock.mock.calls);
    expect(init.headers["If-None-Match"]).toBe("*");
    expect(init.headers["Idempotency-Key"]).toBeUndefined();
    expect(init.headers["If-Match"]).toBe('"2026-04-06T09:15:00.000Z"');
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("sends an upload's bytes as they are, under their type, with its headers", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, recorded.budgetEntry));
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]).buffer;
    await callBackend(cfg, "/tax-records/x/receipt", {
      method: "PUT",
      schema: BudgetEntryResponse,
      upload: {
        bytes,
        contentType: "application/pdf",
        headers: { "X-Receipt-Filename": "r.pdf", "Content-Type": "text/plain" },
      },
      ifMatch: '"v1"',
    });
    const [, init] = firstCall(fetchMock.mock.calls);
    expect(init.body).toBe(bytes);
    const headers = plainHeaders(init);
    // The upload's own type wins over one passed among its headers.
    expect(headers["Content-Type"]).toBe("application/pdf");
    expect(headers["X-Receipt-Filename"]).toBe("r.pdf");
    expect(headers["If-Match"]).toBe('"v1"');
    expect(headers.Authorization).toBe("Bearer tok");
  });

  it("refuses a call with both a JSON body and an upload, before any request", async () => {
    const { cfg, fetchMock } = setup();
    await expect(
      callBackend(cfg, "/x", {
        method: "PUT",
        schema: anyJson,
        body: { a: 1 },
        upload: { bytes: new ArrayBuffer(1), contentType: "image/png" },
      }),
    ).rejects.toThrow("callBackend takes a JSON body or an upload, not both");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("error envelope", () => {
  it("maps a validation failure: code, request id and the message as detail", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(400, recorded.validationFailed));
    const err = await rejectionOf(callBackend(cfg, "/x", { schema: BudgetEntryResponse }));
    expect(err).toMatchObject({
      kind: "client",
      status: 400,
      code: "validation_failed",
      requestId: "req-validation-1",
      detail: "Request failed validation",
    });
    expect(err.message).not.toContain("Request failed validation");
  });

  it("keeps 412 and 410 statuses with their codes", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValueOnce(json(412, recorded.preconditionFailed));
    await expect(callBackend(cfg, "/x", { schema: BudgetEntryResponse })).rejects.toMatchObject({
      kind: "client",
      status: 412,
      code: "precondition_failed",
    });
    fetchMock.mockResolvedValueOnce(json(410, recorded.gone));
    await expect(callBackend(cfg, "/x", { schema: BudgetEntryResponse })).rejects.toMatchObject({
      status: 410,
      code: "account_deleted",
      requestId: "req-410-1",
    });
  });

  it("uses the response request id for a non-envelope error", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(
      new Response("<html>bad gateway</html>", {
        status: 502,
        headers: { "x-request-id": "edge-7" },
      }),
    );
    const err = await rejectionOf(callBackend(cfg, "/x", { schema: BudgetEntryResponse }));
    expect(err).toMatchObject({ kind: "server", status: 502, requestId: "edge-7" });
    expect(err.code).toBeUndefined();
    expect(JSON.stringify(err)).not.toContain("bad gateway");
  });

  it("reports a header failure and a transport failure as unavailable", async () => {
    const { cfg, fetchMock } = setup({
      headers: () => {
        throw new Error("token store");
      },
    });
    await expect(callBackend(cfg, "/x", { schema: BudgetEntryResponse })).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    const second = setup();
    second.fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      callBackend(second.cfg, "/x", { schema: BudgetEntryResponse }),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });
});

describe("callBackendAll", () => {
  it("follows X-Next-Cursor until it is absent and joins the pages", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock
      .mockResolvedValueOnce(json(200, recorded.accountsPage1, { "X-Next-Cursor": "abc_123" }))
      .mockResolvedValueOnce(json(200, recorded.accountsPage2));
    const result = await callBackendAll(cfg, "/accounts", {
      schema: AccountListResponse,
      query: { limit: 1 },
    });
    expect(result.data.map((a) => a.name)).toEqual(["Everyday current", "Home"]);
    expect(result.nextCursor).toBeNull();
    expect(fetchMock.mock.calls.map(([url]: Array<unknown>) => url)).toEqual([
      "https://api.example.test/v1/accounts?limit=1",
      "https://api.example.test/v1/accounts?limit=1&cursor=abc_123",
    ]);
  });

  it("stops a server that never ends with bad-response", async () => {
    const { cfg, fetchMock } = setup();
    let calls = 0;
    fetchMock.mockImplementation(async () => {
      // A page loop that never stops would fail here (as unavailable) instead of hanging.
      if (++calls > 1000) {
        throw new Error("the page loop did not stop");
      }
      return json(200, [], { "X-Next-Cursor": "again" });
    });
    await expect(
      callBackendAll(cfg, "/accounts", { schema: AccountListResponse }),
    ).rejects.toMatchObject({ kind: "bad-response" });
    expect(fetchMock).toHaveBeenCalledTimes(MAX_PAGES);
  });

  it("validates every page", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock
      .mockResolvedValueOnce(json(200, recorded.accountsPage1, { "X-Next-Cursor": "p2" }))
      .mockResolvedValueOnce(
        json(200, [{ ...recorded.accountsPage2[0], balance: "not a number" }]),
      );
    await expect(
      callBackendAll(cfg, "/accounts", { schema: AccountListResponse }),
    ).rejects.toMatchObject({ kind: "bad-response" });
  });
});

describe("error endpoint", () => {
  it("never carries the query (a cursor can encode a row's sort key)", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(500, {}));
    const err = await rejectionOf(
      callBackend(cfg, "/accounts", {
        schema: AccountListResponse,
        query: { cursor: "c2VjcmV0LXNvcnQta2V5", limit: 1 },
      }),
    );
    expect(err).toBeInstanceOf(BackendError);
    expect(err.endpoint).toBe("/accounts");
    expect(err.message).not.toContain("c2VjcmV0");
  });
});

describe("unknown response fields (additive v1 changes)", () => {
  it("ignores a field a newer backend adds, at any depth", async () => {
    const { cfg, fetchMock } = setup();
    const rows: unknown = recorded.accountsPage2;
    if (!Array.isArray(rows) || !rows.every(isObject)) {
      throw new Error("the recorded accountsPage2 fixture must be an array of objects");
    }
    fetchMock.mockResolvedValue(
      json(
        200,
        rows.map((r) => ({ ...r, addedLater: true })),
      ),
    );
    const { data } = await callBackend(cfg, "/accounts", { schema: AccountListResponse });
    expect(data).toHaveLength(rows.length);
    expect(data[0]).not.toHaveProperty("addedLater");
  });

  it("still fails when a known field is missing or mistyped", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, [{ addedLater: true }]));
    await expect(
      callBackend(cfg, "/accounts", { schema: AccountListResponse }),
    ).rejects.toMatchObject({ kind: "bad-response", requestId: "sent-1" });
  });
});

type Owner = { id: string; owner: { name: string } };
const isObject = (v: unknown): v is object =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A strict schema for `{ id: string; owner: { name: string } }` that reports issues the way zod's
 * strict objects do: unknown keys as one `unrecognized_keys` issue per object, with the keys.
 * It throws after 1000 parses so a parse loop that never stops fails the test instead of hanging.
 */
function strictOwnerSchema(): ContractSchema<Owner> & { calls: () => number } {
  let calls = 0;
  return {
    calls: () => calls,
    safeParse(u: unknown) {
      calls++;
      if (calls > 1000) {
        throw new Error("the parse loop did not stop");
      }
      if (!isObject(u)) {
        return { success: false, error: { issues: [{ path: [], code: "invalid_type" }] } };
      }
      const issues: Array<ContractIssue> = [];
      const extra = Object.keys(u).filter((k) => k !== "id" && k !== "owner");
      if (extra.length > 0) {
        issues.push({ path: [], code: "unrecognized_keys", keys: extra });
      }
      const id = "id" in u ? u.id : undefined;
      if (typeof id !== "string") {
        issues.push({ path: ["id"], code: "invalid_type" });
      }
      const owner = "owner" in u ? u.owner : undefined;
      let name: unknown;
      if (!isObject(owner)) {
        issues.push({ path: ["owner"], code: "invalid_type" });
      } else {
        const ownerExtra = Object.keys(owner).filter((k) => k !== "name");
        if (ownerExtra.length > 0) {
          issues.push({ path: ["owner"], code: "unrecognized_keys", keys: ownerExtra });
        }
        name = "name" in owner ? owner.name : undefined;
        if (typeof name !== "string") {
          issues.push({ path: ["owner", "name"], code: "invalid_type" });
        }
      }
      return issues.length === 0 && typeof id === "string" && typeof name === "string"
        ? { success: true, data: { id, owner: { name } } }
        : { success: false, error: { issues } };
    },
  };
}

/** A schema that always fails with the given issues. */
const failingWith = (issues: Array<ContractIssue>): ContractSchema<unknown> => ({
  safeParse: () => ({ success: false, error: { issues } }),
});

/** Accepts any JSON body. */
const anyJson: ContractSchema<unknown> = { safeParse: (u) => ({ success: true, data: u }) };

describe("versionedPath with a /v1 segment further along", () => {
  it("still prefixes a path that only contains /v1 later on", () => {
    // Only a path that starts with /v1 is already versioned; "/files/v1/report" is not.
    expect(versionedPath("/files/v1/report")).toBe("/v1/files/v1/report");
  });
});

describe("request URL", () => {
  it("adds no '?' when every query value is left out", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, {}));
    await callBackend(cfg, "/accounts", { schema: anyJson, query: { a: null, b: undefined } });
    expect(firstCall(fetchMock.mock.calls)[0]).toBe("https://api.example.test/v1/accounts");
  });

  it("joins the query with '&' when the path already has one", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, {}));
    await callBackend(cfg, "/accounts?type=isa", { schema: anyJson, query: { limit: 5 } });
    expect(firstCall(fetchMock.mock.calls)[0]).toBe(
      "https://api.example.test/v1/accounts?type=isa&limit=5",
    );
  });

  it("ignores every trailing slash on the base URL", async () => {
    const { cfg, fetchMock } = setup({ baseUrl: "https://api.example.test//" });
    fetchMock.mockResolvedValue(json(200, {}));
    await callBackend(cfg, "/accounts", { schema: anyJson });
    expect(firstCall(fetchMock.mock.calls)[0]).toBe("https://api.example.test/v1/accounts");
  });
});

describe("request headers", () => {
  it("works without a headers function", async () => {
    const { cfg, fetchMock } = setup({ headers: undefined });
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    await expect(callBackend(cfg, "/x", { schema: anyJson })).resolves.toMatchObject({
      data: { ok: true },
    });
    expect(firstCall(fetchMock.mock.calls)[1].headers).toEqual({});
  });

  it("sends neither Content-Type nor If-Match on a plain GET", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, {}));
    await callBackend(cfg, "/x", { schema: anyJson });
    const { headers } = firstCall(fetchMock.mock.calls)[1];
    // A key with an undefined value would reach the wire as the text "undefined".
    expect(headers).not.toHaveProperty("Content-Type");
    expect(headers).not.toHaveProperty("If-Match");
  });
});

describe("failure causes", () => {
  it("keeps the underlying error as the cause of a header or transport failure", async () => {
    const storeError = new Error("token store");
    const { cfg } = setup({
      headers: () => {
        throw storeError;
      },
    });
    const headerErr = await rejectionOf(callBackend(cfg, "/x", { schema: anyJson }));
    expect(headerErr).toMatchObject({ kind: "unavailable" });
    expect(headerErr.cause).toBe(storeError);

    const second = setup();
    const networkError = new TypeError("fetch failed");
    second.fetchMock.mockRejectedValue(networkError);
    const fetchErr = await rejectionOf(callBackend(second.cfg, "/x", { schema: anyJson }));
    expect(fetchErr).toMatchObject({ kind: "unavailable" });
    expect(fetchErr.cause).toBe(networkError);
  });
});

describe("response bodies", () => {
  it("ignores a body that comes back from a no-body endpoint", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, { unexpected: true }));
    await expect(
      callBackend(cfg, "/x", { method: "DELETE", schema: null, allowEmpty: true }),
    ).resolves.toMatchObject({ data: undefined, status: 200 });
  });

  it("treats a whitespace-only body as empty when empty is allowed", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(new Response(" \n ", { status: 200 }));
    await expect(
      callBackend(cfg, "/x", { schema: anyJson, allowEmpty: true }),
    ).resolves.toMatchObject({ data: undefined });
  });
});

describe("timers", () => {
  afterEach(() => vi.useRealTimers());

  it("reports a timeout while the body is read as unavailable, with the status", async () => {
    vi.useFakeTimers();
    const { cfg, fetchMock } = setup();
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const res = json(200, {});
      // The body never arrives; reading it ends only when the call's signal aborts.
      vi.spyOn(res, "text").mockImplementation(
        () =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          }),
      );
      return res;
    });
    const pending = rejectionOf(callBackend(cfg, "/x", { schema: anyJson, timeoutMs: 100 }));
    await vi.advanceTimersByTimeAsync(101);
    const err = await pending;
    expect(err).toMatchObject({ kind: "unavailable", status: 200 });
    // The failed read is kept as the cause, for a report.
    expect(err.cause).toBeInstanceOf(Error);
  });

  it("leaves no timer running once a call has finished", async () => {
    vi.useFakeTimers();
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, {}));
    await callBackend(cfg, "/x", { schema: anyJson });
    // A forgotten 15 s timeout would keep a server or CLI process alive after the call.
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("issue paths", () => {
  it("joins nested paths with dots and names symbol keys by their description", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, {}));
    const schema = failingWith([
      { path: ["details", 0, "value"] },
      { path: [Symbol("tag")] },
      { path: [Symbol()] },
    ]);
    const err = await rejectionOf(callBackend(cfg, "/x", { schema }));
    // ["details", 0, "value"] -> "details.0.value"; Symbol("tag") -> "tag"; a bare Symbol() has
    // no description, so it is named "symbol".
    expect(err.issuePaths).toEqual(["details.0.value", "tag", "symbol"]);
  });

  it("keeps at most 20 paths, the first ones", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, {}));
    const names = Array.from({ length: 25 }, (_, i) => `field${i}`);
    const schema = failingWith(names.map((n) => ({ path: [n] })));
    const err = await rejectionOf(callBackend(cfg, "/x", { schema }));
    // 25 failures are reported; the error keeps field0 to field19 so it stays small.
    expect(err.issuePaths).toEqual(names.slice(0, 20));
  });
});

describe("stringField", () => {
  it("is undefined for a value that is not an object", () => {
    expect(stringField("text", "length")).toBeUndefined();
    expect(stringField(5, "code")).toBeUndefined();
    expect(stringField(null, "code")).toBeUndefined();
    expect(stringField({ code: "x" }, "code")).toBe("x");
    expect(stringField({ code: 1 }, "code")).toBeUndefined();
  });
});

describe("error envelope, field by field", () => {
  it("reads code from a body that is not the envelope", async () => {
    const { cfg, fetchMock } = setup();
    // No message or requestId, so not the envelope; code is still read on its own.
    fetchMock.mockResolvedValue(json(409, { code: "conflict" }));
    const err = await callBackend(cfg, "/x", { schema: anyJson }).catch((error: unknown) => error);
    expect(err).toMatchObject({ kind: "client", status: 409, code: "conflict" });
  });

  it("never surfaces a 401 message as detail", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(
      json(401, { code: "unauthorised", message: "Secret", requestId: "r" }),
    );
    const err = await rejectionOf(callBackend(cfg, "/x", { schema: anyJson }));
    expect(err).toMatchObject({ kind: "unauthorised", status: 401 });
    expect(err.detail).toBeUndefined();
  });
});

describe("parseResponse with a strict schema", () => {
  it("drops unknown keys at any depth and parses again, leaving the input untouched", () => {
    const schema = strictOwnerSchema();
    const body = { id: "a", owner: { name: "b", nickname: "c" }, addedLater: 1 };
    const result = parseResponse(schema, body);
    expect(result).toEqual({ success: true, data: { id: "a", owner: { name: "b" } } });
    expect(body).toEqual({ id: "a", owner: { name: "b", nickname: "c" }, addedLater: 1 });
  });

  it("fails at once, with every issue as reported, when any issue is not an unknown key", () => {
    const schema = strictOwnerSchema();
    // owner is an array where an object belongs, and there is also an unknown key.
    const result = parseResponse(schema, { id: "a", owner: [], addedLater: 1 });
    expect(result).toEqual({
      success: false,
      error: {
        issues: [
          { path: [], code: "unrecognized_keys", keys: ["addedLater"] },
          { path: ["owner"], code: "invalid_type" },
        ],
      },
    });
    expect(schema.calls()).toBe(1);
  });

  it("gives up with a failure on a schema that keeps reporting unknown keys", () => {
    let calls = 0;
    const stubborn: ContractSchema<unknown> = {
      safeParse: () => {
        calls++;
        if (calls > 1000) {
          throw new Error("the parse loop did not stop");
        }
        return {
          success: false,
          error: { issues: [{ path: [], code: "unrecognized_keys", keys: ["ghost"] }] },
        };
      },
    };
    const result = parseResponse(stubborn, { id: "a" });
    expect(result.success).toBe(false);
  });
});

describe("callBackendAll requests", () => {
  it("GETs each page", async () => {
    const { cfg, fetchMock } = setup();
    fetchMock.mockResolvedValue(json(200, recorded.accountsPage2));
    await callBackendAll(cfg, "/accounts", { schema: AccountListResponse });
    expect(firstCall(fetchMock.mock.calls)[1].method).toBe("GET");
  });

  it("quotes the last request id when it stops a server that never ends", async () => {
    const { cfg, fetchMock } = setup({ headers: () => ({}) });
    let calls = 0;
    fetchMock.mockImplementation(async () => {
      // A page loop that never stops would fail here (as unavailable) instead of hanging.
      if (++calls > 1000) {
        throw new Error("the page loop did not stop");
      }
      return json(200, [], { "X-Next-Cursor": "again", "x-request-id": "loop-1" });
    });
    const err = await callBackendAll(cfg, "/accounts", { schema: AccountListResponse }).catch(
      (error: unknown) => error,
    );
    expect(err).toMatchObject({ kind: "bad-response", requestId: "loop-1" });
  });
});

describe("callBackend and redirects", () => {
  const servers: Array<Server> = [];
  afterEach(() => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections();
      server.close();
    }
  });

  const serve = async (handler: Parameters<typeof createServer>[1]): Promise<string> => {
    const server = createServer({}, handler);
    servers.push(server);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected a TCP port");
    }
    return `http://127.0.0.1:${address.port}`;
  };

  it("reports a redirect as unavailable and never requests where it points", async () => {
    const reached = vi.fn();
    const elsewhere = await serve((req, res) => {
      reached(req.url);
      res.end("[]");
    });
    const baseUrl = await serve((_req, res) => {
      res.writeHead(307, { Location: `${elsewhere}/taken` }).end();
    });
    await expect(
      callBackend({ baseUrl }, "/accounts", { schema: AccountListResponse }),
    ).rejects.toMatchObject({ kind: "unavailable", endpoint: "/accounts" });
    expect(reached).not.toHaveBeenCalled();
  });
});
