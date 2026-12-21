/**
 * MCP scope enforcement (E20-N17, using today's scope names).
 *
 * Every tool, resource and prompt needs `mcp:read:anonymized` or `mcp:read:full`. Neither decides
 * what a tool shows: the user's AI data access does (which data sets, and whether personal details
 * are shown, `data-access.ts`). `mcp:read:full` was for a step-up to real names that was never
 * built and is never minted; it is still read as a read scope so no stored token breaks, and it
 * reveals nothing more than `mcp:read:anonymized`.
 * The staging tools and the import prompts
 * additionally need `write:stage` (re-plan PR D), an opt-in scope chosen when the token is minted.
 * Since the change-set spec (PR C) it lets a token propose adds, edits and deletes of the user's
 * records, and import batches, for the user to review and save in Flump. It never lets a token
 * commit, revert or delete anything itself. Every registered primitive must have an entry in the
 * tables below (fail closed): the facade throws at construction otherwise, and a runtime lookup
 * of an unlisted name is denied.
 *
 * Known limit: `RegisteredTool.update({ callback })` replaces the handler and
 * bypasses the guard on facade-registered tools. Nothing calls it today. Tools built with
 * `defineFlumpTool` (E17-N8) check scopes themselves and throw if `update({ callback })` is used.
 */

/**
 * `write:stage` has no `mcp:` prefix: it is the name the re-plan (section 5) and the web token
 * form use, and it is the scope string stored on the token.
 */
export const MCP_SCOPES = ["mcp:read:anonymized", "mcp:read:full", "write:stage"] as const;

/** The opt-in staging scope (E17 re-plan PR D; proposes changes for review since PR C). */
export const WRITE_STAGE_SCOPE = "write:stage" satisfies McpScope;

export type McpScope = (typeof MCP_SCOPES)[number];

/**
 * The custom OAuth scope (owner, 20 Dec 2026) that lets an AI app connected through Flump sign-in
 * propose changes for the person to review. It is added in the WorkOS dashboard as an MCP custom
 * scope (docs/runbooks/mcp-oauth-workos.md) and maps to `write:stage` here; without it an OAuth
 * connection can only read. It never lets the AI save anything.
 */
export const OAUTH_PROPOSE_SCOPE = "flump:propose";

/**
 * The scopes the protected resource metadata lists. `offline_access` lets the AI app refresh its
 * five-minute access tokens without asking the person again.
 */
export const OAUTH_SCOPES_SUPPORTED = ["offline_access", OAUTH_PROPOSE_SCOPE] as const;

/**
 * The MCP scopes an OAuth access token gets from the scopes it was granted: always the read scope,
 * since reading is what connecting is for (what is read is then governed by the person's AI data
 * access), and `write:stage` only when `flump:propose` was granted. Every other granted scope
 * (openid, profile, email, offline_access, anything unknown) adds nothing.
 */
export function mcpScopesFromOAuth(granted: ReadonlyArray<string>): Array<McpScope> {
  const scopes: Array<McpScope> = ["mcp:read:anonymized"];
  if (granted.includes(OAUTH_PROPOSE_SCOPE)) {
    scopes.push("write:stage");
  }
  return scopes;
}

export const INSUFFICIENT_SCOPE = "INSUFFICIENT_SCOPE";

/** A requirement: at least one of `anyOf`, plus every scope in `allOf`. */
export interface ScopeRequirement {
  anyOf: ReadonlyArray<McpScope>;
  allOf: ReadonlyArray<McpScope>;
}

const READ: ScopeRequirement = {
  anyOf: ["mcp:read:anonymized", "mcp:read:full"],
  allOf: [],
};

/** Staging needs a read scope too, so a staging token can also read what it staged against. */
const STAGE: ScopeRequirement = {
  anyOf: READ.anyOf,
  allOf: ["write:stage"],
};

/**
 * The raw engine input (the backend's `GET /mcp/input`, read by the local stdio server): the same
 * requirement as every read tool, since it is the data they read.
 */
export const RAW_INPUT_SCOPES: ScopeRequirement = READ;

/** The audit name of a raw-input read, in the `resource_read_*` family. */
export const RAW_INPUT_AUDIT_NAME = "resource_read_raw_input";

export const TOOL_SCOPES: Readonly<Record<string, ScopeRequirement>> = {
  // Read tools (E17-N9, plus the 2026-11 re-plan PR B query reads and the one tax tool).
  get_financial_snapshot: READ,
  get_balance_history: READ,
  get_data_coverage: READ,
  list_accounts: READ,
  list_balances: READ,
  list_savings_goals: READ,
  get_budget_summary: READ,
  list_budget_entries: READ,
  get_debt_overview: READ,
  list_tax_records: READ,
  get_tax_year_position: READ,
  list_work_log: READ,
  list_invoices: READ,
  get_retirement_picture: READ,
  get_profile_and_plan: READ,
  // Write tools (re-plan PR D, change-set spec PR C): stage and read back an import batch or a
  // change set for the user to review. Nothing here can commit.
  stage_import: STAGE,
  stage_changes: STAGE,
  get_import_status: STAGE,
};

/** `schema` is the data dictionary; it holds no user data but stays behind a read scope. */
export const RESOURCE_SCOPES: Readonly<Record<string, ScopeRequirement>> = {
  schema: READ,
};

/** The import prompts (re-plan PR D) drive `stage_import`, so they need the staging scope. */
export const PROMPT_SCOPES: Readonly<Record<string, ScopeRequirement>> = {
  "import-spreadsheet": STAGE,
  "monthly-check-in": STAGE,
};

export type McpPrimitiveKind = "tool" | "resource" | "prompt";

const TABLES: Record<McpPrimitiveKind, Readonly<Record<string, ScopeRequirement>>> = {
  tool: TOOL_SCOPES,
  resource: RESOURCE_SCOPES,
  prompt: PROMPT_SCOPES,
};

/** Drops any scope string that is not one of today's known scopes. */
export function filterKnownScopes(scopes: ReadonlyArray<string>): Array<McpScope> {
  const known = new Set<string>(MCP_SCOPES);
  return scopes.filter((s): s is McpScope => known.has(s));
}

/** Returns undefined for an unlisted name; callers must treat that as denied. */
export function requirementFor(kind: McpPrimitiveKind, name: string): ScopeRequirement | undefined {
  const table = TABLES[kind];
  return Object.hasOwn(table, name) ? table[name] : undefined;
}

export function hasScopes(
  held: ReadonlyArray<string>,
  required: ScopeRequirement | undefined,
): boolean {
  if (!required) {
    return false;
  }
  return (
    required.anyOf.some((s) => held.includes(s)) && required.allOf.every((s) => held.includes(s))
  );
}

export function insufficientScopeMessage(kind: McpPrimitiveKind, name: string): string {
  const req = requirementFor(kind, name);
  if (!req) {
    return `${INSUFFICIENT_SCOPE}: ${kind} "${name}" has no scope entry.`;
  }
  const needs = [`one of ${req.anyOf.join(" | ")}`, ...req.allOf].join(" and ");
  return `${INSUFFICIENT_SCOPE}: ${kind} "${name}" requires ${needs}.`;
}

function wrapLast(
  args: Array<unknown>,
  kind: McpPrimitiveKind,
  name: string,
  held: ReadonlyArray<string>,
): Array<unknown> {
  const idx = args.length - 1;
  const handler = args[idx];
  if (!requirementFor(kind, name)) {
    throw new Error(
      `MCP ${kind} "${name}" has no scope entry; add it to ${kind.toUpperCase()}_SCOPES.`,
    );
  }
  if (typeof handler !== "function") {
    throw new Error(`MCP ${kind} "${name}": last registration argument must be a function.`);
  }
  const original = handler as (...a: Array<unknown>) => unknown;
  const guarded = (...handlerArgs: Array<unknown>) => {
    if (!hasScopes(held, requirementFor(kind, name))) {
      const message = insufficientScopeMessage(kind, name);
      if (kind === "tool") {
        return { isError: true, content: [{ type: "text", text: message }] };
      }
      throw new Error(message);
    }
    return original(...handlerArgs);
  };
  return [...args.slice(0, idx), guarded];
}

const KINDS: Record<string, McpPrimitiveKind> = {
  registerTool: "tool",
  tool: "tool",
  registerResource: "resource",
  resource: "resource",
  registerPrompt: "prompt",
  prompt: "prompt",
};

/**
 * Wraps an McpServer so registered handlers check scopes at call time.
 * Only the handler argument is replaced, so SDK overloads are untouched and
 * tool files need no changes. `tools/list` is deliberately not filtered.
 */
export function withScopeEnforcement<T extends object>(
  server: T,
  heldScopes: ReadonlyArray<string>,
): T {
  const held = filterKnownScopes(heldScopes);
  return new Proxy(server, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (typeof value !== "function") {
        return value;
      }
      const fn = value as (...a: Array<unknown>) => unknown;
      const kind = typeof prop === "string" ? KINDS[prop] : undefined;
      if (!kind) {
        return fn.bind(target);
      }
      return (...args: Array<unknown>) =>
        fn.apply(target, wrapLast(args, kind, String(args[0]), held));
    },
  });
}
