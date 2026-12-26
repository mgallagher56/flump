import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import type { AiDataSet } from "@flump/api-contract";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { describe, expect, it, vi } from "vite-plus/test";
import { FailedAuthLimiter } from "../auth/failed-auth-limiter.js";
import { McpRateLimiter } from "../auth/rate-limiter.js";
import type { RateLimitResult } from "../auth/rate-limiter.js";
import {
  AuthenticationError,
  AuthorizationError,
  ConnectionNotApprovedError,
  hashPatToken,
  TokenVerifier,
} from "../auth/token-verifier.js";
import type { VerifiedToken } from "../auth/token-verifier.js";
import { allDataSets } from "../data-access.js";
import { REFUSED_TOOL, WAITING_TOOL } from "../refused-server.js";
import { createFakeImports, SEEDED_BATCH_ID } from "../testing/fake-imports.js";
import { createFakeProvider } from "../testing/fake-provider.js";
import { emptyUser } from "../testing/personas.js";
import type { McpUserDataProvider } from "../types.js";
import {
  countToolCalls,
  HttpMcpHandler,
  MAX_BATCH_SIZE,
  MAX_BODY_BYTES,
  wwwAuthenticateFor,
} from "./http.js";
import type { HttpTransportOptions } from "./http.js";

/** A real Node request carrying the fields a test sets; the handler reads headers, ip and body. */
function nodeReq(init: {
  headers?: NodeJS.Dict<string | Array<string>>;
  ip?: string;
  body?: unknown;
}) {
  return Object.assign(new IncomingMessage(new Socket()), init);
}

/** A real rate limiter whose `checkLimit` answers with the given function. */
function stubRateLimiter(checkLimit: (key: string) => Promise<RateLimitResult>): McpRateLimiter {
  const limiter = new McpRateLimiter();
  vi.spyOn(limiter, "checkLimit").mockImplementation(checkLimit);
  return limiter;
}

const refusingRateLimiter = () =>
  stubRateLimiter(async () => ({
    allowed: false,
    limit: 60,
    remaining: 0,
    resetSeconds: 12,
    message: "slow",
  }));
const throwingRateLimiter = () =>
  stubRateLimiter(async () => {
    throw new Error("limiter broke");
  });

/** These tests stop at auth or the transport, so the data provider is never read. */
const notUsed = () => Promise.reject(new Error("the data provider is not used by this test"));
const noDataProvider: McpUserDataProvider = {
  getUserFinancialData: notUsed,
  getAccounts: notUsed,
  getClosedAccounts: notUsed,
  getProfileFacts: notUsed,
  getNetWorthBasis: notUsed,
  getAccountSnapshots: notUsed,
  getDataCoverage: notUsed,
  getTaxRecords: notUsed,
  getBudgetEntries: notUsed,
  getInvoices: notUsed,
  getWorkLogEntries: notUsed,
  getBalances: notUsed,
  getSavingsGoals: notUsed,
  getEditableDetails: notUsed,
  getPayHours: notUsed,
  getBusiness: notUsed,
  getCheckIns: notUsed,
  getCheckInDay: notUsed,
  getYearPlanChoices: notUsed,
  getPayHistory: notUsed,
};

const newHandler = () => new HttpMcpHandler({ dataProvider: noDataProvider });
const PAT = "flump_pat_0123456789abcdef0123456789abcdef";
const unsignedJwt = `eyJhbGciOiJub25lIn0.${Buffer.from('{"sub":"x"}').toString("base64")}.sig`;

const headers: Array<[string, string | undefined]> = [
  ["missing Authorization", undefined],
  ["malformed Authorization", "Basic abc"],
  ["mock-session-token", "Bearer mock-session-token"],
  ["mock_mcp_x", "Bearer mock_mcp_x"],
  ["unsigned JWT", `Bearer ${unsignedJwt}`],
  ["PAT with no store", `Bearer ${PAT}`],
];

describe("HttpMcpHandler auth failures", () => {
  for (const [name, header] of headers) {
    it(`web request: ${name} is 401`, async () => {
      const handler = newHandler();
      const req = new Request("http://localhost/mcp", {
        method: "POST",
        headers: header ? { authorization: header } : {},
      });
      const res = await handler.handleWebRequest(req);
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toMatch(/^Bearer/);
    });

    it(`express request: ${name} is 401`, async () => {
      const handler = newHandler();
      let status = 0;
      const res: any = {
        status(code: number) {
          status = code;
          return this;
        },
        setHeader() {
          return this;
        },
        json() {
          return this;
        },
      };
      await handler.handleExpressRequest(
        nodeReq({ headers: header ? { authorization: header } : {} }),
        res,
      );
      expect(status).toBe(401);
    });
  }
});

describe("HttpMcpHandler hardening", () => {
  const webReq = (auth: string, ip = "9.9.9.9") =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { authorization: auth, "x-forwarded-for": ip },
    });

  it("accepts a lower-case bearer scheme as a well-formed header (fails on the token, not the scheme)", async () => {
    const res = await newHandler().handleWebRequest(webReq("bearer mock-session-token"));
    const body = await res.json();
    expect(body.message).not.toMatch(/malformed/i);
  });

  it("returns 429 with Retry-After on the 11th failed attempt from one IP", async () => {
    const h = new HttpMcpHandler({
      dataProvider: noDataProvider,
      failedAuthLimiter: new FailedAuthLimiter(10, 60_000),
    });
    for (let i = 0; i < 10; i++) {
      expect((await h.handleWebRequest(webReq(`Bearer ${PAT}`))).status).toBe(401);
    }
    const res = await h.handleWebRequest(webReq(`Bearer ${PAT}`));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    // another IP is unaffected
    expect((await h.handleWebRequest(webReq(`Bearer ${PAT}`, "8.8.8.8"))).status).toBe(401);
  });

  it("express: 11th failure is 429 with Retry-After", async () => {
    const h = new HttpMcpHandler({ dataProvider: noDataProvider });
    const call = async () => {
      const out: { status: number; headers: Record<string, string> } = { status: 0, headers: {} };
      const res: any = {
        status(c: number) {
          out.status = c;
          return this;
        },
        setHeader(k: string, v: string) {
          out.headers[k.toLowerCase()] = v;
          return this;
        },
        json() {
          return this;
        },
      };
      await h.handleExpressRequest(
        nodeReq({ ip: "7.7.7.7", headers: { authorization: `Bearer ${PAT}` } }),
        res,
      );
      return out;
    };
    for (let i = 0; i < 10; i++) {
      expect((await call()).status).toBe(401);
    }
    const last = await call();
    expect(last.status).toBe(429);
    expect(Number(last.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("non-auth errors return a generic 400 with no err.message", async () => {
    const h = new HttpMcpHandler({ dataProvider: noDataProvider });
    vi.spyOn(TokenVerifier.prototype, "identifyAuthorizationHeader").mockImplementation(
      async () => {
        throw new Error("internal db password=hunter2");
      },
    );
    const res = await h.handleWebRequest(webReq(`Bearer ${PAT}`));
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("hunter2");

    let sent: any;
    const eres: any = {
      status() {
        return this;
      },
      setHeader() {
        return this;
      },
      json(b: unknown) {
        sent = b;
        return this;
      },
    };
    await h.handleExpressRequest(nodeReq({ headers: {} }), eres);
    expect(JSON.stringify(sent)).not.toContain("hunter2");
    vi.restoreAllMocks();
  });

  it("counts concurrent attempts atomically: a burst cannot overshoot the limit", async () => {
    const limiter = new FailedAuthLimiter(3, 60_000);
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const h = new HttpMcpHandler({
      dataProvider: noDataProvider,
      failedAuthLimiter: limiter,
    });
    // Every verification waits until the whole burst is in flight, the case a check-then-record
    // limiter got wrong.
    vi.spyOn(TokenVerifier.prototype, "identifyAuthorizationHeader").mockImplementation(
      async () => {
        await gate;
        throw new AuthenticationError("bad token");
      },
    );
    const burst = Array.from({ length: 20 }, () =>
      h.handleWebRequest(webReq(`Bearer ${PAT}`, "8.8.8.8")),
    );
    await new Promise((r) => {
      setTimeout(r, 10);
    });
    release();
    const statuses = (await Promise.all(burst)).map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(3);
    expect(statuses.filter((s) => s === 429)).toHaveLength(17);
    vi.restoreAllMocks();
  });

  it("gives back the attempt when verification fails for a non-auth reason", async () => {
    const limiter = new FailedAuthLimiter(1, 60_000);
    const h = new HttpMcpHandler({
      dataProvider: noDataProvider,
      failedAuthLimiter: limiter,
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(TokenVerifier.prototype, "identifyAuthorizationHeader").mockImplementation(
      async () => {
        throw new Error("db down");
      },
    );
    for (let i = 0; i < 3; i++) {
      expect((await h.handleWebRequest(webReq(`Bearer ${PAT}`, "9.9.9.9"))).status).toBe(400);
    }
    vi.restoreAllMocks();
  });

  it("logs through the injected logger by error name only, never the console (L6)", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const logger = { warn: vi.fn(), error: vi.fn() };
    const h = new HttpMcpHandler({ dataProvider: noDataProvider, logger });
    vi.spyOn(TokenVerifier.prototype, "identifyAuthorizationHeader").mockImplementation(
      async () => {
        throw new Error(`db down for ${PAT}`);
      },
    );
    expect((await h.handleWebRequest(webReq(`Bearer ${PAT}`))).status).toBe(400);
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
    expect(logger.error).toHaveBeenCalledWith("MCP request failed: Error");
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(PAT);
    vi.restoreAllMocks();
  });

  it("clears the IP's failure count after a successful authentication (web)", async () => {
    const limiter = new FailedAuthLimiter(2, 60_000);
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      devToken: "dev-secret",
      failedAuthLimiter: limiter,
    });
    await limiter.attempt("7.7.7.7"); // a failed guess: counted, never given back
    const res = await handler.handleWebRequest(webReq("Bearer dev-secret", "7.7.7.7"));
    // Accepted: what answers is the transport, about the missing Accept header.
    expect(res.status).toBe(406);
    await limiter.attempt("7.7.7.7");
    expect((await limiter.attempt("7.7.7.7")).blocked).toBe(false);
  });

  it("clears the IP's failure count after a successful authentication (express)", async () => {
    const limiter = new FailedAuthLimiter(2, 60_000);
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      devToken: "dev-secret",
      failedAuthLimiter: limiter,
    });
    await limiter.attempt("7.7.7.8"); // a failed guess: counted, never given back
    const outcome = await handler.authenticateExpress(
      nodeReq({ ip: "7.7.7.8", headers: { authorization: "Bearer dev-secret" } }),
    );
    expect(outcome.ok).toBe(true);
    await limiter.attempt("7.7.7.8");
    expect((await limiter.attempt("7.7.7.8")).blocked).toBe(false);
  });
});

const rpc = (method: string, id = 1) => ({ jsonrpc: "2.0", id, method, params: {} });

const expressReq = (body: unknown) =>
  nodeReq({ headers: { authorization: `Bearer ${PAT}` }, body });

const toolCalls = (length: number) => Array.from({ length }, (_, i) => rpc("tools/call", i + 1));

describe("usage counted per tools/call", () => {
  const record = (id: string) => ({
    id,
    userId: "user-1",
    tokenHash: hashPatToken(PAT),
    scopes: ["mcp:read:anonymized"],
    anonymizeInstitutions: true,
    expiresAt: new Date(Date.now() + 86_400_000),
    revokedAt: null,
  });
  const setup = (allowed: boolean) => {
    const calls: Array<[string, number]> = [];
    const keys: Array<string> = [];
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      devToken: "dev-secret",
      tokenStore: {
        findTokenByHash: async () => record("tok-1"),
        recordRequest: async (id, n) => {
          calls.push([id, n]);
        },
      },
      rateLimiter: stubRateLimiter(async (key) => {
        keys.push(key);
        return { allowed, limit: 60, remaining: allowed ? 59 : 0, resetSeconds: 1, message: "x" };
      }),
    });
    return { handler, calls, keys };
  };
  const init = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "t", version: "1" },
    },
  };
  const webReq = (body: string | unknown, extra: Record<string, string> = {}, auth = PAT) =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${auth}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...extra,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const expressRes: any = {
    status: () => expressRes,
    setHeader: () => expressRes,
    json: () => expressRes,
  };

  it("countToolCalls handles single, batch and junk bodies", () => {
    expect(countToolCalls(rpc("tools/call"))).toBe(1);
    expect(countToolCalls([rpc("tools/call"), rpc("tools/list", 2), rpc("tools/call", 3)])).toBe(2);
    expect(countToolCalls(undefined)).toBe(0);
    expect(countToolCalls(null)).toBe(0);
    expect(countToolCalls("x")).toBe(0);
  });

  const batchRefusal = {
    jsonrpc: "2.0",
    id: null,
    error: {
      code: -32_600,
      message: `Too many messages in one batch. Send at most ${MAX_BATCH_SIZE}.`,
    },
  };

  it("counts and charges every call of the largest batch", async () => {
    const { handler, calls, keys } = setup(true);
    const batch = toolCalls(MAX_BATCH_SIZE);
    await handler.handleWebRequest(webReq(batch));
    expect(keys).toHaveLength(MAX_BATCH_SIZE);
    keys.length = 0;
    expect((await handler.authenticateExpress(expressReq(batch), batch)).ok).toBe(true);
    expect(keys).toHaveLength(MAX_BATCH_SIZE);
    expect(calls).toEqual([
      ["tok-1", MAX_BATCH_SIZE],
      ["tok-1", MAX_BATCH_SIZE],
    ]);
  });

  it("refuses a larger batch with a JSON-RPC error, charged once and not recorded", async () => {
    const { handler, calls, keys } = setup(true);
    const batch = [...toolCalls(MAX_BATCH_SIZE), rpc("ping", 99)];
    const web = await handler.handleWebRequest(webReq(batch));
    expect(web.status).toBe(400);
    expect(await web.json()).toEqual(batchRefusal);
    expect(await handler.authenticateExpress(expressReq(batch), batch)).toEqual({
      ok: false,
      status: 400,
      body: batchRefusal,
    });
    expect(keys).toHaveLength(2);
    expect(calls).toEqual([]);
  });

  it("charges a request without a tool call once", async () => {
    const { handler, keys } = setup(true);
    await handler.handleWebRequest(webReq([rpc("ping"), rpc("tools/list", 2)]));
    await handler.authenticateExpress(expressReq(rpc("tools/list")), rpc("tools/list"));
    await handler.authenticateExpress(expressReq(undefined));
    expect(keys).toHaveLength(3);
  });

  it("holds the limit per tool call, across single and batched calls", async () => {
    for (const path of ["web", "express"] as const) {
      const recordRequest = vi.fn(async () => {});
      const forgive = vi.spyOn(FailedAuthLimiter.prototype, "forgive");
      const handler = new HttpMcpHandler({
        dataProvider: noDataProvider,
        tokenStore: { findTokenByHash: async () => record("tok-1"), recordRequest },
        rateLimiter: new McpRateLimiter(5, 100),
      });
      const statusOf = async (body: unknown) => {
        if (path === "web") {
          return (await handler.handleWebRequest(webReq(body))).status;
        }
        const outcome = await handler.authenticateExpress(expressReq(body), body);
        return outcome.ok ? 200 : outcome.status;
      };
      expect(await statusOf(toolCalls(4))).toBe(200);
      expect(await statusOf(toolCalls(2))).toBe(429);
      expect(await statusOf(rpc("tools/call"))).toBe(429);
      expect(recordRequest).toHaveBeenCalledTimes(1);
      expect(forgive.mock.calls.length).toBeGreaterThan(0);
      forgive.mockRestore();
    }
  });

  it("still asks an unknown caller to sign in, whatever the batch size", async () => {
    const { handler, keys } = setup(true);
    const batch = toolCalls(MAX_BATCH_SIZE + 1);
    expect((await handler.handleWebRequest(webReq(batch, {}, "nope"))).status).toBe(401);
    const outcome = await handler.authenticateExpress(
      nodeReq({ headers: { authorization: "Bearer nope" } }),
      batch,
    );
    expect(outcome).toMatchObject({ ok: false, status: 401 });
    expect(keys).toEqual([]);
  });

  it("web: initialize plus list counts 0 tool calls", async () => {
    const { handler, calls } = setup(true);
    await handler.handleWebRequest(webReq([rpc("initialize"), rpc("tools/list", 2)]));
    expect(calls).toEqual([["tok-1", 0]]);
  });

  it("web: a batch of 2 tool calls counts 2", async () => {
    const { handler, calls } = setup(true);
    await handler.handleWebRequest(webReq([rpc("tools/call"), rpc("tools/call", 2)]));
    expect(calls).toEqual([["tok-1", 2]]);
  });

  it("web: the cloned body still reaches the transport", async () => {
    const { handler, calls } = setup(true);
    const res = await handler.handleWebRequest(webReq(init));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("serverInfo");
    expect(calls).toEqual([["tok-1", 0]]);
  });

  it("web: a malformed body counts 0 and still updates lastUsedAt", async () => {
    const { handler, calls } = setup(true);
    await handler.handleWebRequest(webReq("{not json"));
    expect(calls).toEqual([["tok-1", 0]]);
  });

  it("web: 413 when content-length exceeds 1 MB, with no usage write", async () => {
    const { handler, calls } = setup(true);
    const res = await handler.handleWebRequest(
      webReq(init, { "content-length": String(MAX_BODY_BYTES + 1) }),
    );
    expect(res.status).toBe(413);
    expect(calls).toEqual([]);
  });

  it("web: 413 for an oversized body of unknown length", async () => {
    const { handler, calls } = setup(true);
    const big = "x".repeat(MAX_BODY_BYTES + 10);
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(big));
        c.close();
      },
    });
    const req = new Request("http://localhost/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${PAT}`, "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    const res = await handler.handleWebRequest(req);
    expect(res.status).toBe(413);
    expect(calls).toEqual([]);
  });

  it("web: a dev-token request (no tokenId) is not recorded", async () => {
    const { handler, calls, keys } = setup(true);
    await handler.handleWebRequest(webReq(init, {}, "dev-secret"));
    expect(calls).toEqual([]);
    expect(keys).toEqual(["usr:dev_user"]);
  });

  it("express: initialize plus list counts 0, a batch of 2 counts 2", async () => {
    const { handler, calls } = setup(true);
    await handler.handleExpressRequest(
      expressReq([rpc("initialize"), rpc("tools/list", 2)]),
      expressRes,
    );
    await handler.handleExpressRequest(
      expressReq([rpc("tools/call"), rpc("tools/call", 2)]),
      expressRes,
    );
    expect(calls).toEqual([
      ["tok-1", 0],
      ["tok-1", 2],
    ]);
  });

  it("express: passes parsedBody ?? req.body through to the transport", async () => {
    const spy = vi
      .spyOn(StreamableHTTPServerTransport.prototype, "handleRequest")
      .mockResolvedValue(undefined);
    const { handler, calls } = setup(true);
    const parsed = [rpc("tools/call")];
    await handler.handleExpressRequest(expressReq({ ignored: true }), expressRes, parsed);
    await handler.handleExpressRequest(expressReq(rpc("tools/list")), expressRes);
    expect(spy.mock.calls[0]?.[2]).toBe(parsed);
    expect(spy.mock.calls[1]?.[2]).toEqual(rpc("tools/list"));
    expect(calls).toEqual([
      ["tok-1", 1],
      ["tok-1", 0],
    ]);
    spy.mockRestore();
  });

  it("keys the rate limiter by namespaced token id", async () => {
    const { handler, keys } = setup(false);
    await handler.handleWebRequest(webReq(rpc("tools/call")));
    expect(keys).toEqual(["tok:tok-1"]);
  });

  it("429s are not recorded (web and express)", async () => {
    const { handler, calls } = setup(false);
    const w = await handler.handleWebRequest(webReq([rpc("tools/call")]));
    await handler.handleExpressRequest(expressReq([rpc("tools/call")]), expressRes);
    expect(w.status).toBe(429);
    expect(calls).toEqual([]);
  });

  it("a failing usage write is logged and does not fail the request", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { handler } = setup(true);
    vi.spyOn(TokenVerifier.prototype, "recordRequest").mockRejectedValue(new Error("db down"));
    const res = await handler.handleWebRequest(webReq(init));
    expect(res.status).toBe(200);
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
    vi.restoreAllMocks();
  });

  it("does not record usage for failed authentication", async () => {
    const { handler, calls } = setup(true);
    await handler.handleWebRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { authorization: "Bearer nope" },
      }),
    );
    expect(calls).toEqual([]);
  });
});

describe("HttpMcpHandler kill switch and Origin validation (E20-N18)", () => {
  const dp = noDataProvider;
  const webReq = (origin?: string, auth?: string) =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        ...(origin && { origin }),
        ...(auth && { authorization: auth }),
      },
    });
  const expressRes = () => {
    const out: { status: number; body: unknown } = { status: 0, body: undefined };
    const res: any = {
      status(code: number) {
        out.status = code;
        return this;
      },
      setHeader() {
        return this;
      },
      json(b: unknown) {
        out.body = b;
        return this;
      },
    };
    return { out, res };
  };

  it("web: 503 before auth when disabled, even with no credentials", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, isEnabled: () => false });
    expect((await h.handleWebRequest(webReq())).status).toBe(503);
  });

  it("express: 503 before auth when disabled", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, isEnabled: () => false });
    const { out, res } = expressRes();
    await h.handleExpressRequest(nodeReq({ headers: {} }), res);
    expect(out.status).toBe(503);
  });

  it("503 wins over a bad Origin", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, isEnabled: () => false });
    expect((await h.handleWebRequest(webReq("https://evil.example"))).status).toBe(503);
  });

  it("web: a disallowed Origin gets 403 before auth", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp });
    const res = await h.handleWebRequest(webReq("https://evil.example", `Bearer ${PAT}`));
    expect(res.status).toBe(403);
  });

  it("express: a disallowed Origin gets 403, and does not count as a failed auth", async () => {
    const limiter = new FailedAuthLimiter(1, 60_000);
    const h = new HttpMcpHandler({ dataProvider: dp, failedAuthLimiter: limiter });
    for (let i = 0; i < 3; i++) {
      const { out, res } = expressRes();
      await h.handleExpressRequest(
        nodeReq({ headers: { origin: "https://evil.example" }, ip: "1.1.1.1" }),
        res,
      );
      expect(out.status).toBe(403);
    }
    const { out, res } = expressRes();
    await h.handleExpressRequest(nodeReq({ headers: {}, ip: "1.1.1.1" }), res);
    expect(out.status).toBe(401);
  });

  it("the literal null Origin is rejected unless listed", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp });
    expect((await h.handleWebRequest(webReq("null"))).status).toBe(403);
  });

  it("a listed Origin passes the gate (case and trailing slash insensitive) and reaches auth", async () => {
    const h = new HttpMcpHandler({
      dataProvider: dp,
      allowedOrigins: ["https://App.Example.com/"],
    });
    expect((await h.handleWebRequest(webReq("https://app.example.com"))).status).toBe(401);
  });

  it("no Origin header is allowed through to auth", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, allowedOrigins: [] });
    expect((await h.handleWebRequest(webReq())).status).toBe(401);
  });

  it("web: an empty Origin header is 403", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, allowedOrigins: ["https://app.example.com"] });
    const req = new Request("http://localhost/mcp", { method: "POST", headers: { origin: "" } });
    expect((await h.handleWebRequest(req)).status).toBe(403);
  });

  it("scheme or port mismatch is 403", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, allowedOrigins: ["https://app.example.com"] });
    for (const o of ["http://app.example.com", "https://app.example.com:8443"]) {
      expect((await h.handleWebRequest(webReq(o))).status).toBe(403);
    }
  });

  it("express: a non-string Origin (repeated header) is 403, not a throw", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, allowedOrigins: ["https://app.example.com"] });
    const { out, res } = expressRes();
    await h.handleExpressRequest(
      nodeReq({ headers: { origin: ["https://app.example.com", "https://evil.example"] } }),
      res,
    );
    expect(out.status).toBe(403);
  });

  it("express: a listed Origin reaches auth (401 without a token)", async () => {
    const h = new HttpMcpHandler({ dataProvider: dp, allowedOrigins: ["https://app.example.com"] });
    const { out, res } = expressRes();
    await h.handleExpressRequest(nodeReq({ headers: { origin: "https://app.example.com" } }), res);
    expect(out.status).toBe(401);
  });

  it("web: a listed Origin with a valid token is not rejected by the gate or auth", async () => {
    const tokenStore = {
      findTokenByHash: vi.fn().mockResolvedValue({
        id: "t1",
        userId: "u1",
        tokenHash: hashPatToken(PAT),
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        expiresAt: new Date(Date.now() + 86_400_000),
        revokedAt: null,
      }),
      recordRequest: vi.fn().mockResolvedValue(undefined),
    };
    const h = new HttpMcpHandler({
      dataProvider: dp,
      tokenStore,
      allowedOrigins: ["https://app.example.com"],
    });
    const req = new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        origin: "https://app.example.com",
        authorization: `Bearer ${PAT}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "t", version: "1" },
        },
      }),
    });
    const res = await h.handleWebRequest(req);
    expect([401, 403, 503]).not.toContain(res.status);
    expect(tokenStore.findTokenByHash).toHaveBeenCalled();
  });

  it('Origin "null" stays 403 when the backend config contains null (entry is dropped)', async () => {
    // Mirrors mcp.service.ts: allowedOrigins comes from readMcpAccessConfig, which drops null and *.
    const h = new HttpMcpHandler({ dataProvider: dp, allowedOrigins: [] });
    expect((await h.handleWebRequest(webReq("null"))).status).toBe(403);
  });
});

describe("audit and staging wiring (re-plan PR D)", () => {
  it("passes the verified token, client name and staging provider to every tool call", async () => {
    const events: Array<{ tokenId?: string; clientName?: string; tool: string; outcome: string }> =
      [];
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: {
        findTokenByHash: async () => ({
          id: "tok-9",
          userId: "user-9",
          tokenHash: hashPatToken(PAT),
          scopes: ["mcp:read:anonymized"],
          anonymizeInstitutions: true,
          expiresAt: new Date(Date.now() + 86_400_000),
          revokedAt: null,
        }),
      },
      imports: createFakeImports(),
      dataAccessFor: async () => allDataSets(false),
      fingerprintArgs: () => "f".repeat(64),
      audit: (caller, event) => {
        events.push({
          tokenId: caller.token.tokenId,
          clientName: caller.clientName,
          tool: event.tool,
          outcome: event.outcome,
        });
      },
    });
    const res = await handler.handleWebRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${PAT}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "user-agent": "test-client/1.0",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_import_status", arguments: { batchId: SEEDED_BATCH_ID } },
        }),
      }),
    );
    await res.text();
    // The token lacks write:stage, so the call is refused and audited as denied.
    expect(events).toEqual([
      {
        tokenId: "tok-9",
        clientName: "test-client/1.0",
        tool: "get_import_status",
        outcome: "denied",
      },
    ]);
  });
});

describe("authenticateExpress (the checks every PAT route shares)", () => {
  const record = {
    id: "tok-1",
    userId: "user-1",
    tokenHash: hashPatToken(PAT),
    scopes: ["mcp:read:anonymized"],
    anonymizeInstitutions: true,
    expiresAt: new Date(Date.now() + 86_400_000),
    revokedAt: null,
  };
  const handlerWith = (overrides: object = {}) => {
    const recordRequest = vi.fn().mockResolvedValue(undefined);
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: {
        findTokenByHash: async (hash: string) => (hash === record.tokenHash ? record : null),
        recordRequest,
      },
      ...overrides,
    });
    return { handler, recordRequest };
  };
  const req = (authorization?: string, extra: Record<string, string> = {}) =>
    nodeReq({
      ip: "5.5.5.5",
      headers: authorization ? { authorization, ...extra } : { ...extra },
    });

  it("returns the verified token and records the use, with no tool call counted", async () => {
    const { handler, recordRequest } = handlerWith();
    const outcome = await handler.authenticateExpress(req(`Bearer ${PAT}`));
    expect(outcome).toEqual({
      ok: true,
      token: {
        userId: "user-1",
        tokenId: "tok-1",
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        type: "pat",
      },
    });
    expect(recordRequest).toHaveBeenCalledWith("tok-1", 0);
  });

  it("refuses an unknown token with 401 and a WWW-Authenticate header, recording nothing", async () => {
    const { handler, recordRequest } = handlerWith();
    const outcome = await handler.authenticateExpress(req(`Bearer ${PAT}x`));
    expect(outcome).toMatchObject({
      ok: false,
      status: 401,
      headers: { "WWW-Authenticate": expect.stringMatching(/^Bearer/) },
    });
    expect(recordRequest).not.toHaveBeenCalled();
  });

  it("answers 503 before auth when the kill switch is on, and 403 for a disallowed Origin", async () => {
    const off = handlerWith({ isEnabled: () => false });
    expect(await off.handler.authenticateExpress(req(`Bearer ${PAT}`))).toMatchObject({
      ok: false,
      status: 503,
      body: { error: "mcp_disabled" },
    });
    const { handler, recordRequest } = handlerWith();
    expect(
      await handler.authenticateExpress(req(`Bearer ${PAT}`, { origin: "https://evil.example" })),
    ).toMatchObject({ ok: false, status: 403, body: { error: "origin_not_allowed" } });
    expect(recordRequest).not.toHaveBeenCalled();
  });

  it("answers 429 with Retry-After over the token's rate limit, recording nothing", async () => {
    const { handler, recordRequest } = handlerWith({
      rateLimiter: { checkLimit: () => ({ allowed: false, resetSeconds: 7, message: "x" }) },
    });
    expect(await handler.authenticateExpress(req(`Bearer ${PAT}`))).toMatchObject({
      ok: false,
      status: 429,
      headers: { "Retry-After": "7" },
    });
    expect(recordRequest).not.toHaveBeenCalled();
  });

  it("blocks an address after too many failed attempts, even with a good token", async () => {
    const { handler } = handlerWith({ failedAuthLimiter: new FailedAuthLimiter(2, 60_000) });
    for (let i = 0; i < 2; i++) {
      expect(await handler.authenticateExpress(req("Bearer nope"))).toMatchObject({ status: 401 });
    }
    expect(await handler.authenticateExpress(req(`Bearer ${PAT}`))).toMatchObject({
      ok: false,
      status: 429,
    });
  });
});

const onlyFriends = (name: string, v: { userId: string }) =>
  name !== "get_retirement_picture" || v.userId === "friend";

const currencyFor = async (v: { userId: string }) => (v.userId === "in-ireland" ? "EUR" : "GBP");

describe("isToolAvailable per verified caller", () => {
  const record = (userId: string) => ({
    id: `tok-${userId}`,
    userId,
    tokenHash: hashPatToken(PAT),
    scopes: ["mcp:read:full"],
    anonymizeInstitutions: true,
    expiresAt: new Date(Date.now() + 86_400_000),
    revokedAt: null,
  });
  const handlerFor = (
    userId: string,
    isToolAvailable?: (name: string, v: VerifiedToken) => boolean,
  ) =>
    new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: { findTokenByHash: async () => record(userId), recordRequest: async () => {} },
      dataAccessFor: async () => allDataSets(false),
      ...(isToolAvailable && { isToolAvailable }),
    });
  const post = (body: unknown) =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${PAT}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(body),
    });
  const initialize = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "t", version: "1" },
    },
  };
  const listTools = async (handler: HttpMcpHandler) => {
    await handler.handleWebRequest(post(initialize));
    const res = await handler.handleWebRequest(
      post({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    );
    return res.text();
  };

  it("lists every tool when the option is absent and every data set is shared", async () => {
    expect(await listTools(handlerFor("stranger"))).toContain('"get_retirement_picture"');
  });

  it("lists no tool at all when the host gives no data access (nothing shared)", async () => {
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: { findTokenByHash: async () => record("u"), recordRequest: async () => {} },
    });
    const text = await listTools(handler);
    // With no tool registered the server has no tools/list at all.
    expect(text).toContain("Method not found");
    expect(text).not.toContain('"name":"list_accounts"');
  });

  it("reads data access per request, so a set switched off is gone from the next request", async () => {
    const seen: Array<string> = [];
    let sets: ReadonlyArray<AiDataSet> = ["accounts", "workLog"];
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: { findTokenByHash: async () => record("u7"), recordRequest: async () => {} },
      dataAccessFor: async (v) => {
        seen.push(v.userId);
        return { dataSets: sets, showPersonalDetails: false };
      },
    });
    const before = await listTools(handler);
    expect(before).toContain('"name":"list_work_log"');
    expect(before).toContain('"name":"list_accounts"');
    expect(before).not.toContain('"name":"get_budget_summary"');
    sets = ["accounts"];
    const after = await listTools(handler);
    expect(after).not.toContain('"name":"list_work_log"');
    expect(after).toContain('"name":"list_accounts"');
    // initialize and tools/list, twice: one look-up per request, never cached.
    expect(seen).toEqual(["u7", "u7", "u7", "u7"]);
  });

  /** What list_accounts answers this person over HTTP. */
  const answerFor = async (userId: string) => {
    const handler = new HttpMcpHandler({
      dataProvider: createFakeProvider(emptyUser),
      tokenStore: { findTokenByHash: async () => record(userId), recordRequest: async () => {} },
      dataAccessFor: async () => allDataSets(false),
      currencyFor,
    });
    const res = await handler.handleWebRequest(
      post({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "list_accounts", arguments: {} },
      }),
    );
    return res.text();
  };

  it("answers each caller in their own currency", async () => {
    const [ireland, uk] = await Promise.all([answerFor("in-ireland"), answerFor("in-the-uk")]);
    expect(ireland).toContain('"currency":"EUR"');
    expect(uk).toContain('"currency":"GBP"');
  });

  it("asks per tool with the verified caller, and leaves rejected tools out", async () => {
    const seen: Array<string> = [];
    const handler = handlerFor("stranger", (name, v) => {
      seen.push(v.userId);
      return onlyFriends(name, v);
    });
    const text = await listTools(handler);
    expect(text).toContain('"list_accounts"');
    expect(text).not.toContain("get_retirement_picture");
    expect(new Set(seen)).toEqual(new Set(["stranger"]));
    expect(await listTools(handlerFor("friend", onlyFriends))).toContain(
      '"get_retirement_picture"',
    );
  });

  const lookedUp = (
    userId: string,
    toolFilterFor: (v: VerifiedToken) => Promise<(name: string) => boolean>,
    isToolAvailable?: (name: string, v: VerifiedToken) => boolean,
  ) =>
    new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: { findTokenByHash: async () => record(userId), recordRequest: async () => {} },
      toolFilterFor,
      dataAccessFor: async () => allDataSets(false),
      ...(isToolAvailable && { isToolAvailable }),
    });

  it("awaits the looked-up filter with the verified caller and leaves its rejects out", async () => {
    const seen: Array<string> = [];
    const handler = lookedUp("stranger", async (v) => {
      seen.push(v.userId);
      return (name) => name !== "list_work_log";
    });
    const text = await listTools(handler);
    expect(text).toContain('"list_accounts"');
    expect(text).not.toContain('"name":"list_work_log"');
    expect(new Set(seen)).toEqual(new Set(["stranger"]));
  });

  it("asks whether the UK rules apply to the verified caller and leaves the UK tools out", async () => {
    const seen: Array<string> = [];
    const handlerFor = (ukRules: boolean) =>
      new HttpMcpHandler({
        dataProvider: noDataProvider,
        tokenStore: { findTokenByHash: async () => record("u-ie"), recordRequest: async () => {} },
        dataAccessFor: async () => allDataSets(false),
        ukRulesFor: async (v) => {
          seen.push(v.userId);
          return ukRules;
        },
      });
    const abroad = await listTools(handlerFor(false));
    expect(abroad).toContain('"list_accounts"');
    expect(abroad).not.toContain('"name":"get_tax_year_position"');
    expect(await listTools(handlerFor(true))).toContain('"name":"get_tax_year_position"');
    expect(new Set(seen)).toEqual(new Set(["u-ie"]));
  });

  it("keeps a tool only when both filters keep it", async () => {
    const handler = lookedUp(
      "stranger",
      async () => (name) => name !== "list_work_log",
      onlyFriends,
    );
    const text = await listTools(handler);
    expect(text).toContain('"list_accounts"');
    expect(text).not.toContain('"name":"list_work_log"');
    expect(text).not.toContain('"name":"get_retirement_picture"');
  });
});

/** A real failed-attempt limiter with its three methods spied and answered. */
const spyLimiter = (blocked = false) => {
  const limiter = new FailedAuthLimiter();
  return {
    limiter,
    attempt: vi
      .spyOn(limiter, "attempt")
      .mockResolvedValue({ blocked, retryAfterSeconds: blocked ? 30 : 0 }),
    forgive: vi.spyOn(limiter, "forgive").mockResolvedValue(undefined),
    recordSuccess: vi.spyOn(limiter, "recordSuccess").mockResolvedValue(undefined),
  };
};

const quietLogger = () => ({ warn: vi.fn(), error: vi.fn() });

const expectJson = async (res: Response, status: number, error: string) => {
  expect(res.status).toBe(status);
  expect(res.headers.get("content-type")).toBe("application/json");
  const body = await res.json();
  expect(body.error).toBe(error);
  expect(body.message).toMatch(/\S/);
  return body;
};

describe("HttpMcpHandler responses and limiter wiring", () => {
  // Built at run time so no token-shaped literal sits in the file.
  const pat = ["flump", "pat", "b".repeat(32)].join("_");
  const tokenRecord = (scopes: Array<string> = ["mcp:read:anonymized"], userId = "user-1") => ({
    id: "tok-1",
    userId,
    tokenHash: hashPatToken(pat),
    scopes,
    anonymizeInstitutions: true,
    expiresAt: new Date(Date.now() + 86_400_000),
    revokedAt: null,
  });
  const post = (headers: Record<string, string> = {}, body?: BodyInit) =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${pat}`, ...headers },
      ...(body !== undefined && { body }),
    });

  it("normalises origins: trimmed, lower-cased, with every trailing slash removed", async () => {
    const { normalizeOrigin } = await import("./http.js");
    expect(normalizeOrigin("  HTTPS://App.Example.TEST//  ")).toBe("https://app.example.test");
  });

  it("serves the protected resource metadata of its verifier, and none without OAuth", () => {
    expect(new HttpMcpHandler({ dataProvider: noDataProvider }).getOAuthMetadata()).toBeNull();
    const h = new HttpMcpHandler({
      dataProvider: noDataProvider,
      oauth: {
        resource: "https://mcp.example.test/mcp",
        issuer: "https://auth.example.test",
        identifyAccessToken: async () => {
          throw new Error("not called");
        },
      },
    });
    expect(h.getOAuthMetadata()).toMatchObject({ resource: "https://mcp.example.test/mcp" });
  });

  it("web: every refusal is JSON with a machine-readable error code", async () => {
    const dp = noDataProvider;
    await expectJson(
      await new HttpMcpHandler({ dataProvider: dp, isEnabled: () => false }).handleWebRequest(
        post(),
      ),
      503,
      "mcp_disabled",
    );
    await expectJson(
      await new HttpMcpHandler({ dataProvider: dp }).handleWebRequest(
        post({ origin: "https://evil.example.test" }),
      ),
      403,
      "origin_not_allowed",
    );
    const blocked = await expectJson(
      await new HttpMcpHandler({
        dataProvider: dp,
        failedAuthLimiter: spyLimiter(true).limiter,
      }).handleWebRequest(post()),
      429,
      "rate_limit_exceeded",
    );
    expect(blocked.retryAfter).toBe(30);
    const unauthorised = await expectJson(
      await new HttpMcpHandler({ dataProvider: dp }).handleWebRequest(post()),
      401,
      "mcp_auth_error",
    );
    expect(unauthorised.message).toMatch(/not recognised/);
    const limited = await expectJson(
      await new HttpMcpHandler({
        dataProvider: dp,
        tokenStore: { findTokenByHash: async () => tokenRecord() },
        rateLimiter: refusingRateLimiter(),
      }).handleWebRequest(post()),
      429,
      "rate_limit_exceeded",
    );
    expect(limited.retryAfter).toBe(12);
    await expectJson(
      await new HttpMcpHandler({
        dataProvider: dp,
        logger: quietLogger(),
        tokenStore: {
          findTokenByHash: async () => {
            throw new Error("db down");
          },
        },
      }).handleWebRequest(post()),
      400,
      "bad_request",
    );
    await expectJson(
      await new HttpMcpHandler({
        dataProvider: dp,
        tokenStore: { findTokenByHash: async () => tokenRecord(), recordRequest: async () => {} },
      }).handleWebRequest(post({ "content-length": String(MAX_BODY_BYTES + 1) }, "{}")),
      413,
      "payload_too_large",
    );

    const plusLimiter = spyLimiter();
    const plusRes = await new HttpMcpHandler({
      dataProvider: dp,
      failedAuthLimiter: plusLimiter.limiter,
      tokenStore: {
        findTokenByHash: async () => tokenRecord(),
        authorizeToken: async () => {
          throw new AuthorizationError("plus_required", "Flump Plus is needed to use Connect AI.");
        },
      },
    }).handleWebRequest(
      post(
        { accept: "application/json, text/event-stream", "content-type": "application/json" },
        '{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
      ),
    );
    // A refusal with a reason the person can act on is said through the handshake, not as an error.
    expect(plusRes.status).toBe(200);
    expect(await plusRes.text()).toContain("Flump Plus is needed to use Connect AI.");
    expect(plusLimiter.forgive).toHaveBeenCalledTimes(1);
  });

  it("limits a genuine token whose owner may not use it, on both paths", async () => {
    for (const [call, refused] of [
      [callWeb, 200],
      [callExpress, 403],
    ] as const) {
      const authorizeToken = vi.fn(async () => {
        throw new AuthorizationError("plus_required", "Flump Plus is needed to use Connect AI.");
      });
      const handler = new HttpMcpHandler({
        dataProvider: noDataProvider,
        rateLimiter: new McpRateLimiter(2, 100),
        tokenStore: { findTokenByHash: async () => tokenRecord(), authorizeToken },
      });
      const statuses: Array<number> = [];
      for (let i = 0; i < 3; i++) {
        statuses.push((await call(handler, `Bearer ${pat}`)).status);
      }
      expect(statuses).toEqual([refused, refused, 429]);
      expect(authorizeToken).toHaveBeenCalledTimes(2);
    }
  });

  it("web: keys the failed-attempt limiter on the trimmed rightmost forwarded address", async () => {
    const limiter = spyLimiter();
    await new HttpMcpHandler({
      dataProvider: noDataProvider,
      failedAuthLimiter: limiter.limiter,
    }).handleWebRequest(post({ "x-forwarded-for": "1.1.1.1,  2.2.2.2 " }));
    expect(limiter.attempt).toHaveBeenCalledWith("2.2.2.2");
  });

  it("web: forgives the attempt when the verifier fails for another reason, but not after a verified token", async () => {
    const dp = noDataProvider;
    const beforeVerify = spyLimiter();
    await new HttpMcpHandler({
      dataProvider: dp,
      logger: quietLogger(),
      failedAuthLimiter: beforeVerify.limiter,
      tokenStore: {
        findTokenByHash: async () => {
          throw new Error("db down");
        },
      },
    }).handleWebRequest(post());
    expect(beforeVerify.forgive).toHaveBeenCalledTimes(1);

    // The rate limiter fails before the caller is accepted: the attempt is given back once.
    const atLimiter = spyLimiter();
    await new HttpMcpHandler({
      dataProvider: dp,
      logger: quietLogger(),
      failedAuthLimiter: atLimiter.limiter,
      rateLimiter: throwingRateLimiter(),
      tokenStore: { findTokenByHash: async () => tokenRecord() },
    }).handleWebRequest(post());
    expect(atLimiter.forgive).toHaveBeenCalledTimes(1);
    expect(atLimiter.recordSuccess).not.toHaveBeenCalled();

    // Verified, then a later step fails: the attempt was already given back by recordSuccess,
    // so forgiving it again would erase one of the IP's real failures.
    const afterVerify = spyLimiter();
    const res = await new HttpMcpHandler({
      dataProvider: dp,
      logger: quietLogger(),
      failedAuthLimiter: afterVerify.limiter,
      dataAccessFor: async () => {
        throw new Error("settings broke");
      },
      tokenStore: { findTokenByHash: async () => tokenRecord() },
    }).handleWebRequest(post());
    expect(res.status).toBe(400);
    expect(afterVerify.recordSuccess).toHaveBeenCalledTimes(1);
    expect(afterVerify.forgive).not.toHaveBeenCalled();
  });

  it("web: a body-less request still records one use, with no tool calls", async () => {
    const recordRequest = vi.fn(async () => undefined);
    await new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: { findTokenByHash: async () => tokenRecord(), recordRequest },
    }).handleWebRequest(post({ accept: "application/json, text/event-stream" }));
    expect(recordRequest).toHaveBeenCalledWith("tok-1", 0);
  });

  it("web: accepts a body of exactly the size limit and counts its tool call", async () => {
    const recordRequest = vi.fn(async () => undefined);
    const head =
      '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_accounts","arguments":{}},"pad":"';
    const tail = '"}';
    // Pad with ASCII so characters and bytes agree: head + pad + tail = MAX_BODY_BYTES bytes.
    const body = head + "x".repeat(MAX_BODY_BYTES - head.length - tail.length) + tail;
    expect(Buffer.byteLength(body)).toBe(MAX_BODY_BYTES);
    const res = await new HttpMcpHandler({
      dataProvider: noDataProvider,
      logger: quietLogger(),
      tokenStore: { findTokenByHash: async () => tokenRecord(), recordRequest },
    }).handleWebRequest(
      post(
        {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "content-length": String(MAX_BODY_BYTES),
        },
        body,
      ),
    );
    expect(res.status).not.toBe(413);
    expect(recordRequest).toHaveBeenCalledWith("tok-1", 1);
  });

  it("web: hands the staging provider and the argument fingerprint to tool calls, and no client name without a User-Agent", async () => {
    const events: Array<{ caller: object; tool: string; outcome: string; fp?: string }> = [];
    const res = await new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: {
        findTokenByHash: async () =>
          tokenRecord(["mcp:read:anonymized", "write:stage"], "user_test"),
      },
      imports: createFakeImports(),
      dataAccessFor: async () => allDataSets(false),
      fingerprintArgs: () => "f".repeat(64),
      audit: (caller, event) => {
        events.push({
          caller,
          tool: event.tool,
          outcome: event.outcome,
          fp: event.argsFingerprint,
        });
      },
    }).handleWebRequest(
      post(
        { "content-type": "application/json", accept: "application/json, text/event-stream" },
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_import_status", arguments: { batchId: SEEDED_BATCH_ID } },
        }),
      ),
    );
    await res.text();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      tool: "get_import_status",
      outcome: "ok",
      fp: "f".repeat(64),
    });
    expect(events[0]?.caller).not.toHaveProperty("clientName");
  });

  describe("express", () => {
    const req = () => nodeReq({ ip: "5.5.5.5", headers: { authorization: `Bearer ${pat}` } });

    it("refusals carry machine-readable error codes", async () => {
      const dp = noDataProvider;
      const blocked = await new HttpMcpHandler({
        dataProvider: dp,
        failedAuthLimiter: spyLimiter(true).limiter,
      }).authenticateExpress(req());
      expect(blocked).toMatchObject({
        ok: false,
        status: 429,
        body: { error: "rate_limit_exceeded", retryAfter: 30 },
      });
      const limited = await new HttpMcpHandler({
        dataProvider: dp,
        tokenStore: { findTokenByHash: async () => tokenRecord() },
        rateLimiter: refusingRateLimiter(),
      }).authenticateExpress(req());
      expect(limited).toMatchObject({
        ok: false,
        status: 429,
        body: { error: "rate_limit_exceeded", retryAfter: 12 },
      });
      const unauthorised = await new HttpMcpHandler({ dataProvider: dp }).authenticateExpress(
        req(),
      );
      expect(unauthorised).toMatchObject({
        ok: false,
        status: 401,
        body: { error: "mcp_auth_error" },
      });
      expect(unauthorised).toMatchObject({
        body: { message: expect.stringMatching(/not recognised/) },
      });
    });

    it("gives the attempt back exactly once when a check fails for another reason", async () => {
      const dp = noDataProvider;
      const beforeVerify = spyLimiter();
      const failed = await new HttpMcpHandler({
        dataProvider: dp,
        logger: quietLogger(),
        failedAuthLimiter: beforeVerify.limiter,
        tokenStore: {
          findTokenByHash: async () => {
            throw new Error("db down");
          },
        },
      }).authenticateExpress(req());
      expect(failed).toEqual({
        ok: false,
        status: 400,
        body: expect.objectContaining({ error: "bad_request" }),
      });
      expect(beforeVerify.forgive).toHaveBeenCalledTimes(1);

      const atLimiter = spyLimiter();
      const later = await new HttpMcpHandler({
        dataProvider: dp,
        logger: quietLogger(),
        failedAuthLimiter: atLimiter.limiter,
        rateLimiter: throwingRateLimiter(),
        tokenStore: { findTokenByHash: async () => tokenRecord() },
      }).authenticateExpress(req());
      expect(later).toMatchObject({ ok: false, status: 400 });
      expect(atLimiter.forgive).toHaveBeenCalledTimes(1);
      expect(atLimiter.recordSuccess).not.toHaveBeenCalled();
    });

    it("answers a generic 400 when the request fails after authentication", async () => {
      let status = 0;
      let sent: unknown;
      const res = {
        status(code: number) {
          status = code;
          return this;
        },
        setHeader() {
          return this;
        },
        json(b: unknown) {
          sent = b;
          return this;
        },
      };
      await new HttpMcpHandler({
        dataProvider: noDataProvider,
        logger: quietLogger(),
        tokenStore: { findTokenByHash: async () => tokenRecord(), recordRequest: async () => {} },
        isToolAvailable: () => {
          throw new Error("flag service down");
        },
      }).handleExpressRequest(
        req(),
        res as unknown as Parameters<HttpMcpHandler["handleExpressRequest"]>[1],
      );
      expect(status).toBe(400);
      expect(sent).toMatchObject({ error: "bad_request" });
    });
  });
});

describe("express: the client name reaches the audit sink", () => {
  it("passes the User-Agent of an Express request as the caller's client name", async () => {
    const { createServer } = await import("node:http");
    const pat = ["flump", "pat", "c".repeat(32)].join("_");
    const callers: Array<{ clientName?: string }> = [];
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: {
        findTokenByHash: async () => ({
          id: "tok-1",
          userId: "user-1",
          tokenHash: hashPatToken(pat),
          scopes: ["mcp:read:anonymized"],
          anonymizeInstitutions: true,
          expiresAt: new Date(Date.now() + 86_400_000),
          revokedAt: null,
        }),
        recordRequest: async () => {},
      },
      dataAccessFor: async () => allDataSets(false),
      audit: (caller) => {
        callers.push(caller);
      },
    });
    const server = createServer((req, res) => {
      const chunks: Array<Buffer> = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        void handler.handleExpressRequest(req, res as never, parsed);
      });
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected the test server to listen on a TCP port");
    }
    const { port } = address;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${pat}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "user-agent": "express-client/2.0",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_import_status", arguments: { batchId: SEEDED_BATCH_ID } },
        }),
      });
      await res.text();
      expect(callers).toEqual([expect.objectContaining({ clientName: "express-client/2.0" })]);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  });
});

/** The JSON-RPC message in a server-sent event answer. */
const messageOf = (sse: string) => {
  const line = sse.split("\n").find((l) => l.startsWith("data: "));
  const message: { result?: unknown } = JSON.parse(line?.slice("data: ".length) ?? "{}");
  return message;
};

/** A request from 6.6.6.6 with the given Authorization header, if any. */
const oauthReq = (authorization?: string) =>
  nodeReq({ ip: "6.6.6.6", headers: authorization ? { authorization } : {} });

/** One call with the given header on the web path: its status and Retry-After. */
const callWeb = (handler: HttpMcpHandler, authorization: string) =>
  handler
    .handleWebRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          authorization,
          "x-forwarded-for": "6.6.6.6",
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
      }),
    )
    .then((res) => ({ status: res.status, retryAfter: res.headers.get("retry-after") }));
/** The same on the Express path. */
const callExpress = async (handler: HttpMcpHandler, authorization: string) => {
  const outcome = await handler.authenticateExpress(oauthReq(authorization));
  return outcome.ok
    ? { status: 200, retryAfter: null }
    : { status: outcome.status, retryAfter: outcome.headers?.["Retry-After"] ?? null };
};

describe("HttpMcpHandler with OAuth", () => {
  const METADATA = "https://mcp.example.test/.well-known/oauth-protected-resource/mcp";
  const goodJwt = ["h", "p", "s"].map((p) => Buffer.from(p).toString("base64url")).join(".");
  const pendingJwt = ["h", "w", "s"].map((p) => Buffer.from(p).toString("base64url")).join(".");
  // Set lookups, not string comparisons, in the fake verifier (a timing-safe check is the real
  // verifier's job; Semgrep node_timing_attack reads any token comparison).
  const goodJwts = new Set([goodJwt]);
  const pendingJwts = new Set([pendingJwt]);
  const oauthHandler = (
    overrides: Partial<HttpTransportOptions> = {},
    refusal: Error = new ConnectionNotApprovedError("Open Flump and approve this connection."),
  ) => {
    const resolved = vi.fn();
    const recordRequest = vi.fn().mockResolvedValue(undefined);
    const checkLimit = vi.fn(async () => ({
      allowed: true,
      limit: 60,
      remaining: 59,
      resetSeconds: 60,
      message: "",
    }));
    const failedAuthLimiter = new FailedAuthLimiter(10, 60_000);
    const forgive = vi.spyOn(failedAuthLimiter, "forgive");
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      resourceMetadataUrl: METADATA,
      rateLimiter: stubRateLimiter(checkLimit),
      failedAuthLimiter,
      oauth: {
        resource: "https://mcp.example.test/mcp",
        issuer: "https://auth.example.test",
        identifyAccessToken: async (token: string) => {
          if (!pendingJwts.has(token) && !goodJwts.has(token)) {
            throw new AuthenticationError("expired", { genuine: token.startsWith("aGV4") });
          }
          return {
            limitKey: "sign-in-9",
            resolve: async () => {
              resolved();
              if (pendingJwts.has(token)) {
                throw refusal;
              }
              return { userId: "user-o", connectionId: "conn-9", allowProposals: false };
            },
          };
        },
        recordRequest,
      },
      ...overrides,
    });
    return { handler, recordRequest, checkLimit, forgive, resolved };
  };
  const req = oauthReq;

  it("names the resource metadata in the 401 challenge, on both paths", async () => {
    const { handler } = oauthHandler();
    const outcome = await handler.authenticateExpress(req());
    expect(outcome).toMatchObject({
      ok: false,
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer realm="flump-mcp", resource_metadata="${METADATA}"`,
      },
    });
    const web = await handler.handleWebRequest(
      new Request("http://localhost/mcp", { method: "POST" }),
    );
    expect(web.status).toBe(401);
    expect(web.headers.get("www-authenticate")).toBe(
      `Bearer realm="flump-mcp", resource_metadata="${METADATA}"`,
    );
  });

  it("keeps the plain challenge while OAuth is off", async () => {
    const outcome = await newHandler().authenticateExpress(req());
    expect(outcome).toMatchObject({ headers: { "WWW-Authenticate": 'Bearer realm="flump-mcp"' } });
  });

  it("limits an OAuth caller by its sign-in and counts it by its connection", async () => {
    const { handler, recordRequest, checkLimit } = oauthHandler();
    const outcome = await handler.authenticateExpress(req(`Bearer ${goodJwt}`), {
      jsonrpc: "2.0",
      method: "tools/call",
    });
    expect(outcome).toMatchObject({
      ok: true,
      token: { userId: "user-o", connectionId: "conn-9", type: "oauth" },
    });
    expect(checkLimit).toHaveBeenCalledWith("conn:sign-in-9");
    expect(recordRequest).toHaveBeenCalledWith("conn-9", 1);
  });

  it("gives back the failed attempt for a genuine expired token, not for a guess", async () => {
    const genuine = oauthHandler();
    // "aGV4..." is base64url of "hex": the fake adapter calls it genuine.
    await genuine.handler.authenticateExpress(req("Bearer aGV4.cA.cw"));
    expect(genuine.forgive).toHaveBeenCalledWith("6.6.6.6");
    const guess = oauthHandler();
    await guess.handler.authenticateExpress(req("Bearer Zm9v.cA.cw"));
    expect(guess.forgive).not.toHaveBeenCalled();
  });

  const waitingWeb = (handler: HttpMcpHandler, message: object) =>
    handler.handleWebRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${pendingJwt}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 7, ...message }),
      }),
    );
  const HANDSHAKE = {
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    },
  };

  // The fault of 24 Dec 2026: the handshake was refused with 403, so Claude said "Server not
  // responding" and the person never saw that they had to approve the app in Flump.
  it("lets a connection waiting for approval finish the handshake, and says to approve it", async () => {
    const { handler, forgive, recordRequest } = oauthHandler();
    const hello = await waitingWeb(handler, HANDSHAKE);
    expect(hello.status).toBe(200);
    expect(messageOf(await hello.text())).toMatchObject({
      result: {
        serverInfo: { name: "flump-finance-mcp" },
        capabilities: { tools: {} },
        instructions: "Open Flump and approve this connection.",
      },
    });
    // Not a guess: the failed attempt is given back.
    expect(forgive).toHaveBeenCalledWith("unknown");
    expect(recordRequest).not.toHaveBeenCalled();
  });

  it("offers a waiting connection one tool, and answers every call with the message", async () => {
    const dataProvider = new Proxy(noDataProvider, {
      get: () => {
        throw new Error("a waiting connection read data");
      },
    });
    const dataAccessFor = vi.fn();
    const { handler } = oauthHandler({ dataProvider, dataAccessFor });
    const list = messageOf(await (await waitingWeb(handler, { method: "tools/list" })).text());
    // One entry: toMatchObject checks an array's length as well.
    expect(list).toMatchObject({ result: { tools: [{ name: WAITING_TOOL }] } });
    for (const name of [WAITING_TOOL, "list_accounts"]) {
      const res = await waitingWeb(handler, {
        method: "tools/call",
        params: { name, arguments: {} },
      });
      expect(messageOf(await res.text())).toEqual({
        jsonrpc: "2.0",
        id: 7,
        result: {
          isError: true,
          content: [{ type: "text", text: "Open Flump and approve this connection." }],
        },
      });
    }
    for (const method of ["resources/list", "prompts/list"]) {
      const body = await (await waitingWeb(handler, { method })).text();
      expect(body).toContain('"code":-32601');
    }
    expect(dataAccessFor).not.toHaveBeenCalled();
  });

  it("opens no event stream for a waiting connection, on both paths", async () => {
    const { handler } = oauthHandler();
    const get = { authorization: `Bearer ${pendingJwt}`, accept: "text/event-stream" };
    const web = await handler.handleWebRequest(
      new Request("http://localhost/mcp", { headers: get }),
    );
    expect(web.status).toBe(405);
    expect(web.headers.get("allow")).toBe("POST");
    expect(await web.json()).toMatchObject({ error: "method_not_allowed" });

    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const answer = Object.assign(new ServerResponse(nodeReq({})), { status, json });
    await handler.handleExpressRequest(
      Object.assign(nodeReq({ headers: get }), { method: "GET" }),
      answer,
    );
    expect(status).toHaveBeenCalledWith(405);
    expect(answer.getHeader("Allow")).toBe("POST");
    expect(json).toHaveBeenCalledWith({
      error: "method_not_allowed",
      message: "Open Flump and approve this connection.",
    });
  });

  it("answers 400 when a waiting connection's body cannot be read", async () => {
    const { handler } = oauthHandler();
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      headers: { authorization: `Bearer ${pendingJwt}` },
      body: new ReadableStream({ pull: (c) => c.error(new Error("gone")) }),
      duplex: "half",
    };
    const res = await handler.handleWebRequest(new Request("http://localhost/mcp", init));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "bad_request" });
  });

  it("still refuses a waiting connection on a route that is not MCP", async () => {
    const { handler, forgive } = oauthHandler();
    const outcome = await handler.authenticateExpress(req(`Bearer ${pendingJwt}`), {
      jsonrpc: "2.0",
      id: 7,
      method: "initialize",
    });
    expect(outcome).toEqual({
      ok: false,
      status: 403,
      refusal: expect.any(ConnectionNotApprovedError),
      body: {
        jsonrpc: "2.0",
        id: 7,
        error: {
          code: -32_001,
          message: "Open Flump and approve this connection.",
          data: { code: "connection_not_approved" },
        },
      },
    });
    expect(forgive).toHaveBeenCalledWith("6.6.6.6");
  });

  it.each(["plus_required", "terms_not_accepted", "too_many_connections"])(
    "tells a caller refused with %s why, and offers nothing else",
    async (code) => {
      const why = `Reason for ${code}.`;
      const { handler } = oauthHandler({}, new AuthorizationError(code, why));
      const hello = await waitingWeb(handler, HANDSHAKE);
      expect(hello.status).toBe(200);
      expect(messageOf(await hello.text())).toMatchObject({ result: { instructions: why } });
      const list = messageOf(await (await waitingWeb(handler, { method: "tools/list" })).text());
      expect(list).toMatchObject({ result: { tools: [{ name: REFUSED_TOOL }] } });
      const call = await waitingWeb(handler, {
        method: "tools/call",
        params: { name: "list_accounts", arguments: {} },
      });
      expect(messageOf(await call.text())).toMatchObject({
        result: { isError: true, content: [{ type: "text", text: why }] },
      });
      // A route that is not MCP still answers with the status and the code.
      expect(await handler.authenticateExpress(req(`Bearer ${pendingJwt}`))).toMatchObject({
        status: 403,
        body: { code, message: why },
      });
    },
  );

  // The SDK never answers a cancelled request, so the response would stay open (review, 24 Dec 2026).
  it("answers and closes for a refused caller that cancels its own request", async () => {
    const { handler } = oauthHandler();
    const response = await handler.handleWebRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${pendingJwt}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify([
          { jsonrpc: "2.0", id: 1, method: "tools/list" },
          { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } },
        ]),
      }),
    );
    expect(messageOf(await response.text())).toMatchObject({
      result: { tools: [{ name: WAITING_TOOL }] },
    });
  });

  // The fault fixed on 23 Dec 2026: a caller refused after sign-in (waiting for approval,
  // disconnected, too many connections, terms) was never counted, so it could call without limit.
  it.each([
    ["waiting for approval", new ConnectionNotApprovedError("Approve it."), 403, 200],
    [
      "over the connection cap",
      new AuthorizationError("too_many_connections", "Too many."),
      403,
      200,
    ],
    ["disconnected", new AuthenticationError("Disconnected.", { genuine: true }), 401, 401],
  ])(
    "limits a connection that is %s before looking it up, on both paths",
    async (_, no, code, web) => {
      for (const [call, status] of [
        [callWeb, web],
        [callExpress, code],
      ] as const) {
        const rateLimiter = new McpRateLimiter(2, 100);
        const { handler, recordRequest, forgive, resolved } = oauthHandler({ rateLimiter }, no);
        expect((await call(handler, `Bearer ${pendingJwt}`)).status).toBe(status);
        expect((await call(handler, `Bearer ${pendingJwt}`)).status).toBe(status);
        const limited = await call(handler, `Bearer ${pendingJwt}`);
        expect(limited.status).toBe(429);
        expect(Number(limited.retryAfter)).toBeGreaterThan(0);
        // The refused third call cost no lookup, and none of the three counts as a guess.
        expect(resolved).toHaveBeenCalledTimes(2);
        expect(forgive).toHaveBeenCalledTimes(3);
        expect(recordRequest).not.toHaveBeenCalled();
      }
    },
  );

  it("refuses a large batch from a caller waiting for approval, on both paths", async () => {
    const { handler } = oauthHandler();
    const batch = Array.from({ length: MAX_BATCH_SIZE + 1 }, (_, i) => rpc("ping", i + 1));
    const web = await handler.handleWebRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { authorization: `Bearer ${pendingJwt}`, "content-type": "application/json" },
        body: JSON.stringify(batch),
      }),
    );
    expect(web.status).toBe(400);
    expect(await web.json()).toMatchObject({ id: null, error: { code: -32_600 } });
    expect(await handler.authenticateExpress(req(`Bearer ${pendingJwt}`), batch)).toMatchObject({
      ok: false,
      status: 400,
      body: { id: null, error: { code: -32_600 } },
    });
  });

  it("gives a null id when the body is a batch or unreadable", async () => {
    const { handler } = oauthHandler();
    const outcome = await handler.authenticateExpress(req(`Bearer ${pendingJwt}`), [
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
    ]);
    expect(outcome).toMatchObject({ status: 403, body: { id: null } });
  });

  it("refuses an OAuth token for a PAT-only caller without asking the adapter", async () => {
    const identifyAccessToken = vi.fn();
    const { handler, recordRequest } = oauthHandler({
      oauth: {
        resource: "https://mcp.example.test/mcp",
        issuer: "https://auth.example.test",
        identifyAccessToken,
      },
    });
    const outcome = await handler.authenticateExpress(req(`Bearer ${goodJwt}`), undefined, {
      patOnly: true,
    });
    expect(outcome).toMatchObject({ ok: false, status: 401 });
    expect(identifyAccessToken).not.toHaveBeenCalled();
    expect(recordRequest).not.toHaveBeenCalled();
  });
});

describe("HttpMcpHandler: a web body over the size limit that does not declare its length", () => {
  const CHUNK = 256 * 1024;

  /** A POST whose body never ends, counting what is read of it and whether it was let go. */
  const endlessPost = (token: string) => {
    const source = { chunks: 0, cancelled: false };
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        source.chunks += 1;
        controller.enqueue(new Uint8Array(CHUNK).fill(120));
      },
      cancel() {
        source.cancelled = true;
      },
    });
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body,
      duplex: "half",
    };
    return { request: new Request("http://localhost/mcp", init), source };
  };

  /** 1 MB is four chunks; the fifth goes over. A few more may be queued, never the whole body. */
  const expectLetGo = async (source: { chunks: number; cancelled: boolean }) => {
    await vi.waitFor(() => expect(source.cancelled).toBe(true));
    expect(source.chunks).toBeGreaterThan(MAX_BODY_BYTES / CHUNK);
    expect(source.chunks).toBeLessThan(10);
  };

  it("answers 413, records no use and lets the body go", async () => {
    const recordRequest = vi.fn(async () => undefined);
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      tokenStore: {
        findTokenByHash: async () => ({
          id: "tok-1",
          userId: "user-1",
          tokenHash: hashPatToken(PAT),
          scopes: ["mcp:read:anonymized"],
          anonymizeInstitutions: true,
          expiresAt: new Date(Date.now() + 86_400_000),
          revokedAt: null,
        }),
        recordRequest,
      },
    });
    const { request, source } = endlessPost(PAT);
    await expectJson(await handler.handleWebRequest(request), 413, "payload_too_large");
    expect(recordRequest).not.toHaveBeenCalled();
    await expectLetGo(source);
  });

  it("answers 413 to a connection waiting for approval as well, and lets the body go", async () => {
    const handler = new HttpMcpHandler({
      dataProvider: noDataProvider,
      oauth: {
        resource: "https://mcp.example.test/mcp",
        issuer: "https://auth.example.test",
        identifyAccessToken: async () => ({
          limitKey: "conn:waiting",
          resolve: async () => {
            throw new ConnectionNotApprovedError("Open Flump and approve this connection.");
          },
        }),
      },
    });
    const { request, source } = endlessPost("aA.dw.cw");
    const res = await handler.handleWebRequest(request);
    await expectJson(res, 413, "payload_too_large");
    await expectLetGo(source);
  });
});

const handlerThat = (
  refuse: () => Promise<never>,
  over: Partial<HttpTransportOptions> = {},
  step: "identify" | "resolve" = "resolve",
) => {
  const limiter = spyLimiter();
  const handler = new HttpMcpHandler({
    dataProvider: noDataProvider,
    logger: quietLogger(),
    failedAuthLimiter: limiter.limiter,
    oauth: {
      resource: "https://mcp.example.test/mcp",
      issuer: "https://auth.example.test",
      identifyAccessToken: async () =>
        step === "identify" ? refuse() : { limitKey: "waiting", resolve: refuse },
    },
    ...over,
  });
  return { handler, limiter };
};

const notApproved = () =>
  handlerThat(async () => {
    throw new ConnectionNotApprovedError("Open Flump and approve this connection.");
  });

const refusePlus = async () => {
  throw new AuthorizationError("plus_required", "Flump Plus is needed.");
};

describe("HttpMcpHandler: what a refusal gives away and gives back", () => {
  const waiting = "aA.dw.cw";
  const webPost = (body: string, token = waiting) =>
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body,
    });

  it.each([
    ["a string id", { id: "a1" }, "a1"],
    ["a number id", { id: 0 }, 0],
    ["an id that is neither", { id: { nested: 1 } }, null],
    ["no id", { method: "ping" }, null],
    ["a batch", [{ id: 1 }], null],
    ["null", null, null],
    ["text", "id", null],
    ["no body", undefined, null],
  ])("answers under the request's own id: %s", async (_name, body, id) => {
    const outcome = await notApproved().handler.authenticateExpress(
      oauthReq(`Bearer ${waiting}`),
      body,
    );
    expect(outcome).toMatchObject({ status: 403, body: { id } });
  });

  it("web: answers unreadable JSON as a parse error with a null id, and gives the attempt back", async () => {
    const { handler, limiter } = notApproved();
    const res = await handler.handleWebRequest(webPost("{"));
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toMatchObject({ id: null, error: { code: -32_700 } });
    expect(limiter.forgive.mock.calls).toEqual([["unknown"]]);
  });

  it("web: gives the attempt back for a genuine expired token, not for a guess", async () => {
    for (const genuine of [true, false]) {
      const { handler, limiter } = handlerThat(
        async () => {
          throw new AuthenticationError("expired", { genuine });
        },
        {},
        "identify",
      );
      expect((await handler.handleWebRequest(webPost("{}"))).status).toBe(401);
      expect(limiter.forgive).toHaveBeenCalledTimes(genuine ? 1 : 0);
    }
  });

  it("gives an attempt back once: when access is refused, or when the token is accepted", async () => {
    const tokenStore = {
      findTokenByHash: async () => ({
        id: "tok-1",
        userId: "user-1",
        tokenHash: hashPatToken(PAT),
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        expiresAt: new Date(Date.now() + 86_400_000),
        revokedAt: null,
      }),
    };
    const refused = {
      code: "plus_required",
      error: "plus_required",
      message: "Flump Plus is needed.",
    };
    const webCall = (handler: HttpMcpHandler) =>
      handler.handleWebRequest(
        webPost(
          JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "any" } }),
          PAT,
        ),
      );
    const expectRefused = async (web: Response) => {
      expect(web.status).toBe(200);
      expect(web.headers.get("content-type")).toBe("text/event-stream");
      const answer = /^data: (.*)$/m.exec(await web.text())?.[1] ?? "";
      expect(JSON.parse(answer)).toEqual({
        jsonrpc: "2.0",
        id: 1,
        result: { isError: true, content: [{ type: "text", text: refused.message }] },
      });
    };

    const before = handlerThat(refusePlus, {
      tokenStore: { ...tokenStore, authorizeToken: refusePlus },
    });
    const express = await before.handler.authenticateExpress(oauthReq(`Bearer ${PAT}`));
    expect(express).toEqual({
      ok: false,
      status: 403,
      body: refused,
      refusal: new AuthorizationError("plus_required", refused.message),
    });
    await expectRefused(await webCall(before.handler));
    expect(before.limiter.forgive).toHaveBeenCalledTimes(2);
    expect(before.limiter.recordSuccess).not.toHaveBeenCalled();

    const after = handlerThat(refusePlus, { tokenStore, toolFilterFor: refusePlus });
    await expectRefused(await webCall(after.handler));
    expect(after.limiter.recordSuccess).toHaveBeenCalledTimes(1);
    expect(after.limiter.forgive).not.toHaveBeenCalled();
  });

  it("logs which step failed and the error's name, never its message", async () => {
    const logger = quietLogger();
    const { handler } = handlerThat(
      async () => {
        throw new TypeError("secret detail");
      },
      { logger },
    );
    await handler.authenticateExpress(oauthReq(`Bearer ${waiting}`));
    expect(logger.error.mock.calls).toEqual([[expect.stringMatching(/request failed.*TypeError/)]]);
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("secret detail");
  });

  it("escapes a quote in the metadata address, so it cannot end the challenge early", () => {
    expect(wwwAuthenticateFor('https://mcp.example.test/"x')).toBe(
      'Bearer realm="flump-mcp", resource_metadata="https://mcp.example.test/%22x"',
    );
  });
});
