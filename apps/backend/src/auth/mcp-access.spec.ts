import { ServiceUnavailableException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import {
  McpKillSwitchGuard,
  mcpAllowedOriginsBootWarning,
  readMcpAccessConfig,
} from "./mcp-access";

const ctx = {} as ExecutionContext;

describe("readMcpAccessConfig", () => {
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
});

describe("guards", () => {
  const original = process.env;
  const set = (env: Record<string, string>) => {
    process.env = { ...original, ...env } as NodeJS.ProcessEnv;
  };

  it("kill switch answers 503 when MCP_ENABLED=false", () => {
    set({ MCP_ENABLED: "false" });
    try {
      expect(() => new McpKillSwitchGuard().canActivate(ctx)).toThrow(ServiceUnavailableException);
    } finally {
      process.env = original;
    }
  });

  it("kill switch passes by default", () => {
    set({ MCP_ENABLED: "" });
    try {
      expect(new McpKillSwitchGuard().canActivate(ctx)).toBe(true);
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
