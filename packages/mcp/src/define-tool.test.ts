import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import type { McpScope } from "./auth/scopes.js";
import { requirementFor } from "./auth/scopes.js";
import { defineFlumpTool } from "./define-tool.js";
import type { FlumpToolDefinition } from "./define-tool.js";
import { envelopeSchema } from "./envelope.js";
import { FlumpToolError } from "./errors.js";
import type { FlumpErrorCode, FlumpToolErrorInit } from "./errors.js";
import { FLUMP_TOOLS } from "./server.js";
import { connectTestClient } from "./testing/client.js";
import { createFakeProvider } from "./testing/fake-provider.js";
import { emptyUser } from "./testing/personas.js";
import type { McpAuditEvent, McpServerContext } from "./types.js";

// Reuses a real TOOL_SCOPES name (READ requirement) so the fail-closed lookup passes.
const NAME = "get_budget_summary";

/** The arguments a client passes to `callTool`. */
type ToolArguments = NonNullable<Parameters<Client["callTool"]>[0]["arguments"]>;

type Def = FlumpToolDefinition<{ n: z.ZodNumber }, z.ZodObject<{ items: z.ZodArray<z.ZodString> }>>;

/** The envelope around the test tool's `{ items }` result, as the server validates it. */
const itemsEnvelope = envelopeSchema(z.object({ items: z.array(z.string()) }));

function def(overrides: Partial<Def> = {}): Def {
  return {
    name: NAME,
    title: "Test tool",
    description: "A test tool.",
    input: { n: z.number().min(0) },
    result: z.object({ items: z.array(z.string()) }),
    handler: ({ n }) => ({ result: { items: Array.from({ length: n }, (_, i) => `item-${i}`) } }),
    ...overrides,
  };
}

async function connect(
  definition: Def,
  opts: { scopes?: Array<McpScope>; ctx?: Partial<McpServerContext> } = {},
) {
  const server = new McpServer({ name: "t", version: "0" });
  const scopes: Array<McpScope> = opts.scopes ?? ["mcp:read:anonymized"];
  const ctx: McpServerContext = {
    token: { userId: "u", scopes, anonymizeInstitutions: true, type: "pat" },
    dataProvider: createFakeProvider(emptyUser),
    ...opts.ctx,
  };
  const registered = defineFlumpTool(definition).register(server, async () => ctx);
  const client = new Client({ name: "c", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(b), client.connect(a)]);
  const call = (args: ToolArguments) => client.callTool({ name: NAME, arguments: args });
  return { client, server, registered, call };
}

/** What the MCP client returns from a tool call. */
type ToolCallOutput = Awaited<ReturnType<Client["callTool"]>>;

const text = (res: ToolCallOutput): string => {
  const first: unknown =
    "content" in res && Array.isArray(res.content) ? res.content[0] : undefined;
  return typeof first === "object" &&
    first !== null &&
    "text" in first &&
    typeof first.text === "string"
    ? first.text
    : "";
};

describe("defineFlumpTool envelope", () => {
  it("returns structuredContent and a compact text copy of the same envelope", async () => {
    const { call } = await connect(def());
    const res = await call({ n: 2 });
    const sc = res.structuredContent;
    expect(sc).toMatchObject({
      schemaVersion: "2.0",
      currency: "GBP",
      result: { items: ["item-0", "item-1"] },
      provenance: { userText: "untrusted_data" },
      assumptions: [],
      missing: [],
      truncated: false,
      nextCursor: null,
    });
    expect(JSON.parse(text(res))).toEqual(sc);
    expect(text(res)).not.toContain("\n");
  });

  it("publishes the envelope as outputSchema and adds responseFormat to the input", async () => {
    const { client } = await connect(def());
    const [tool] = (await client.listTools()).tools;
    expect(tool?.outputSchema?.properties).toHaveProperty("schemaVersion");
    expect(tool?.inputSchema.properties).toHaveProperty("responseFormat");
    expect(tool?.annotations?.readOnlyHint).toBe(true);
  });

  it("passes responseFormat to the handler, defaulting to concise", async () => {
    const seen: Array<string> = [];
    const { call } = await connect(
      def({
        handler: (_i, _c, o) => {
          seen.push(o.responseFormat);
          return { result: { items: [] } };
        },
      }),
    );
    await call({ n: 0 });
    await call({ n: 0, responseFormat: "detailed" });
    expect(seen).toEqual(["concise", "detailed"]);
  });

  it("carries assumptions, missing, verification and notice through", async () => {
    const { call } = await connect(
      def({
        handler: () => ({
          result: { items: [] },
          taxYear: "2026/27",
          assumptions: [{ field: "x", value: 5, source: "agent_supplied" }],
          missing: [{ field: "apr", why: "needed", askUser: "What is the APR?" }],
          verification: { status: "unverified", detail: "pending" },
          notice: "Not advice.",
        }),
      }),
    );
    const sc = (await call({ n: 0 })).structuredContent;
    expect(sc).toMatchObject({
      taxYear: "2026/27",
      assumptions: [{ field: "x", value: 5, source: "agent_supplied" }],
      missing: [{ field: "apr", askUser: "What is the APR?" }],
      verification: { status: "unverified" },
      notice: "Not advice.",
    });
  });
});

describe("defineFlumpTool size budget", () => {
  it("halves the largest array until it fits and flags truncation", async () => {
    const { call } = await connect(def({ maxTokens: 100 }));
    const res = await call({ n: 500 });
    const sc = itemsEnvelope.parse(res.structuredContent);
    expect(sc.truncated).toBe(true);
    expect(sc.notice).toContain("shortened");
    expect(sc.result.items.length).toBeGreaterThan(0);
    expect(sc.result.items.length).toBeLessThan(500);
    expect(Math.ceil(text(res).length / 4)).toBeLessThanOrEqual(100);
  });

  it("does not truncate within budget", async () => {
    const { call } = await connect(def({ maxTokens: 100 }));
    const sc = itemsEnvelope.parse((await call({ n: 3 })).structuredContent);
    expect(sc.truncated).toBe(false);
  });

  it("returns an error when nothing can be shortened", async () => {
    const { call } = await connect(
      def({
        handler: () => ({ result: { items: [] }, notice: "x".repeat(2000) }),
        maxTokens: 50,
      }),
    );
    const res = await call({ n: 0 });
    expect(res.isError).toBe(true);
    expect(JSON.parse(text(res)).error.code).toBe("INVALID_ARGUMENT");
  });
});

describe("defineFlumpTool truncation edge cases", () => {
  it("clears nextCursor when the result is truncated", async () => {
    const { call } = await connect(
      def({
        maxTokens: 100,
        handler: () => ({
          result: { items: Array.from({ length: 500 }, (_, i) => `item-${i}`) },
          nextCursor: "abc",
        }),
      }),
    );
    const sc = itemsEnvelope.parse((await call({ n: 0 })).structuredContent);
    expect(sc.truncated).toBe(true);
    expect(sc.nextCursor).toBeNull();
  });

  it("keeps nextCursor when nothing is truncated", async () => {
    const { call } = await connect(
      def({ handler: () => ({ result: { items: ["a"] }, nextCursor: "abc" }) }),
    );
    const sc = itemsEnvelope.parse((await call({ n: 0 })).structuredContent);
    expect(sc.nextCursor).toBe("abc");
  });

  it("returns an error, not an SDK output-validation failure, when truncation breaks a min length", async () => {
    const { call } = await connect(
      def({
        result: z.object({ items: z.array(z.string()).min(40) }),
        maxTokens: 100,
        handler: () => ({ result: { items: Array.from({ length: 60 }, (_, i) => `item-${i}`) } }),
      }),
    );
    const res = await call({ n: 0 });
    expect(res.isError).toBe(true);
    expect(JSON.parse(text(res)).error.code).toBe("INVALID_ARGUMENT");
    expect(text(res)).not.toMatch(/output validation/i);
  });

  it("says the metadata is the problem when it alone exceeds the budget", async () => {
    const { call } = await connect(
      def({
        maxTokens: 50,
        handler: () => ({
          result: { items: ["a", "b"] },
          missing: [{ field: "f", why: "w".repeat(1000), askUser: "q" }],
        }),
      }),
    );
    const body = JSON.parse(text(await call({ n: 0 }))).error;
    expect(body.code).toBe("INVALID_ARGUMENT");
    expect(body.message).toMatch(/assumptions, missing-data and notice/);
  });
});

describe("tool scope table", () => {
  it("has a TOOL_SCOPES entry for every defined and legacy tool", async () => {
    const h = await connectTestClient(emptyUser);
    const legacy = (await h.client.listTools()).tools.map((t) => t.name);
    await h.close();
    expect(legacy.length).toBeGreaterThan(0);
    for (const name of [...legacy, ...FLUMP_TOOLS.map((t) => t.name)]) {
      expect(requirementFor("tool", name), name).toBeDefined();
    }
  });
});

describe("defineFlumpTool error contract", () => {
  it("maps FlumpToolError to an isError result with every field", async () => {
    const { call } = await connect(
      def({
        handler: () => {
          throw new FlumpToolError("MISSING_DATA", "Need the mortgage rate.", {
            hint: "Ask the user.",
            askUser: ["What interest rate is your mortgage on?"],
            field: "mortgageRateAprPct",
          });
        },
      }),
    );
    const res = await call({ n: 0 });
    expect(res.isError).toBe(true);
    expect(JSON.parse(text(res))).toEqual({
      error: {
        code: "MISSING_DATA",
        message: "Need the mortgage rate.",
        hint: "Ask the user.",
        retryable: false,
        field: "mortgageRateAprPct",
        askUser: ["What interest rate is your mortgage on?"],
      },
    });
  });

  it.each<[FlumpErrorCode, FlumpToolErrorInit]>([
    ["UNSUPPORTED_TAX_YEAR", { supportedYears: ["2025/26", "2026/27"] }],
    ["NOT_FOUND", {}],
    ["CALCULATION_UNVERIFIED_BLOCKED", {}],
    ["CONFIRMATION_EXPIRED", {}],
    ["CONFIRMATION_MISMATCH", {}],
    ["CONFLICT", {}],
    ["LIMIT_EXCEEDED", {}],
    ["UNAVAILABLE", {}],
  ])("returns %s", async (code, init) => {
    const { call } = await connect(
      def({
        handler: () => {
          throw new FlumpToolError(code, "m", init);
        },
      }),
    );
    const body = JSON.parse(text(await call({ n: 0 }))).error;
    expect(body.code).toBe(code);
    expect(body).toMatchObject(init);
  });

  it("RATE_LIMITED is retryable and carries retryAfterSeconds", async () => {
    const { call } = await connect(
      def({
        handler: () => {
          throw new FlumpToolError("RATE_LIMITED", "Slow down.", { retryAfterSeconds: 30 });
        },
      }),
    );
    const body = JSON.parse(text(await call({ n: 0 }))).error;
    expect(body).toMatchObject({ code: "RATE_LIMITED", retryable: true, retryAfterSeconds: 30 });
  });

  it("hides the message and stack of an unexpected exception behind a correlation id", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { call } = await connect(
      def({
        handler: () => {
          throw new Error("secret balance 12345 at /srv/app.ts");
        },
      }),
    );
    const res = await call({ n: 0 });
    const logged = spy.mock.calls.flat().join(" ");
    spy.mockRestore();
    expect(res.isError).toBe(true);
    expect(text(res)).not.toContain("secret");
    expect(text(res)).not.toContain("app.ts");
    expect(logged).not.toContain("secret");
    const body = JSON.parse(text(res)).error;
    expect(body.code).toBe("INTERNAL");
    expect(body.correlationId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("run() itself returns INVALID_ARGUMENT naming the field when invoked directly (not the client path)", async () => {
    const { registered } = await connect(def());
    const handler = (
      registered as unknown as {
        handler: (a: unknown) => Promise<{ content: Array<{ text: string }> }>;
      }
    ).handler;
    const res = await handler({ n: -1 });
    const body = JSON.parse(res.content[0]?.text ?? "").error;
    expect(body).toMatchObject({ code: "INVALID_ARGUMENT", field: "n", retryable: false });
  });

  it("PINNED LIMIT: a client sending bad input gets the SDK's text, not the 6.6 JSON", async () => {
    const { call } = await connect(def());
    const res = await call({ n: -1 });
    expect(res.isError).toBe(true);
    const body = text(res);
    expect(body).toBe(
      `MCP error -32602: Input validation error: Invalid arguments for tool ${NAME}: Too small: expected number to be >=0 at n`,
    );
    expect(() => {
      JSON.parse(body);
    }).toThrow();
    expect(res.structuredContent).toBeUndefined();
  });

  it("fails as INTERNAL when the handler breaks the result schema", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { call } = await connect(def({ handler: () => ({ result: { items: [1] as never } }) }));
    const res = await call({ n: 0 });
    spy.mockRestore();
    expect(JSON.parse(text(res)).error.code).toBe("INTERNAL");
  });
});

describe("defineFlumpTool scopes and hooks", () => {
  it("denies a token without the required scope as INSUFFICIENT_SCOPE", async () => {
    const handler = vi.fn(() => ({ result: { items: [] } }));
    const { call } = await connect(def({ handler }), { scopes: ["mcp:simulate"] });
    const res = await call({ n: 0 });
    expect(res.isError).toBe(true);
    expect(JSON.parse(text(res)).error.code).toBe("INSUFFICIENT_SCOPE");
    expect(handler).not.toHaveBeenCalled();
  });

  it("uses ctx.authorize when supplied", async () => {
    const authorize = vi.fn(() => false);
    const { call } = await connect(def(), { ctx: { authorize } });
    const res = await call({ n: 0 });
    expect(JSON.parse(text(res)).error.code).toBe("INSUFFICIENT_SCOPE");
    expect(authorize).toHaveBeenCalledWith(expect.objectContaining({ anyOf: expect.any(Array) }));
  });

  it("fails closed at registration when the tool has no scope entry", () => {
    const server = new McpServer({ name: "t", version: "0" });
    expect(() =>
      defineFlumpTool(def({ name: "unlisted_tool" })).register(server, async () => {
        throw new Error("unused");
      }),
    ).toThrow(/no scope entry/);
  });

  it("refuses update({ callback }) because it would bypass the scope check", async () => {
    const { registered } = await connect(def());
    expect(() => registered.update({ callback: () => ({ content: [] }) })).toThrow(/bypass/);
  });

  it("audits ok calls and errors raised inside run(), without arguments or results", async () => {
    const events: Array<McpAuditEvent> = [];
    const { call } = await connect(
      def({
        handler: ({ n }) => {
          if (n === 99) {
            throw new FlumpToolError("NOT_FOUND", "secret-detail");
          }
          return { result: { items: [] } };
        },
      }),
      { ctx: { audit: (e) => void events.push(e) } },
    );
    await call({ n: 1 });
    await call({ n: 99 });
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ tool: NAME, outcome: "ok" });
    expect(events[1]).toMatchObject({ tool: NAME, outcome: "error", errorCode: "NOT_FOUND" });
    expect(Object.keys(events[0] ?? {}).sort()).toEqual([
      "durationMs",
      "outcome",
      "responseBytes",
      "scopesUsed",
      "tool",
    ]);
    expect(events[0]?.responseBytes).toBeGreaterThan(0);
    expect(JSON.stringify(events)).not.toContain("secret-detail");
  });

  it("audits an SDK-level schema rejection once, as INVALID_ARGUMENT with no fingerprint (H12)", async () => {
    const events: Array<McpAuditEvent> = [];
    const fingerprintArgs = vi.fn(() => "fp");
    const { call } = await connect(def(), {
      ctx: { audit: (e) => void events.push(e), fingerprintArgs },
    });
    const res = await call({ n: -1, secret: "Rent to J Smith" });
    expect(res.isError).toBe(true);
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0]).toMatchObject({
      tool: NAME,
      outcome: "error",
      errorCode: "INVALID_ARGUMENT",
      scopesUsed: ["mcp:read:anonymized"],
    });
    expect(events[0]?.responseBytes).toBe(Buffer.byteLength(text(res), "utf8"));
    expect(events[0]).not.toHaveProperty("argsFingerprint");
    expect(fingerprintArgs).not.toHaveBeenCalled();
    expect(JSON.stringify(events)).not.toContain("J Smith");
  });

  it("a hanging, rejecting or throwing sink never changes an SDK schema rejection", async () => {
    for (const audit of [
      () => new Promise<void>(() => {}),
      () => Promise.reject(new Error("x")),
      () => {
        throw new Error("sink down");
      },
    ]) {
      const { call } = await connect(def(), { ctx: { audit } });
      const res = await call({ n: -1 });
      expect(res.isError).toBe(true);
      expect(text(res)).toContain("Input validation error");
    }
  });

  it("logs an unexpected exception through the injected logger, not the console", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const logger = { warn: vi.fn(), error: vi.fn() };
    const { call } = await connect(
      def({
        handler: () => {
          throw new Error("secret balance 12345");
        },
      }),
      { ctx: { logger } },
    );
    await call({ n: 0 });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(String(logger.error.mock.calls[0]?.[0])).not.toContain("secret");
  });

  it("does not wait for a hanging audit sink", async () => {
    const { call } = await connect(def(), { ctx: { audit: () => new Promise<void>(() => {}) } });
    const res = await call({ n: 1 });
    expect(res.isError).toBeFalsy();
  });

  it("swallows a rejecting async audit sink", async () => {
    const { call } = await connect(def(), { ctx: { audit: () => Promise.reject(new Error("x")) } });
    const res = await call({ n: 1 });
    expect(res.isError).toBeFalsy();
  });

  it("survives a throwing audit sink", async () => {
    const { call } = await connect(def(), {
      ctx: {
        audit: () => {
          throw new Error("sink down");
        },
      },
    });
    const res = await call({ n: 1 });
    expect(res.isError).toBeFalsy();
  });
});

describe("defineFlumpTool error and audit details", () => {
  it("refuses to register on an SDK without validateToolInput, instead of silently not auditing", () => {
    const server = new McpServer({ name: "t", version: "0" });
    (server as unknown as { validateToolInput?: unknown }).validateToolInput = undefined;
    expect(() =>
      defineFlumpTool(def()).register(server, async () => {
        throw new Error("unused");
      }),
    ).toThrow(/validateToolInput/);
  });

  it("gives a denied call a hint and marks it not retryable", async () => {
    const { call } = await connect(def(), { scopes: ["mcp:simulate"] });
    const body = JSON.parse(text(await call({ n: 0 }))).error;
    expect(body.code).toBe("INSUFFICIENT_SCOPE");
    expect(body.hint.length).toBeGreaterThan(0);
    expect(body.retryable).toBe(false);
  });

  it("run() reports the schema's own message, a hint and a dotted path for a nested field", async () => {
    const nested = def({ input: { o: z.object({ k: z.number().min(0) }) } as never });
    const server = new McpServer({ name: "t", version: "0" });
    const ctx: McpServerContext = {
      token: {
        userId: "u",
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        type: "pat",
      },
      dataProvider: createFakeProvider(emptyUser),
    };
    const registered = defineFlumpTool(nested).register(server, async () => ctx);
    const handler = (
      registered as unknown as {
        handler: (a: unknown) => Promise<{ content: Array<{ text: string }> }>;
      }
    ).handler;
    const body = JSON.parse((await handler({ o: { k: -1 } })).content[0]?.text ?? "").error;
    // The path from the input root to the bad value is o then k, joined with a dot.
    expect(body.field).toBe("o.k");
    // zod's own message for min(0), as the SDK path shows it too.
    expect(body.message).toMatch(/expected number to be >=0/);
    expect(body.hint.length).toBeGreaterThan(0);
  });

  it("says the result is too large, not the metadata, when only the result cannot be shortened", async () => {
    const { call } = await connect(
      def({
        result: z.object({ items: z.array(z.string()), text: z.string() }) as never,
        maxTokens: 100,
        handler: () => ({ result: { items: [], text: "x".repeat(2000) } as never }),
      }),
    );
    const body = JSON.parse(text(await call({ n: 0 }))).error;
    expect(body.code).toBe("INVALID_ARGUMENT");
    expect(body.message).toMatch(/too large/);
    expect(body.message).not.toMatch(/assumptions, missing-data and notice/);
    expect(body.hint.length).toBeGreaterThan(0);
    expect(body.retryable).toBe(false);
  });

  it("puts the args fingerprint on the audit row of an ok call", async () => {
    const events: Array<McpAuditEvent> = [];
    const { call } = await connect(def(), {
      ctx: { audit: (e) => void events.push(e), fingerprintArgs: () => "fp-1" },
    });
    await call({ n: 1 });
    expect(events).toHaveLength(1);
    expect(events[0]?.argsFingerprint).toBe("fp-1");
  });

  it("counts the bytes of the error text on the audit row of a failed call", async () => {
    const events: Array<McpAuditEvent> = [];
    const { call } = await connect(
      def({
        handler: () => {
          throw new FlumpToolError("NOT_FOUND", "m");
        },
      }),
      { ctx: { audit: (e) => void events.push(e) } },
    );
    const res = await call({ n: 0 });
    expect(events[0]?.responseBytes).toBe(Buffer.byteLength(text(res), "utf8"));
  });

  it("measures duration from the start of the call, not from the epoch", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    try {
      const events: Array<McpAuditEvent> = [];
      const { call } = await connect(def(), { ctx: { audit: (e) => void events.push(e) } });
      await call({ n: 1 });
      await call({ n: -1 });
      await vi.waitFor(() => expect(events).toHaveLength(2));
      // The clock never moves, so both the ok call and the SDK schema rejection took 0 ms.
      expect(events.map((e) => e.durationMs)).toEqual([0, 0]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("names the correlation id in the log line, so the owner can find it", async () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const { call } = await connect(
      def({
        handler: () => {
          throw new Error("boom");
        },
      }),
      { ctx: { logger } },
    );
    const body = JSON.parse(text(await call({ n: 0 }))).error;
    expect(String(logger.error.mock.calls[0]?.[0])).toContain(body.correlationId);
  });
});
