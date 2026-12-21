import { isProductionLike } from "./mcp-access";

type Env = Record<string, string | undefined>;

/**
 * OAuth for the remote MCP server (owner, 20 Dec 2026: "connect with ChatGPT and Claude"). WorkOS
 * AuthKit is the authorization server; Flump's /mcp is the protected resource. The runbook is
 * docs/runbooks/mcp-oauth-workos.md.
 *
 * - `MCP_OAUTH_ENABLED`: `true` turns it on. Anything else, or unset, leaves it off.
 * - `MCP_OAUTH_ISSUER`: the AuthKit domain (https only), the issuer of every accepted token. Its
 *   keys are read from `<issuer>/oauth2/jwks`.
 * - `MCP_RESOURCE_URL`: the public MCP URL, for example `https://api.flump.app/mcp`. Every accepted
 *   token's audience must be exactly this (the Resource Indicator set in WorkOS). https only in a
 *   production-like process; http is allowed elsewhere for a local stack.
 *
 * Fails closed: on unless every part is valid. With the flag on and a part missing or invalid it
 * stays off and `mcpOAuthBootWarning` says which variable to fix.
 */
export type McpOAuthConfig =
  | { enabled: false }
  | {
      enabled: true;
      issuer: string;
      resource: string;
      /** The path-suffixed metadata URL (RFC 9728 section 3.1), named in the 401 challenge. */
      resourceMetadataUrl: string;
      jwksUrl: string;
    };

/** An absolute URL with the given protocols and no credentials, query or fragment, or null. */
function cleanUrl(raw: string | undefined, protocols: ReadonlyArray<string>): URL | null {
  const value = raw?.trim();
  if (!value) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!protocols.includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    return null;
  }
  return url;
}

const withoutTrailingSlash = (value: string) => (value.endsWith("/") ? value.slice(0, -1) : value);

function resourceProtocols(env: Env): ReadonlyArray<string> {
  return isProductionLike(env) ? ["https:"] : ["https:", "http:"];
}

/** Whether the flag asks for OAuth, whatever the rest says. */
function isMcpOAuthRequested(env: Env): boolean {
  return env.MCP_OAUTH_ENABLED?.trim().toLowerCase() === "true";
}

export function readMcpOAuthConfig(env: Env): McpOAuthConfig {
  if (!isMcpOAuthRequested(env)) {
    return { enabled: false };
  }
  const issuer = cleanUrl(env.MCP_OAUTH_ISSUER, ["https:"]);
  const resource = cleanUrl(env.MCP_RESOURCE_URL, resourceProtocols(env));
  if (!issuer || !resource) {
    return { enabled: false };
  }
  // The issuer is compared exactly with the token's `iss`, which AuthKit writes with no trailing
  // slash; the resource is kept exactly as configured, as the audience is compared exactly too.
  const issuerValue = withoutTrailingSlash(issuer.href);
  const resourceValue = env.MCP_RESOURCE_URL?.trim() ?? resource.href;
  const path = resource.pathname === "/" ? "" : withoutTrailingSlash(resource.pathname);
  return {
    enabled: true,
    issuer: issuerValue,
    resource: resourceValue,
    resourceMetadataUrl: `${resource.origin}/.well-known/oauth-protected-resource${path}`,
    jwksUrl: `${issuerValue}/oauth2/jwks`,
  };
}

/**
 * The configured MCP resource URL whenever it is set, OAuth on or off. The web session verifier
 * refuses any token whose audience names it, so a token issued for /mcp is never a web session.
 */
export function configuredMcpResource(env: Env): string | undefined {
  return env.MCP_RESOURCE_URL?.trim() || undefined;
}

/** Warning for `MCP_OAUTH_ENABLED=true` with a part missing or invalid (OAuth then stays off). */
export function mcpOAuthBootWarning(env: Env): string | null {
  if (!isMcpOAuthRequested(env)) {
    return null;
  }
  const problems: Array<string> = [];
  if (!cleanUrl(env.MCP_OAUTH_ISSUER, ["https:"])) {
    problems.push("MCP_OAUTH_ISSUER must be the AuthKit domain as an https URL");
  }
  if (!cleanUrl(env.MCP_RESOURCE_URL, resourceProtocols(env))) {
    problems.push(
      isProductionLike(env)
        ? "MCP_RESOURCE_URL must be the public MCP URL as an https URL"
        : "MCP_RESOURCE_URL must be the public MCP URL as an http or https URL",
    );
  }
  if (problems.length === 0) {
    return null;
  }
  return `MCP_OAUTH_ENABLED is true but OAuth stays off: ${problems.join("; ")}.`;
}

/**
 * `MCP_OAUTH_CLIENT_HOSTS` (security review, 21 Dec 2026): an optional comma-separated list of the
 * hosts whose AI apps may connect, for example `claude.ai,chatgpt.com`. Unset or empty: null, and
 * any app may ask (every new connection still waits for the person's approval in Flump). Each entry
 * is a bare host name, matched exactly and case-insensitively; anything else in the list is dropped.
 */
export function readMcpOAuthClientHosts(env: Env): ReadonlySet<string> | null {
  const hosts = (env.MCP_OAUTH_CLIENT_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) =>
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(h),
    );
  return hosts.length > 0 ? new Set(hosts) : null;
}

/**
 * The host of a client id metadata document URL (CIMD, for example `claude.ai`), or null for any
 * other client id (a dynamically registered client's id says nothing about where it is from).
 */
export function cimdHostOf(clientId: string): string | null {
  try {
    const url = new URL(clientId);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.hostname.toLowerCase()
      : null;
  } catch {
    return null;
  }
}

/**
 * Whether an OAuth client may connect under the host allow-list. With no list, every client may.
 * With one, only a CIMD client whose id host is on it: a dynamically registered client's redirect
 * host is not in the access token, so it cannot be checked here and is refused (fail closed).
 */
export function isMcpOAuthClientAllowed(
  clientId: string,
  hosts: ReadonlySet<string> | null,
): boolean {
  if (!hosts) {
    return true;
  }
  const host = cimdHostOf(clientId);
  return host !== null && hosts.has(host);
}
