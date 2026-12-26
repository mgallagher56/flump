import { randomBytes } from "node:crypto";
import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { DEFAULT_FINANCIAL_BASELINE, profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { withFinancialPicture } from "@flump/mcp";
import type { HttpTransportOptions, McpAuditCaller, McpScope } from "@flump/mcp";
import { ConflictException, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { allowAllPlanService } from "../../testing/billingDeps";
import { fakeAuthGate } from "../../testing/fake-auth-gate";

const handlerOptions: Array<HttpTransportOptions> = [];

vi.mock("@flump/mcp", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flump/mcp")>();
  return {
    ...actual,
    HttpMcpHandler: class {
      constructor(options: HttpTransportOptions) {
        handlerOptions.push(options);
      }
    },
  };
});

import { DEV_BYPASS_TOKEN, DEV_USER } from "../../auth/dev-bypass.verifier";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { caught } from "../../testing/caught";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { financeServiceWithIntake } from "../../testing/finance-service";
import { at, must } from "../../testing/must";
import { UserProfileService } from "../profile/user-profile.service";
import { AgentDataService } from "./agent-data.service";
import { FinancialPictureService } from "./financial-picture.service";
import { McpTokenService } from "./mcp-token.service";
import type { McpAiDataAccess } from "./mcp.service";
import { McpService } from "./mcp.service";

/**
 * The process every test builds the service in: an audit key and the web app's origin present, as a configured environment has them, so a test sees a boot
 * warning only when it unsets a variable itself ("warns at boot ..." below covers the MCP variables).
 * The key is built at run time.
 */
beforeEach(() => {
  vi.stubEnv("MCP_AUDIT_HMAC_KEY", randomBytes(32).toString("hex"));
  vi.stubEnv("WEB_ORIGIN", "https://app.test.invalid");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** AI data access stand-in: the given sets shared, personal details as given. */
const sharing = (
  dataSets: ReadonlyArray<AiDataSet> = AI_DATA_SETS,
  showPersonalDetails = false,
): McpAiDataAccess => ({
  forMcp: vi.fn(async () => ({ dataSets: [...dataSets], showPersonalDetails })),
});
const ALL_SHARED = sharing();

/** The service with its picture loader built from the same mocks (old positional order). */
function agentData(
  budget: never,
  tax: never,
  transactions: never,
  finance: never,
  profile: never,
  accounts: never,
  details: never,
  plans: never,
  workLog: ConstructorParameters<typeof AgentDataService>[7] = {
    findAndCount: async () => [[], 0],
    find: async () => [],
  },
  budgetEntries: ConstructorParameters<typeof AgentDataService>[8] = {
    findAndCount: async () => [[], 0],
    find: async () => [],
  },
  invoices: ConstructorParameters<typeof AgentDataService>[9] = {
    findAndCount: async () => [[], 0],
  },
  invoicingSettings: ConstructorParameters<typeof AgentDataService>[10] = {
    findOne: async () => null,
  },
  goals: ConstructorParameters<typeof AgentDataService>[11] = { find: async () => [] },
  profiles: ConstructorParameters<typeof AgentDataService>[12] = {
    findOne: async () => null,
    manager: new DataSource({ type: "postgres" }).manager,
  },
): AgentDataService {
  const picture = new FinancialPictureService(budget, tax, finance, profile);
  return new AgentDataService(
    tax,
    transactions,
    profile,
    accounts,
    details,
    plans,
    picture,
    workLog,
    budgetEntries,
    invoices,
    invoicingSettings,
    goals,
    profiles,
    ALL_AREAS_ON,
    new DataSource({ type: "postgres" }),
  );
}

function build(mode: "workos" | "dev") {
  const config = { get: vi.fn().mockReturnValue(undefined) };
  const nothing = {} as never;
  return new McpService(
    nothing,
    nothing,
    config as never,
    mode,
    nothing,
    nothing,
    ALL_AREAS_ON,
    ALL_SHARED,
  );
}

const make = (record = vi.fn().mockResolvedValue(undefined)) => {
  const audit = { record, fingerprint: vi.fn().mockReturnValue("a".repeat(64)) };
  const adapter = { stageImport: vi.fn(), getImportStatus: vi.fn() };
  const config = { get: vi.fn().mockReturnValue(undefined) };
  const service = new McpService(
    {} as never,
    {} as never,
    config as never,
    "workos",
    audit as never,
    adapter as never,
    ALL_AREAS_ON,
    ALL_SHARED,
  );
  return { service, audit, adapter, options: at(handlerOptions, 0) };
};

describe("McpService audit and staging wiring (E17 re-plan PR D)", () => {
  beforeEach(() => {
    handlerOptions.length = 0;
  });

  it("asks the caller's country whether the UK rules apply, so the UK tools are left out", async () => {
    const asked = vi.spyOn(ALL_AREAS_ON, "ukRulesFor").mockResolvedValue(false);
    const { options } = make();
    const caller = {
      userId: "u-ie",
      scopes: [],
      anonymizeInstitutions: true,
      type: "pat" as const,
    };
    expect(await options.ukRulesFor?.(caller)).toBe(false);
    expect(asked).toHaveBeenCalledWith("u-ie");
    asked.mockRestore();
  });

  it("hands the handler the shared rate-limit store for both MCP limiters (BE-07, M10)", () => {
    const store = { hit: vi.fn(), peek: vi.fn(), reset: vi.fn(), refund: vi.fn() };
    new McpService(
      {} as never,
      {} as never,
      { get: vi.fn().mockReturnValue(undefined) } as never,
      "workos",
      {} as never,
      {} as never,
      ALL_AREAS_ON,
      ALL_SHARED,
      store,
    );
    expect(at(handlerOptions, 0).limitStore).toBe(store);
    handlerOptions.length = 0;
    make();
    expect(at(handlerOptions, 0).limitStore).toBeUndefined();
  });

  it("hands the handler the import adapter, the audit sink and the fingerprint hook", () => {
    const { options, adapter, audit } = make();
    expect(options.imports).toBe(adapter);
    expect(options.fingerprintArgs?.({ x: 1 })).toBe("a".repeat(64));
    expect(audit.fingerprint).toHaveBeenCalledWith({ x: 1 });
    expect(typeof options.audit).toBe("function");
  });

  it("hands the handler a Nest logger so MCP logs never go to console (L6)", () => {
    const { options } = make();
    expect(options.logger).toBeInstanceOf(Logger);
    expect(typeof options.logger?.warn).toBe("function");
    expect(typeof options.logger?.error).toBe("function");
  });

  it("records a prompt or resource read under its fixed audit name (H12)", async () => {
    const { options, audit } = make();
    await must(options.audit)(
      {
        token: {
          userId: "u1",
          tokenId: "t1",
          scopes: [],
          anonymizeInstitutions: true,
          type: "pat",
        },
      },
      {
        tool: "resource_read_schema",
        outcome: "ok",
        durationMs: 1,
        responseBytes: 10,
        scopesUsed: ["mcp:read:anonymized"],
      },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ toolName: "resource_read_schema", outcome: "ok" }),
    );
  });

  it("records one audit row per tool call with the caller's identifiers", async () => {
    const { options, audit } = make();
    await must(options.audit)(
      {
        token: {
          userId: "u1",
          tokenId: "00000000-0000-4000-8000-000000000001",
          scopes: [],
          anonymizeInstitutions: true,
          type: "pat",
        },
        clientName: "claude-ai/1.0",
      },
      {
        tool: "stage_import",
        outcome: "denied",
        errorCode: "INSUFFICIENT_SCOPE",
        durationMs: 3,
        responseBytes: 120,
        scopesUsed: ["mcp:read:anonymized"],
        argsFingerprint: "b".repeat(64),
      },
    );
    expect(audit.record).toHaveBeenCalledWith({
      userId: "u1",
      tokenId: "00000000-0000-4000-8000-000000000001",
      connectionId: null,
      clientName: "claude-ai/1.0",
      toolName: "stage_import",
      scopesUsed: ["mcp:read:anonymized"],
      outcome: "denied",
      errorCode: "INSUFFICIENT_SCOPE",
      latencyMs: 3,
      responseBytes: 120,
      argsFingerprint: "b".repeat(64),
    });
  });

  it("records an OAuth connection's call under its connection, with no token", async () => {
    const { options, audit } = make();
    await must(options.audit)(
      {
        token: {
          userId: "u1",
          connectionId: "00000000-0000-4000-8000-0000000000c1",
          scopes: ["mcp:read:anonymized"],
          anonymizeInstitutions: true,
          type: "oauth",
        },
      },
      { tool: "list_accounts", outcome: "ok", durationMs: 1, responseBytes: 1, scopesUsed: [] },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenId: null,
        connectionId: "00000000-0000-4000-8000-0000000000c1",
        clientName: null,
      }),
    );
  });

  it("never fails a call when the audit write fails", async () => {
    const { options } = make(vi.fn().mockRejectedValue(new Error("db down")));
    await expect(
      must(options.audit)(
        { token: { userId: "u1", scopes: [], anonymizeInstitutions: true, type: "pat" } },
        { tool: "list_accounts", outcome: "ok", durationMs: 1, responseBytes: 1, scopesUsed: [] },
      ),
    ).resolves.toBeUndefined();
  });

  it("logs a failed audit write by the error's name only, never its message", async () => {
    const failure = Object.assign(new Error("insert failed for user u1"), {
      name: "QueryFailedError",
    });
    const { options } = make(vi.fn().mockRejectedValue(failure));
    const error = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    try {
      await must(options.audit)(
        { token: { userId: "u1", scopes: [], anonymizeInstitutions: true, type: "pat" } },
        { tool: "list_accounts", outcome: "ok", durationMs: 1, responseBytes: 1, scopesUsed: [] },
      );
      expect(error).toHaveBeenCalledTimes(1);
      const line = String(error.mock.calls[0]?.[0]);
      expect(line).toContain("QueryFailedError");
      expect(line).not.toContain("u1");
    } finally {
      error.mockRestore();
    }
  });
});

/** Runs `fn` with the variables set (undefined: unset), then puts the environment back. */
const withEnv = (env: Record<string, string | undefined>, fn: () => void) => {
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }
};

/** An OAuth key set with no key: no token is ever valid against it. */
const refusingKeys = async (): Promise<never> => {
  throw new Error("no key: the test token is never valid");
};

describe("McpService dev token wiring", () => {
  beforeEach(() => {
    handlerOptions.length = 0;
  });

  it("warns at boot when MCP_AUDIT_HMAC_KEY is unset, and not when it is set", () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    try {
      build("workos");
      expect(warn).not.toHaveBeenCalled();
      vi.stubEnv("MCP_AUDIT_HMAC_KEY", undefined);
      build("workos");
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        "MCP_AUDIT_HMAC_KEY is not set: MCP audit rows will have no argument fingerprint.",
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it("passes the dev token and user only in dev mode", () => {
    build("dev");
    expect(at(handlerOptions, 0).devToken).toBe(DEV_BYPASS_TOKEN);
    expect(at(handlerOptions, 0).devUserId).toBe(DEV_USER.id);
  });

  it("never passes dev options in a production-like process, even in dev mode", () => {
    const original = process.env;
    try {
      process.env = { ...original, NODE_ENV: "production" };
      build("dev");
      process.env = { ...original, NODE_ENV: "development", RAILWAY_ENVIRONMENT: "x" };
      build("dev");
    } finally {
      process.env = original;
    }
    expect(at(handlerOptions, 0).devToken).toBeUndefined();
    expect(at(handlerOptions, 1).devToken).toBeUndefined();
  });

  it("wires isEnabled and allowedOrigins from the environment into the handler (E20-N18)", () => {
    const original = process.env;
    try {
      process.env = {
        ...original,
        MCP_ENABLED: "true",
        MCP_ALLOWED_ORIGINS: "https://a.example/, https://b.example",
      };
      build("workos");
      const opts = at(handlerOptions, 0);
      expect(opts.allowedOrigins).toEqual(["https://a.example", "https://b.example"]);
      expect(opts.isEnabled?.()).toBe(true);
      process.env = { ...process.env, MCP_ENABLED: "false" };
      expect(opts.isEnabled?.()).toBe(false);
    } finally {
      process.env = original;
    }
  });

  it('does not pass "null" or "*" through as allowed origins, and says so at boot', () => {
    const original = process.env;
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    try {
      process.env = { ...original, MCP_ALLOWED_ORIGINS: "null,*" };
      build("workos");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toMatch(
        /^MCP_ALLOWED_ORIGINS has invalid entries \(null, \*\)/,
      );
    } finally {
      process.env = original;
      warn.mockRestore();
    }
    expect(at(handlerOptions, 0).allowedOrigins).toEqual([]);
  });

  it("passes an empty origin list by default", () => {
    const original = process.env;
    try {
      const { MCP_ALLOWED_ORIGINS: _drop, ...rest } = original;
      process.env = rest;
      build("workos");
    } finally {
      process.env = original;
    }
    expect(at(handlerOptions, 0).allowedOrigins).toEqual([]);
  });

  it("offers every tool to every caller, the retirement ones included (owner, 20 Nov 2026)", () => {
    build("workos");
    expect(at(handlerOptions, 0).isToolAvailable).toBeUndefined();
  });

  it("passes no dev options in workos mode", () => {
    build("workos");
    expect(at(handlerOptions, 0).devToken).toBeUndefined();
    expect(at(handlerOptions, 0).devUserId).toBeUndefined();
  });

  describe("OAuth wiring", () => {
    const OAUTH_ENV = {
      MCP_OAUTH_ENABLED: "true",
      MCP_OAUTH_ISSUER: "https://flump-test.authkit.example",
      MCP_RESOURCE_URL: "https://api.flump.example/mcp",
    };
    const connections = {
      resolve: vi.fn(),
      recordRequest: vi.fn().mockResolvedValue(undefined),
    };
    const buildWithConnections = (withKeys = true) => {
      const nothing = {} as never;
      return new McpService(
        nothing,
        nothing,
        { get: vi.fn() } as never,
        "workos",
        nothing,
        nothing,
        ALL_AREAS_ON,
        ALL_SHARED,
        undefined,
        connections,
        withKeys ? refusingKeys : null,
      );
    };

    it("gives the handler the OAuth adapter and the challenge URL while OAuth is configured", async () => {
      withEnv(OAUTH_ENV, () => buildWithConnections());
      const options = at(handlerOptions, 0);
      expect(options.oauth?.resource).toBe("https://api.flump.example/mcp");
      expect(options.oauth?.issuer).toBe("https://flump-test.authkit.example");
      expect(options.resourceMetadataUrl).toBe(
        "https://api.flump.example/.well-known/oauth-protected-resource/mcp",
      );
      await options.oauth?.recordRequest?.("conn-1", 2);
      expect(connections.recordRequest).toHaveBeenCalledWith("conn-1", 2);
      // A token that fails verification never reaches the connection lookup; the refusal is logged
      // by its error code only.
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      try {
        await expect(options.oauth?.identifyAccessToken("a.b.c")).rejects.toThrow(
          "This sign-in has expired or is not valid. Connect again.",
        );
        expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
          "mcp oauth token refused: ERR_JWS_INVALID",
        ]);
      } finally {
        warn.mockRestore();
      }
      expect(connections.resolve).not.toHaveBeenCalled();
    });

    it("leaves OAuth off when the flag is off, a URL is missing, or the store or keys are missing", () => {
      withEnv({ ...OAUTH_ENV, MCP_OAUTH_ENABLED: "false" }, () => buildWithConnections());
      // Switched on with no issuer is a misconfiguration, and boot says so.
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      try {
        withEnv({ ...OAUTH_ENV, MCP_OAUTH_ISSUER: undefined }, () => buildWithConnections());
        expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
          "MCP_OAUTH_ENABLED is true but OAuth stays off: MCP_OAUTH_ISSUER must be the AuthKit domain as an https URL.",
        ]);
      } finally {
        warn.mockRestore();
      }
      withEnv(OAUTH_ENV, () => build("workos"));
      withEnv(OAUTH_ENV, () => buildWithConnections(false));
      for (const options of handlerOptions) {
        expect(options.oauth).toBeUndefined();
        expect(options.resourceMetadataUrl).toBeUndefined();
      }
      expect(handlerOptions).toHaveLength(4);
    });
  });
});

const caller = (anonymizeInstitutions: boolean, scopes: Array<McpScope>): McpAuditCaller => ({
  token: { userId: "user_real", tokenId: "tok-1", scopes, anonymizeInstitutions, type: "pat" },
});

describe("McpService.getInput (GET /mcp/input) anonymises as the remote tools do", () => {
  const raw: BuildContextPackInput = {
    baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "user_real" },
    netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
    accounts: [
      { id: "acc-1", name: "Jane's joint 4471", type: "Jane's ISA 4471", balance: "500.00" },
    ],
    accountDetails: [],
    budgetEntries: [],
    taxRecords: [],
  };
  const make = (access: McpAiDataAccess = ALL_SHARED) => {
    const agentData = { getUserFinancialData: vi.fn().mockResolvedValue(raw) };
    const audit = { record: vi.fn().mockResolvedValue(undefined), fingerprint: vi.fn() };
    const service = new McpService(
      {} as never,
      agentData as never,
      { get: vi.fn().mockReturnValue(undefined) } as never,
      "workos",
      audit as never,
      {} as never,
      ALL_AREAS_ON,
      access,
    );
    return { service, agentData, audit };
  };

  it("a legacy row with the flag off but only the anonymised scope gets no real name or type", async () => {
    const { service, agentData } = make();
    const body = await service.getInput(caller(false, ["mcp:read:anonymized"]));
    const text = JSON.stringify(body);
    for (const hidden of ["Jane", "4471", "user_real"]) {
      expect(text, hidden).not.toContain(hidden);
    }
    expect(body.token.anonymizeInstitutions).toBe(true);
    expect(body.input.accounts[0]).toMatchObject({ name: "Other Account #1", type: "Other" });
    expect(agentData.getUserFinancialData).toHaveBeenCalledWith("user_real");
  });

  it("a full-read token with the flag off no longer gets real names: the user's setting decides", async () => {
    const { service } = make();
    const body = await service.getInput(caller(false, ["mcp:read:full"]));
    expect(body.token.anonymizeInstitutions).toBe(true);
    expect(JSON.stringify(body)).not.toContain("Jane");
  });

  it("gets the real names once the user has turned on personal details, whatever the token says", async () => {
    const { service } = make(sharing(AI_DATA_SETS, true));
    const body = await service.getInput(caller(true, ["mcp:read:anonymized"]));
    expect(body.token.anonymizeInstitutions).toBe(false);
    expect(body.input.accounts[0]).toMatchObject({
      name: "Jane's joint 4471",
      type: "Jane's ISA 4471",
    });
  });

  it("does not need the business shared: the input holds none of it, and few are offered it", async () => {
    const { service } = make(
      sharing(
        AI_DATA_SETS.filter((set) => set !== "business"),
        false,
      ),
    );
    await expect(service.getInput(caller(true, ["mcp:read:full"]))).resolves.toHaveProperty(
      "input",
    );
  });

  it("sends no budget or tax note even with personal details on (H1)", async () => {
    const withNotes: BuildContextPackInput = {
      ...raw,
      budgetEntries: [
        {
          id: "b1",
          category: "bills",
          name: "Rent",
          amount: 900,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
          notes: "Landlord is J Smith",
        },
      ],
      taxRecords: [
        {
          id: "t1",
          type: "income",
          source: "rental",
          category: "rental_income",
          name: "Flat 2",
          amount: 800,
          frequency: "monthly",
          date: "2026-04-06",
          endDate: null,
          notes: "tenant K Jones",
        },
      ],
    };
    const { service, agentData } = make(sharing(AI_DATA_SETS, true));
    agentData.getUserFinancialData.mockResolvedValue(withNotes);
    const body = await service.getInput(caller(true, ["mcp:read:full"]));
    expect(body.token.anonymizeInstitutions).toBe(false);
    expect(body.input.budgetEntries[0]?.name).toBe("Rent");
    expect("notes" in (body.input.budgetEntries[0] ?? {})).toBe(false);
    expect(body.input.taxRecords[0]?.notes).toBeNull();
    const text = JSON.stringify(body);
    expect(text).not.toContain("J Smith");
    expect(text).not.toContain("K Jones");
  });

  it("is refused with 409 ai_data_access_required unless every data set is shared, audited as denied", async () => {
    const { service, agentData, audit } = make(
      sharing(AI_DATA_SETS.filter((set) => set !== "workLog")),
    );
    const error = await caught(
      service.getInput(caller(true, ["mcp:read:anonymized"])),
      ConflictException,
    );
    expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(agentData.getUserFinancialData).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "denied", responseBytes: 0 }),
    );
  });

  it("tells an older local server the retirement tools are available, for everyone", async () => {
    const { service } = make();
    const body = await service.getInput(caller(false, ["mcp:read:full"]));
    expect(body.retirementAvailable).toBe(true);
  });

  it("records a failed read as an error with no bytes sent, then passes the failure on", async () => {
    const failure = new Error("load failed");
    const agentData = { getUserFinancialData: vi.fn().mockRejectedValue(failure) };
    const audit = { record: vi.fn().mockResolvedValue(undefined), fingerprint: vi.fn() };
    const service = new McpService(
      {} as never,
      agentData as never,
      { get: vi.fn().mockReturnValue(undefined) } as never,
      "workos",
      audit as never,
      {} as never,
      ALL_AREAS_ON,
      ALL_SHARED,
    );
    await expect(service.getInput(caller(true, ["mcp:read:anonymized"]))).rejects.toBe(failure);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_real", outcome: "error", responseBytes: 0 }),
    );
  });
});

/** The service alone, for tests that do not read the provider mock. */
const packService = (raw: BuildContextPackInput, access: McpAiDataAccess) =>
  contextPackService(raw, access).service;

/** The service over this raw input, for the context pack tests. */
function contextPackService(
  raw: BuildContextPackInput & { currency?: string },
  access: McpAiDataAccess,
) {
  const agentData = { getUserFinancialData: vi.fn(() => withFinancialPicture(raw)) };
  const service = new McpService(
    {} as never,
    agentData as never,
    { get: vi.fn().mockReturnValue(undefined) } as never,
    "workos",
    {} as never,
    {} as never,
    ALL_AREAS_ON,
    access,
  );
  return { service, agentData };
}

describe("McpService.getContextPack follows AI data access", () => {
  const raw: BuildContextPackInput = {
    baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u1", annualGrossSalary: 40_000 },
    netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
    accounts: [{ id: "acc-1", name: "Jane's saver", type: "Saving", balance: "2500.00" }],
    accountDetails: [],
    budgetEntries: [],
    taxRecords: [],
  };
  const make = (access: McpAiDataAccess) => contextPackService(raw, access);

  it("asks for anonymised institutions when the caller does not say", async () => {
    const { service, agentData } = make(ALL_SHARED);
    await service.getContextPack("u1");
    expect(agentData.getUserFinancialData).toHaveBeenCalledWith("u1", {
      anonymizeInstitutions: true,
    });
  });

  it("writes the pack in the person's own currency", async () => {
    const euros = { ...raw, currency: "EUR" };
    const out = await contextPackService(euros, ALL_SHARED).service.getContextPack("u1");
    expect(out.pack.metadata.currency).toBe("EUR");
    expect(out.markdown).toContain("€2,500");
    const pounds = await make(ALL_SHARED).service.getContextPack("u1");
    expect(pounds.pack.metadata.currency).toBe("GBP");
  });

  it("anonymize=false cannot reveal names while personal details are off", async () => {
    const { service, agentData } = make(sharing(AI_DATA_SETS, false));
    const out = await service.getContextPack("u1", false);
    expect(agentData.getUserFinancialData).toHaveBeenCalledWith("u1", {
      anonymizeInstitutions: true,
    });
    expect(out.pack.metadata.isAnonymized).toBe(true);
  });

  it("shows names only when personal details are on and the caller asks for them", async () => {
    const on = make(sharing(AI_DATA_SETS, true));
    expect((await on.service.getContextPack("u1", false)).pack.metadata.isAnonymized).toBe(false);
    // anonymize=true can still make it more private.
    expect((await on.service.getContextPack("u1", true)).pack.metadata.isAnonymized).toBe(true);
  });

  it("is refused with 409 ai_data_access_required while nothing is shared", async () => {
    const { service, agentData } = make(sharing([]));
    const error = await caught(service.getContextPack("u1"), ConflictException);
    expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(agentData.getUserFinancialData).not.toHaveBeenCalled();
  });

  it("carries no UK tax or ISA part outside the UK, with the profile shared or not", async () => {
    const abroad = {
      ...raw,
      profileFacts: { ...profileFactsFromProfile(null), ukRules: false as const },
    };
    for (const sets of [AI_DATA_SETS, ["accounts", "budget"] as const]) {
      const out = await contextPackService(abroad, sharing(sets)).service.getContextPack("u1");
      expect(out.pack.isaAllowance.allowanceGbp).toBe(0);
      expect(out.pack.baseline).not.toHaveProperty("annualGrossSalary");
      expect(out.markdown).toContain("## 4. Budget");
      expect(out.markdown).not.toMatch(/## 5|ISA allowance|Tax region/);
    }
  });

  it("leaves out the sets that are not shared, in the JSON and the Markdown", async () => {
    const { service } = make(sharing(["budget", "selfAssessment"]));
    const out = await service.getContextPack("u1");
    expect(out.notShared).toEqual([
      "accounts",
      "debt",
      "workLog",
      "savingsGoals",
      "retirement",
      "profile",
    ]);
    // The saver's £2,500 is accounts data: gone from the JSON, and the Markdown says not shared.
    expect(out.pack.portfolio.accounts).toEqual([]);
    expect(out.pack.portfolio.netWorth).toBe(0);
    expect(out.pack.baseline).toEqual({});
    expect(out.pack.taxSummary.ukTaxCalculation).toEqual({});
    expect(out.markdown).toContain("## 2. Net worth\n- Not shared with AI.");
    expect(out.markdown).not.toContain("2,500");
    expect(out.markdown).not.toContain("40,000");
    // The budget is shared: its section reads as usual.
    expect(out.markdown).toContain("**Breathing room:**");
  });
});

describe("McpService.getContextPack: notes, the salary and the Markdown (security review)", () => {
  // The pack carries the time it was made: a real clock can spell a hidden figure (12:30:19.9).
  beforeEach(() =>
    vi.useFakeTimers({ now: new Date("2026-11-15T12:00:00.000Z"), toFake: ["Date"] }),
  );
  afterEach(() => vi.useRealTimers());

  const food = {
    id: "food",
    category: "expenses",
    name: "Food shop",
    amount: 300,
    frequency: "monthly",
    isIncome: false,
    isEssential: true,
  };
  // A typed take-home pay of £2,400 a month and no income entry: the budget's income is the
  // linked take-home line (2,400), and left over is 2,400 - 300 = 2,100.
  const takeHome: BuildContextPackInput = {
    baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u1" },
    profileFacts: { ...profileFactsFromProfile(null), monthlyTakeHome: 2400 },
    netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
    accounts: [{ id: "acc-1", name: "Saver", type: "Saving", balance: "2500.00" }],
    accountDetails: [],
    budgetEntries: [{ ...food, notes: "Landlord is J Smith" }],
    taxRecords: [
      {
        id: "t1",
        type: "income",
        source: "rental",
        category: "rental_income",
        name: "Flat 2",
        amount: 800,
        frequency: "monthly",
        date: "2026-04-06",
        endDate: null,
        notes: "tenant K Jones",
      },
    ],
  };

  it("sends no budget or tax note with personal details on, in the JSON or the Markdown (M1)", async () => {
    const out = await packService(takeHome, sharing(AI_DATA_SETS, true)).getContextPack(
      "u1",
      false,
    );
    expect(out.pack.metadata.isAnonymized).toBe(false);
    // Names may show with personal details on.
    expect(out.pack.budgetSummary.entries.map((e) => e.name)).toContain("Food shop");
    const text = JSON.stringify(out);
    for (const note of ["J Smith", "K Jones", '"notes"']) {
      expect(text, note).not.toContain(note);
    }
    expect(out.pack.budgetSummary.entries.every((e) => !("notes" in e))).toBe(true);
  });

  it("with the budget shared but not the profile, leaves out the take-home line and figures from it (M2)", async () => {
    const shared = await packService(takeHome, sharing(["budget", "profile"])).getContextPack("u1");
    expect(shared.pack.budgetSummary.monthlyIncome).toBe(2400);
    expect(shared.pack.budgetSummary.monthlySurplus).toBe(2100);

    const off = await packService(takeHome, sharing(["budget"])).getContextPack("u1");
    const bg = off.pack.budgetSummary;
    expect(bg.monthlyIncome).toBeNull();
    expect(bg.monthlySurplus).toBeNull();
    expect(bg.safeToSpend).toBeNull();
    expect(bg.essentialBillsMonthly).toBe(300);
    // Anonymised, so the food line is a neutral label; the take-home line is gone.
    expect(bg.entries.map((e) => e.name)).toEqual(["Expenses 1"]);
    expect(off.markdown).not.toContain("2,400");
    expect(off.markdown).not.toContain("2,100");
  });

  // Income 2,000; essentials food 300, rent 911 (profile) and card 77 (the card's payment) = 1,288;
  // savings 153 (the account's monthly saving). Left over: 2,000 - 1,288 - 153 = 559.
  const linked: BuildContextPackInput = {
    ...takeHome,
    profileFacts: {
      ...profileFactsFromProfile(null),
      housingStatus: "renting",
      monthlyHousingCost: 911,
    },
    accounts: [
      { id: "isa", name: "ISA", type: "Investment", balance: 5000, monthlyContribution: 153 },
      {
        id: "card",
        name: "Card",
        type: "Credit Card",
        balance: -1000,
        monthlyContribution: 77,
        interestRate: 19.9,
      },
    ],
    budgetEntries: [
      { ...food, id: "pay", category: "income", name: "Pay", amount: 2000, isIncome: true },
      food,
      {
        ...food,
        id: "save",
        category: "savings",
        amount: 0,
        isEssential: false,
        linkKind: "savings",
        linkAccountId: "isa",
      },
      {
        ...food,
        id: "pay-card",
        category: "debt",
        amount: 0,
        linkKind: "debt",
        linkAccountId: "card",
      },
    ],
  };
  const packWithout = (...off: Array<AiDataSet>) =>
    packService(linked, sharing(AI_DATA_SETS.filter((set) => !off.includes(set)))).getContextPack(
      "u1",
    );
  const budgetWithout = async (...off: Array<AiDataSet>) =>
    (await packWithout(...off)).pack.budgetSummary;

  it("counts every linked budget line while every set is shared", async () => {
    // Breathing room: 5,000 / 1,288 = 3.88, so 3.9.
    const bg = await budgetWithout();
    expect(bg).toMatchObject({
      monthlyIncome: 2000,
      essentialBillsMonthly: 1288,
      plannedSavingsMonthly: 153,
      monthlySurplus: 559,
      emergencyRunwayMonths: 3.9,
    });
    expect(bg.safeToSpend).not.toBeNull();
  });

  it("leaves out each linked line whose set is off, with every total that counts it", async () => {
    const nulled = { monthlySurplus: null, safeToSpend: null, emergencyRunwayMonths: null };
    const noProfile = await budgetWithout("profile");
    expect(noProfile).toMatchObject({
      ...nulled,
      monthlyIncome: 2000,
      essentialBillsMonthly: null,
      plannedSavingsMonthly: 153,
    });
    expect(JSON.stringify(noProfile)).not.toMatch(/911|1288|559/);
    const noAccounts = await budgetWithout("accounts");
    expect(noAccounts).toMatchObject({
      ...nulled,
      essentialBillsMonthly: 1288,
      plannedSavingsMonthly: null,
    });
    expect(JSON.stringify(noAccounts)).not.toMatch(/153|559/);
    const noDebt = await budgetWithout("debt");
    expect(noDebt).toMatchObject({
      ...nulled,
      essentialBillsMonthly: null,
      plannedSavingsMonthly: 153,
    });
    expect(noDebt.entries.map((e) => e.amount)).not.toContain(77);
  });

  it("sends a closed set's figures nowhere in the pack or the Markdown", async () => {
    const all = await packWithout();
    expect(JSON.stringify(all)).toMatch(/\b77\b/);
    expect(all.markdown).toContain("19.9%");
    // The card's payment and rate also sit on its account row; its balance is account data.
    const noDebt = await packWithout("debt");
    expect(JSON.stringify(noDebt)).not.toMatch(/\b77\b|19\.9|1288|1,288|\b559\b/);
    expect(noDebt.pack.portfolio.accounts.find((a) => a.category === "debt")).toMatchObject({
      nominalBalance: 1000,
      interestRate: 0,
      interestRateKnown: false,
      monthlyContribution: 0,
      monthlyContributionKnown: false,
    });
    expect(JSON.stringify(await packWithout("profile"))).not.toMatch(/\b911\b|1288|1,288|\b559\b/);
    expect(JSON.stringify(await packWithout("accounts"))).not.toMatch(/\b153\b|\b559\b/);
    const several = await packWithout("profile", "accounts", "debt");
    expect(JSON.stringify(several)).not.toMatch(/\b(77|153|911|559)\b|19\.9|1288|1,288/);
    // The income is typed into the budget, so it stays.
    expect(several.pack.budgetSummary.monthlyIncome).toBe(2000);
  });

  it("sends no debt balance or payoff date while the accounts are off", async () => {
    const all = await packWithout();
    expect(all.markdown).toContain("- **Debt balance:** £1,000");
    expect(JSON.stringify(all.pack.debtSummary)).toContain("1000");
    expect(all.pack.debtSummary.debtFreeDate).not.toBeNull();

    const { pack, markdown } = await packWithout("accounts");
    expect(pack.debtSummary).toMatchObject({
      totalStartingDebtGbp: 0,
      monthlyMinimumsGbp: 77,
      debtFreeDate: null,
      totalInterestGbp: null,
      avalancheVsSnowballComparison: null,
    });
    expect(pack.debtSummary.consumerDebts).toHaveLength(1);
    expect(pack.debtSummary.consumerDebts[0]).toMatchObject({ apr: 19.9, minimumPayment: 77 });
    expect(JSON.stringify(pack.debtSummary)).not.toMatch(/balance|1000/i);
    expect(markdown).toContain("- **Debt balance:** Not shared");
    expect(markdown).toContain("- **Minimum payments, a month:** £77");
    expect(markdown).toContain("- **Debt-free date on minimum payments:** Not shared");
  });

  it("leaves out an estimated minimum payment too, which gives the balance away", async () => {
    // 2.5% of 3,480 is 87.
    const estimated: BuildContextPackInput = {
      ...linked,
      profileFacts: { ...profileFactsFromProfile(null), housingStatus: "own_outright" },
      budgetEntries: [
        { ...food, id: "pay", category: "income", name: "Pay", amount: 2000, isIncome: true },
        food,
      ],
      accounts: [{ id: "loan", name: "Loan", type: "Loan", balance: -3480, interestRate: 7.5 }],
    };
    // Safe to spend takes the 87 off (300 + 87 = 387 committed), so it goes as well.
    const all = await packService(estimated, sharing(AI_DATA_SETS)).getContextPack("u1");
    expect(all.pack.budgetSummary.safeToSpend).toMatchObject({ fixedCommitments: 387 });
    const sets = AI_DATA_SETS.filter((set) => set !== "accounts");
    const out = await packService(estimated, sharing(sets)).getContextPack("u1");
    expect(out.pack.budgetSummary.safeToSpend).toBeNull();
    expect(out.pack.budgetSummary.essentialBillsMonthly).toBe(300);
    expect(out.markdown).toContain("- **Safe to spend:** Not shared");
    expect(out.pack.debtSummary.monthlyMinimumsGbp).toBeNull();
    expect(out.markdown).toContain("- **Minimum payments, a month:** Not shared");
    expect(JSON.stringify(out)).not.toMatch(/3480|3,480|\b87\b/);
  });

  it("leaves out a mortgage payment estimated from the rate while debts are off", async () => {
    // 90,000 at 5.3% over 240 months is 608.98 a month, which gives the 5.3% away.
    const mortgage: BuildContextPackInput = {
      ...linked,
      profileFacts: { ...profileFactsFromProfile(null), housingStatus: "mortgage" },
      accounts: [
        ...(linked.accounts ?? []),
        {
          id: "home",
          name: "Mortgage",
          type: "Mortgage",
          balance: -90_000,
          interestRate: 5.3,
          termMonths: 240,
        },
      ],
    };
    const on = await packService(mortgage, sharing(AI_DATA_SETS)).getContextPack("u1");
    expect(on.pack.budgetSummary.entries.map((e) => e.category)).toContain("housing");
    const sets = AI_DATA_SETS.filter((set) => set !== "debt");
    const off = await packService(mortgage, sharing(sets)).getContextPack("u1");
    expect(off.pack.budgetSummary.entries.map((e) => e.category)).not.toContain("housing");
    expect(JSON.stringify(off)).not.toMatch(/608\.9|5\.3\b/);
  });

  it("does not say a student loan balance is not saved while the accounts are off", async () => {
    const loan: BuildContextPackInput = {
      ...linked,
      baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u1", studentLoanPlan: "PLAN_2" },
      accounts: [{ id: "sl", name: "Loan", type: "Student Loan", balance: -20_000 }],
    };
    const sets = AI_DATA_SETS.filter((set) => set !== "accounts");
    const { markdown } = await packService(loan, sharing(sets)).getContextPack("u1");
    expect(markdown).toContain("Balance: Not shared.");
    expect(markdown).not.toContain("No student loan balance is saved");
  });

  it('says "Not shared", never "Not set", for a budget figure hidden by a closed set', async () => {
    const { markdown } = await packWithout("debt");
    expect(markdown).toContain("- **Income in your budget, a month:** £2,000");
    for (const label of [
      "Essential spending, a month",
      "Breathing room",
      "Safe to spend",
      "Income minus spending, a month",
    ]) {
      expect(markdown).toContain(`- **${label}:** Not shared`);
    }
    expect((await packWithout()).markdown).not.toContain("Not shared");
  });

  it("nulls safe to spend and breathing room, which count debt minimums, with no linked line", async () => {
    const plain: BuildContextPackInput = {
      ...linked,
      profileFacts: profileFactsFromProfile(null),
      budgetEntries: (linked.budgetEntries ?? []).slice(0, 2),
    };
    const sets = AI_DATA_SETS.filter((set) => set !== "debt");
    const bg = (await packService(plain, sharing(sets)).getContextPack("u1")).pack.budgetSummary;
    // Left over counts no minimum: 2,000 - 300 = 1,700.
    expect(bg).toMatchObject({
      monthlySurplus: 1700,
      safeToSpend: null,
      emergencyRunwayMonths: null,
    });
  });

  it("needs the profile for the Self Assessment estimate, which adds the salary (M2)", async () => {
    const off = await packService(takeHome, sharing(["selfAssessment"])).getContextPack("u1");
    expect("selfAssessmentLedgerSummary" in off.pack.taxSummary).toBe(false);
    const on = await packService(takeHome, sharing(["selfAssessment", "profile"])).getContextPack(
      "u1",
    );
    expect("selfAssessmentLedgerSummary" in on.pack.taxSummary).toBe(true);
  });

  it("builds the Markdown from the redacted pack: profile on, accounts off (L2)", async () => {
    const raw: BuildContextPackInput = {
      ...takeHome,
      baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u1", annualGrossSalary: 40_000 },
      profileFacts: { ...profileFactsFromProfile(null), annualSalary: 40_000 },
    };
    const out = await packService(raw, sharing(["profile"])).getContextPack("u1");
    // The salary is the profile set's own: in the JSON baseline and the Markdown alike.
    expect(out.pack.baseline).toMatchObject({ annualGrossSalary: 40_000 });
    expect(out.markdown).toContain("40,000");
    // Account totals are not: gone from both.
    for (const key of ["totalCashSavings", "totalPensionPot", "propertyValue", "mortgageBalance"]) {
      expect(key in out.pack.baseline, key).toBe(false);
    }
    expect(out.markdown).not.toContain("2,500");
    // The ISA allowance used is account data, so the salary tax carries none.
    expect(out.pack.taxSummary.ukTaxCalculation.allowances).toMatchObject({
      isaAllowanceUsedGbp: null,
      isaAllowanceRemainingGbp: null,
    });
  });
});

/** In-memory repository stand-in that records every write attempt. */
function memoryRepo() {
  const rows: Array<Record<string, unknown>> = [];
  const writes = {
    save: vi.fn(),
    insert: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    remove: vi.fn(),
  };
  const repo = {
    rows,
    writes,
    create: (v: Record<string, unknown>) => ({ ...v }),
    find: vi.fn(async () => [...rows]),
    findOne: vi.fn(async (opts?: { where?: Record<string, unknown> }) => {
      const where = opts?.where ?? {};
      return rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null;
    }),
    save: vi.fn(async (v: Record<string, unknown>) => {
      writes.save(v);
      const row = { id: `row-${rows.length + 1}`, ...v };
      rows.push(row);
      return row;
    }),
    insert: writes.insert,
    upsert: writes.upsert,
    update: writes.update,
    delete: writes.delete,
    remove: writes.remove,
  };
  return repo;
}

describe("McpService.getContextPack for a brand-new user", () => {
  it("returns zero accounts and writes no account, detail, budget, tax or transaction rows", async () => {
    const userId = "new-user";
    const mcpTokens = memoryRepo();
    const profiles = memoryRepo();
    const accounts = memoryRepo();
    const details = memoryRepo();
    const budget = memoryRepo();
    const tax = memoryRepo();
    const transactions = memoryRepo();
    const connections = memoryRepo();
    const retirementPlans = memoryRepo();

    const config = { get: vi.fn().mockReturnValue(undefined) };
    const finance = financeServiceWithIntake(accounts, details, connections, profiles, {}, config);
    const profileService = new UserProfileService(
      profiles as never,
      accounts as never,
      details as never,
      connections as never,
      {} as never,
      {} as never,
      {} as never,
      { isErased: async () => false } as never,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    );
    const dataService = agentData(
      budget as never,
      tax as never,
      transactions as never,
      finance as never,
      profileService as never,
      accounts as never,
      details as never,
      retirementPlans as never,
    );
    const service = new McpService(
      new McpTokenService(mcpTokens as never, fakeAuthGate(), ALL_AREAS_ON, allowAllPlanService()),
      dataService,
      config as never,
      "workos",
      {} as never,
      {} as never,
      ALL_AREAS_ON,
      ALL_SHARED,
    );

    const { pack, markdown } = await service.getContextPack(userId);

    expect(pack.portfolio.accounts).toHaveLength(0);
    expect(typeof markdown).toBe("string");
    for (const repo of [
      accounts,
      details,
      budget,
      tax,
      transactions,
      connections,
      mcpTokens,
      retirementPlans,
    ]) {
      for (const fn of Object.values(repo.writes)) {
        expect(fn).not.toHaveBeenCalled();
      }
      expect(repo.rows).toHaveLength(0);
    }
    // The only permitted write: the lazily created, empty-defaults profile row.
    expect(profiles.writes.save).toHaveBeenCalledTimes(1);
  });
});
