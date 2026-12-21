import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { VerifiedToken } from "../auth/token-verifier.js";
import { allDataSets } from "../data-access.js";
import type { McpDataAccess } from "../data-access.js";
import type { InMemoryDataSet } from "../provider/in-memory.js";
import { createFlumpMcpServer } from "../server.js";
import type { McpAuditEvent } from "../types.js";
import { cachedJsonSchemaValidator } from "./cached-validator.js";
import { createFakeImports } from "./fake-imports.js";
import type { FakeImports } from "./fake-imports.js";
import { createFakeProvider } from "./fake-provider.js";
import type { FakeProvider, FakeProviderOptions } from "./fake-provider.js";

export const TEST_TOKEN: VerifiedToken = {
  userId: "user_test",
  scopes: ["mcp:read:anonymized", "write:stage"],
  anonymizeInstitutions: true,
  type: "pat",
};

/** The arguments a client passes to `callTool`. */
export type ToolArguments = NonNullable<Parameters<Client["callTool"]>[0]["arguments"]>;

export interface TestHarness {
  client: Client;
  provider: FakeProvider;
  /** The staging double the write tools call. */
  imports: FakeImports;
  /** Every audit event the server emitted. */
  auditEvents: Array<McpAuditEvent>;
  /** Calls a tool and returns the parsed JSON of its first text block. */
  callJson(name: string, args?: ToolArguments): Promise<unknown>;
  /** Calls a tool and returns the raw text of its first text block. */
  callText(name: string, args?: ToolArguments): Promise<string>;
  close(): Promise<void>;
}

/** Connects a real SDK `Client` to `createFlumpMcpServer` over an in-memory transport. */
export async function connectTestClient(
  data: InMemoryDataSet,
  options: FakeProviderOptions & {
    token?: VerifiedToken;
    imports?: FakeImports;
    /** Leave the server without a staging provider (as on stdio). */
    noImports?: boolean;
    /** Passed to the server: tools it rejects are not registered. */
    isToolAvailable?: (toolName: string) => boolean;
    /** Passed to the server: false for a person outside the UK. */
    ukRules?: boolean;
    /**
     * The user's AI data access. Default: every data set on and personal details hidden, so a
     * test that needs names turns them on itself.
     */
    dataAccess?: McpDataAccess;
    /** The user's currency. Default: none given, so pounds. */
    currency?: string;
  } = {},
): Promise<TestHarness> {
  const provider = createFakeProvider(data, options);
  const imports = options.imports ?? createFakeImports();
  const auditEvents: Array<McpAuditEvent> = [];
  const server = createFlumpMcpServer({
    token: options.token ?? TEST_TOKEN,
    dataProvider: provider,
    dataAccess: options.dataAccess ?? allDataSets(false),
    ...(options.currency && { currency: options.currency }),
    ...(!options.noImports && { imports }),
    audit: (e) => void auditEvents.push(e),
    ...(options.isToolAvailable && { isToolAvailable: options.isToolAvailable }),
    ...(options.ukRules !== undefined && { ukRules: options.ukRules }),
  });
  const client = new Client(
    { name: "flump-test-client", version: "0.0.0" },
    { jsonSchemaValidator: cachedJsonSchemaValidator },
  );
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  const callText = async (name: string, args: ToolArguments = {}) => {
    const res = await client.callTool({ name, arguments: args });
    const first = CallToolResultSchema.parse(res).content[0];
    return first?.type === "text" ? first.text : "";
  };

  return {
    client,
    provider,
    imports,
    auditEvents,
    callText,
    async callJson(name, args) {
      const parsed: unknown = JSON.parse(await callText(name, args));
      return parsed;
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

/** Collects every number and string value in a JSON tree. */
function walk(value: unknown, out: Array<number | string>): void {
  if (typeof value === "number" || typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const v of value) {
      walk(v, out);
    }
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) {
      walk(v, out);
    }
  }
}

/** Default values the tools substitute silently when the user's data is missing. */
const KNOWN_DEFAULTS: ReadonlyArray<number | string> = [
  45_000,
  5000,
  15_000,
  19.9,
  0.72,
  350_000,
  220_000,
  4.5,
  240,
  "PLAN_2",
];

/**
 * Lists which known default values appear in a tool's JSON output (as a number or string
 * value, not inside prose). The N1 leak table asserts this list; it shrinks as later
 * tickets remove each default.
 */
export function detectDefaultLeaks(output: unknown): Array<number | string> {
  const values: Array<number | string> = [];
  walk(output, values);
  const norm = (v: number | string) =>
    typeof v === "string" ? v.toLowerCase().replaceAll("_", "") : v;
  const seen = new Set(values.map(norm));
  return KNOWN_DEFAULTS.filter((d) => seen.has(norm(d)));
}

/** Every data set on and personal details turned on: the access a test needs to see names. */
export const SHOW_DETAILS: McpDataAccess = allDataSets(true);
