import { SUPPORTED_UK_TAX_YEARS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  McpConnectionDto,
  McpTaxYear,
  OAUTH_PROPOSE_SCOPE,
  OAuthProtectedResourceResponse,
} from "./mcp-tokens.js";
import { ACCOUNT_EXPORT_SECTIONS, AccountExportDocument } from "./profile.js";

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
    scopes: ["openid", "flump:propose"],
    lastUsedAt: null,
    totalToolCalls: 3,
    createdAt: "2026-12-20T10:00:00.000Z",
    isRevoked: false,
    revokedAt: null,
  };

  it("accepts a connection row", () => {
    expect(McpConnectionDto.parse(row)).toEqual(row);
  });

  it("refuses a row that leaks the authorization key or any unknown field", () => {
    expect(McpConnectionDto.safeParse({ ...row, sessionKey: "a".repeat(64) }).success).toBe(false);
    expect(McpConnectionDto.safeParse({ ...row, totalToolCalls: -1 }).success).toBe(false);
  });
});

describe("OAuthProtectedResourceResponse", () => {
  it("takes the RFC 9728 fields Flump serves, and nothing else", () => {
    const body = {
      resource: "https://api.flump.example/mcp",
      authorization_servers: ["https://flump.authkit.example"],
      bearer_methods_supported: ["header"],
      scopes_supported: ["offline_access", OAUTH_PROPOSE_SCOPE],
    };
    expect(OAuthProtectedResourceResponse.parse(body)).toEqual(body);
    expect(OAuthProtectedResourceResponse.safeParse({ ...body, extra: 1 }).success).toBe(false);
  });
});

describe("account export from an older backend", () => {
  it("an export without mcpOAuthConnections reads as no connections", () => {
    expect(AccountExportDocument.shape.mcpOAuthConnections.parse(undefined)).toEqual([]);
    expect(Object.keys(ACCOUNT_EXPORT_SECTIONS).at(-1)).toBe("mcpOAuthConnections");
  });
});
