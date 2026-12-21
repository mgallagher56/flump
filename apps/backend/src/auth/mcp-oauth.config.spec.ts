import { describe, expect, it } from "vite-plus/test";
import { configuredMcpResource, mcpOAuthBootWarning, readMcpOAuthConfig } from "./mcp-oauth.config";

const ON = {
  MCP_OAUTH_ENABLED: "true",
  MCP_OAUTH_ISSUER: "https://flump.authkit.example",
  MCP_RESOURCE_URL: "https://api.flump.example/mcp",
};

describe("readMcpOAuthConfig", () => {
  it("is on with every part valid, deriving the metadata and key set URLs", () => {
    expect(readMcpOAuthConfig(ON)).toEqual({
      enabled: true,
      issuer: "https://flump.authkit.example",
      resource: "https://api.flump.example/mcp",
      resourceMetadataUrl: "https://api.flump.example/.well-known/oauth-protected-resource/mcp",
      jwksUrl: "https://flump.authkit.example/oauth2/jwks",
    });
  });

  it("drops a trailing slash from the issuer, and serves a root resource at the root path", () => {
    const config = readMcpOAuthConfig({
      ...ON,
      MCP_OAUTH_ISSUER: "https://flump.authkit.example/",
      MCP_RESOURCE_URL: "https://mcp.flump.example",
    });
    expect(config).toMatchObject({
      issuer: "https://flump.authkit.example",
      resource: "https://mcp.flump.example",
      resourceMetadataUrl: "https://mcp.flump.example/.well-known/oauth-protected-resource",
    });
  });

  it("is off unless the flag is exactly true", () => {
    for (const flag of [undefined, "", "false", "yes", "1"]) {
      expect(readMcpOAuthConfig({ ...ON, MCP_OAUTH_ENABLED: flag }), String(flag)).toEqual({
        enabled: false,
      });
    }
    expect(readMcpOAuthConfig({ ...ON, MCP_OAUTH_ENABLED: " TRUE " }).enabled).toBe(true);
  });

  it("fails closed on a missing or unsafe issuer", () => {
    for (const issuer of [
      undefined,
      "http://flump.authkit.example",
      "not a url",
      "https://user:pw@flump.authkit.example",
      "https://flump.authkit.example?x=1",
    ]) {
      expect(readMcpOAuthConfig({ ...ON, MCP_OAUTH_ISSUER: issuer }), String(issuer)).toEqual({
        enabled: false,
      });
    }
  });

  it("needs an https resource in a production-like process, and allows http elsewhere", () => {
    const http = { ...ON, MCP_RESOURCE_URL: "http://localhost:3001/mcp" };
    expect(readMcpOAuthConfig(http).enabled).toBe(true);
    expect(readMcpOAuthConfig({ ...http, NODE_ENV: "production" }).enabled).toBe(false);
    expect(readMcpOAuthConfig({ ...http, RAILWAY_ENVIRONMENT: "staging" }).enabled).toBe(false);
    expect(readMcpOAuthConfig({ ...ON, MCP_RESOURCE_URL: undefined }).enabled).toBe(false);
    expect(readMcpOAuthConfig({ ...ON, MCP_RESOURCE_URL: "https://a.example/mcp#x" }).enabled).toBe(
      false,
    );
  });
});

describe("mcpOAuthBootWarning", () => {
  it("says nothing while the flag is off or the config is complete", () => {
    expect(mcpOAuthBootWarning({})).toBeNull();
    expect(mcpOAuthBootWarning({ MCP_OAUTH_ENABLED: "false" })).toBeNull();
    expect(mcpOAuthBootWarning(ON)).toBeNull();
  });

  it("names each variable to fix, never its value", () => {
    const warning = mcpOAuthBootWarning({
      MCP_OAUTH_ENABLED: "true",
      MCP_OAUTH_ISSUER: "http://secret-looking.example",
      MCP_RESOURCE_URL: "http://api.example/mcp",
      NODE_ENV: "production",
    });
    expect(warning).toBe(
      "MCP_OAUTH_ENABLED is true but OAuth stays off: MCP_OAUTH_ISSUER must be the AuthKit domain as an https URL; MCP_RESOURCE_URL must be the public MCP URL as an https URL.",
    );
    expect(warning).not.toContain("secret-looking");
    expect(mcpOAuthBootWarning({ ...ON, MCP_RESOURCE_URL: undefined })).toBe(
      "MCP_OAUTH_ENABLED is true but OAuth stays off: MCP_RESOURCE_URL must be the public MCP URL as an http or https URL.",
    );
  });
});

describe("configuredMcpResource", () => {
  it("returns the resource whenever it is set, OAuth on or off", () => {
    expect(configuredMcpResource({ MCP_RESOURCE_URL: " https://api.flump.example/mcp " })).toBe(
      "https://api.flump.example/mcp",
    );
    expect(configuredMcpResource({ MCP_RESOURCE_URL: "" })).toBeUndefined();
    expect(configuredMcpResource({})).toBeUndefined();
  });
});
