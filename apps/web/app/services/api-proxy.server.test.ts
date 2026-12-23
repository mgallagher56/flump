// @vitest-environment node
import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";

vi.mock("~/config.server", () => ({ apiConfig: { apiBaseUrl: "https://backend.test" } }));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { runWithRequestId } from "~/security/request-id.server";
import { getAuthSession } from "~/utils/auth.server";
import {
  API_ALLOW_LIST,
  forwardedQuery,
  handleApiProxy,
  MAX_BODY_BYTES,
  matchAllowList,
  normaliseApiPath,
} from "./api-proxy.server";
import type { ProxyDeps, ProxySession } from "./api-proxy.server";
import { CLIENT_IP_HEADER, CLIENT_IP_KEY_ENV, CLIENT_IP_SIG_HEADER } from "./client-ip.server";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
const ORIGIN = "https://app.flump.test";

const envelope = (code: string, message: string) => ({ code, message, requestId: "req-upstream" });

const session: ProxySession = { userId: "user_1", accessToken: "secret-token", cookies: [] };

/** Loader arguments for a request; the proxy reads only `request`. */
const loaderArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/api/*",
  params: {},
  context: new RouterContextProvider(),
});

function req(
  method: string,
  path: string,
  opts: { headers?: Record<string, string | null>; body?: string } = {},
): Request {
  const headers = new Headers({
    "X-Flump-Request": "1",
    Origin: ORIGIN,
    ...(opts.body !== undefined && { "Content-Type": "application/json" }),
  });
  for (const [k, v] of Object.entries(opts.headers ?? {})) {
    if (v === null) {
      headers.delete(k);
    } else {
      headers.set(k, v);
    }
  }
  return new Request(`${ORIGIN}${path}`, { method, headers, body: opts.body });
}

const run = (request: Request, deps: ProxyDeps = {}) =>
  handleApiProxy(loaderArgs(request), {
    resolveSession: async () => session,
    fetchImpl: vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 })),
    ...deps,
  });

describe("allow-list", () => {
  it("is exactly the E20 inventory (snapshot: fails if it grows)", () => {
    expect(API_ALLOW_LIST.map((r) => `${[...r.methods].join(",")} ${r.pattern}`))
      .toMatchInlineSnapshot(`
      [
        "PATCH /user-profile",
        "PATCH /user-profile/checklist",
        "POST /user-profile/send-password-reset",
        "POST /user-profile/reset-financial-data",
        "GET,POST /user-profile/pay-hours",
        "DELETE /user-profile/pay-hours/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        "GET,POST /user-profile/pay-history",
        "PATCH,DELETE /user-profile/pay-history/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        "GET,POST /budget-entries",
        "PATCH,DELETE /budget-entries/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        "GET,POST /accounts",
        "PATCH /accounts/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        "PUT /snapshots/\\d{4}-(0[1-9]|1[0-2])",
        "GET,POST /mcp-tokens",
        "DELETE /mcp-tokens/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        "GET /mcp-tokens/context-pack",
        "GET /mcp-connections",
        "DELETE /mcp-connections/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        "POST /mcp-connections/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/approve",
        "GET,PUT /ai-data-access",
        "POST /imports/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/(preview|commit|revert|discard)",
        "POST /ask",
        "GET /ask/status",
        "PUT /me/ask-consent",
        "POST /tax-records/read-receipt",
        "GET /receipt-reading/status",
        "PUT /me/receipt-reading-consent",
        "GET /household",
        "GET /household/child-benefit-charge",
        "GET /exchange-rates/\\d{4}-\\d{2}-\\d{2}",
        "GET /household/check-in",
        "POST /household/account-matches",
      ]
    `);
  });

  it("forwards anonymize only on the context pack, and only true or false", () => {
    const q = (text: string, path: string) =>
      forwardedQuery(new URLSearchParams(text), "GET", path);
    expect(q("anonymize=true", "/mcp-tokens/context-pack")).toBe("?anonymize=true");
    expect(q("anonymize=false", "/mcp-tokens/context-pack")).toBe("?anonymize=false");
    expect(q("anonymize=yes", "/mcp-tokens/context-pack")).toBeNull();
    expect(q("limit=10", "/mcp-tokens/context-pack")).toBeNull();
    expect(q("anonymize=true", "/mcp-tokens")).toBeNull();
    expect(q("limit=10", "/mcp-tokens")).toBe("?limit=10");
    expect(q("constructor=x", "/mcp-tokens/context-pack")).toBeNull();
  });

  it.each([
    ["GET", `/imports/${UUID}`],
    ["GET", "/imports"],
    ["POST", "/imports"],
    ["GET", `/mcp-tokens/${UUID}/activity`],
    ["POST", `/imports/${UUID}/delete`],
    ["DELETE", "/mcp-tokens/not-a-uuid"],
    ["DELETE", "/user-profile/pay-hours/not-a-uuid"],
    ["DELETE", "/user-profile/pay-hours"],
    ["PATCH", "/user-profile/pay-history/not-a-uuid"],
    ["DELETE", "/user-profile/pay-history"],
  ])("refuses %s %s", (method, path) => {
    expect(matchAllowList(method, path)).toBe(false);
  });

  it.each([
    ["PATCH", "/user-profile"],
    ["PATCH", "/user-profile/checklist"],
    ["POST", "/user-profile/send-password-reset"],
    ["POST", "/user-profile/reset-financial-data"],
    ["GET", "/user-profile/pay-hours"],
    ["POST", "/user-profile/pay-hours"],
    ["DELETE", `/user-profile/pay-hours/${UUID}`],
    ["GET", "/user-profile/pay-history"],
    ["POST", "/user-profile/pay-history"],
    ["PATCH", `/user-profile/pay-history/${UUID}`],
    ["DELETE", `/user-profile/pay-history/${UUID}`],
    ["GET", "/budget-entries"],
    ["POST", "/budget-entries"],
    ["PATCH", `/budget-entries/${UUID}`],
    ["DELETE", `/budget-entries/${UUID}`],
    ["GET", "/accounts"],
    ["POST", "/accounts"],
    ["PATCH", `/accounts/${UUID}`],
    ["PATCH", `/accounts/${UUID.toUpperCase()}`],
    ["PUT", "/snapshots/2026-11"],
    ["PUT", "/snapshots/2000-01"],
    ["GET", "/mcp-tokens"],
    ["POST", "/mcp-tokens"],
    ["DELETE", `/mcp-tokens/${UUID}`],
    ["GET", "/mcp-tokens/context-pack"],
    ["POST", `/imports/${UUID}/preview`],
    ["POST", `/imports/${UUID}/commit`],
    ["POST", `/imports/${UUID}/revert`],
  ])("passes %s %s through to the backend with the bearer token", async (method, path) => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response('{"ok":1}', { status: 200 }));
    const body = method === "GET" || method === "DELETE" ? undefined : '{"a":1}';
    const res = await run(req(method, `/api${path}`, { body }), { fetchImpl });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: 1 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://backend.test/v1${path}`);
    expect(init?.headers).toEqual({
      Authorization: "Bearer secret-token",
      ...(body && { "Content-Type": "application/json" }),
    });
  });

  it.each([
    ["GET", "/api/user-profile"],
    ["DELETE", "/api/accounts"],
    ["PUT", "/api/accounts"],
    ["GET", "/api/accounts/not-a-uuid"],
    ["GET", "/api/portfolio-snapshot"],
    ["GET", "/api/bank-connections"],
    ["GET", `/api/accounts/${UUID}/extra`],
    ["GET", "/api/"],
    ["GET", "/api"],
    ["GET", "/api/ACCOUNTS"],
    ["PATCH", "/api/USER-PROFILE"],
    ["POST", "/api/Budget-Entries/Seed-Defaults"],
    ["GET", "/api/snapshots/2026-11"],
    ["PUT", "/api/snapshots/2026-13"],
    ["PUT", "/api/snapshots/2026-1"],
    ["PUT", "/api/snapshots"],
    ["PUT", "/api/snapshots/2026-11/extra"],
    ["GET", "/api/accounts%252e"],
    ["GET", "/api/%252e%252e/accounts"],
  ])("returns 404 for %s %s", async (method, path) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await run(req(method, path), { fetchImpl });
    expect(res.status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("path normalisation", () => {
  it.each([
    "/api/accounts/../user-profile",
    "/api/%2e%2e/accounts",
    "/api/%2E%2E/accounts",
    "/api/accounts%2fx",
    "/api/accounts%2Fx",
    "/api//accounts",
    "/api/accounts//",
    "/api/accounts%5cx",
    String.raw`/api/accounts\x`,
    "/api/accounts/%2e",
  ])("rejects %s", (path) => {
    expect(normaliseApiPath(path)).toBeNull();
  });

  it("accepts a clean path and trims one trailing slash", () => {
    expect(normaliseApiPath("/api/accounts")).toBe("/accounts");
    expect(normaliseApiPath("/api/accounts/")).toBe("/accounts");
    expect(normaliseApiPath("/accounts")).toBeNull();
    expect(matchAllowList("GET", "/accounts")).toBe(true);
  });

  it("returns 404 for an encoded traversal attempt even with valid headers and session", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await run(req("GET", "/api/budget-entries%2f%2e%2e%2faccounts"), {
      fetchImpl,
    });
    expect(res.status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("CSRF checks", () => {
  it("403 when X-Flump-Request is missing", async () => {
    const res = await run(req("GET", "/api/accounts", { headers: { "X-Flump-Request": null } }));
    expect(res.status).toBe(403);
  });

  it("403 when X-Flump-Request is not 1", async () => {
    const res = await run(req("GET", "/api/accounts", { headers: { "X-Flump-Request": "0" } }));
    expect(res.status).toBe(403);
  });

  it("403 for a foreign Origin", async () => {
    const res = await run(
      req("POST", "/api/accounts", { body: "{}", headers: { Origin: "https://evil.test" } }),
    );
    expect(res.status).toBe(403);
  });

  it("403 for a write with no Origin, but a same-origin GET without Origin passes", async () => {
    expect(
      (await run(req("POST", "/api/accounts", { body: "{}", headers: { Origin: null } }))).status,
    ).toBe(403);
    expect((await run(req("GET", "/api/accounts", { headers: { Origin: null } }))).status).toBe(
      200,
    );
  });

  it("honours x-forwarded-proto/host behind a proxy", async () => {
    const request = new Request("http://internal:3000/api/accounts", {
      method: "GET",
      headers: {
        "X-Flump-Request": "1",
        Origin: "https://app.flump.test",
        "x-forwarded-proto": "https",
        "x-forwarded-host": "app.flump.test",
      },
    });
    expect((await run(request)).status).toBe(200);
  });
});

describe("Sec-Fetch-Site and Origin null", () => {
  it("403 for Origin: null", async () => {
    const res = await run(
      req("POST", "/api/accounts", { body: "{}", headers: { Origin: "null" } }),
    );
    expect(res.status).toBe(403);
  });

  it.each(["cross-site", "same-site"])("403 for Sec-Fetch-Site %s", async (site) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const get = await run(req("GET", "/api/accounts", { headers: { "Sec-Fetch-Site": site } }), {
      fetchImpl,
    });
    expect(get.status).toBe(403);
    const post = await run(
      req("POST", "/api/accounts", { body: "{}", headers: { "Sec-Fetch-Site": site } }),
      { fetchImpl },
    );
    expect(post.status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("allows same-origin, and none only for GET", async () => {
    const same = { "Sec-Fetch-Site": "same-origin" };
    expect((await run(req("POST", "/api/accounts", { body: "{}", headers: same }))).status).toBe(
      200,
    );
    const none = { "Sec-Fetch-Site": "none", Origin: null };
    expect((await run(req("GET", "/api/accounts", { headers: none }))).status).toBe(200);
    const post = await run(
      req("POST", "/api/accounts", { body: "{}", headers: { "Sec-Fetch-Site": "none" } }),
    );
    expect(post.status).toBe(403);
  });

  it("is not required when the header is absent (non-browser same-origin clients)", async () => {
    expect((await run(req("GET", "/api/accounts"))).status).toBe(200);
  });
});

describe("session", () => {
  it("401 with no session, without calling the backend", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await run(req("GET", "/api/accounts"), {
      resolveSession: async () => null,
      fetchImpl,
    });
    expect(res.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("401 when the auth helper throws", async () => {
    const res = await run(req("GET", "/api/accounts"), {
      resolveSession: async () => {
        throw new Error("boom");
      },
    });
    expect(res.status).toBe(401);
  });

  it("forwards the session-refresh cookie but never the backend's Set-Cookie", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response("{}", { status: 200, headers: { "Set-Cookie": "backend=1; Path=/" } }),
    );
    const res = await run(req("GET", "/api/accounts"), {
      resolveSession: async () => ({ ...session, cookies: ["wos-session=refreshed; Path=/"] }),
      fetchImpl,
    });
    expect(res.headers.getSetCookie()).toEqual(["wos-session=refreshed; Path=/"]);
  });
});

describe("body handling", () => {
  it("413 for a declared body over the cap", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const body = JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES) });
    const res = await run(req("POST", "/api/accounts", { body }), {
      fetchImpl,
    });
    expect(res.status).toBe(413);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("413 for an over-cap body with no content-length (streamed)", async () => {
    const chunk = new TextEncoder().encode("x".repeat(MAX_BODY_BYTES));
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(new TextEncoder().encode("y"));
        controller.close();
      },
    });
    const request = new Request(`${ORIGIN}/api/accounts`, {
      method: "POST",
      headers: { "X-Flump-Request": "1", Origin: ORIGIN, "Content-Type": "application/json" },
      body: stream,
      // @ts-expect-error duplex is required for stream bodies in Node
      duplex: "half",
    });
    expect((await run(request)).status).toBe(413);
  });

  it("400 (not an uncaught error) when the body stream errors mid-way", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a":'));
        controller.error(new Error("client aborted"));
      },
    });
    const request = new Request(`${ORIGIN}/api/accounts`, {
      method: "POST",
      headers: { "X-Flump-Request": "1", Origin: ORIGIN, "Content-Type": "application/json" },
      body: stream,
      // @ts-expect-error duplex is required for stream bodies in Node
      duplex: "half",
    });
    const res = await run(request, { fetchImpl });
    expect(res.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("accepts a body at the cap", async () => {
    const pad = "x".repeat(MAX_BODY_BYTES - 10);
    const body = JSON.stringify({ p: pad }).slice(0, MAX_BODY_BYTES);
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(MAX_BODY_BYTES);
    expect((await run(req("POST", "/api/accounts", { body }))).status).toBe(200);
  });

  it("415 for a body without a JSON Content-Type", async () => {
    const res = await run(
      req("POST", "/api/accounts", { body: "a=1", headers: { "Content-Type": "text/plain" } }),
    );
    expect(res.status).toBe(415);
  });

  it("forwards only Content-Type and Authorization upstream", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    await run(
      req("POST", "/api/accounts", {
        body: "{}",
        headers: { Cookie: "wos-session=abc", "X-Custom": "1", Authorization: "Bearer attacker" },
      }),
      { fetchImpl },
    );
    const [, init] = fetchImpl.mock.calls[0];
    expect(Object.keys(init?.headers as object).sort()).toEqual(["Authorization", "Content-Type"]);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer secret-token");
  });
});

/** Sends one request through the proxy to a backend that answers 200. */
const sendThrough = async (request: Request) => {
  const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
  return { res: await run(request, { fetchImpl }), fetchImpl };
};

describe("a receipt sent to be read (raw bytes)", () => {
  const READ = "/api/tax-records/read-receipt";
  const IMAGE_LIMIT = 2 * 1024 * 1024;
  const upload = (bytes: number, type: string | null, query = "?source=rental") =>
    new Request(`${ORIGIN}${READ}${query}`, {
      method: "POST",
      headers: {
        "X-Flump-Request": "1",
        Origin: ORIGIN,
        ...(type && { "Content-Type": type }),
      },
      body: new Uint8Array(bytes).fill(7),
    });

  it("forwards the bytes unchanged, with their type and the income source", async () => {
    const { res, fetchImpl } = await sendThrough(upload(IMAGE_LIMIT, "image/webp"));
    expect(res.status).toBe(200);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://backend.test/v1/tax-records/read-receipt?source=rental");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("image/webp");
    const sent = new Uint8Array(await new Response(init?.body).arrayBuffer());
    expect(sent.byteLength).toBe(IMAGE_LIMIT);
    expect(sent[IMAGE_LIMIT - 1]).toBe(7);
  });

  it.each([
    ["a PDF, which is not read", 10, "application/pdf", 415],
    ["an image a byte over its limit", IMAGE_LIMIT + 1, "image/jpeg", 413],
    ["JSON", 10, "application/json", 415],
    ["another type", 10, "text/html", 415],
    ["a name every object has", 10, "constructor", 415],
    ["no type", 10, null, 415],
  ])("refuses %s, and sends nothing", async (_what, bytes, type, status) => {
    const { res, fetchImpl } = await sendThrough(upload(bytes, type));
    expect(res.status).toBe(status);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each(["?source=paye", "?source=rental&source=rental", "?source=rental&limit=1"])(
    "refuses the query %s",
    async (query) => {
      const { res, fetchImpl } = await sendThrough(upload(10, "image/png", query));
      expect(res.status).toBe(400);
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it("takes raw bytes on no other route", async () => {
    const request = new Request(`${ORIGIN}/api/accounts`, {
      method: "POST",
      headers: { "X-Flump-Request": "1", Origin: ORIGIN, "Content-Type": "image/jpeg" },
      body: new Uint8Array(10),
    });
    expect((await sendThrough(request)).res.status).toBe(415);
  });
});

describe("rate limit (BE-07: the backend is authoritative)", () => {
  // A made-up test key, not a real secret.
  const env = { [CLIENT_IP_KEY_ENV]: "k".repeat(40) };

  it("keeps no limiter of its own: the 121st write in a minute still reaches the backend", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    for (let i = 0; i < 121; i++) {
      const res = await run(req("POST", "/api/accounts", { body: "{}" }), {
        fetchImpl,
      });
      expect(res.status).toBe(200);
    }
    expect(fetchImpl).toHaveBeenCalledTimes(121);
  });

  it("passes a backend 429 through with its Retry-After", async () => {
    const res = await run(req("POST", "/api/accounts", { body: "{}" }), {
      fetchImpl: vi.fn<typeof fetch>(
        async () =>
          new Response(
            JSON.stringify(envelope("rate_limited", "Too many requests. Try again later.")),
            {
              status: 429,
              headers: { "Retry-After": "42" },
            },
          ),
      ),
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect(await res.json()).toMatchObject({ message: "Too many requests. Try again later." });
  });

  it("forwards the signed browser address when the key is set", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    await run(
      req("GET", "/api/accounts", { headers: { "X-Forwarded-For": "6.6.6.6, 203.0.113.7" } }),
      {
        fetchImpl,
        env,
        now: () => 1_794_632_012_000,
      },
    );
    const [, init] = fetchImpl.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(headers.get(CLIENT_IP_HEADER)).toBe("203.0.113.7");
    expect(headers.get(CLIENT_IP_SIG_HEADER)).toMatch(/^v1=1794632012\.[0-9a-f]{64}$/);
    // Never passed on: over the private network the backend's trusted hop would read it.
    expect(headers.get("x-forwarded-for")).toBeNull();
  });

  it("forwards the current request id alongside the signed address", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    await runWithRequestId("req-123", () =>
      run(req("GET", "/api/accounts", { headers: { "X-Forwarded-For": "203.0.113.7" } }), {
        fetchImpl,
        env,
      }),
    );
    const [, init] = fetchImpl.mock.calls[0];
    expect(Object.keys(init?.headers as object).sort()).toEqual([
      "Authorization",
      CLIENT_IP_HEADER,
      CLIENT_IP_SIG_HEADER,
      "x-request-id",
    ]);
    expect(new Headers(init?.headers).get("x-request-id")).toBe("req-123");
  });

  it("sends no client-IP headers without the key or without a forwarded address", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    await run(req("GET", "/api/accounts", { headers: { "X-Forwarded-For": "203.0.113.7" } }), {
      fetchImpl,
      env: {},
    });
    await run(req("GET", "/api/accounts"), { fetchImpl, env });
    for (const call of fetchImpl.mock.calls) {
      expect(Object.keys(call[1]?.headers as object)).toEqual(["Authorization"]);
    }
  });
});

describe("error mapping", () => {
  const upstream = (status: number, body?: string) => ({
    fetchImpl: vi.fn<typeof fetch>(async () => new Response(body ?? null, { status })),
  });

  it("passes 401 and 403 through without backend text", async () => {
    for (const status of [401, 403]) {
      const res = await run(
        req("GET", "/api/accounts"),
        upstream(status, JSON.stringify(envelope("forbidden", "Secret"))),
      );
      expect(res.status).toBe(status);
      expect(JSON.stringify(await res.json())).not.toContain("Secret");
    }
  });

  it("keeps the validation message for other 4xx", async () => {
    const res = await run(
      req("GET", "/api/accounts"),
      upstream(400, JSON.stringify(envelope("validation_failed", "Nope"))),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      kind: "client",
      code: "validation_failed",
      message: "Nope",
      requestId: "req-upstream",
    });
  });

  it("drops a 4xx body that is not the BE-09 error envelope", async () => {
    const res = await run(req("GET", "/api/accounts"), upstream(400, '{"message":"Nope"}'));
    expect(await res.json()).toEqual({ kind: "client" });
  });

  it("turns 5xx and redirects into a generic 502", async () => {
    for (const status of [500, 503, 302]) {
      const res = await run(
        req("GET", "/api/accounts"),
        upstream(status, JSON.stringify(envelope("forbidden", "Secret"))),
      );
      expect(res.status).toBe(502);
      expect(JSON.stringify(await res.json())).not.toContain("Secret");
    }
  });

  it("503 when the backend is unreachable", async () => {
    const res = await run(req("GET", "/api/accounts"), {
      fetchImpl: vi.fn<typeof fetch>(async () => {
        throw new TypeError("fetch failed");
      }),
    });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ kind: "unavailable" });
  });

  it("times out a hung backend as 503", async () => {
    const res = await run(req("GET", "/api/accounts"), {
      timeoutMs: 20,
      fetchImpl: vi.fn<typeof fetch>(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init?.signal?.reason));
          }),
      ),
    });
    expect(res.status).toBe(503);
  });

  it("waits 40 seconds for an AI answer, where every other call gives up after 10", async () => {
    vi.useFakeTimers();
    try {
      let askDone = false;
      const ask = handleApiProxy(
        loaderArgs(req("POST", "/api/ask", { body: '{"questionId":"budget-improve"}' })),
        { resolveSession: async () => session, fetchImpl: hung() },
      ).then((res) => {
        askDone = true;
        return res;
      });
      const other = handleApiProxy(loaderArgs(req("GET", "/api/accounts")), {
        resolveSession: async () => session,
        fetchImpl: hung(),
      });
      await vi.advanceTimersByTimeAsync(10_000);
      expect((await other).status).toBe(503);
      // 10 seconds in, the question is still being answered.
      expect(askDone).toBe(false);
      await vi.advanceTimersByTimeAsync(29_999);
      expect(askDone).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect((await ask).status).toBe(503);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns 204 with no body and no-store caching", async () => {
    const res = await run(req("DELETE", `/api/budget-entries/${UUID}`), upstream(204));
    expect(res.status).toBe(204);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).toBe("");
  });
});

/** A backend that never answers, until the proxy gives up on it. */
function hung() {
  return vi.fn<typeof fetch>(
    (_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init?.signal?.reason));
      }),
  );
}

const ok = (headers?: Record<string, string>) =>
  vi.fn<typeof fetch>(async () => new Response("[]", { status: 200, headers }));

const sent = (fetchImpl: ReturnType<typeof ok>) => fetchImpl.mock.calls[0];

describe("v1 write conventions and paging (BE-10)", () => {
  it("forwards a valid Idempotency-Key on POST", async () => {
    const fetchImpl = ok();
    await run(
      req("POST", "/api/accounts", { body: "{}", headers: { "Idempotency-Key": "key-123" } }),
      { fetchImpl },
    );
    expect(new Headers(sent(fetchImpl)[1]?.headers).get("Idempotency-Key")).toBe("key-123");
  });

  it("refuses an Idempotency-Key on a non-POST or with bad characters", async () => {
    for (const request of [
      req("PATCH", `/api/accounts/${UUID}`, { body: "{}", headers: { "Idempotency-Key": "k" } }),
      req("POST", "/api/accounts", { body: "{}", headers: { "Idempotency-Key": "badé" } }),
    ]) {
      const fetchImpl = ok();
      const res = await run(request, { fetchImpl });
      expect(res.status).toBe(400);
      expect(fetchImpl).not.toHaveBeenCalled();
    }
  });

  it("forwards an If-Match ETag on updates and refuses anything else", async () => {
    const etag = '"2026-11-14T09:30:00.000Z"';
    const fetchImpl = ok();
    await run(
      req("PATCH", `/api/accounts/${UUID}`, { body: "{}", headers: { "If-Match": etag } }),
      {
        fetchImpl,
      },
    );
    expect(new Headers(sent(fetchImpl)[1]?.headers).get("If-Match")).toBe(etag);

    for (const request of [
      req("PATCH", `/api/accounts/${UUID}`, { body: "{}", headers: { "If-Match": "*" } }),
      req("GET", "/api/accounts", { headers: { "If-Match": etag } }),
    ]) {
      const refused = ok();
      expect((await run(request, { fetchImpl: refused })).status).toBe(400);
      expect(refused).not.toHaveBeenCalled();
    }
  });

  it("forwards If-None-Match: * on the snapshot PUT and drops any other", async () => {
    for (const [method, path, value, forwarded] of [
      ["PUT", "/api/snapshots/2026-11", "*", "*"],
      ["PUT", "/api/snapshots/2026-11", '"x"', null],
      ["GET", "/api/accounts", "*", null],
    ] as const) {
      const fetchImpl = ok();
      const body = method === "GET" ? undefined : JSON.stringify({ values: [] });
      await run(req(method, path, { body, headers: { "If-None-Match": value } }), { fetchImpl });
      expect(new Headers(sent(fetchImpl)[1]?.headers).get("If-None-Match")).toBe(forwarded);
    }
  });

  it("forwards an If-Match list on the snapshot PUT only, and refuses a list with anything else in it", async () => {
    const a = '"2026-11-14T09:30:00.000Z"';
    const b = '"2026-11-15T10:00:00.123Z"';
    const list = `${a}, ${b}`;
    const body = JSON.stringify({ values: [] });
    const fetchImpl = ok();
    await run(req("PUT", "/api/snapshots/2026-11", { body, headers: { "If-Match": list } }), {
      fetchImpl,
    });
    expect(new Headers(sent(fetchImpl)[1]?.headers).get("If-Match")).toBe(list);

    for (const request of [
      req("PUT", "/api/snapshots/2026-11", { body, headers: { "If-Match": `${a}, *` } }),
      req("PUT", "/api/snapshots/2026-11", { body, headers: { "If-Match": `${a}, "x"` } }),
      // A PATCH edits one record, so it takes one ETag.
      req("PATCH", `/api/accounts/${UUID}`, { body: "{}", headers: { "If-Match": list } }),
    ]) {
      const refused = ok();
      expect((await run(request, { fetchImpl: refused })).status).toBe(400);
      expect(refused).not.toHaveBeenCalled();
    }
  });

  it("forwards only limit and cursor on GET, and passes X-Next-Cursor back", async () => {
    const fetchImpl = ok({ "X-Next-Cursor": "abc_DEF-1" });
    const res = await run(req("GET", "/api/budget-entries?limit=50&cursor=abc_DEF-0"), {
      fetchImpl,
    });
    expect(sent(fetchImpl)[0]).toBe(
      "https://backend.test/v1/budget-entries?limit=50&cursor=abc_DEF-0",
    );
    expect(res.headers.get("X-Next-Cursor")).toBe("abc_DEF-1");
  });

  it("forwards anonymize to the context pack", async () => {
    const fetchImpl = ok();
    await run(req("GET", "/api/mcp-tokens/context-pack?anonymize=false"), {
      fetchImpl,
    });
    expect(sent(fetchImpl)[0]).toBe(
      "https://backend.test/v1/mcp-tokens/context-pack?anonymize=false",
    );
  });

  it("refuses any other query parameter and drops a malformed X-Next-Cursor", async () => {
    for (const path of [
      "/api/accounts?userId=x",
      "/api/accounts?cursor=a/b",
      "/api/accounts?limit=1&limit=2",
    ]) {
      const fetchImpl = ok();
      expect((await run(req("GET", path), { fetchImpl })).status).toBe(400);
      expect(fetchImpl).not.toHaveBeenCalled();
    }
    const res = await run(req("GET", "/api/accounts"), {
      fetchImpl: ok({ "X-Next-Cursor": "not a cursor" }),
    });
    expect(res.headers.get("X-Next-Cursor")).toBeNull();
  });
});

describe("query and path checks", () => {
  it("forwards a limit of one to four digits only", () => {
    const q = (text: string) => forwardedQuery(new URLSearchParams(text), "GET", "/accounts");
    expect(q("limit=9999")).toBe("?limit=9999");
    expect(q("limit=12345")).toBeNull();
    expect(q("limit=x1")).toBeNull();
    expect(q("limit=1x")).toBeNull();
  });

  it("refuses any query string on a write", async () => {
    expect(forwardedQuery(new URLSearchParams("limit=10"), "POST", "/accounts")).toBeNull();
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await run(req("POST", "/api/accounts?limit=10", { body: "{}" }), {
      fetchImpl,
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ kind: "client" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a path with a control character", () => {
    expect(normaliseApiPath("/api/accounts\u0000")).toBeNull();
    expect(normaliseApiPath("/api/accounts\u001f")).toBeNull();
    expect(normaliseApiPath("/api/accounts ")).toBe("/accounts ");
  });

  it("keeps the bare root rather than trimming it to nothing", () => {
    expect(normaliseApiPath("/api/")).toBe("/");
  });
});

const withEtag = (value: string) =>
  run(req("GET", "/api/accounts"), {
    fetchImpl: vi.fn<typeof fetch>(
      async () => new Response("[]", { status: 200, headers: { ETag: value } }),
    ),
  });

describe("response headers", () => {
  it("marks every refusal as JSON that is never cached", async () => {
    const refusals = [
      await run(req("GET", "/api/nope")),
      await run(req("GET", "/api/accounts", { headers: { "X-Flump-Request": null } })),
      await run(req("GET", "/api/accounts"), { resolveSession: async () => null }),
    ];
    expect(refusals.map((r) => r.status)).toEqual([404, 403, 401]);
    for (const res of refusals) {
      expect(res.headers.get("Content-Type")).toBe("application/json");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("marks a successful body as uncached JSON, with no paging or version header it was not sent", async () => {
    const res = await run(req("GET", "/api/accounts"), {
      fetchImpl: vi.fn<typeof fetch>(async () => new Response("[]", { status: 200 })),
    });
    expect(res.headers.get("Content-Type")).toBe("application/json");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Next-Cursor")).toBeNull();
    expect(res.headers.get("ETag")).toBeNull();
  });

  it("passes a valid ETag back and drops one that is not this API's", async () => {
    const etag = '"2026-11-14T09:30:00.000Z"';
    expect((await withEtag(etag)).headers.get("ETag")).toBe(etag);
    expect((await withEtag('"not-a-date"')).headers.get("ETag")).toBeNull();
  });

  it("answers 502 bad-response when the backend body cannot be read", async () => {
    const broken = new ReadableStream({
      start(controller) {
        controller.error(new Error("connection reset"));
      },
    });
    const res = await run(req("GET", "/api/accounts"), {
      fetchImpl: vi.fn<typeof fetch>(async () => new Response(broken, { status: 200 })),
    });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ kind: "bad-response" });
  });
});

const sentBody = (fetchImpl: Mock<typeof fetch>) => fetchImpl.mock.calls[0][1]?.body;

const streamed = (parts: Array<string>) =>
  new Request(`${ORIGIN}/api/accounts`, {
    method: "POST",
    headers: { "X-Flump-Request": "1", Origin: ORIGIN, "Content-Type": "application/json" },
    body: new ReadableStream({
      start(controller) {
        for (const part of parts) {
          controller.enqueue(new TextEncoder().encode(part));
        }
        controller.close();
      },
    }),
    // @ts-expect-error duplex is required for stream bodies in Node
    duplex: "half",
  });

describe("body cap and forwarding", () => {
  it("refuses a body whose declared length is over the cap without reading it", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await run(
      req("POST", "/api/accounts", {
        body: "{}",
        headers: { "Content-Length": String(MAX_BODY_BYTES + 1) },
      }),
      { fetchImpl },
    );
    expect(res.status).toBe(413);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly the cap, declared or streamed, and forwards it unchanged", async () => {
    // {"p":"xxx...x"} is 8 characters of wrapping plus the padding, so the padding is the cap less 8.
    const body = JSON.stringify({ p: "x".repeat(MAX_BODY_BYTES - 8) });
    expect(body.length).toBe(MAX_BODY_BYTES);

    const declared = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    const one = await run(
      req("POST", "/api/accounts", { body, headers: { "Content-Length": String(body.length) } }),
      { fetchImpl: declared },
    );
    expect(one.status).toBe(200);
    expect(sentBody(declared)).toBe(body);

    const streamedFetch = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    const two = await run(streamed([body]), { fetchImpl: streamedFetch });
    expect(two.status).toBe(200);
    expect(sentBody(streamedFetch)).toBe(body);
  });

  it("joins a body sent in several pieces in order", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    const res = await run(streamed(['{"name":', '"Joint ', 'savings"}']), {
      fetchImpl,
    });
    expect(res.status).toBe(200);
    expect(sentBody(fetchImpl)).toBe('{"name":"Joint savings"}');
  });

  it.each([
    ["application/json;charset=utf-8", 200],
    ["application/json ; charset=utf-8", 200],
    ["Application/JSON", 200],
    ["application/jsonp; charset=utf-8", 415],
    ["text/x-application/json", 415],
  ])("Content-Type %s gives %i", async (type, status) => {
    const res = await run(
      req("POST", "/api/accounts", { body: "{}", headers: { "Content-Type": type } }),
    );
    expect(res.status).toBe(status);
  });
});

const runDefault = (
  request: Request,
  fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}")),
) =>
  handleApiProxy(loaderArgs(request), {
    fetchImpl,
  });

describe("the default session resolver", () => {
  afterEach(() => vi.mocked(getAuthSession).mockReset());

  it("asks the auth helper without forcing a sign-in, and forwards its token and refreshed cookie", async () => {
    const token = ["access", "token", String(Date.now())].join("-");
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: 42 },
      accessToken: token,
      headers: new Headers({ "Set-Cookie": "wos-session=refreshed; Path=/" }),
    });
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response("{}"));
    const res = await runDefault(req("GET", "/api/accounts"), fetchImpl);
    expect(res.status).toBe(200);
    expect(getAuthSession).toHaveBeenCalledWith(expect.anything(), { ensureSignedIn: false });
    const [, init] = fetchImpl.mock.calls[0];
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${token}`);
    expect(res.headers.getSetCookie()).toEqual(["wos-session=refreshed; Path=/"]);
  });

  it.each([
    ["no user", { user: null, accessToken: "tok" }],
    ["no access token", { user: { id: "user_1" }, accessToken: undefined }],
  ])("401 with %s, without calling the backend", async (_label, auth) => {
    vi.mocked(getAuthSession).mockResolvedValue({ ...auth, headers: undefined });
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await runDefault(req("GET", "/api/accounts"), fetchImpl);
    expect(res.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

const answer = (status: number, retryAfter?: string) =>
  run(req("GET", "/api/accounts"), {
    fetchImpl: vi.fn<typeof fetch>(
      async () =>
        new Response("{}", {
          status,
          headers: retryAfter === undefined ? {} : { "Retry-After": retryAfter },
        }),
    ),
  });

describe("refusal bodies and upstream failures", () => {
  it("names a refused write-convention header as a client error", async () => {
    const etag = '"2026-11-14T09:30:00.000Z"';
    for (const request of [
      req("PATCH", `/api/accounts/${UUID}`, { body: "{}", headers: { "Idempotency-Key": "k" } }),
      req("PATCH", `/api/accounts/${UUID}`, { body: "{}", headers: { "If-Match": "*" } }),
      req("POST", "/api/accounts", { body: "{}", headers: { "If-Match": etag } }),
    ]) {
      const fetchImpl = vi.fn<typeof fetch>();
      const res = await run(request, { fetchImpl });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ kind: "client" });
      expect(fetchImpl).not.toHaveBeenCalled();
    }
  });

  it("turns any 3xx, including 300, into a server error", async () => {
    for (const status of [300, 302, 500]) {
      const res = await run(req("GET", "/api/accounts"), {
        fetchImpl: vi.fn<typeof fetch>(async () => new Response(null, { status })),
      });
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ kind: "server" });
    }
  });

  it("keeps Retry-After only on a 429 and only as a whole number of seconds", async () => {
    expect((await answer(429, "120")).headers.get("Retry-After")).toBe("120");
    expect((await answer(400, "42")).headers.get("Retry-After")).toBeNull();
    expect((await answer(429)).headers.get("Retry-After")).toBeNull();
    expect((await answer(429, "in 42")).headers.get("Retry-After")).toBeNull();
    expect((await answer(429, "42s")).headers.get("Retry-After")).toBeNull();
    expect((await answer(429, "1234567")).headers.get("Retry-After")).toBeNull();
  });
});

const withSignal = (signal: AbortSignal) =>
  new Request(`${ORIGIN}/api/accounts`, {
    headers: { "X-Flump-Request": "1", Origin: ORIGIN },
    signal,
  });

const hanging = (seen: { signal?: AbortSignal }) =>
  vi.fn<typeof fetch>(
    (_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        seen.signal = init?.signal ?? undefined;
        if (init?.signal?.aborted) {
          reject(init?.signal.reason);
        }
        init?.signal?.addEventListener("abort", () => reject(init?.signal?.reason));
      }),
  );

describe("cancellation and clean-up", () => {
  afterEach(() => vi.useRealTimers());

  it("cancels the backend call when the browser has already gone", async () => {
    const browser = new AbortController();
    browser.abort(new Error("navigated away"));
    const seen: { signal?: AbortSignal } = {};
    const res = await run(withSignal(browser.signal), { fetchImpl: hanging(seen) });
    expect(seen.signal?.aborted).toBe(true);
    expect(res.status).toBe(503);
  });

  it("cancels the backend call when the browser goes mid-request", async () => {
    const browser = new AbortController();
    const seen: { signal?: AbortSignal } = {};
    const pending = run(withSignal(browser.signal), { fetchImpl: hanging(seen) });
    await vi.waitFor(() => expect(seen.signal).toBeDefined());
    expect(seen.signal?.aborted).toBe(false);
    browser.abort(new Error("navigated away"));
    expect((await pending).status).toBe(503);
    expect(seen.signal?.aborted).toBe(true);
  });

  it("leaves no timer running and stops listening to the browser once it has answered", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const browser = new AbortController();
    let upstream: AbortSignal | undefined;
    const res = await run(withSignal(browser.signal), {
      fetchImpl: vi.fn<typeof fetch>(async (_url: RequestInfo | URL, init?: RequestInit) => {
        upstream = init?.signal ?? undefined;
        return new Response("{}", { status: 200 });
      }),
    });
    expect(res.status).toBe(200);
    expect(vi.getTimerCount()).toBe(0);
    browser.abort(new Error("closed the tab later"));
    expect(upstream?.aborted).toBe(false);
  });
});
