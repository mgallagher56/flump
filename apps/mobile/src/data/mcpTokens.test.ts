/**
 * @jest-environment node
 */
import { BackendError } from "@flump/api-client";
import { fakeApi, fakePage } from "./fakeApi";
import {
  createMcpToken,
  fetchContextPack,
  listMcpTokens,
  mayHaveCreatedMcpToken,
  mcpTokenErrorKind,
  revokeMcpToken,
} from "./mcpTokens";
import { CACHED_READS } from "./offlineCache";

const SAMPLE_PREFIX = ["flump", "pat", "0000...0000"].join("_");
const SAMPLE_RAW_TOKEN = `flump_pat_${"0".repeat(32)}`;

const sampleToken = (id: string) => ({
  id,
  name: "Claude Desktop",
  tokenPrefix: SAMPLE_PREFIX,
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
  expiresAt: null,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-11-13T10:00:00.000Z",
  isRevoked: false,
  isExpired: false,
});

const samplePack = (isAnonymized: boolean) => ({
  metadata: {
    generatedAt: "2026-11-13T10:00:00.000Z",
    schemaVersion: "1.0.0" as const,
    isAnonymized,
    currency: "GBP",
  },
  baseline: { userId: "anonymous-user" },
  observations: [],
  portfolio: {
    netWorth: 0,
    totalAssets: 0,
    homeEstimate: 0,
    totalLiabilities: 0,
    totalLiquidCash: 0,
    totalInvestments: 0,
    totalPensions: 0,
    totalConsumerDebt: 0,
    totalMortgageBalance: 0,
    totalStudentLoans: 0,
    totalSavings: 0,
    monthlySavingsContributions: 0,
    weightedSavingsRate: null,
    monthlyHistory: [],
    netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
    netWorthLeavesOut: [],
    accounts: [],
  },
  debtSummary: {
    consumerDebts: [],
    totalStartingDebtGbp: 0,
    monthlyMinimumsGbp: null,
    monthlyMinimumsEstimated: false,
    debtFreeDate: null,
    debtFreeDateUnknownReason: null,
    totalInterestGbp: null,
    avalancheVsSnowballComparison: null,
    promoCliffAlerts: [],
  },
  budgetSummary: {
    monthlyIncome: null,
    essentialBillsMonthly: null,
    discretionarySpendMonthly: null,
    plannedSavingsMonthly: null,
    monthlySurplus: null,
    safeToSpend: null,
    emergencyRunwayMonths: null,
    entries: [],
  },
  taxSummary: { currentTaxYear: "2026/27", ukTaxCalculation: {} },
  isaAllowance: { allowanceGbp: 20_000, usedGbp: null, remainingGbp: null },
});

describe("mcpTokens data door", () => {
  it("lists tokens across cursor pages", async () => {
    let calls = 0;
    const api = fakeApi({
      "GET /mcp-tokens": () => {
        calls += 1;
        return calls === 1
          ? fakePage([sampleToken("00000000-0000-4000-8000-000000000718")], "next-1")
          : fakePage([sampleToken("00000000-0000-4000-8000-000000000719")], null);
      },
    });

    const tokens = await listMcpTokens(api.client);
    expect(tokens).toHaveLength(2);
    expect(api.calls).toEqual([
      { method: "GET", path: "/mcp-tokens", body: undefined },
      { method: "GET", path: "/mcp-tokens", body: { cursor: "next-1" } },
    ]);
  });

  it("creates an anonymised token with idempotencyKey disabled", async () => {
    const api = fakeApi({
      "POST /mcp-tokens": () => ({
        id: "00000000-0000-4000-8000-000000000718",
        name: "Claude Desktop",
        tokenPrefix: SAMPLE_PREFIX,
        rawToken: SAMPLE_RAW_TOKEN,
        scopes: ["mcp:read:anonymized", "write:stage"],
        anonymizeInstitutions: true,
        expiresAt: "2027-02-11T10:00:00.000Z",
        createdAt: "2026-11-13T10:00:00.000Z",
      }),
    });

    const created = await createMcpToken(api.client, {
      name: "  Claude Desktop  ",
      expiryDays: 30,
      allowStaging: true,
    });

    expect(created.rawToken).toBe(SAMPLE_RAW_TOKEN);
    expect(api.calls[0]).toEqual({
      method: "POST",
      path: "/mcp-tokens",
      body: {
        name: "Claude Desktop",
        expiryDays: 30,
        anonymizeInstitutions: true,
        allowStaging: true,
      },
    });
    expect(api.request).toHaveBeenCalledWith(
      "/mcp-tokens",
      expect.objectContaining({ idempotencyKey: false }),
    );
  });

  it("revokes by URL-encoded id and allows an empty response", async () => {
    const api = fakeApi({
      "DELETE /mcp-tokens/tok%201": () => undefined,
    });
    await revokeMcpToken(api.client, "tok 1");
    expect(api.request).toHaveBeenCalledWith(
      "/mcp-tokens/tok%201",
      expect.objectContaining({ method: "DELETE", allowEmpty: true }),
    );
  });

  it("fetches the context pack with the chosen anonymize query", async () => {
    const api = fakeApi({
      "GET /mcp-tokens/context-pack?anonymize=false": () => ({
        pack: samplePack(false),
        markdown: "# Flump summary",
      }),
    });
    await expect(fetchContextPack(api.client, false)).resolves.toEqual({
      markdown: "# Flump summary",
    });
  });

  it("distinguishes unknown create failures from clear 4xx refusals", () => {
    expect(mayHaveCreatedMcpToken(new BackendError("unavailable", "/mcp-tokens"))).toBe(true);
    expect(mayHaveCreatedMcpToken(new BackendError("server", "/mcp-tokens", 504))).toBe(true);
    expect(mayHaveCreatedMcpToken(new BackendError("bad-response", "/mcp-tokens", 201))).toBe(true);
    expect(mayHaveCreatedMcpToken(new TypeError("Network error"))).toBe(true);

    expect(mayHaveCreatedMcpToken(new BackendError("unauthorised", "/mcp-tokens", 401))).toBe(
      false,
    );
    expect(mayHaveCreatedMcpToken(new BackendError("forbidden", "/mcp-tokens", 403))).toBe(false);
    expect(mayHaveCreatedMcpToken(new BackendError("not-found", "/mcp-tokens", 404))).toBe(false);
    expect(mayHaveCreatedMcpToken(new BackendError("client", "/mcp-tokens", 422))).toBe(false);
    expect(mayHaveCreatedMcpToken(new BackendError("client", "/mcp-tokens", 429))).toBe(false);
  });

  it("maps 404 and 429 to safe categories without leaking server error text", () => {
    expect(mcpTokenErrorKind(new BackendError("not-found", "/mcp-tokens", 404))).toBe(
      "unavailable",
    );
    expect(mcpTokenErrorKind(new BackendError("client", "/mcp-tokens", 429))).toBe("rateLimited");
    expect(mcpTokenErrorKind(new BackendError("server", "/mcp-tokens", 500))).toBe("other");
    expect(mcpTokenErrorKind(new Error("raw internal error"))).toBe("other");
    const nothingShared = new BackendError("client", "/mcp-tokens", 409);
    nothingShared.code = "ai_data_access_required";
    expect(mcpTokenErrorKind(nothingShared)).toBe("dataAccessRequired");
    expect(mcpTokenErrorKind(new BackendError("client", "/mcp-tokens", 409))).toBe("other");
  });

  it("never registers MCP tokens in the offline cache", () => {
    const keys = Object.keys(CACHED_READS);
    expect(
      keys.some((k) => k.toLowerCase().includes("mcp") || k.toLowerCase().includes("token")),
    ).toBe(false);
  });
});
