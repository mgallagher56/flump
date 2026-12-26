#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { BackendError, callBackend } from "@flump/api-client";
import { McpInputResponse } from "@flump/api-contract";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { setDisplayCurrency } from "@flump/format";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { filterKnownScopes, WRITE_STAGE_SCOPE } from "../auth/scopes.js";
import type { McpScope } from "../auth/scopes.js";
import { localDataSets } from "../data-access.js";
import { stderrLogger } from "../logger.js";
import type { McpLogger } from "../logger.js";
import { inMemoryQueries, withFinancialPicture } from "../provider/in-memory.js";
import { createFlumpMcpServer } from "../server.js";
import type { McpUserDataProvider } from "../types.js";

export const PAT_REJECTED_MESSAGE =
  "Personal access token rejected. Create a new one in Flump under AI connections.";

export class PatRejectedError extends Error {
  constructor(message = PAT_REJECTED_MESSAGE) {
    super(message);
    this.name = "PatRejectedError";
  }
}

const REQUEST_TIMEOUT_MS = 10_000;

const THIS_COMPUTER: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);

function assertSafeApiUrl(apiUrl: string): void {
  const url = URL.parse(apiUrl);
  if (
    url?.protocol !== "https:" &&
    !(url?.protocol === "http:" && THIS_COMPUTER.has(url.hostname))
  ) {
    throw new Error("FLUMP_API_URL must start with https://, or be http:// on this computer.");
  }
}

/**
 * How long one fetched input is reused. A tool call makes several provider reads, and each
 * uncached read would be a request against the token's rate limit and a row in its activity.
 */
export const INPUT_REUSE_MS = 5000;

/** The user id the local server runs under: the API never sends the real one to a token. */
// A fixed label, not a credential.
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
const LOCAL_USER_ID = "local-user";

/**
 * The parsed `GET /v1/mcp/input` body as the engine's input. The contract schema is strict and
 * mirrors `BuildContextPackInput`, so this is an assignment, with no cast: if the two drift,
 * this function stops compiling.
 */
export function toEngineInput(input: McpInputResponse["input"]): BuildContextPackInput {
  return input;
}

/**
 * The scopes the local server runs with: the token's own, minus staging. Staging writes go
 * through the remote server only (the local one has no import access), so `write:stage` is
 * never honoured here.
 */
export function localScopes(scopes: ReadonlyArray<string>): Array<McpScope> {
  return filterKnownScopes(scopes).filter((scope) => scope !== WRITE_STAGE_SCOPE);
}

const ROLLOUT_TOOLS: ReadonlySet<string> = new Set([
  "get_pay_history",
  "get_tax_allowances",
  "get_year_plan",
  "get_year_history",
]);

type Connect = (server: ReturnType<typeof createFlumpMcpServer>) => Promise<void>;

const connectStdio: Connect = async (server) => {
  await server.connect(new StdioServerTransport());
};

/**
 * Runs the stdio MCP server. No fake data: a missing PAT, an unreachable API or any
 * non-2xx response throws and nothing is connected.
 */
export async function runStdio(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
  connect: Connect = connectStdio,
  // stdout carries the protocol here, so logs go to stderr only.
  logger: McpLogger = stderrLogger,
  now: () => number = Date.now,
): Promise<void> {
  const pat = env.FLUMP_PAT;
  if (!pat) {
    throw new PatRejectedError();
  }
  const apiUrl = env.FLUMP_API_URL || "http://localhost:4000";
  assertSafeApiUrl(apiUrl);

  const fetchInput = async (): Promise<McpInputResponse> => {
    try {
      // Contract-typed: `/v1/mcp/input` accepts a personal access token, and a body that does
      // not match McpInputResponse is a typed bad-response rather than undefined fields in a tool.
      const { data } = await callBackend(
        {
          baseUrl: apiUrl,
          fetch: fetchImpl,
          headers: () => ({ Authorization: `Bearer ${pat}` }),
        },
        "/mcp/input",
        { schema: McpInputResponse, timeoutMs: REQUEST_TIMEOUT_MS },
      );
      return data;
    } catch (error) {
      if (!(error instanceof BackendError)) {
        throw error;
      }
      if (error.kind === "unavailable") {
        throw new Error(
          `Could not reach Flump API at ${apiUrl} (${error.cause instanceof Error ? error.cause.name : "error"})`,
          { cause: error },
        );
      }
      if (error.kind === "bad-response") {
        throw new Error(
          `Flump API at ${apiUrl} returned a response that does not match the contract${error.requestId ? ` (request ${error.requestId})` : ""}`,
          { cause: error },
        );
      }
      throw new PatRejectedError();
    }
  };

  // One request serves every read made within INPUT_REUSE_MS (concurrent ones share it); a
  // failed request is not kept, so the next read tries again.
  let latest: { at: number; request: Promise<McpInputResponse> } | undefined;
  const readInput = (): Promise<McpInputResponse> => {
    if (latest && now() - latest.at < INPUT_REUSE_MS) {
      return latest.request;
    }
    const entry = { at: now(), request: fetchInput() };
    latest = entry;
    entry.request.catch(() => {
      if (latest === entry) {
        latest = undefined;
      }
    });
    return entry.request;
  };

  // Fail fast, before the transport opens, if the PAT does not work.
  const initial = await readInput();

  // Tool calls read data at most INPUT_REUSE_MS old. The token's rules are fixed at start: a
  // token whose scopes change (or that is revoked) fails its next read and the tool call with it.
  const getUserFinancialData = async () => {
    const { currency, input } = await readInput();
    // This call's answer is in the currency the figures came with, which a change of country moves.
    setDisplayCurrency(currency);
    return toEngineInput(input);
  };
  const dataProvider: McpUserDataProvider = {
    // The picture is built here from the same input, by the engine's one assembler.
    getUserFinancialData: async () => withFinancialPicture(await getUserFinancialData()),
    ...inMemoryQueries(getUserFinancialData),
  };

  const server = createFlumpMcpServer({
    token: {
      userId: LOCAL_USER_ID,
      // The same key as the remote server, so a short id means the same account in both.
      ...(initial.token.id && { tokenId: initial.token.id }),
      scopes: localScopes(initial.token.scopes),
      anonymizeInstitutions: initial.token.anonymizeInstitutions,
      type: "pat",
    },
    dataProvider,
    currency: initial.currency,
    // The backend serves GET /mcp/input only while the user shares every data set the raw
    // input crosses, so those are on here. Personal details follow the flag it sends,
    // which is the user's own setting (showPersonalDetails), never the token's.
    dataAccess: localDataSets(!initial.token.anonymizeInstitutions),
    logger,
    // Every tool in the UK, the retirement ones included: Retirement is open to everyone the beta
    // lets in (owner, 20 Nov 2026, superseding RD9). `retirementAvailable` in the input is ignored.
    // Fixed at start, like the token's rules.
    isToolAvailable: (toolName) => !ROLLOUT_TOOLS.has(toolName),
    ukRules: initial.input.profileFacts.ukRules !== false,
  });
  await connect(server);
}

const isMain =
  !!process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (isMain) {
  runStdio(process.env).catch((error: unknown) => {
    stderrLogger.error(
      error instanceof PatRejectedError ? error.message : `Flump MCP stdio failed: ${error}`,
    );
    process.exit(1);
  });
}
