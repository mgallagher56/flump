import { NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import {
  isMcpUserAllowed,
  McpAllowlistGuard,
  McpKillSwitchGuard,
  mcpAllowedOriginsBootWarning,
  mcpOpenAccessBootWarning,
  readMcpAccessConfig,
} from "./mcp-access";

const ctx = (user?: { id: string }) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;

describe("readMcpAccessConfig", () => {
  it("parses the allowlist and trims blanks", () => {
    const c = readMcpAccessConfig({ MCP_ALLOWED_USER_IDS: " a, b ,,c " });
    expect(c.allowedUserIds).toEqual(["a", "b", "c"]);
  });

  it("kill switch is on unless MCP_ENABLED is false", () => {
    expect(readMcpAccessConfig({}).enabled).toBe(true);
    expect(readMcpAccessConfig({ MCP_ENABLED: "FALSE" }).enabled).toBe(false);
  });

  it("allowed origins default to empty and parse a trimmed list without trailing slashes", () => {
    expect(readMcpAccessConfig({}).allowedOrigins).toEqual([]);
    expect(readMcpAccessConfig({ NODE_ENV: "production" }).allowedOrigins).toEqual([]);
    expect(
      readMcpAccessConfig({ MCP_ALLOWED_ORIGINS: " https://a.example/ , ,https://b.example" })
        .allowedOrigins,
    ).toEqual(["https://a.example", "https://b.example"]);
  });

  it("drops * and null entries from the allowlist", () => {
    expect(
      readMcpAccessConfig({ MCP_ALLOWED_ORIGINS: "*, null,NULL,https://a.example" }).allowedOrigins,
    ).toEqual(["https://a.example"]);
  });

  it("open access defaults off in production and on elsewhere", () => {
    expect(readMcpAccessConfig({ NODE_ENV: "production" }).openAccess).toBe(false);
    expect(readMcpAccessConfig({ NODE_ENV: "development" }).openAccess).toBe(true);
    expect(
      readMcpAccessConfig({ NODE_ENV: "production", MCP_OPEN_ACCESS: "true" }).openAccess,
    ).toBe(true);
    expect(readMcpAccessConfig({ NODE_ENV: "test", MCP_OPEN_ACCESS: "false" }).openAccess).toBe(
      false,
    );
  });
});

describe("fail-closed default and boot warning", () => {
  it("is closed by default on Railway even without NODE_ENV=production", () => {
    expect(readMcpAccessConfig({ RAILWAY_ENVIRONMENT: "production" }).openAccess).toBe(false);
    expect(
      readMcpAccessConfig({ RAILWAY_ENVIRONMENT: "production", MCP_OPEN_ACCESS: "true" })
        .openAccess,
    ).toBe(true);
  });

  it("warns only when open by default without an explicit flag", () => {
    expect(mcpOpenAccessBootWarning({ NODE_ENV: "development" })).toMatch(/MCP_OPEN_ACCESS/);
    expect(
      mcpOpenAccessBootWarning({ NODE_ENV: "development", MCP_OPEN_ACCESS: "true" }),
    ).toBeNull();
    expect(mcpOpenAccessBootWarning({ NODE_ENV: "production" })).toBeNull();
  });
});

describe("isMcpUserAllowed", () => {
  const prod = readMcpAccessConfig({ NODE_ENV: "production", MCP_ALLOWED_USER_IDS: "owner" });
  it("allows allowlisted users only in production", () => {
    expect(isMcpUserAllowed(prod, "owner")).toBe(true);
    expect(isMcpUserAllowed(prod, "friend")).toBe(false);
    expect(isMcpUserAllowed(prod, undefined)).toBe(false);
  });
  it("allows everyone when open", () => {
    expect(isMcpUserAllowed(readMcpAccessConfig({ MCP_OPEN_ACCESS: "true" }), "friend")).toBe(true);
  });
});

describe("guards", () => {
  const original = process.env;
  const set = (env: Record<string, string>) => {
    process.env = { ...original, ...env } as NodeJS.ProcessEnv;
  };

  it("kill switch answers 503 when MCP_ENABLED=false", () => {
    set({ MCP_ENABLED: "false" });
    try {
      expect(() => new McpKillSwitchGuard().canActivate(ctx())).toThrow(
        ServiceUnavailableException,
      );
    } finally {
      process.env = original;
    }
  });

  it("kill switch passes by default", () => {
    set({ MCP_ENABLED: "" });
    try {
      expect(new McpKillSwitchGuard().canActivate(ctx())).toBe(true);
    } finally {
      process.env = original;
    }
  });

  it("allowlist guard answers 404 feature_disabled for others in production", () => {
    set({ NODE_ENV: "production", MCP_ALLOWED_USER_IDS: "owner", MCP_OPEN_ACCESS: "" });
    try {
      expect(new McpAllowlistGuard().canActivate(ctx({ id: "owner" }))).toBe(true);
      expect(() => new McpAllowlistGuard().canActivate(ctx({ id: "friend" }))).toThrow(
        NotFoundException,
      );
    } finally {
      process.env = original;
    }
  });
});

describe("mcpAllowedOriginsBootWarning", () => {
  it("is silent for unset and for well-formed origins", () => {
    expect(mcpAllowedOriginsBootWarning({})).toBeNull();
    expect(
      mcpAllowedOriginsBootWarning({
        MCP_ALLOWED_ORIGINS: "https://a.example,http://localhost:3000",
      }),
    ).toBeNull();
  });

  it("warns about *, null and entries without a scheme", () => {
    const w = mcpAllowedOriginsBootWarning({
      MCP_ALLOWED_ORIGINS: "*,null,app.example.com,https://ok.example",
    });
    expect(w).toContain("*");
    expect(w).toContain("null");
    expect(w).toContain("app.example.com");
    expect(w).not.toContain("https://ok.example");
  });

  it("lists exactly the entries that can never match a browser Origin", () => {
    // An Origin is scheme://host[:port] with nothing before or after. "ftp://files.example"
    // has the wrong scheme, "https://a.example/app" has a path, "xhttps://b.example" has text
    // before the scheme; "https://ok.example" is the only good one.
    const w = mcpAllowedOriginsBootWarning({
      MCP_ALLOWED_ORIGINS:
        "ftp://files.example,https://a.example/app,xhttps://b.example,https://ok.example",
    });
    expect(w).toMatch(
      /^MCP_ALLOWED_ORIGINS has invalid entries \(ftp:\/\/files\.example, https:\/\/a\.example\/app, xhttps:\/\/b\.example\);/,
    );
  });
});

describe("McpAllowlistGuard without a signed-in user", () => {
  it("answers 404 rather than failing when request.user is missing", () => {
    const original = process.env;
    process.env = {
      ...original,
      NODE_ENV: "production",
      MCP_ALLOWED_USER_IDS: "owner",
      MCP_OPEN_ACCESS: "",
    } as NodeJS.ProcessEnv;
    try {
      expect(() => new McpAllowlistGuard().canActivate(ctx())).toThrow(NotFoundException);
    } finally {
      process.env = original;
    }
  });
});
