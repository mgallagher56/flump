import { SUPPORTED_UK_TAX_YEARS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { ACCOUNT_EXPORT_SECTIONS, AccountExportDocument } from "./account-export.js";
import {
  ApproveMcpSignInRequest,
  McpConnectionDto,
  McpTaxYear,
  OAuthProtectedResourceResponse,
} from "./mcp-tokens.js";

describe("McpTaxYear", () => {
  it("lists exactly the engine's supported tax years, in order", () => {
    expect(McpTaxYear.options).toEqual([...SUPPORTED_UK_TAX_YEARS]);
  });
});

describe("McpConnectionDto", () => {
  const row = {
    id: "0b6f4e1a-9c2d-4e3f-a1b2-c3d4e5f60712",
    clientId: "https://claude.example/oauth/client-metadata.json",
    clientName: "claude.example",
    status: "pending",
    allowProposals: false,
    lastUsedAt: null,
    totalToolCalls: 3,
    createdAt: "2026-12-20T10:00:00.000Z",
    approvedAt: null,
    revokedAt: null,
    updatedAt: "2026-12-20T10:00:00.000Z",
  };

  it("accepts a connection row", () => {
    expect(McpConnectionDto.parse(row)).toEqual(row);
  });

  it("refuses a row that leaks the authorization key or any unknown field", () => {
    expect(McpConnectionDto.safeParse({ ...row, sessionKey: "a".repeat(64) }).success).toBe(false);
    expect(McpConnectionDto.safeParse({ ...row, totalToolCalls: -1 }).success).toBe(false);
  });

  it("takes only the three statuses", () => {
    for (const status of ["pending", "approved", "revoked"]) {
      expect(McpConnectionDto.safeParse({ ...row, status }).success).toBe(true);
    }
    expect(McpConnectionDto.safeParse({ ...row, status: "live" }).success).toBe(false);
  });
});

const takes = (over: object) =>
  ApproveMcpSignInRequest.safeParse({
    externalAuthId: "01TESTTESTTESTTESTTESTTEST",
    clientId: "client_01",
    ...over,
  }).success;

it("takes the sign-in's id with a registered app's id or a metadata address", () => {
  expect(takes({})).toBe(true);
  expect(takes({ clientId: "https://claude.example/oauth/client-metadata.json" })).toBe(true);
});

describe("ApproveMcpSignInRequest", () => {
  it.each([
    { externalAuthId: "" },
    { externalAuthId: "../users/1" },
    { externalAuthId: "a".repeat(129) },
    { clientId: "" },
    { clientId: "two words" },
    { clientId: "caf\u00e9" },
    { clientId: "a".repeat(513) },
    { userId: "someone else" },
  ])("refuses %o", (over) => {
    expect(takes(over)).toBe(false);
  });
});

describe("OAuthProtectedResourceResponse", () => {
  it("takes the RFC 9728 fields Flump serves, and nothing else", () => {
    const body = {
      resource: "https://api.flump.example/mcp",
      authorization_servers: ["https://flump.authkit.example"],
      bearer_methods_supported: ["header"],
      scopes_supported: ["offline_access"],
    };
    expect(OAuthProtectedResourceResponse.parse(body)).toEqual(body);
    expect(OAuthProtectedResourceResponse.safeParse({ ...body, extra: 1 }).success).toBe(false);
  });
});

describe("account export from an older backend", () => {
  it("an export without mcpOAuthConnections reads as no connections", () => {
    expect(AccountExportDocument.shape.mcpOAuthConnections.parse(undefined)).toEqual([]);
    expect(Object.keys(ACCOUNT_EXPORT_SECTIONS)).toContain("mcpOAuthConnections");
  });
});
