import { describe, expect, it, vi } from "vite-plus/test";
import { connectTestClient } from "../testing/client.js";
import { mortgageAndIsa } from "../testing/personas.js";
import { MINIMAL_TOOL_ARGS } from "../testing/tool-args.js";
import {
  filterKnownScopes,
  hasScopes,
  INSUFFICIENT_SCOPE,
  MCP_SCOPES,
  mcpScopesFromOAuth,
  insufficientScopeMessage,
  PROMPT_SCOPES,
  RESOURCE_SCOPES,
  requirementFor,
  TOOL_SCOPES,
  withScopeEnforcement,
} from "./scopes.js";
import { hashPatToken, TokenVerifier } from "./token-verifier.js";
import type { VerifiedToken } from "./token-verifier.js";

const CALL_ARGS = MINIMAL_TOOL_ARGS;
function token(scopes: VerifiedToken["scopes"]): VerifiedToken {
  return { userId: "u1", scopes, anonymizeInstitutions: true, type: "pat" };
}

describe("scope helpers", () => {
  it("drops unknown scope strings", () => {
    expect(filterKnownScopes(["admin", "mcp:read:full", "write:all"])).toEqual(["mcp:read:full"]);
  });

  it("drops the retired mcp:simulate scope from old stored tokens", () => {
    expect(filterKnownScopes(["mcp:read:anonymized", "mcp:simulate"])).toEqual([
      "mcp:read:anonymized",
    ]);
    expect(MCP_SCOPES).not.toContain("mcp:simulate");
  });

  it("knows write:stage", () => {
    expect(filterKnownScopes(["write:stage", "write:commit"])).toEqual(["write:stage"]);
    expect(requirementFor("tool", "stage_import")?.allOf).toEqual(["write:stage"]);
    // stage_changes proposes adds, edits and deletes: staging scope plus a read scope.
    const changes = requirementFor("tool", "stage_changes");
    expect(hasScopes(["mcp:read:anonymized", "write:stage"], changes)).toBe(true);
    expect(hasScopes(["mcp:read:full"], changes)).toBe(false);
    expect(hasScopes(["write:stage"], changes)).toBe(false);
    // list_work_log is a plain read: any read scope, no staging scope needed.
    const workLog = requirementFor("tool", "list_work_log");
    expect(hasScopes(["mcp:read:anonymized"], workLog)).toBe(true);
    expect(hasScopes(["write:stage"], workLog)).toBe(false);
    // No tool name suggests a commit, revert or delete path.
    expect(Object.keys(TOOL_SCOPES).filter((n) => /commit|revert|delete|undo/.test(n))).toEqual([]);
  });

  it("requires a read scope for everything", () => {
    const read = requirementFor("tool", "get_debt_overview");
    expect(hasScopes(["write:stage"], read)).toBe(false);
    expect(hasScopes(["mcp:read:full"], read)).toBe(true);
    expect(hasScopes(["mcp:read:anonymized"], requirementFor("resource", "schema"))).toBe(true);
    expect(hasScopes(["write:stage"], requirementFor("resource", "schema"))).toBe(false);
    expect(hasScopes(["mcp:read:full"], requirementFor("tool", "get_balance_history"))).toBe(true);
    // Deleted primitives (2026-11 re-plan PR A) are unlisted, so denied.
    for (const name of [
      "evaluate_student_loan_overpayment",
      "get_net_worth_history",
      "compare_mortgage_overpay_vs_invest",
      "simulate_debt_payoff",
      "project_net_worth",
      "simulate_retirement",
    ]) {
      expect(requirementFor("tool", name)).toBeUndefined();
    }
    expect(requirementFor("resource", "tax-ledger")).toBeUndefined();
    expect(requirementFor("prompt", "crush-high-apr-debt")).toBeUndefined();
  });

  it("denies unlisted names at runtime", () => {
    expect(requirementFor("tool", "nope")).toBeUndefined();
    expect(hasScopes(["mcp:read:full"], requirementFor("tool", "nope"))).toBe(false);
    expect(hasScopes(["mcp:read:full"], requirementFor("tool", "__proto__"))).toBe(false);
  });

  it("throws at construction for unlisted names or non-function handlers", () => {
    const fake = {
      registerTool: (..._args: Array<unknown>) => undefined,
      resource: (..._args: Array<unknown>) => undefined,
    };
    const scoped = withScopeEnforcement(fake, ["mcp:read:full"]);
    expect(() => scoped.registerTool("unlisted", {}, async () => ({}))).toThrow("no scope entry");
    expect(() =>
      (scoped.registerTool as (...a: Array<unknown>) => void)("get_debt_overview", {}),
    ).toThrow("must be a function");
    expect(() => scoped.resource("schema", "flump://schema", async () => ({}))).not.toThrow();
    expect(() => scoped.resource("budget", "flump://context/budget", async () => ({}))).toThrow(
      "no scope entry",
    );
  });
});

describe("TokenVerifier scope handling", () => {
  const raw = "flump_pat_0123456789abcdef0123456789abcdef";
  const verify = (scopes: Array<string>, anonymizeInstitutions: boolean) =>
    new TokenVerifier({
      tokenStore: {
        async findTokenByHash() {
          return {
            id: "t1",
            userId: "u1",
            tokenHash: hashPatToken(raw),
            scopes,
            anonymizeInstitutions,
            expiresAt: new Date(Date.now() + 86_400_000),
            revokedAt: null,
          };
        },
      },
    }).verifyAuthorizationHeader(`Bearer ${raw}`);

  it("filters unknown scopes", async () => {
    const t = await verify(["mcp:read:full", "mcp:simulate", "bogus"], true);
    expect(t.scopes).toEqual(["mcp:read:full"]);
  });

  it("is always anonymised at token level, whatever the stored flag and scopes say", async () => {
    // AI data access (20 Dec 2026): the user's showPersonalDetails decides, per request, in the
    // server. The retired mcp:read:full step-up no longer reveals names.
    expect((await verify(["mcp:read:anonymized"], false)).anonymizeInstitutions).toBe(true);
    expect((await verify(["mcp:read:full"], false)).anonymizeInstitutions).toBe(true);
  });

  it("keeps the default PAT scopes anonymised", async () => {
    const t = await verify(["mcp:read:anonymized"], true);
    expect(t.scopes).toEqual(["mcp:read:anonymized"]);
    expect(t.anonymizeInstitutions).toBe(true);
  });
});

const RESOURCE_URIS: Record<string, string> = {
  schema: "flump://schema",
};
const ALL: VerifiedToken["scopes"] = ["mcp:read:anonymized", "mcp:read:full", "write:stage"];

async function withToken<T>(
  scopes: VerifiedToken["scopes"],
  fn: (h: Awaited<ReturnType<typeof connectTestClient>>) => Promise<T>,
) {
  const h = await connectTestClient(mortgageAndIsa, { token: token(scopes) });
  try {
    return await fn(h);
  } finally {
    await h.close();
  }
}

describe("scope enforcement through the MCP server", () => {
  it("scope tables match the real server surface exactly", async () => {
    await withToken(ALL, async (h) => {
      const tools = (await h.client.listTools()).tools.map((t) => t.name).sort();
      const resources = (await h.client.listResources()).resources.map((r) => r.name).sort();
      expect(tools).toEqual(Object.keys(TOOL_SCOPES).sort());
      expect(resources).toEqual(Object.keys(RESOURCE_SCOPES).sort());
      const prompts = (await h.client.listPrompts()).prompts.map((p) => p.name).sort();
      expect(prompts).toEqual(Object.keys(PROMPT_SCOPES).sort());
      expect(Object.keys(RESOURCE_URIS).sort()).toEqual(resources);
    });
  });

  it("has call args for every listed tool", () => {
    expect(Object.keys(CALL_ARGS).sort()).toEqual(Object.keys(TOOL_SCOPES).sort());
  });

  for (const [name, req] of Object.entries(TOOL_SCOPES)) {
    const extra = req.allOf[0];
    it(`${name}: enforces ${extra ? `read plus ${extra}` : "read only"}`, async () => {
      const args = CALL_ARGS[name] ?? {};
      await withToken(["write:stage"], async (h) => {
        expect(await h.callText(name, args)).toContain("INSUFFICIENT_SCOPE");
      });
      await withToken(["mcp:read:anonymized"], async (h) => {
        const text = await h.callText(name, args);
        if (extra) {
          expect(text).toContain("INSUFFICIENT_SCOPE");
        } else {
          expect(text).not.toContain("INSUFFICIENT_SCOPE");
        }
      });
      await withToken(["mcp:read:anonymized", ...req.allOf], async (h) => {
        expect(await h.callText(name, args)).not.toContain("INSUFFICIENT_SCOPE");
      });
    });
  }

  it("write:stage alone does not unlock reads, and a read scope alone does not unlock staging", async () => {
    await withToken(["write:stage"], async (h) => {
      expect(await h.callText("get_debt_overview", {})).toContain("INSUFFICIENT_SCOPE");
    });
    await withToken(["mcp:read:anonymized"], async (h) => {
      const text = await h.callText("stage_import", CALL_ARGS.stage_import ?? {});
      expect(text).toContain("INSUFFICIENT_SCOPE");
      expect(text).toContain("write:stage");
      // The refusal happens before the provider: nothing was staged.
      expect(h.imports.staged).toEqual([]);
    });
  });

  it("flags the call as an error and leaves tools/list unfiltered", async () => {
    await withToken(["write:stage"], async (h) => {
      const res = await h.client.callTool({
        name: "get_debt_overview",
        arguments: {},
      });
      expect(res.isError).toBe(true);
      expect((await h.client.listTools()).tools.length).toBe(Object.keys(TOOL_SCOPES).length);
    });
  });

  for (const name of Object.keys(RESOURCE_SCOPES)) {
    it(`resource ${name}: denied without read, allowed with read`, async () => {
      const uri = RESOURCE_URIS[name];
      if (uri === undefined) {
        throw new Error(`no URI for resource ${name}`);
      }
      await withToken(["write:stage"], async (h) => {
        await expect(h.client.readResource({ uri })).rejects.toThrow("INSUFFICIENT_SCOPE");
      });
      await withToken(["mcp:read:anonymized"], async (h) => {
        expect((await h.client.readResource({ uri })).contents.length).toBeGreaterThan(0);
      });
    });
  }

  for (const name of Object.keys(PROMPT_SCOPES)) {
    it(`prompt ${name}: denied without read plus write:stage, allowed with both`, async () => {
      for (const scopes of [["write:stage"], ["mcp:read:anonymized"]] as const) {
        await withToken([...scopes], async (h) => {
          await expect(h.client.getPrompt({ name, arguments: {} })).rejects.toThrow(
            "INSUFFICIENT_SCOPE",
          );
        });
      }
      await withToken(["mcp:read:anonymized", "write:stage"], async (h) => {
        expect((await h.client.getPrompt({ name, arguments: {} })).messages.length).toBeGreaterThan(
          0,
        );
      });
    });
  }
});

/** A stand-in server: each registration method hands back the handler it was given. */
const fakeServer = () => ({
  name: "fake",
  registerTool: (_n: string, _c: unknown, h: unknown) => h,
  tool: (_n: string, h: unknown) => h,
  registerPrompt: (_n: string, _c: unknown, h: unknown) => h,
  prompt: (_n: string, h: unknown) => h,
  connect: (x: unknown) => x,
});

describe("the scope facade on directly registered handlers", () => {
  type Handler = () => unknown;

  it("answers a tool call without the scope as an error result, and never runs the handler", async () => {
    const handler = vi.fn(() => "data");
    const scoped = withScopeEnforcement(fakeServer(), ["write:stage"]);
    for (const guarded of [
      scoped.registerTool("list_accounts", {}, handler) as Handler,
      scoped.tool("list_accounts", handler) as Handler,
    ]) {
      const result = (await guarded()) as {
        isError: boolean;
        content: Array<{ type: string; text: string }>;
      };
      expect(result.isError).toBe(true);
      expect(result.content[0]?.type).toBe("text");
      expect(result.content[0]?.text).toMatch(new RegExp(`^${INSUFFICIENT_SCOPE}`));
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("guards prompts registered with the older prompt() method too", () => {
    const handler = vi.fn(() => "data");
    const scoped = withScopeEnforcement(fakeServer(), ["mcp:read:anonymized"]);
    const guarded = scoped.prompt("import-spreadsheet", handler) as Handler;
    // import-spreadsheet needs write:stage as well as a read scope.
    expect(() => guarded()).toThrow(INSUFFICIENT_SCOPE);
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes other properties and methods through untouched", () => {
    const scoped = withScopeEnforcement(fakeServer(), []);
    expect(scoped.name).toBe("fake");
    const transport = { kind: "transport" };
    expect(scoped.connect(transport)).toBe(transport);
  });
});

describe("insufficientScopeMessage", () => {
  it("names every scope the primitive needs", () => {
    const message = insufficientScopeMessage("tool", "get_debt_overview");
    expect(message.startsWith(INSUFFICIENT_SCOPE)).toBe(true);
    for (const scope of ["mcp:read:anonymized", "mcp:read:full"]) {
      expect(message).toContain(scope);
    }
  });

  it("still gives an INSUFFICIENT_SCOPE message for a name with no entry, without throwing", () => {
    expect(insufficientScopeMessage("tool", "nope").startsWith(INSUFFICIENT_SCOPE)).toBe(true);
  });
});

describe("mcpScopesFromOAuth", () => {
  it("grants read for any OAuth token, whatever it was granted", () => {
    expect(mcpScopesFromOAuth([])).toEqual(["mcp:read:anonymized"]);
    expect(mcpScopesFromOAuth(["openid", "profile", "email", "offline_access"])).toEqual([
      "mcp:read:anonymized",
    ]);
  });

  it("maps flump:propose, and only that, to write:stage", () => {
    expect(mcpScopesFromOAuth(["offline_access", "flump:propose"])).toEqual([
      "mcp:read:anonymized",
      "write:stage",
    ]);
    // A token cannot name an internal scope directly.
    expect(mcpScopesFromOAuth(["write:stage", "mcp:read:full", "flump:propose:extra"])).toEqual([
      "mcp:read:anonymized",
    ]);
  });
});
