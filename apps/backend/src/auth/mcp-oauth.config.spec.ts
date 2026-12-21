import { describe, expect, it } from "vite-plus/test";
import {
  cimdHostOf,
  configuredMcpResource,
  isMcpOAuthClientAllowed,
  mcpOAuthBootWarning,
  readMcpOAuthClientHosts,
  readMcpOAuthConfig,
} from "./mcp-oauth.config";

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

describe("the OAuth client host allow-list", () => {
  it("is null (any client) when unset, empty or holding nothing valid", () => {
    expect(readMcpOAuthClientHosts({})).toBeNull();
    expect(readMcpOAuthClientHosts({ MCP_OAUTH_CLIENT_HOSTS: " , " })).toBeNull();
    expect(
      readMcpOAuthClientHosts({ MCP_OAUTH_CLIENT_HOSTS: "https://claude.ai,localhost,*.x.com" }),
    ).toBeNull();
  });

  it("reads bare host names, trimmed and lower-cased", () => {
    expect([
      ...(readMcpOAuthClientHosts({ MCP_OAUTH_CLIENT_HOSTS: " Claude.ai , chatgpt.com" }) ?? []),
    ]).toEqual(["claude.ai", "chatgpt.com"]);
  });

  it("names the host of an https CIMD client id only", () => {
    expect(cimdHostOf("https://Claude.ai/oauth/client.json")).toBe("claude.ai");
    expect(cimdHostOf("http://claude.ai/oauth/client.json")).toBeNull();
    expect(cimdHostOf("https://user:pw@claude.ai/c.json")).toBeNull();
    expect(cimdHostOf("client_01ABC")).toBeNull();
  });

  it("lets every client through with no list", () => {
    expect(isMcpOAuthClientAllowed("client_01ABC", null)).toBe(true);
    expect(isMcpOAuthClientAllowed("https://evil.example/c.json", null)).toBe(true);
  });

  it("with a list, allows a CIMD client on it and refuses everything else", () => {
    const hosts = new Set(["claude.ai"]);
    expect(isMcpOAuthClientAllowed("https://claude.ai/oauth/client.json", hosts)).toBe(true);
    // Exact host only: neither a subdomain nor a look-alike passes.
    expect(isMcpOAuthClientAllowed("https://evil.claude.ai/c.json", hosts)).toBe(false);
    expect(isMcpOAuthClientAllowed("https://claude.ai.evil.example/c.json", hosts)).toBe(false);
    // A dynamically registered client cannot show its redirect host here: refused.
    expect(isMcpOAuthClientAllowed("client_01ABC", hosts)).toBe(false);
  });
});
