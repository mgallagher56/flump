import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";

type Env = Record<string, string | undefined>;

/** Production-like: NODE_ENV=production or running on Railway (same detection as security.config.ts). */
export function isProductionLike(env: Env): boolean {
  return env.NODE_ENV === "production" || Boolean(env.RAILWAY_ENVIRONMENT);
}

function parseOriginList(env: Env): Array<string> {
  return (env.MCP_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function isDroppedOrigin(o: string): boolean {
  return o === "*" || o.toLowerCase() === "null";
}

export interface McpAccessConfig {
  /** Global kill switch (E20-N18). False only when `MCP_ENABLED=false`. */
  enabled: boolean;
  /**
   * `MCP_ALLOWED_ORIGINS` (E20-N18): comma-separated browser origins that may call /mcp. Default
   * empty in every environment, so any request carrying an `Origin` header is rejected with 403.
   * Requests without an Origin (Claude/ChatGPT connectors, CLIs and other non-browser clients)
   * are unaffected.
   */
  allowedOrigins: Array<string>;
}

/**
 * The MCP switches held in the environment. Who may connect an AI app is the `connectAi` rollout
 * flag, checked by the API manifest and McpTokenService.
 */
export function readMcpAccessConfig(env: Env): McpAccessConfig {
  return {
    enabled: env.MCP_ENABLED?.trim().toLowerCase() !== "false",
    // `*` and `null` are never wildcards or allowed origins; they are dropped (see the boot warning).
    allowedOrigins: parseOriginList(env).filter((o) => !isDroppedOrigin(o)),
  };
}

/** Runs before AuthGuard: a disabled MCP answers 503 to everyone. */
@Injectable()
export class McpKillSwitchGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    if (readMcpAccessConfig(process.env).enabled) {
      return true;
    }
    throw new ServiceUnavailableException({
      statusCode: 503,
      error: "mcp_disabled",
      message: "AI connections are temporarily unavailable.",
    });
  }
}

/**
 * Boot-time warning for `MCP_ALLOWED_ORIGINS` entries that cannot work: `*` and `null` are
 * ignored, and anything without an http(s) scheme can never match a browser Origin.
 */
export function mcpAllowedOriginsBootWarning(env: Env): string | null {
  const bad = parseOriginList(env).filter(
    (o) => isDroppedOrigin(o) || !/^https?:\/\/[^/\s]+$/i.test(o),
  );
  if (bad.length === 0) {
    return null;
  }
  return `MCP_ALLOWED_ORIGINS has invalid entries (${bad.join(", ")}); "*" and "null" are ignored and entries without an http(s) scheme never match. Use exact origins such as https://app.example.com.`;
}
