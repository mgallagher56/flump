import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { withPrimitiveAudit } from "./audit.js";
import { hasScopes, withScopeEnforcement } from "./auth/scopes.js";
import type { VerifiedToken } from "./auth/token-verifier.js";
import {
  isPromptInDataAccess,
  isToolInDataAccess,
  isUkRulesTool,
  toolDataSet,
} from "./data-access.js";
import type { McpDataAccess } from "./data-access.js";
import type { DefinedFlumpTool } from "./define-tool.js";
import type { McpLogger } from "./logger.js";
import { registerImportPrompts } from "./prompts/import-prompts.js";
import { registerSchemaResource } from "./resources/schema.resource.js";
import { READ_TOOLS } from "./tools/read/index.js";
import { WRITE_TOOLS } from "./tools/write/index.js";
import type {
  McpAuditEvent,
  McpImportProvider,
  McpServerContext,
  McpUserDataProvider,
} from "./types.js";

export const { version: SERVER_VERSION } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

/**
 * Tools built with `defineFlumpTool` (envelope, error contract, own scope check). Registered in
 * array order on the raw server, so `tools/list` order is deterministic.
 */
export const FLUMP_TOOLS: ReadonlyArray<DefinedFlumpTool> = [...READ_TOOLS, ...WRITE_TOOLS];

export interface CreateMcpServerOptions {
  token: VerifiedToken;
  dataProvider: McpUserDataProvider;
  /**
   * What the user lets AI read (AI data access, owner 20 Dec 2026), read by the host for this
   * request. Required, so no host can forget it: pass NO_DATA_ACCESS when there is nothing to read.
   * A tool or prompt whose data set is off is not registered, and personal details are hidden
   * unless `showPersonalDetails` is true (the token's own flag no longer decides it).
   */
  dataAccess: McpDataAccess;
  /** The currency every amount of the user is in (their profile's). Absent: pounds. */
  currency?: string;
  /** Staging access (re-plan PR D). Without it the staging tools refuse. */
  imports?: McpImportProvider;
  /**
   * Audit sink, called once per tool call, prompt get and resource read (E17-N17, H12), including
   * calls the SDK rejects for schema-invalid input. Failures are swallowed.
   */
  audit?: (event: McpAuditEvent) => void | Promise<void>;
  /** Keyed fingerprint of a call's arguments for the audit row; null when no key is set. */
  fingerprintArgs?: (args: unknown) => string | null;
  /** Where tool failures are logged (L6). Default: stderr, never stdout. */
  logger?: McpLogger;
  /**
   * Per-caller tool availability, decided by the host (for example a friends-beta feature). A
   * tool it rejects is not registered, so it is missing from tools/list and the schema resource,
   * and a call to it is answered as for any unknown tool. Absent: every tool is available.
   */
  isToolAvailable?: (toolName: string) => boolean;
  /**
   * Whether Flump's UK rules apply to the user. False leaves out the tools built on them, what the
   * prompts and the data dictionary say of them, and the saved UK answers in get_profile_and_plan. Absent: they apply, as for an unknown country.
   */
  ukRules?: boolean;
}

/** Creates a Flump McpServer with its one resource, its tools and the two import prompts. */
export function createFlumpMcpServer(options: CreateMcpServerOptions): McpServer {
  // Fail closed: a tool with no data set would read data nobody chose to share.
  const unmapped = FLUMP_TOOLS.flatMap((t) => (toolDataSet(t.name) === undefined ? [t.name] : []));
  if (unmapped.length > 0) {
    throw new Error(`Tools with no AI data set: ${unmapped.join(", ")}`);
  }
  const { dataAccess } = options;
  // Personal details follow the user's setting alone: hidden unless they turned them on.
  const token: VerifiedToken = {
    ...options.token,
    anonymizeInstitutions: !dataAccess.showPersonalDetails,
  };
  const hostFilter = options.isToolAvailable ?? (() => true);
  const ukRules = options.ukRules ?? true;
  const available = (toolName: string) =>
    isToolInDataAccess(dataAccess, toolName) &&
    (ukRules || !isUkRulesTool(toolName)) &&
    hostFilter(toolName);

  const server = new McpServer({
    name: "flump-finance-mcp",
    version: SERVER_VERSION,
  });

  const context: McpServerContext = {
    token,
    dataProvider: options.dataProvider,
    dataAccess,
    ...(options.currency && { currency: options.currency }),
    ...(options.imports && { imports: options.imports }),
    ...(options.audit && { audit: options.audit }),
    ...(options.fingerprintArgs && { fingerprintArgs: options.fingerprintArgs }),
    ...(options.logger && { logger: options.logger }),
    isToolAvailable: available,
    ukRules,
    authorize: (requirement) => hasScopes(options.token.scopes, requirement),
  };

  const getContext = async () => context;
  // E20-N17: handlers registered through `scoped` check token scopes at call time. H12: the audit
  // wrapper sits inside the facade, so it runs around the scope check and records refusals too.
  const scoped = withScopeEnforcement(withPrimitiveAudit(server, context), options.token.scopes);

  // Resource: the data dictionary, behind the scope facade.
  registerSchemaResource(scoped, available, ukRules);
  // Prompts (re-plan PR D), behind the scope facade like the resource, while their set is on.
  registerImportPrompts(
    scoped,
    undefined,
    (name) => isPromptInDataAccess(dataAccess, name),
    ukRules,
  );

  // Defined tools do their own scope check, so they take the raw server, not `scoped`.
  for (const tool of FLUMP_TOOLS) {
    if (available(tool.name)) {
      tool.register(server, getContext);
    }
  }

  return server;
}
